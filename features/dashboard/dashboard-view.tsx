"use client";
import { useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Filter,
  FilterX,
} from "lucide-react";
import { calculateAccountBalance } from "@/lib/finance";
import type { TransactionOption } from "@/types/finance";
import { DashboardMovements } from "./components/dashboard-movements";
import { TransactionList } from "@/features/transactions/components/transaction-list";

export type DashboardAccount = {
  id: string;
  name: string;
  initialBalanceCents: number;
  createdAt: string;
  isArchived?: boolean;
};
export type DashboardTransaction = {
  id: string;
  description: string;
  type: "income" | "expense";
  amountCents: number;
  date: string;
  status: "settled" | "pending";
  accountId: string;
  categoryId: string;
  notes?: string;
  mode: "single" | "installment" | "recurring";
  groupId?: string;
  installmentNumber?: number;
  installmentCount?: number;
};
export type DashboardRecurringRule = {
  id: string;
  description: string;
  type: "income" | "expense";
  amountCents: number;
  startDate: string;
  interval: "weekly" | "fortnightly" | "monthly" | "yearly";
  accountId: string;
  categoryId: string;
  settledOccurrences: string[];
  skippedOccurrences?: string[];
  notes?: string;
};
export type DashboardPlanningPlan = { month: string; incomeCents: number; investmentMode: "amount" | "percent"; investmentAmountCents: number; investmentPercentageBps: number; allocations: { categoryId: string; mode: "amount" | "percent"; amountCents: number; percentageBps: number }[] };
export type DashboardInvestmentContribution = { id: string; accountId: string; amountCents: number; date: string; status: "pending" | "settled"; transactionId?: string };
export type DashboardInvestmentWithdrawal = { accountId: string; amountCents: number; date: string };
export type DashboardAdjustment = {
  id: string;
  accountId: string;
  deltaCents: number;
  date: string;
  note?: string;
  transferGroupId?: string;
};
type PlannedOccurrence = DashboardTransaction & { virtual?: true };
type DetailType = "income" | "expense" | "receivable" | "payable" | null;
const money = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dateLabel = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("pt-BR");
};
function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}
function addMonth(date: Date, amount: number) {
  return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}
function monthBounds(date: Date) {
  const year = date.getFullYear();
  const month = date.getMonth();
  const lastDay = new Date(year, month + 1, 0).getDate();
  return {
    start: `${year}-${String(month + 1).padStart(2, "0")}-01`,
    end: `${year}-${String(month + 1).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`,
  };
}
function dateString(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}
function recurringDates(rule: DashboardRecurringRule, through: string) {
  const dates: string[] = [];
  const start = new Date(`${rule.startDate}T12:00:00Z`);
  const end = new Date(`${through}T12:00:00Z`);
  const anchorDay = start.getUTCDate();
  let current = new Date(start);
  let guard = 0;
  while (current <= end && guard < 2000) {
    dates.push(dateString(current));
    guard++;
    if (rule.interval === "weekly")
      current.setUTCDate(current.getUTCDate() + 7);
    else if (rule.interval === "fortnightly")
      current.setUTCDate(current.getUTCDate() + 14);
    else if (rule.interval === "yearly") {
      const year = current.getUTCFullYear() + 1;
      const last = new Date(
        Date.UTC(year, current.getUTCMonth() + 1, 0),
      ).getUTCDate();
      current = new Date(
        Date.UTC(year, current.getUTCMonth(), Math.min(anchorDay, last), 12),
      );
    } else {
      const nextMonth = current.getUTCMonth() + 1;
      const year = current.getUTCFullYear() + Math.floor(nextMonth / 12);
      const month = nextMonth % 12;
      const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
      current = new Date(Date.UTC(year, month, Math.min(anchorDay, last), 12));
    }
  }
  return dates;
}
function netAmount(
  transaction: Pick<DashboardTransaction, "type" | "amountCents">,
) {
  return transaction.type === "income"
    ? transaction.amountCents
    : -transaction.amountCents;
}
function dateBefore(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return dateString(new Date(Date.UTC(y, m - 1, d - 1, 12)));
}

type DashboardViewProps = {
  accounts: DashboardAccount[];
  transactions: DashboardTransaction[];
  recurringRules: DashboardRecurringRule[];
  adjustments: DashboardAdjustment[];
  categories: TransactionOption[];
  planningPlans: DashboardPlanningPlan[];
  investmentContributions: DashboardInvestmentContribution[];
  investmentWithdrawals: DashboardInvestmentWithdrawal[];
  investmentSummary: { availableCents: number; investedCents: number };
};

export function DashboardView(props: DashboardViewProps) {
  const searchParams = useSearchParams();
  const searchQuery = searchParams.get("q") ?? "";
  const categoryQuery = searchParams.get("category") ?? "all";
  const monthParam = searchParams.get("month");
  const validMonth = Boolean(monthParam && /^\d{4}-\d{2}$/.test(monthParam));
  const [year, monthNumber] = validMonth ? monthParam!.split("-").map(Number) : [0, 0];
  const initialMonth = validMonth ? new Date(year, monthNumber - 1, 1) : new Date();
  return <DashboardViewContent key={`${searchQuery}-${categoryQuery}-${monthParam ?? ""}`} {...props} searchQuery={searchQuery} categoryQuery={categoryQuery} initialMonth={initialMonth} />;
}

function DashboardViewContent({
  accounts,
  transactions,
  recurringRules,
  adjustments,
  categories,
  planningPlans,
  investmentContributions,
  investmentWithdrawals,
  investmentSummary,
  searchQuery,
  categoryQuery,
  initialMonth,
}: DashboardViewProps & { searchQuery: string; categoryQuery: string; initialMonth: Date }) {
  const portalReady = useSyncExternalStore(() => () => {}, () => true, () => false);
  const [month, setMonth] = useState(initialMonth);
  const [hide, setHide] = useState(false);
  const [detail, setDetail] = useState<DetailType>(null);
  const [accountFilter, setAccountFilter] = useState("all");
  const [accountFilterOpen, setAccountFilterOpen] = useState(false);
  const now = new Date();
  const nowDate = dateString(
    new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 12)),
  );
  const currentKey = monthKey(now);
  const currentMonthStart = monthBounds(now).start;
  const selectedKey = monthKey(month);
  const { start, end } = monthBounds(month);
  const isCurrent = selectedKey === currentKey;
  const isPast = selectedKey < currentKey;
  const selectedAccounts =
    accountFilter === "all"
      ? accounts
      : accounts.filter((account) => account.id === accountFilter);
  const selectedAccountIds = new Set(
    selectedAccounts.map((account) => account.id),
  );
  const selectedTransactions = transactions.filter((transaction) =>
    selectedAccountIds.has(transaction.accountId),
  );
  const selectedRules = recurringRules.filter((rule) =>
    selectedAccountIds.has(rule.accountId),
  );
  const selectedAdjustments = adjustments.filter((adjustment) =>
    selectedAccountIds.has(adjustment.accountId),
  );
  const selectedContributions = investmentContributions.filter((item) => selectedAccountIds.has(item.accountId));
  const selectedWithdrawals = investmentWithdrawals.filter((item) => selectedAccountIds.has(item.accountId));
  const initialBalanceAt = (cutoff: string) =>
    selectedAccounts
      .filter((account) => account.createdAt <= cutoff)
      .reduce((sum, account) => sum + account.initialBalanceCents, 0);
  const initialCents = initialBalanceAt(nowDate);
  const allSettledTransactions = selectedTransactions.filter(
    (transaction) => transaction.status === "settled",
  );
  const settledTransactions = allSettledTransactions.filter(
    (transaction) => transaction.date <= nowDate,
  );
  const currentBalance = calculateAccountBalance(
    initialCents,
    settledTransactions,
    selectedAdjustments
      .filter((adjustment) => adjustment.date <= nowDate)
      .reduce((sum, adjustment) => sum + adjustment.deltaCents, 0),
  ) - selectedContributions.filter((item) => item.status === "settled" && !item.transactionId && item.date <= nowDate).reduce((sum, item) => sum + item.amountCents, 0)
    + selectedWithdrawals.filter((item) => item.date <= nowDate).reduce((sum, item) => sum + item.amountCents, 0);

  const settledBalanceAt = (cutoff: string) =>
    calculateAccountBalance(
      initialCents,
      allSettledTransactions.filter(
        (transaction) => transaction.date <= cutoff,
      ),
      selectedAdjustments
        .filter((adjustment) => adjustment.date <= cutoff)
        .reduce((sum, adjustment) => sum + adjustment.deltaCents, 0),
    ) - selectedContributions.filter((item) => item.status === "settled" && !item.transactionId && item.date <= cutoff).reduce((sum, item) => sum + item.amountCents, 0)
      + selectedWithdrawals.filter((item) => item.date <= cutoff).reduce((sum, item) => sum + item.amountCents, 0);
  const projectedBalanceAt = (cutoff: string) => {
    const settledToDate = settledBalanceAt(nowDate);
    const pendingMovements = selectedTransactions
      .filter(
        (transaction) =>
          transaction.status === "pending" && transaction.date <= cutoff,
      )
      .reduce((sum, transaction) => sum + netAmount(transaction), 0);
    const futureSettledMovements = allSettledTransactions
      .filter(
        (transaction) =>
          transaction.date > nowDate && transaction.date <= cutoff,
      )
      .reduce((sum, transaction) => sum + netAmount(transaction), 0);
    const recurringMovements = selectedRules.reduce(
      (sum, rule) =>
        sum +
        recurringDates(rule, cutoff)
          .filter(
            (date) =>
              date >= currentMonthStart &&
              !rule.settledOccurrences.includes(date) && !(rule.skippedOccurrences ?? []).includes(date),
          )
          .reduce(
            (net) =>
              net +
              (rule.type === "income" ? rule.amountCents : -rule.amountCents),
            0,
          ),
      0,
    );
    const futureAdjustments = selectedAdjustments
      .filter((adjustment) => adjustment.date > nowDate && adjustment.date <= cutoff)
      .reduce((sum, adjustment) => sum + adjustment.deltaCents, 0);
    const pendingInvestmentOutflows = selectedContributions.filter((item) => item.status === "pending" && item.date <= cutoff).reduce((sum, item) => sum + item.amountCents, 0);
    return (
      settledToDate +
      pendingMovements +
      futureSettledMovements +
      recurringMovements +
      futureAdjustments -
      pendingInvestmentOutflows
    );
  };
  const monthTransactions = selectedTransactions.filter(
    (transaction) => transaction.date >= start && transaction.date <= end,
  );
  const virtualRecurring: PlannedOccurrence[] = selectedRules.flatMap((rule) =>
    recurringDates(rule, end)
      .filter(
        (date) =>
          date >= start && !isPast && !rule.settledOccurrences.includes(date) && !(rule.skippedOccurrences ?? []).includes(date),
      )
      .map((date) => ({
        id: `virtual-${rule.id}-${date}`,
        description: rule.description,
        type: rule.type,
        amountCents: rule.amountCents,
        date,
        status: "pending" as const,
        accountId: rule.accountId,
        categoryId: rule.categoryId, // Correção
        mode: "recurring" as const,
        groupId: rule.id,
        virtual: true as const,
      })),
  );

  const virtualInvestmentContributions: PlannedOccurrence[] = selectedContributions
    .filter((item) => item.status === "pending" && item.date >= start && item.date <= end)
    .map((item) => ({
      id: `investment-pending-${item.id}`,
      description: "Aporte para investimentos",
      type: "expense" as const,
      amountCents: item.amountCents,
      date: item.date,
      status: "pending" as const,
      accountId: item.accountId,
      categoryId: "investment-contribution",
      mode: "single" as const,
      virtual: true as const,
    }));
  const allMonth: PlannedOccurrence[] = [
    ...monthTransactions,
    ...virtualRecurring,
    ...virtualInvestmentContributions,
  ];
  const pendingMonth = allMonth.filter(
    (transaction) => transaction.status === "pending",
  );
  const incomePending = pendingMonth
    .filter((transaction) => transaction.type === "income")
    .reduce((sum, transaction) => sum + transaction.amountCents, 0);
  const expensePending = pendingMonth
    .filter((transaction) => transaction.type === "expense")
    .reduce((sum, transaction) => sum + transaction.amountCents, 0);
  const selectedIncome = allMonth
    .filter((transaction) => transaction.type === "income")
    .reduce((sum, transaction) => sum + transaction.amountCents, 0);
  const selectedExpense = allMonth
    .filter((transaction) => transaction.type === "expense")
    .reduce((sum, transaction) => sum + transaction.amountCents, 0);
  const monthStartBalance = isPast
    ? settledBalanceAt(dateBefore(start))
    : isCurrent
      ? currentBalance
      : projectedBalanceAt(dateBefore(start));
  const monthEndBalance = isPast
    ? settledBalanceAt(end)
    : projectedBalanceAt(end);
  const balanceLabel = isCurrent
    ? "Saldo atual"
    : isPast
      ? "Saldo inicial do mês"
      : "Saldo inicial projetado";
  const balanceHelp = isCurrent
    ? "Saldo real das contas selecionadas"
    : isPast
      ? "Saldo registrado antes deste mês"
      : "Fechamento projetado do mês anterior";
  const details =
    detail === "income"
      ? allMonth.filter((transaction) => transaction.type === "income")
      : detail === "expense"
        ? allMonth.filter((transaction) => transaction.type === "expense")
        : detail === "receivable"
          ? pendingMonth.filter((transaction) => transaction.type === "income")
          : detail === "payable"
            ? pendingMonth.filter(
                (transaction) => transaction.type === "expense",
              )
            : [];
  const monthAdjustments = selectedAdjustments.filter(
    (adjustment) => adjustment.date >= start && adjustment.date <= end,
  );
  const activePlan = planningPlans.find((plan) => plan.month === selectedKey);
  const categorySpending = new Map<string, number>();
  transactions.filter((item) => item.date >= start && item.date <= end && item.type === "expense" && item.status === "settled").forEach((item) => categorySpending.set(item.categoryId, (categorySpending.get(item.categoryId) ?? 0) + item.amountCents));
  const investmentTargetCents = activePlan ? (activePlan.investmentMode === "amount" ? activePlan.investmentAmountCents : Math.round(activePlan.incomeCents * activePlan.investmentPercentageBps / 10000)) : 0;
  const monthlyContributionCents = investmentContributions.filter((item) => item.status === "settled" && item.date >= start && item.date <= end).reduce((sum, item) => sum + item.amountCents, 0);
  const planningRows = (activePlan?.allocations ?? []).map((allocation) => ({
    categoryId: allocation.categoryId,
    name: categories.find((category) => category.id === allocation.categoryId)?.name ?? "Categoria",
    limitCents: allocation.mode === "amount" ? allocation.amountCents : Math.round((activePlan?.incomeCents ?? 0) * allocation.percentageBps / 10000),
    spentCents: categorySpending.get(allocation.categoryId) ?? 0,
  })).filter((row) => row.limitCents > 0).sort((a, b) => (b.spentCents / b.limitCents) - (a.spentCents / a.limitCents));
  const monthTitle = month.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-[var(--muted)]">Planejamento financeiro</p>
          <h1 className="text-2xl font-semibold">Visão geral</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Seu saldo, compromissos e projeção em um só lugar.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex shrink-0 items-center">
            <button
              type="button"
              onClick={() => setAccountFilterOpen((open) => !open)}
              aria-label={accountFilter !== "all" ? "Filtro de conta aplicado; abrir filtro" : "Filtrar por conta"}
              aria-expanded={accountFilterOpen}
              aria-haspopup="listbox"
              className={`relative flex h-10 w-10 items-center justify-center rounded-xl border transition ${accountFilter !== "all" ? "border-[var(--green)] bg-[var(--green-soft)] text-[var(--green)]" : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:bg-[var(--soft)]"}`}
            >
              {accountFilter !== "all" ? <FilterX size={17} /> : <Filter size={17} />}
              {accountFilter !== "all" && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-[var(--bg)] bg-[var(--green)]" />}
            </button>
            {accountFilterOpen && (
              <>
                <button
                  type="button"
                  aria-label="Fechar filtro de contas"
                  className="fixed inset-0 z-30 cursor-default"
                  onClick={() => setAccountFilterOpen(false)}
                />
                <div
                  role="listbox"
                  aria-label="Selecionar conta"
                  className="absolute right-0 top-full z-40 mt-2 max-h-64 w-[min(16rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1.5 text-sm shadow-xl"
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={accountFilter === "all"}
                    onClick={() => { setAccountFilter("all"); setAccountFilterOpen(false); }}
                    className={`flex min-h-11 w-full items-center rounded-lg px-3 text-left hover:bg-[var(--soft)] ${accountFilter === "all" ? "bg-[var(--green-soft)] font-semibold text-[var(--green)]" : ""}`}
                  >
                    Todas as contas
                  </button>
                  {accounts.map((account) => (
                    <button
                      key={account.id}
                      type="button"
                      role="option"
                      aria-selected={accountFilter === account.id}
                      onClick={() => { setAccountFilter(account.id); setAccountFilterOpen(false); }}
                      className={`flex min-h-11 w-full items-center rounded-lg px-3 text-left hover:bg-[var(--soft)] ${accountFilter === account.id ? "bg-[var(--green-soft)] font-semibold text-[var(--green)]" : ""}`}
                    >
                      <span className="truncate">{account.name}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
            <button
              aria-label="Mês anterior"
              onClick={() => setMonth(addMonth(month, -1))}
              className="rounded-lg p-2 hover:bg-[var(--soft)]"
            >
              <ChevronLeft size={17} />
            </button>
            <label className="relative min-w-[145px] text-center">
              <span className="sr-only">Selecionar mês e ano</span>
              <input type="month" value={selectedKey} onChange={(event) => { if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(event.target.value)) return; const [year, monthIndex] = event.target.value.split("-").map(Number); setMonth(new Date(year, monthIndex - 1, 1)); }} className="w-full cursor-pointer bg-transparent text-center text-sm font-medium capitalize outline-none"/>
            </label>
            <button
              aria-label="Próximo mês"
              onClick={() => setMonth(addMonth(month, 1))}
              className="rounded-lg p-2 hover:bg-[var(--soft)]"
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
      </header>
      <section className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow)]">
          <div className="flex items-center justify-between">
            <span className="text-sm text-[var(--muted)]">{balanceLabel}</span>
            <button
              onClick={() => setHide(!hide)}
              aria-label="Ocultar valores"
              className="text-[var(--muted)]"
            >
              {hide ? <Eye size={17} /> : <EyeOff size={17} />}
            </button>
          </div>
          <p className="mt-2 text-3xl font-semibold tracking-tight">
            {hide
              ? "••••••"
              : money(isCurrent ? currentBalance : monthStartBalance)}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">{balanceHelp}</p>
        </div>
        <div className="rounded-2xl border border-[var(--green)]/20 bg-[var(--green-soft)] p-5">
          <p className="text-sm text-[var(--muted)]">
            {isPast
              ? "Saldo ao final do mês"
              : "Saldo previsto ao final do mês"}
          </p>
          <p className="mt-2 text-3xl font-semibold tracking-tight">
            {hide ? "••••••" : money(monthEndBalance)}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            {isCurrent
              ? "Saldo atual + movimentos até o fechamento"
              : isPast
                ? "Fechamento histórico por movimentações efetivadas"
                : "Saldo inicial projetado + movimentações do mês"}
          </p>
        </div>
      </section>
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <button
          onClick={() => setDetail("income")}
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left hover:border-[var(--green)]"
        >
          <p className="text-xs text-[var(--muted)]">Receitas do mês</p>
          <p className="mt-2 text-xl font-semibold text-emerald-600">
            {hide ? "••••••" : money(selectedIncome)}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Realizadas e previstas
          </p>
        </button>
        <button
          onClick={() => setDetail("expense")}
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left hover:border-rose-400"
        >
          <p className="text-xs text-[var(--muted)]">Despesas do mês</p>
          <p className="mt-2 text-xl font-semibold text-rose-500">
            {hide ? "••••••" : money(selectedExpense)}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Realizadas e previstas
          </p>
        </button>
        <button
          onClick={() => setDetail("receivable")}
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left hover:border-emerald-400"
        >
          <p className="text-xs text-[var(--muted)]">A receber</p>
          <p className="mt-2 text-xl font-semibold text-emerald-600">
            {hide ? "••••••" : money(incomePending)}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">Receitas pendentes</p>
        </button>
        <button
          onClick={() => setDetail("payable")}
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left hover:border-rose-400"
        >
          <p className="text-xs text-[var(--muted)]">A pagar</p>
          <p className="mt-2 text-xl font-semibold text-rose-500">
            {hide ? "••••••" : money(expensePending)}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">Despesas pendentes</p>
        </button>
        <Link
          href="/accounts"
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 hover:border-[var(--green)]"
        >
          <p className="text-xs text-[var(--muted)]">Contas</p>
          <p className="mt-2 text-xl font-semibold">
            {selectedAccounts.length}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Ver saldos e contas
          </p>
        </Link>
      </section>
      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(280px,.8fr)]">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold">Planejamento do mês</h2><p className="mt-1 text-xs text-[var(--muted)]">Acompanhamento das despesas efetivadas por categoria.</p></div><Link href="/planning" className="text-xs font-semibold text-[var(--green)]">Gerenciar planejamento →</Link></div>
          {activePlan && (planningRows.length > 0 || investmentTargetCents > 0) ? <div className="mt-4 space-y-4">{planningRows.slice(0, 6).map((row) => { const percent = Math.round(row.spentCents / row.limitCents * 100); const tone = percent >= 100 ? "bg-rose-500" : percent >= 85 ? "bg-amber-500" : percent >= 70 ? "bg-yellow-500" : "bg-[var(--green)]"; return <div key={row.categoryId}><div className="mb-1.5 flex items-center justify-between gap-3 text-xs"><span className="font-medium">{row.name}</span><span className="text-[var(--muted)]">{money(row.spentCents)} / {money(row.limitCents)}</span></div><div className="h-2 overflow-hidden rounded-full bg-[var(--soft)]"><div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.min(100, percent)}%` }}/></div><p className={`mt-1 text-[10px] ${percent >= 100 ? "text-rose-500" : percent >= 85 ? "text-amber-600" : percent >= 70 ? "text-yellow-600" : "text-[var(--muted)]"}`}>{percent >= 100 ? `Limite ultrapassado em ${money(row.spentCents - row.limitCents)}` : percent >= 85 ? `${percent}% utilizado · próximo do limite` : percent >= 70 ? `${percent}% utilizado · atenção ao ritmo de gastos` : `${percent}% utilizado · restam ${money(row.limitCents - row.spentCents)}`}</p></div>; })}{investmentTargetCents > 0 ? <div className="border-t border-[var(--border)] pt-3"><div className="mb-1.5 flex items-center justify-between gap-3 text-xs"><span className="font-medium">Reserva para investimentos</span><span className="text-[var(--muted)]">{money(monthlyContributionCents)} / {money(investmentTargetCents)}</span></div><div className="h-2 overflow-hidden rounded-full bg-[var(--soft)]"><div className="h-full rounded-full bg-sky-500" style={{ width: `${Math.min(100, monthlyContributionCents / investmentTargetCents * 100)}%` }}/></div><p className="mt-1 text-[10px] text-[var(--muted)]">{monthlyContributionCents >= investmentTargetCents ? "Reserva mensal atingida" : `Faltam ${money(investmentTargetCents - monthlyContributionCents)} em aportes efetivados`}</p></div> : null}</div> : <div className="py-8 text-center"><p className="text-sm text-[var(--muted)]">Ainda não há planejamento para {monthTitle}.</p><Link href="/planning" className="mt-2 inline-flex text-xs font-semibold text-[var(--green)]">Distribuir minha renda →</Link></div>}
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><div className="flex items-center justify-between gap-2"><h2 className="font-semibold">Investimentos</h2><Link href="/investments" className="text-xs font-semibold text-[var(--green)]">Acessar →</Link></div><p className="mt-1 text-xs text-[var(--muted)]">Dinheiro reservado e patrimônio alocado.</p><div className="mt-5 space-y-4"><div><p className="text-xs text-[var(--muted)]">Aportes efetivados no mês</p><p className="mt-1 text-lg font-semibold">{money(monthlyContributionCents)}</p></div><div><p className="text-xs text-[var(--muted)]">Disponível para alocar</p><p className="mt-1 text-2xl font-semibold">{money(investmentSummary.availableCents)}</p></div><div className="border-t border-[var(--border)] pt-3"><p className="text-xs text-[var(--muted)]">Patrimônio investido</p><p className="mt-1 text-xl font-semibold">{money(investmentSummary.investedCents)}</p></div></div></div>
      </section>
      <DashboardMovements
        key={`${searchQuery}-${categoryQuery}`}
        initialSearch={searchQuery}
        initialCategoryFilter={categoryQuery}
        transactions={monthTransactions}
        virtualRecurring={virtualRecurring}
        adjustments={monthAdjustments}
        recurringRules={selectedRules}
        accounts={selectedAccounts.map((account) => ({ id: account.id, name: account.name }))}
        categories={categories}
      />
      {detail && portalReady && createPortal((
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center overflow-hidden bg-black/50 px-3 py-[max(1rem,env(safe-area-inset-top))]"
          onClick={() => setDetail(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="dashboard-detail-title"
            className="flex max-h-[calc(100dvh-2rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="flex shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3 sm:px-5">
              <div>
                <h2 id="dashboard-detail-title" className="font-semibold">
                  {detail === "income" ? "Receitas" : detail === "expense" ? "Despesas" : detail === "receivable" ? "A receber" : "A pagar"} · {monthTitle}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--muted)]">{details.length} lançamento(s)</p>
              </div>
              <button type="button" onClick={() => setDetail(null)} aria-label="Fechar" className="rounded-lg px-3 py-2 text-lg text-[var(--muted)] hover:bg-[var(--soft)]">×</button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-5">
              {details.length ? <>
                {details.filter((item) => !item.virtual).length > 0 && <TransactionList
                  items={details.filter((item) => !item.virtual).map((item) => ({
                    id: item.id,
                    description: item.description,
                    type: item.type,
                    amountCents: item.amountCents,
                    accountId: item.accountId,
                    categoryId: item.categoryId,
                    date: item.date,
                    status: item.status,
                    mode: item.mode,
                    notes: item.notes,
                    accountName: accounts.find((account) => account.id === item.accountId)?.name ?? "Conta",
                    categoryName: categories.find((category) => category.id === item.categoryId)?.name ?? "Categoria",
                  }))}
                  accounts={accounts.map((account) => ({ id: account.id, name: account.name }))}
                  categories={categories}
                  fixedType={detail === "income" || detail === "receivable" ? "income" : "expense"}
                />}
                {details.filter((item) => item.virtual).map((item) => <article key={item.id} className="flex items-center justify-between gap-3 border-b border-[var(--border)] py-3">
                  <div className="min-w-0"><p className="break-words text-sm font-medium">{item.description}</p><p className="text-xs text-[var(--muted)]">{dateLabel(item.date)} · Recorrência prevista</p></div><span className="shrink-0 text-sm font-semibold">{money(item.amountCents)}</span>
                </article>)}
              </> : <p className="py-10 text-center text-sm text-[var(--muted)]">Sem registros neste grupo.</p>}
            </div>
          </section>
        </div>
      ), document.body)}
    </div>
  );
}
