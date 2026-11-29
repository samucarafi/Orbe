"use client";
import { useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
} from "lucide-react";
import { calculateAccountBalance } from "@/lib/finance";
import type { TransactionOption } from "@/features/transactions/components/transaction-form";
import { DashboardMovements } from "./components/dashboard-movements";

export type DashboardAccount = {
  id: string;
  name: string;
  initialBalanceCents: number;
  createdAt: string;
  isArchived: boolean;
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
  recurrenceRuleId?: string;
  recurrenceDateKey?: string;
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
export type DashboardAdjustment = {
  id: string;
  accountId: string;
  deltaCents: number;
  date: string;
  note?: string;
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

export function DashboardView({
  accounts,
  transactions,
  recurringRules,
  adjustments,
  categories,
}: {
  accounts: DashboardAccount[];
  transactions: DashboardTransaction[];
  recurringRules: DashboardRecurringRule[];
  adjustments: DashboardAdjustment[];
  categories: TransactionOption[];
}) {
  const [month, setMonth] = useState(() => new Date());
  const [hide, setHide] = useState(false);
  const [detail, setDetail] = useState<DetailType>(null);
  const [accountFilter, setAccountFilter] = useState("all");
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
  const materializedRecurringKeys = new Set(
    selectedTransactions
      .filter((transaction) => transaction.recurrenceRuleId && transaction.recurrenceDateKey)
      .map((transaction) => `${transaction.recurrenceRuleId}:${transaction.recurrenceDateKey}`),
  );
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
  );

  const settledBalanceAt = (cutoff: string) =>
    calculateAccountBalance(
      initialCents,
      allSettledTransactions.filter(
        (transaction) => transaction.date <= cutoff,
      ),
      selectedAdjustments
        .filter((adjustment) => adjustment.date <= cutoff)
        .reduce((sum, adjustment) => sum + adjustment.deltaCents, 0),
    );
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
              !rule.settledOccurrences.includes(date) &&
              !(rule.skippedOccurrences ?? []).includes(date) &&
              !materializedRecurringKeys.has(`${rule.id}:${date}`),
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
    return (
      settledToDate +
      pendingMovements +
      futureSettledMovements +
      recurringMovements +
      futureAdjustments
    );
  };
  const monthTransactions = selectedTransactions.filter(
    (transaction) => transaction.date >= start && transaction.date <= end,
  );
  const virtualRecurring: PlannedOccurrence[] = selectedRules.flatMap((rule) =>
    recurringDates(rule, end)
      .filter(
        (date) =>
          date >= start &&
          !isPast &&
          !rule.settledOccurrences.includes(date) &&
          !(rule.skippedOccurrences ?? []).includes(date) &&
          !materializedRecurringKeys.has(`${rule.id}:${date}`),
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

  const allMonth: PlannedOccurrence[] = [
    ...monthTransactions,
    ...virtualRecurring,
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
  const archivedNote = selectedAccounts.some((account) => account.isArchived)
    ? " · inclui contas arquivadas"
    : "";
  const balanceHelp = isCurrent
    ? `Saldo real das contas selecionadas${archivedNote}`
    : isPast
      ? `Saldo registrado antes deste mês${archivedNote}`
      : `Fechamento projetado do mês anterior${archivedNote}`;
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
  const monthTitle = month.toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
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
          <label className="text-xs text-[var(--muted)]">
            <span className="sr-only">Selecionar conta</span>
            <select
              value={accountFilter}
              onChange={(event) => setAccountFilter(event.target.value)}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
            >
              <option value="all">Todas as contas</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}{account.isArchived ? " · Arquivada" : ""}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
            <button
              type="button"
              aria-label="Mês anterior"
              onClick={() => setMonth(addMonth(month, -1))}
              className="rounded-lg p-2 hover:bg-[var(--soft)]"
            >
              <ChevronLeft size={17} />
            </button>
            <label className="relative flex min-w-[150px] items-center justify-center">
              <span className="sr-only">Selecionar mês e ano</span>
              <input
                type="month"
                aria-label="Selecionar mês e ano"
                value={selectedKey}
                onChange={(event) => {
                  const [year, monthNumber] = event.target.value.split("-").map(Number);
                  if (year && monthNumber) setMonth(new Date(year, monthNumber - 1, 1));
                }}
                className="w-full cursor-pointer rounded-lg border-0 bg-transparent px-2 py-2 text-center text-sm font-medium text-[var(--foreground)] outline-none hover:bg-[var(--soft)] focus-visible:ring-2 focus-visible:ring-[var(--green)]"
              />
            </label>
            <button
              type="button"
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
            {selectedAccounts.filter((account) => !account.isArchived).length}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Contas ativas · ver saldos
          </p>
        </Link>
      </section>
      <DashboardMovements
        transactions={monthTransactions}
        virtualRecurring={virtualRecurring}
        adjustments={monthAdjustments}
        recurringRules={selectedRules}
        accounts={accounts.map((account) => ({ id: account.id, name: account.name, isArchived: account.isArchived }))}
        filterAccounts={selectedAccounts.map((account) => ({ id: account.id, name: account.name, isArchived: account.isArchived }))}
        categories={categories}
      />
      {detail && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 p-3 sm:items-center"
          onClick={() => setDetail(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">
                {detail === "income"
                  ? "Receitas"
                  : detail === "expense"
                    ? "Despesas"
                    : detail === "receivable"
                      ? "A receber"
                      : "A pagar"}{" "}
                · {monthTitle}
              </h2>
              <button
                onClick={() => setDetail(null)}
                className="rounded-lg p-2 text-[var(--muted)]"
              >
                ×
              </button>
            </div>
            {details.length ? (
              details.map((transaction) => (
                <div
                  key={transaction.id}
                  className="flex justify-between gap-3 border-b border-[var(--border)] py-3"
                >
                  <div>
                    <p className="text-sm font-medium">
                      {transaction.description}
                    </p>
                    <p className="text-xs text-[var(--muted)]">
                      {dateLabel(transaction.date)} ·{" "}
                      {transaction.status === "settled"
                        ? "Efetivado"
                        : "Pendente"}
                    </p>
                  </div>
                  <span className="text-sm font-semibold">
                    {money(transaction.amountCents)}
                  </span>
                </div>
              ))
            ) : (
              <p className="py-8 text-center text-sm text-[var(--muted)]">
                Sem registros neste grupo.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
