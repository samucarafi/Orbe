import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongodb";
import Account from "@/models/Account";
import Transaction from "@/models/Transaction";
import Category from "@/models/Category";
import RecurringRule from "@/models/RecurringRule";
import BalanceAdjustment from "@/models/BalanceAdjustment";
import { DashboardView, type DashboardAccount, type DashboardTransaction, type DashboardRecurringRule, type DashboardAdjustment } from "./dashboard-view";


export async function Dashboard() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  await connectMongo();
  const userId = session.user.id;
  const [accounts, transactions, rules, adjustments, categoryDocs] = await Promise.all([
    Account.find({ userId }).sort({ isArchived: 1, name: 1 }).lean(),
    Transaction.find({ userId }).sort({ date: -1 }).lean(),
    RecurringRule.find({ userId, active: true }).lean(),
    BalanceAdjustment.find({ userId }).sort({ effectiveAt: 1 }).lean(),
    Category.find({ userId }).sort({ type: 1, name: 1 }).lean(),
  ]);
  const accountData: DashboardAccount[] = accounts.map((account) => ({ id: String(account._id), name: account.name, initialBalanceCents: account.initialBalanceCents, createdAt: dateOnly(new Date(account.createdAt)), isArchived: Boolean(account.isArchived) }));
  const transactionData: DashboardTransaction[] = transactions.map((transaction) => ({
    id: String(transaction._id), description: transaction.mode === "installment"
      ? transaction.description.replace(/\s+\(\d{1,2}\/\d{1,2}\)$/, "")
      : transaction.description, type: transaction.type, amountCents: transaction.amountCents,
    date: dateOnly(new Date(transaction.date)), status: transaction.status === "pending" ? "pending" : "settled", accountId: String(transaction.accountId),
    mode: transaction.mode ?? "single", groupId: transaction.groupId ?? undefined, categoryId: String(transaction.categoryId),
    notes: transaction.notes ?? "", installmentNumber: transaction.installmentNumber, installmentCount: transaction.installmentCount,
    recurrenceRuleId: transaction.recurrenceRuleId ? String(transaction.recurrenceRuleId) : undefined,
    recurrenceDateKey: transaction.recurrenceDateKey ?? undefined,
  }));
  const recurringData: DashboardRecurringRule[] = rules.map((rule) => ({
    id: String(rule._id), description: rule.description, type: rule.type, amountCents: rule.amountCents, startDate: rule.startDate,
    interval: rule.interval, accountId: String(rule.accountId), categoryId: String(rule.categoryId),
    settledOccurrences: rule.settledOccurrences ?? [], skippedOccurrences: rule.skippedOccurrences ?? [], notes: rule.notes ?? "",
  }));
  const categoryData = categoryDocs.map((category) => ({ id: String(category._id), name: category.name, type: category.type }));
  const adjustmentData: DashboardAdjustment[] = adjustments.map((adjustment) => ({
    id: String(adjustment._id), accountId: String(adjustment.accountId), deltaCents: adjustment.deltaCents, date: dateOnly(new Date(adjustment.effectiveAt)), note: adjustment.note ?? "",
  }));
  return <DashboardView accounts={accountData} transactions={transactionData} recurringRules={recurringData} adjustments={adjustmentData} categories={categoryData}/>;
}
function dateOnly(date: Date) { return `${date.getUTCFullYear()}-${String(date.getUTCMonth()+1).padStart(2,"0")}-${String(date.getUTCDate()).padStart(2,"0")}`; }
