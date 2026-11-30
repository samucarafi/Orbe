import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongodb";
import Account from "@/models/Account";
import Transaction from "@/models/Transaction";
import Category from "@/models/Category";
import RecurringRule from "@/models/RecurringRule";
import BalanceAdjustment from "@/models/BalanceAdjustment";
import PlanningPlan from "@/models/PlanningPlan";
import InvestmentContribution from "@/models/InvestmentContribution";
import InvestmentOperation from "@/models/InvestmentOperation";
import InvestmentAsset from "@/models/InvestmentAsset";
import InvestmentWallet from "@/models/InvestmentWallet";
import { DashboardView, type DashboardAccount, type DashboardTransaction, type DashboardRecurringRule, type DashboardAdjustment } from "./dashboard-view";


async function syncLegacyInvestmentMovements(userId: string) {
  const legacy = await InvestmentContribution.find({ userId, status: "settled", transactionId: { $exists: false } }).lean();
  if (!legacy.length) return;
  const category = await Category.findOneAndUpdate(
    { userId, type: "expense", name: "Investimentos" },
    { $setOnInsert: { userId, type: "expense", name: "Investimentos", color: "#0ea5e9", icon: "trending-up", isDefault: true } },
    { upsert: true, new: true },
  );
  for (const item of legacy) {
    const id = String(item._id);
    const movement = await Transaction.findOne({ userId, notes: { $regex: `ORBE_INVESTMENT_CONTRIBUTION:${id}` } }).select("_id").lean()
      ?? await Transaction.create({ userId, accountId: item.accountId, categoryId: category._id, type: "expense", description: "Aporte para investimentos", amountCents: item.amountCents, date: item.date, status: "settled", mode: "single", notes: `ORBE_INVESTMENT_CONTRIBUTION:${id}` });
    await InvestmentContribution.updateOne({ _id: item._id, userId, transactionId: { $exists: false } }, { $set: { transactionId: movement._id } });
  }
}

export async function Dashboard() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  await connectMongo();
  const userId = session.user.id;
  await syncLegacyInvestmentMovements(userId);
  const [accounts, transactions, rules, adjustments, categoryDocs, planDocs, contributions, investmentOperations, investmentAssets, investmentWallet] = await Promise.all([
    Account.find({ userId }).sort({ isArchived: 1, name: 1 }).lean(),
    Transaction.find({ userId }).sort({ date: -1 }).lean(),
    RecurringRule.find({ userId, active: true }).lean(),
    BalanceAdjustment.find({ userId }).sort({ effectiveAt: 1 }).lean(),
    Category.find({ userId }).sort({ type: 1, name: 1 }).lean(),
    PlanningPlan.find({ userId }).sort({ month: -1 }).limit(24).lean(),
    InvestmentContribution.find({ userId }).lean(),
    InvestmentOperation.find({ userId, kind: "withdrawal" }).lean(),
    InvestmentAsset.find({ userId, active: true }).lean(),
    InvestmentWallet.findOne({ userId }).lean(),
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
    id: String(adjustment._id), accountId: String(adjustment.accountId), deltaCents: adjustment.deltaCents, date: dateOnly(new Date(adjustment.effectiveAt)), note: adjustment.note ?? "", transferGroupId: adjustment.transferGroupId ?? undefined,
  }));
  const planningData = planDocs.map((plan) => ({ month: plan.month, incomeCents: plan.incomeCents, investmentMode: plan.investmentMode as "amount" | "percent", investmentAmountCents: plan.investmentAmountCents ?? 0, investmentPercentageBps: plan.investmentPercentageBps ?? 0, allocations: plan.allocations.map((item) => ({ categoryId: String(item.categoryId), mode: item.mode as "amount" | "percent", amountCents: item.amountCents, percentageBps: item.percentageBps })) }));
  const contributionData = contributions.map((item) => ({ id: String(item._id), accountId: String(item.accountId), amountCents: item.amountCents, date: dateOnly(new Date(item.date)), status: item.status as "pending" | "settled", transactionId: item.transactionId ? String(item.transactionId) : undefined }));
  const withdrawalData = investmentOperations.filter((item) => item.kind === "withdrawal").map((item) => ({ accountId: String(item.accountId), amountCents: item.amountCents, date: dateOnly(new Date(item.date)) }));
  const investedCents = investmentAssets.reduce((total, asset) => total + (asset.marketValueCents ?? asset.investedCents), 0);
  return <DashboardView accounts={accountData} transactions={transactionData} recurringRules={recurringData} adjustments={adjustmentData} categories={categoryData} planningPlans={planningData} investmentContributions={contributionData} investmentWithdrawals={withdrawalData} investmentSummary={{ availableCents: investmentWallet?.availableCents ?? 0, investedCents }}/>;
}
function dateOnly(date: Date) { return `${date.getUTCFullYear()}-${String(date.getUTCMonth()+1).padStart(2,"0")}-${String(date.getUTCDate()).padStart(2,"0")}`; }
