"use server";

import { randomUUID } from "crypto";
import { Types } from "mongoose";
import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongodb";
import Account from "@/models/Account";
import Transaction from "@/models/Transaction";
import BalanceAdjustment from "@/models/BalanceAdjustment";
import RecurringRule from "@/models/RecurringRule";
import InvestmentContribution from "@/models/InvestmentContribution";
import InvestmentOperation from "@/models/InvestmentOperation";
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

  revalidatePath("/planning");
  revalidatePath("/cards");
  revalidatePath("/investments");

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

  const [activeRules, pendingMovements, pendingContributions] = await Promise.all([
    RecurringRule.countDocuments({ userId, accountId, active: true }),
    Transaction.countDocuments({ userId, accountId, status: "pending" }),
    InvestmentContribution.countDocuments({ userId, accountId, status: "pending" }),
  ]);
  if (activeRules > 0) {
    throw new Error("Esta conta possui recorrências ativas. Encerre ou transfira as recorrências antes de arquivar.");
  }
  if (pendingMovements > 0) {
    throw new Error("Esta conta possui movimentações pendentes. Resolva ou transfira essas movimentações antes de arquivar.");
  }
  if (pendingContributions > 0) {
    throw new Error("Esta conta possui aportes para investimento pendentes. Efetive ou resolva esses aportes antes de arquivar.");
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
    BalanceAdjustment.findOne({ _id: adjustmentId, userId }).select("accountId transferGroupId").lean(),
    Account.findOne({ _id: accountId, userId }).select("_id isArchived").lean(),
  ]);
  if (!adjustment) throw new Error("Ajuste de saldo não encontrado.");
  if (adjustment.transferGroupId) throw new Error("Uma transferência deve ser corrigida como um conjunto. Não é possível editar apenas um dos lados.");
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
  const adjustment = await BalanceAdjustment.findOne({ _id: adjustmentId, userId }).select("transferGroupId").lean();
  if (!adjustment) throw new Error("Ajuste de saldo não encontrado.");
  if (adjustment.transferGroupId) await BalanceAdjustment.deleteMany({ userId, transferGroupId: adjustment.transferGroupId });
  else await BalanceAdjustment.deleteOne({ _id: adjustmentId, userId });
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
  const [settledMovements, existingAdjustments, contributions, withdrawals] = await Promise.all([
    Transaction.find({ userId, accountId, date: { $lte: now }, $or: [{ status: "settled" }, { status: "realized" }, { status: { $exists: false } }] }).lean(),
    BalanceAdjustment.find({ userId, accountId, effectiveAt: { $lte: now } }).lean(),
    InvestmentContribution.find({ userId, accountId, status: "settled", transactionId: { $exists: false }, date: { $lte: now } }).lean(),
    InvestmentOperation.find({ userId, accountId, kind: "withdrawal", date: { $lte: now } }).lean(),
  ]);
  const currentCents = calculateAccountBalance(account.initialBalanceCents, settledMovements, existingAdjustments.reduce((sum, adjustment) => sum + adjustment.deltaCents, 0)) - contributions.reduce((sum, item) => sum + item.amountCents, 0) + withdrawals.reduce((sum, item) => sum + item.amountCents, 0);
  const deltaCents = targetCents - currentCents;
  if (deltaCents === 0) {
    revalidateFinancialPages();
    return;
  }
  await BalanceAdjustment.create({ userId, accountId, deltaCents, effectiveAt: new Date(), note: note || "Ajuste para saldo real" });
  revalidateFinancialPages();
}


export async function createAccountTransferAction(formData: FormData) {
  const userId = await getUserId();
  const fromAccountId = String(formData.get("fromAccountId") ?? "");
  const toAccountId = String(formData.get("toAccountId") ?? "");
  const amountCents = decimalToCents(formData.get("amount"));
  const description = String(formData.get("description") ?? "").trim().slice(0, 120);
  if (!Types.ObjectId.isValid(fromAccountId) || !Types.ObjectId.isValid(toAccountId) || fromAccountId === toAccountId || !Number.isSafeInteger(amountCents) || amountCents <= 0) {
    throw new Error("Informe duas contas diferentes e um valor válido.");
  }

  await connectMongo();
  const [fromAccount, toAccount] = await Promise.all([
    Account.findOne({ _id: fromAccountId, userId, isArchived: { $ne: true } }).select("_id name initialBalanceCents").lean(),
    Account.findOne({ _id: toAccountId, userId, isArchived: { $ne: true } }).select("_id name initialBalanceCents").lean(),
  ]);
  if (!fromAccount || !toAccount) throw new Error("As duas contas precisam estar ativas.");

  const now = new Date();
  const [transactions, adjustments, contributions, withdrawals] = await Promise.all([
    Transaction.find({ userId, accountId: fromAccountId, date: { $lte: now } }).lean(),
    BalanceAdjustment.find({ userId, accountId: fromAccountId, effectiveAt: { $lte: now } }).lean(),
    InvestmentContribution.find({ userId, accountId: fromAccountId, status: "settled", transactionId: { $exists: false }, date: { $lte: now } }).lean(),
    InvestmentOperation.find({ userId, accountId: fromAccountId, kind: "withdrawal", date: { $lte: now } }).lean(),
  ]);
  const availableCents = calculateAccountBalance(
    fromAccount.initialBalanceCents,
    transactions,
    adjustments.reduce((sum, item) => sum + item.deltaCents, 0),
  ) - contributions.reduce((sum, item) => sum + item.amountCents, 0)
    + withdrawals.reduce((sum, item) => sum + item.amountCents, 0);
  if (availableCents < amountCents) throw new Error("Saldo insuficiente na conta de origem.");

  const transferGroupId = randomUUID();
  const label = description || "Transferência entre contas";
  const effectiveAt = new Date();
  try {
    await BalanceAdjustment.insertMany([
      { userId, accountId: fromAccountId, deltaCents: -amountCents, effectiveAt, note: `${label} · Enviada para ${toAccount.name}`, transferGroupId },
      { userId, accountId: toAccountId, deltaCents: amountCents, effectiveAt, note: `${label} · Recebida de ${fromAccount.name}`, transferGroupId },
    ], { ordered: true });
  } catch (error) {
    await BalanceAdjustment.deleteMany({ userId, transferGroupId });
    throw error;
  }
  revalidateFinancialPages();
}
