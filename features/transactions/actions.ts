"use server";

import { randomUUID } from "crypto";
import { Types } from "mongoose";
import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongodb";
import Account from "@/models/Account";
import Category from "@/models/Category";
import Transaction from "@/models/Transaction";
import RecurringRule from "@/models/RecurringRule";
import { transactionSchema } from "@/validations/transaction";
import { revalidatePath } from "next/cache";

const DEFAULT_CATEGORIES = {
  income: ["Salário", "Rendimentos", "Freelance", "Vendas", "Outros"],
  expense: ["Moradia", "Alimentação", "Transporte", "Saúde", "Lazer", "Educação", "Compras", "Outros"],
} as const;

function decimalToCents(value: FormDataEntryValue | null): number {
  const source = String(value ?? "").trim().replace(/\\s/g, "");
  const raw = source.includes(",") ? source.replace(/\\./g, "").replace(",", ".") : source;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : Number.NaN;
}
function parseForm(formData: FormData) {
  return {
    description: String(formData.get("description") ?? "").trim(),
    type: String(formData.get("type") ?? "expense"),
    amountCents: decimalToCents(formData.get("amount")),
    accountId: String(formData.get("accountId") ?? ""),
    categoryId: String(formData.get("categoryId") ?? ""),
    date: String(formData.get("date") ?? ""),
    status: String(formData.get("status") ?? "settled"),
    notes: String(formData.get("notes") ?? "").trim() || undefined,
  };
}
function dateFromDateOnly(dateText: string): Date {
  const [year, month, day] = dateText.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12));
}
function dateOnly(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}
function addMonths(dateText: string, months: number): string {
  const [year, month, day] = dateText.split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1, 12));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return dateOnly(target);
}

async function currentUserId() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Sessão expirada. Entre novamente.");
  return session.user.id;
}
async function validateRelations(userId: string, accountId: string, categoryId: string, type: string, allowArchivedAccountId?: string) {
  const accountFilter = {
    _id: accountId,
    userId,
    ...(allowArchivedAccountId === accountId ? {} : { isArchived: { $ne: true } }),
  };
  const [account, category] = await Promise.all([
    Account.findOne(accountFilter).select("_id").lean(),
    Category.findOne({ _id: categoryId, userId, type }).select("_id").lean(),
  ]);
  if (!account) throw new Error("Conta inválida ou arquivada.");
  if (!category) throw new Error("Categoria inválida para este lançamento.");
}
async function ensureCategories(userId: string) {
  const userObjectId = new Types.ObjectId(userId);
  for (const type of ["income", "expense"] as const) {
    for (const name of DEFAULT_CATEGORIES[type]) {
      await Category.updateOne(
        { userId, type, name },
        { $setOnInsert: { userId: userObjectId, type, name, color: "#64748b", isDefault: true } },
        { upsert: true },
      );
    }
  }
}
function splitAmount(totalCents: number, count: number): number[] {
  const base = Math.floor(totalCents / count);
  const remainder = totalCents - base * count;
  return Array.from({ length: count }, (_, index) => base + (index < remainder ? 1 : 0));
}
function revalidateFinancialPages() {
  revalidatePath("/transactions");
  revalidatePath("/accounts");
  revalidatePath("/planning");
  revalidatePath("/cards");
  revalidatePath("/investments");
  revalidatePath("/goals");
  revalidatePath("/reports");
  revalidatePath("/");
}
export async function ensureDefaultCategoriesAction() {
  const userId = await currentUserId();
  await connectMongo();
  await ensureCategories(userId);
}
export async function createTransactionAction(formData: FormData) {
  const userId = await currentUserId();
  const parsed = transactionSchema.safeParse(parseForm(formData));
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  const mode = String(formData.get("mode") ?? "single");
  await connectMongo();
  await ensureCategories(userId);
  await validateRelations(userId, parsed.data.accountId, parsed.data.categoryId, parsed.data.type);

  const countRaw = Number(formData.get("count") ?? 1);
  const count = Math.max(1, Math.min(60, Number.isInteger(countRaw) ? countRaw : 1));
  const interval = String(formData.get("interval") ?? "monthly");
  const groupId = mode === "single" ? undefined : randomUUID();
  const isFuture = dateOnly(parsed.data.date) > dateOnly(new Date());
  const effectiveStatus = isFuture ? "pending" : parsed.data.status;
  const base = {
    ...parsed.data,
    status: effectiveStatus,
    date: parsed.data.date,
    userId,
    mode: mode === "installment" || mode === "recurring" ? mode : "single",
    groupId,
  };
  if (mode === "installment") {
    if (count < 2) throw new Error("Parcelamento precisa ter pelo menos 2 parcelas.");
    const amounts = splitAmount(parsed.data.amountCents, count);
    await Transaction.insertMany(amounts.map((amountCents, index) => ({
      ...base,
      description: parsed.data.description,
      amountCents,
      date: dateFromDateOnly(addMonths(dateOnly(parsed.data.date), index)),
      status: index === 0 ? effectiveStatus : "pending",
      installmentNumber: index + 1,
      installmentCount: count,
    })));
  } else if (mode === "recurring") {
    if (!["weekly", "fortnightly", "monthly", "yearly"].includes(interval)) throw new Error("Intervalo de recorrência inválido.");
    await RecurringRule.create({
      userId,
      accountId: parsed.data.accountId,
      categoryId: parsed.data.categoryId,
      type: parsed.data.type,
      description: parsed.data.description,
      amountCents: parsed.data.amountCents,
      startDate: dateOnly(parsed.data.date),
      status: "pending",
      notes: parsed.data.notes,
      interval,
      active: true,
      settledOccurrences: [],
    });
  } else {
    await Transaction.create({ ...base, status: effectiveStatus });
  }
  revalidateFinancialPages();
}
export async function updateTransactionAction(formData: FormData) {
  const userId = await currentUserId();
  const transactionId = String(formData.get("transactionId") ?? "");
  const parsed = transactionSchema.safeParse(parseForm(formData));
  if (!transactionId || !parsed.success) throw new Error(parsed.success ? "Lançamento inválido." : parsed.error.issues[0]?.message);
  await connectMongo();
  const selected = await Transaction.findOne({ _id: transactionId, userId }).lean();
  if (!selected) throw new Error("Lançamento não encontrado.");
  await validateRelations(
    userId,
    parsed.data.accountId,
    parsed.data.categoryId,
    parsed.data.type,
    String(selected.accountId),
  );
  const effectiveStatus = dateOnly(parsed.data.date) > dateOnly(new Date()) ? "pending" : parsed.data.status;

  if (selected.mode === "installment" && selected.groupId) {
    const scope = String(formData.get("installmentScope") ?? "single");
    if (!["single", "future", "all"].includes(scope)) {
      throw new Error("Selecione como deseja aplicar as alterações.");
    }

    const groupItems = await Transaction.find({
      userId,
      groupId: selected.groupId,
      mode: "installment",
    }).sort({ installmentNumber: 1 }).lean();

    const selectedNumber = selected.installmentNumber ?? 1;
    const targets = groupItems.filter((item) =>
      scope === "all" ||
      (scope === "future" && (item.installmentNumber ?? 1) >= selectedNumber) ||
      (scope === "single" && String(item._id) === transactionId)
    );

    if (!targets.length) throw new Error("Nenhuma parcela encontrada para atualizar.");

    await Promise.all(targets.map((item) => {
      const installmentNumber = item.installmentNumber ?? selectedNumber;
      const monthOffset = installmentNumber - selectedNumber;
      const targetDate = monthOffset === 0
        ? dateFromDateOnly(dateOnly(parsed.data.date))
        : dateFromDateOnly(addMonths(dateOnly(parsed.data.date), monthOffset));
      const targetStatus = dateOnly(targetDate) > dateOnly(new Date()) ? "pending" : effectiveStatus;
      return Transaction.updateOne(
        { _id: item._id, userId, groupId: selected.groupId },
        { $set: {
          description: parsed.data.description,
          type: parsed.data.type,
          amountCents: parsed.data.amountCents,
          accountId: parsed.data.accountId,
          categoryId: parsed.data.categoryId,
          date: targetDate,
          status: targetStatus,
          notes: parsed.data.notes,
        } },
      );
    }));
  } else {
    const result = await Transaction.updateOne(
      { _id: transactionId, userId },
      { $set: { ...parsed.data, status: effectiveStatus, date: parsed.data.date } },
    );
    if (!result.matchedCount) throw new Error("Lançamento não encontrado.");
  }
  revalidateFinancialPages();
}
export async function deleteTransactionAction(formData: FormData) {
  const userId = await currentUserId();
  const transactionId = String(formData.get("transactionId") ?? "");
  const scope = String(formData.get("scope") ?? "single");
  if (!transactionId) throw new Error("Lançamento inválido.");
  if (!["single", "future", "all"].includes(scope)) throw new Error("Escopo de exclusão inválido.");

  await connectMongo();
  const transaction = await Transaction.findOne({ _id: transactionId, userId }).lean();
  if (!transaction) throw new Error("Lançamento não encontrado.");

  if (transaction.mode === "installment" && transaction.groupId) {
    const installmentNumber = transaction.installmentNumber ?? 1;
    const groupFilter: Record<string, unknown> = {
      userId,
      groupId: transaction.groupId,
      mode: "installment",
    };
    if (scope === "single") {
      groupFilter._id = transaction._id;
    } else if (scope === "future") {
      groupFilter.installmentNumber = { $gte: installmentNumber };
    }
    const result = await Transaction.deleteMany(groupFilter);
    if (!result.deletedCount) throw new Error("Nenhuma parcela foi encontrada para excluir.");
  } else if (transaction.mode === "recurring" && transaction.recurrenceRuleId && transaction.recurrenceDateKey) {
    const ruleId = String(transaction.recurrenceRuleId);
    const occurrenceDate = transaction.recurrenceDateKey;
    const transactionFilter: Record<string, unknown> = {
      userId,
      recurrenceRuleId: transaction.recurrenceRuleId,
      mode: "recurring",
    };
    if (scope === "single") {
      transactionFilter.recurrenceDateKey = occurrenceDate;
      await Transaction.deleteMany(transactionFilter);
      await RecurringRule.updateOne(
        { _id: ruleId, userId },
        {
          $addToSet: { skippedOccurrences: occurrenceDate },
          $pull: { settledOccurrences: occurrenceDate },
        },
      );
    } else {
      if (scope === "future") transactionFilter.recurrenceDateKey = { $gte: occurrenceDate };
      await Transaction.deleteMany(transactionFilter);
      if (scope === "future") {
        await RecurringRule.updateOne(
          { _id: ruleId, userId },
          { $set: { active: false }, $pull: { settledOccurrences: { $gte: occurrenceDate } } },
        );
      } else {
        await RecurringRule.updateOne(
          { _id: ruleId, userId },
          { $set: { active: false, settledOccurrences: [], skippedOccurrences: [] } },
        );
      }
    }
  } else {
    await Transaction.deleteOne({ _id: transactionId, userId });
  }

  revalidateFinancialPages();
}


export async function settleTransactionAction(formData: FormData) {
  const userId = await currentUserId();
  const transactionId = String(formData.get("transactionId") ?? "");
  if (!transactionId) throw new Error("Lançamento inválido.");
  await connectMongo();
  const transaction = await Transaction.findOne({ _id: transactionId, userId, status: "pending" }).lean();
  if (!transaction) throw new Error("Lançamento pendente não encontrado.");
  const account = await Account.findOne({
    _id: transaction.accountId,
    userId,
    isArchived: { $ne: true },
  }).select("_id").lean();
  if (!account) throw new Error("A conta desta movimentação está arquivada. Restaure a conta antes de efetivar.");
  if (dateOnly(new Date(transaction.date)) > dateOnly(new Date())) throw new Error("Não é possível efetivar um lançamento futuro.");
  const result = await Transaction.updateOne({ _id: transactionId, userId, status: "pending" }, { $set: { status: "settled" } });
  if (!result.matchedCount) throw new Error("Lançamento já foi atualizado.");
  revalidateFinancialPages();
}


export async function updateRecurringRuleAction(formData: FormData) {
  const userId = await currentUserId();
  const ruleId = String(formData.get("ruleId") ?? "");
  const occurrenceDate = String(formData.get("occurrenceDate") ?? "");
  const scope = String(formData.get("scope") ?? "single");
  const description = String(formData.get("description") ?? "").trim();
  const type = String(formData.get("type") ?? "expense");
  const amountCents = decimalToCents(formData.get("amount"));
  const accountId = String(formData.get("accountId") ?? "");
  const categoryId = String(formData.get("categoryId") ?? "");
  const startDate = String(formData.get("startDate") ?? "");
  const interval = String(formData.get("interval") ?? "monthly");
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 500) || undefined;
  const startDateValue = /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? dateFromDateOnly(startDate) : null;
  const occurrenceDateValue = /^\d{4}-\d{2}-\d{2}$/.test(occurrenceDate) ? dateFromDateOnly(occurrenceDate) : null;
  const startDateIsValid = !!startDateValue && dateOnly(startDateValue) === startDate;
  const occurrenceDateIsValid = !!occurrenceDateValue && dateOnly(occurrenceDateValue) === occurrenceDate;

  if (!ruleId || !description || description.length > 120 || !Number.isFinite(amountCents) || amountCents < 1 || !startDateIsValid || !occurrenceDateIsValid || !["income", "expense"].includes(type) || !["weekly", "fortnightly", "monthly", "yearly"].includes(interval)) {
    throw new Error("Dados da recorrência inválidos.");
  }
  if (!["single", "future", "all"].includes(scope)) {
    throw new Error("Selecione como deseja aplicar as alterações.");
  }

  await connectMongo();
  const rule = await RecurringRule.findOne({ _id: ruleId, userId, active: true }).lean();
  if (!rule) throw new Error("Recorrência não encontrada ou encerrada.");
  if (occurrenceDate < rule.startDate) throw new Error("A ocorrência selecionada é anterior ao início da recorrência.");

  // A alteração isolada é materializada como uma ocorrência própria. Assim, a regra
  // permanece intacta e a ocorrência deixa de ser gerada virtualmente.
  if (scope === "single") {
    await validateRelations(userId, accountId, categoryId, type, String(rule.accountId));
    const existingOccurrence = await Transaction.findOne({
      userId,
      recurrenceRuleId: rule._id,
      recurrenceDateKey: occurrenceDate,
      mode: "recurring",
    }).select("_id status").lean();
    const status = existingOccurrence?.status ?? "pending";
    await Transaction.findOneAndUpdate(
      { userId, recurrenceRuleId: rule._id, recurrenceDateKey: occurrenceDate, mode: "recurring" },
      {
        $set: {
          accountId,
          categoryId,
          type,
          description,
          amountCents,
          date: dateFromDateOnly(occurrenceDate),
          status,
          notes,
          recurrenceInterval: rule.interval,
          groupId: String(rule._id),
        },
        $setOnInsert: { userId, mode: "recurring", recurrenceRuleId: rule._id, recurrenceDateKey: occurrenceDate },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
  } else if (scope === "all") {
    await validateRelations(userId, accountId, categoryId, type);
    const result = await RecurringRule.updateOne(
      { _id: ruleId, userId, active: true },
      { $set: { description, type, amountCents, accountId, categoryId, startDate, interval, notes } },
    );
    if (!result.matchedCount) throw new Error("Recorrência não encontrada ou encerrada.");
    await Transaction.updateMany(
      { userId, recurrenceRuleId: rule._id, mode: "recurring" },
      { $set: { description, type, amountCents, accountId, categoryId, notes, recurrenceInterval: interval } },
    );
  } else {
    // A partir desta ocorrência nasce uma nova regra. A regra anterior é encerrada,
    // preservando suas ocorrências anteriores e seu histórico já efetivado.
    await validateRelations(userId, accountId, categoryId, type);
    const settledBefore = (rule.settledOccurrences ?? []).filter((date) => date < occurrenceDate);
    const skippedBefore = (rule.skippedOccurrences ?? []).filter((date) => date < occurrenceDate);
    const settledFromDate = (rule.settledOccurrences ?? []).filter((date) => date >= occurrenceDate);
    const skippedFromDate = (rule.skippedOccurrences ?? []).filter((date) => date >= occurrenceDate);

    const nextRule = await RecurringRule.create({
      userId,
      accountId,
      categoryId,
      type,
      description,
      amountCents,
      startDate: occurrenceDate,
      status: "pending",
      notes,
      interval,
      active: true,
      settledOccurrences: settledFromDate,
      skippedOccurrences: skippedFromDate,
    });

    try {
      await Transaction.updateMany(
        { userId, recurrenceRuleId: rule._id, mode: "recurring", recurrenceDateKey: { $gte: occurrenceDate } },
        { $set: { recurrenceRuleId: nextRule._id, groupId: String(nextRule._id), description, type, amountCents, accountId, categoryId, notes, recurrenceInterval: interval } },
      );
      const result = await RecurringRule.updateOne(
        { _id: ruleId, userId, active: true },
        { $set: { active: false, settledOccurrences: settledBefore, skippedOccurrences: skippedBefore } },
      );
      if (!result.matchedCount) throw new Error("A recorrência original não pôde ser atualizada.");
    } catch (error) {
      await Transaction.updateMany(
        { userId, recurrenceRuleId: nextRule._id, mode: "recurring" },
        { $set: { recurrenceRuleId: rule._id, groupId: String(rule._id) } },
      );
      await RecurringRule.updateOne(
        { _id: rule._id, userId },
        { $set: { active: true, settledOccurrences: rule.settledOccurrences ?? [], skippedOccurrences: rule.skippedOccurrences ?? [] } },
      );
      await RecurringRule.deleteOne({ _id: nextRule._id, userId });
      throw error;
    }
  }

  revalidateFinancialPages();
}

export async function settleRecurringOccurrenceAction(formData: FormData) {
  const userId = await currentUserId();
  const ruleId = String(formData.get("ruleId") ?? "");
  const occurrenceDate = String(formData.get("occurrenceDate") ?? "");
  if (!ruleId || !/^\d{4}-\d{2}-\d{2}$/.test(occurrenceDate)) throw new Error("Ocorrência inválida.");
  await connectMongo();
  const rule = await RecurringRule.findOne({ _id: ruleId, userId, active: true }).lean();
  if (!rule) throw new Error("Regra recorrente não encontrada ou encerrada.");
  const account = await Account.findOne({
    _id: rule.accountId,
    userId,
    isArchived: { $ne: true },
  }).select("_id").lean();
  if (!account) throw new Error("A conta desta recorrência está arquivada. Restaure ou altere a conta antes de efetivar.");
  if (occurrenceDate < rule.startDate) throw new Error("Data anterior ao início da recorrência.");
  const start = dateFromDateOnly(rule.startDate);
  const target = dateFromDateOnly(occurrenceDate);
  const cursor = new Date(start);
  let matches = false;
  for (let guard = 0; cursor <= target && guard < 2000; guard++) {
    if (dateOnly(cursor) === occurrenceDate) { matches = true; break; }
    if (rule.interval === "weekly") cursor.setUTCDate(cursor.getUTCDate() + 7);
    else if (rule.interval === "fortnightly") cursor.setUTCDate(cursor.getUTCDate() + 14);
    else if (rule.interval === "yearly") cursor.setUTCFullYear(cursor.getUTCFullYear() + 1);
    else { const anchorDay = start.getUTCDate(); cursor.setUTCDate(1); cursor.setUTCMonth(cursor.getUTCMonth() + 1); const last = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 0)).getUTCDate(); cursor.setUTCDate(Math.min(anchorDay, last)); }
  }
  if (!matches) throw new Error("Data não corresponde a uma ocorrência desta regra.");
  const claimed = await RecurringRule.findOneAndUpdate(
    { _id: ruleId, userId, active: true, settledOccurrences: { $ne: occurrenceDate } },
    { $addToSet: { settledOccurrences: occurrenceDate } },
    { new: true },
  ).lean();
  if (!claimed) return;
  try {
    await Transaction.create({
      userId, accountId: rule.accountId, categoryId: rule.categoryId, type: rule.type,
      description: rule.description, amountCents: rule.amountCents, date: dateFromDateOnly(occurrenceDate),
      status: "settled", notes: rule.notes, mode: "recurring", groupId: String(rule._id),
      recurrenceInterval: rule.interval, recurrenceRuleId: rule._id, recurrenceDateKey: occurrenceDate,
    });
  } catch (error) {
    await RecurringRule.updateOne({ _id: ruleId, userId }, { $pull: { settledOccurrences: occurrenceDate } });
    throw error;
  }
  revalidateFinancialPages();
}

export async function deleteRecurringOccurrenceAction(
  formData: FormData,
  scope: "single" | "future" | "all",
) {
  const userId = await currentUserId();
  const ruleId = String(formData.get("ruleId") ?? "");
  const occurrenceDate = String(formData.get("occurrenceDate") ?? "");
  if (!ruleId || !/^\d{4}-\d{2}-\d{2}$/.test(occurrenceDate)) {
    throw new Error("Ocorrência recorrente inválida.");
  }
  if (!["single", "future", "all"].includes(scope)) {
    throw new Error("Opção de exclusão inválida.");
  }

  await connectMongo();
  const rule = await RecurringRule.findOne({ _id: ruleId, userId }).select("_id").lean();
  if (!rule) throw new Error("Regra recorrente não encontrada.");

  if (scope === "single") {
    // Marca a data como cancelada, sem criar uma transação ou reapresentá-la como pendente.
    await Transaction.deleteMany({
      userId,
      recurrenceRuleId: ruleId,
      recurrenceDateKey: occurrenceDate,
      mode: "recurring",
    });
    await RecurringRule.updateOne(
      { _id: ruleId, userId },
      {
        $addToSet: { skippedOccurrences: occurrenceDate },
        $pull: { settledOccurrences: occurrenceDate },
      },
    );
  } else {
    const dateFilter = scope === "future" ? { recurrenceDateKey: { $gte: occurrenceDate } } : {};
    // Transações efetivadas são removidas junto com a ocorrência selecionada.
    // Como o saldo é derivado do ledger, a remoção recalcula os saldos automaticamente.
    await Transaction.deleteMany({
      userId,
      recurrenceRuleId: ruleId,
      mode: "recurring",
      ...dateFilter,
    });
    if (scope === "future") {
      await RecurringRule.updateOne(
        { _id: ruleId, userId },
        { $set: { active: false } },
      );
    } else {
      await RecurringRule.updateOne(
        { _id: ruleId, userId },
        { $set: { active: false, settledOccurrences: [], skippedOccurrences: [] } },
      );
    }
  }

  revalidateFinancialPages();
}

export async function deactivateRecurringRuleAction(formData: FormData) {
  const userId = await currentUserId();
  const ruleId = String(formData.get("ruleId") ?? "");
  if (!ruleId) throw new Error("Regra recorrente inválida.");
  await connectMongo();
  await RecurringRule.updateOne({ _id: ruleId, userId }, { $set: { active: false } });
  revalidateFinancialPages();
}
