"use server";

import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongodb";
import Account from "@/models/Account";
import Transaction from "@/models/Transaction";
import BalanceAdjustment from "@/models/BalanceAdjustment";
import RecurringRule from "@/models/RecurringRule";
import { calculateAccountBalance } from "@/lib/finance";
import { accountSchema } from "@/validations/account";
import { revalidatePath } from "next/cache";


function decimalToCents(value: FormDataEntryValue | null): number {
  const source = String(value ?? "0").trim().replace(/\s/g, "");
  const raw = source.includes(",") ? source.replace(/\./g, "").replace(",", ".") : source;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return Number.NaN;
  return Math.round(parsed * 100);
}


function formToInput(formData: FormData) {
  return {
    name: String(formData.get("name") ?? "").trim(),
    institution: String(formData.get("institution") ?? "").trim() || undefined,
    type: String(formData.get("type") ?? "checking"),
    initialBalanceCents: decimalToCents(formData.get("initialBalance")),
    currency: "BRL",
    color: String(formData.get("color") ?? "#64748b"),
    icon: String(formData.get("icon") ?? "").trim() || undefined,
  };
}


async function getUserId() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Sessão expirada. Entre novamente.");
  return session.user.id;
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function revalidateFinancialPages() {
  revalidatePath("/");
  revalidatePath("/accounts");
  revalidatePath("/transactions");
  revalidatePath("/planning");
  revalidatePath("/cards");
  revalidatePath("/investments");
  revalidatePath("/goals");
  revalidatePath("/reports");
}

async function assertUniqueActiveAccountName(userId: string, name: string, excludeId?: string) {
  const duplicate = await Account.findOne({
    userId,
    isArchived: { $ne: true },
    name: { $regex: new RegExp(`^${escapeRegex(name)}$`, "i") },
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  }).select("_id").lean();
  if (duplicate) throw new Error("Já existe uma conta ativa com esse nome.");
}


export async function createAccountAction(formData: FormData) {
  const userId = await getUserId();
  const parsed = accountSchema.safeParse(formToInput(formData));
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos.");

  await connectMongo();
  await assertUniqueActiveAccountName(userId, parsed.data.name);
  await Account.create({ ...parsed.data, userId });
  revalidateFinancialPages();
}


export async function updateAccountAction(formData: FormData) {
  const userId = await getUserId();
  const accountId = String(formData.get("accountId") ?? "");
  if (!accountId) throw new Error("Conta inválida.");

  await connectMongo();
  const existing = await Account.findOne({ _id: accountId, userId, isArchived: { $ne: true } }).lean();
  if (!existing) throw new Error("Conta não encontrada.");
  const parsed = accountSchema.safeParse({ ...formToInput(formData), initialBalanceCents: existing.initialBalanceCents });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  await assertUniqueActiveAccountName(userId, parsed.data.name, accountId);
  const result = await Account.updateOne(
    { _id: accountId, userId, isArchived: { $ne: true } },
    { $set: { ...parsed.data, initialBalanceCents: existing.initialBalanceCents } },
  );
  if (!result.matchedCount) throw new Error("Conta não encontrada.");
  revalidateFinancialPages();
}


export async function archiveAccountAction(formData: FormData) {
  const userId = await getUserId();
  const accountId = String(formData.get("accountId") ?? "");
  if (!accountId) throw new Error("Conta inválida.");

  await connectMongo();
  const account = await Account.findOne({ _id: accountId, userId, isArchived: { $ne: true } }).select("_id").lean();
  if (!account) throw new Error("Conta ativa não encontrada.");

  const [activeRules, pendingMovements] = await Promise.all([
    RecurringRule.countDocuments({ userId, accountId, active: true }),
    Transaction.countDocuments({ userId, accountId, status: "pending" }),
  ]);
  if (activeRules > 0) {
    throw new Error("Esta conta possui recorrências ativas. Encerre ou transfira as recorrências antes de arquivar.");
  }
  if (pendingMovements > 0) {
    throw new Error("Esta conta possui movimentações pendentes. Resolva ou transfira essas movimentações antes de arquivar.");
  }

  await Account.updateOne({ _id: accountId, userId, isArchived: { $ne: true } }, { $set: { isArchived: true } });
  revalidateFinancialPages();
}

export async function restoreAccountAction(formData: FormData) {
  const userId = await getUserId();
  const accountId = String(formData.get("accountId") ?? "");
  if (!accountId) throw new Error("Conta inválida.");

  await connectMongo();
  const account = await Account.findOne({ _id: accountId, userId, isArchived: true }).lean();
  if (!account) throw new Error("Conta arquivada não encontrada.");
  await assertUniqueActiveAccountName(userId, account.name);
  const result = await Account.updateOne({ _id: accountId, userId, isArchived: true }, { $set: { isArchived: false } });
  if (!result.matchedCount) throw new Error("Não foi possível restaurar a conta.");
  revalidateFinancialPages();
}


function dateFromDateOnly(dateText: string): Date {
  const [year, month, day] = dateText.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12));
}

export async function updateBalanceAdjustmentAction(formData: FormData) {
  const userId = await getUserId();
  const adjustmentId = String(formData.get("adjustmentId") ?? "");
  const accountId = String(formData.get("accountId") ?? "");
  const dateText = String(formData.get("date") ?? "");
  const amountCents = decimalToCents(formData.get("amount"));
  const note = String(formData.get("note") ?? "").trim().slice(0, 250) || undefined;
  const datePatternValid = /^\d{4}-\d{2}-\d{2}$/.test(dateText);
  const effectiveDate = datePatternValid ? dateFromDateOnly(dateText) : null;
  const dateIsValid = !!effectiveDate && effectiveDate.toISOString().slice(0, 10) === dateText;
  if (!adjustmentId || !accountId || !dateIsValid || !Number.isFinite(amountCents) || amountCents === 0) throw new Error("Dados do ajuste inválidos.");
  await connectMongo();
  const [adjustment, account] = await Promise.all([
    BalanceAdjustment.findOne({ _id: adjustmentId, userId }).select("accountId").lean(),
    Account.findOne({ _id: accountId, userId }).select("_id isArchived").lean(),
  ]);
  if (!adjustment) throw new Error("Ajuste de saldo não encontrado.");
  if (!account || (account.isArchived && String(adjustment.accountId) !== accountId)) {
    throw new Error("Selecione uma conta ativa para transferir este ajuste.");
  }
  const result = await BalanceAdjustment.updateOne({ _id: adjustmentId, userId }, { $set: { accountId, deltaCents: amountCents, effectiveAt: effectiveDate!, note } });
  if (!result.matchedCount) throw new Error("Ajuste de saldo não encontrado.");
  revalidateFinancialPages();
}


export async function deleteBalanceAdjustmentAction(formData: FormData) {
  const userId = await getUserId();
  const adjustmentId = String(formData.get("adjustmentId") ?? "");
  if (!adjustmentId) throw new Error("Ajuste inválido.");
  await connectMongo();
  const result = await BalanceAdjustment.deleteOne({ _id: adjustmentId, userId });
  if (!result.deletedCount) throw new Error("Ajuste de saldo não encontrado.");
  revalidateFinancialPages();
}

export async function adjustAccountBalanceAction(formData: FormData) {
  const userId = await getUserId();
  const accountId = String(formData.get("accountId") ?? "");
  const note = String(formData.get("note") ?? "").trim().slice(0, 250);
  const actualBalanceInput = String(formData.get("actualBalance") ?? "").trim();
  const targetCents = decimalToCents(actualBalanceInput);
  if (!accountId || !actualBalanceInput || !Number.isFinite(targetCents)) throw new Error("Informe um saldo válido.");

  await connectMongo();
  const account = await Account.findOne({ _id: accountId, userId, isArchived: { $ne: true } }).lean();
  if (!account) throw new Error("Conta não encontrada.");
  const now = new Date();
  const [settledMovements, existingAdjustments] = await Promise.all([
    Transaction.find({ userId, accountId, date: { $lte: now }, $or: [{ status: "settled" }, { status: "realized" }, { status: { $exists: false } }] }).lean(),
    BalanceAdjustment.find({ userId, accountId, effectiveAt: { $lte: now } }).lean(),
  ]);
  const currentCents = calculateAccountBalance(account.initialBalanceCents, settledMovements, existingAdjustments.reduce((sum, adjustment) => sum + adjustment.deltaCents, 0));
  const deltaCents = targetCents - currentCents;
  if (deltaCents === 0) {
    revalidateFinancialPages();
    return;
  }
  await BalanceAdjustment.create({ userId, accountId, deltaCents, effectiveAt: new Date(), note: note || "Ajuste para saldo real" });
  revalidateFinancialPages();
}
