import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongodb";
import Account from "@/models/Account";
import Transaction from "@/models/Transaction";
import RecurringRule from "@/models/RecurringRule";
import { DashboardView, type DashboardAccount, type DashboardTransaction, type DashboardRecurringRule } from "./dashboard-view";

export async function Dashboard() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  await connectMongo();
  const userId = session.user.id;
  const [accounts, transactions, rules] = await Promise.all([
    Account.find({ userId, isArchived: false }).sort({ name: 1 }).lean(),
    Transaction.find({ userId }).sort({ date: -1 }).limit(500).lean(),
    RecurringRule.find({ userId, active: true }).lean(),
  ]);
  const accountData: DashboardAccount[] = accounts.map((account) => ({ id: String(account._id), name: account.name, initialBalanceCents: account.initialBalanceCents }));
  const transactionData: DashboardTransaction[] = transactions.map((transaction) => ({
    id: String(transaction._id), description: transaction.description, type: transaction.type, amountCents: transaction.amountCents,
    date: dateOnly(new Date(transaction.date)), status: transaction.status === "pending" ? "pending" : "settled", accountId: String(transaction.accountId),
    mode: transaction.mode ?? "single", groupId: transaction.groupId ?? undefined,
  }));
  const recurringData: DashboardRecurringRule[] = rules.map((rule) => ({
    id: String(rule._id), description: rule.description, type: rule.type, amountCents: rule.amountCents, startDate: rule.startDate,
    interval: rule.interval, accountId: String(rule.accountId), categoryId: String(rule.categoryId),
    settledOccurrences: rule.settledOccurrences ?? [],
  }));
  return <DashboardView accounts={accountData} transactions={transactionData} recurringRules={recurringData}/>;
}
function dateOnly(date: Date) { return `${date.getUTCFullYear()}-${String(date.getUTCMonth()+1).padStart(2,"0")}-${String(date.getUTCDate()).padStart(2,"0")}`; }
