"use client";
import { useMemo, useState, useTransition } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  Filter,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import {
  TransactionForm,
  type TransactionFormData,
  type TransactionOption,
  type AccountOption,
} from "@/features/transactions/components/transaction-form";
import {
  settleTransactionAction,
  settleRecurringOccurrenceAction,
  deactivateRecurringRuleAction,
  updateRecurringRuleAction,
  deleteTransactionAction,
  deleteRecurringOccurrenceAction,
} from "@/features/transactions/actions";
import {
  updateBalanceAdjustmentAction,
  deleteBalanceAdjustmentAction,
} from "@/features/accounts/actions";
import type {
  DashboardTransaction,
  DashboardRecurringRule,
  DashboardAdjustment,
} from "../dashboard-view";

type VirtualTransaction = DashboardTransaction & { virtual?: true };
type Row =
  | { kind: "transaction"; item: DashboardTransaction }
  | { kind: "recurring"; item: VirtualTransaction }
  | { kind: "adjustment"; item: DashboardAdjustment };
const money = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dateLabel = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("pt-BR");
};
const dateToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const decimalText = (cents: number) =>
  (cents / 100).toFixed(2).replace(".", ",");
const field =
  "w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-xs";
function accountLabel(accounts: AccountOption[], accountId: string) {
  const account = accounts.find((item) => item.id === accountId);
  if (!account) return "Conta arquivada";
  return `${account.name}${account.isArchived ? " · Arquivada" : ""}`;
}

export function DashboardMovements({
  transactions,
  virtualRecurring,
  adjustments,
  recurringRules,
  accounts,
  filterAccounts = accounts,
  categories,
}: {
  transactions: DashboardTransaction[];
  virtualRecurring: VirtualTransaction[];
  adjustments: DashboardAdjustment[];
  recurringRules: DashboardRecurringRule[];
  accounts: AccountOption[];
  filterAccounts?: AccountOption[];
  categories: TransactionOption[];
}) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [modeFilter, setModeFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [accountFilter, setAccountFilter] = useState("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<string | null>(
    null,
  );
  const [editingRecurring, setEditingRecurring] = useState<string | null>(null);
  const [editingAdjustment, setEditingAdjustment] = useState<string | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<DashboardTransaction | null>(
    null,
  );
  const [deleteScope, setDeleteScope] = useState<"single" | "future" | "all">(
    "single",
  );
  const [recurringDeleteTarget, setRecurringDeleteTarget] =
    useState<VirtualTransaction | null>(null);
  const [recurringDeleteScope, setRecurringDeleteScope] = useState<
    "single" | "future" | "all"
  >("single");
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState("");
  const effectiveAccountFilter =
    accountFilter === "all" || filterAccounts.some((account) => account.id === accountFilter)
      ? accountFilter
      : "all";
  const hasActiveFilters =
    Boolean(search.trim()) ||
    typeFilter !== "all" ||
    statusFilter !== "all" ||
    modeFilter !== "all" ||
    categoryFilter !== "all" ||
    effectiveAccountFilter !== "all";

  function clearFilters() {
    setSearch("");
    setTypeFilter("all");
    setStatusFilter("all");
    setModeFilter("all");
    setCategoryFilter("all");
    setAccountFilter("all");
  }

  const rows = useMemo<Row[]>(() => {
    const all: Row[] = [
      ...transactions.map((item): Row => ({ kind: "transaction", item })),
      ...virtualRecurring.map((item): Row => ({ kind: "recurring", item })),
      ...adjustments.map((item): Row => ({ kind: "adjustment", item })),
    ];
    const needle = search.trim().toLocaleLowerCase("pt-BR");
    return all
      .filter((row) => {
        const kind = row.kind;
        let rowType: string;
        let rowStatus: string;
        let rowMode: string;
        let rowCategory: string;
        let searchable: string;
        if (kind === "adjustment") {
          rowType = "adjustment";
          rowStatus = "settled";
          rowMode = "adjustment";
          rowCategory = "none";
          searchable = row.item.note ?? "ajuste de saldo";
        } else {
          rowType = row.item.type;
          rowStatus = row.item.status;
          rowMode = row.item.mode;
          rowCategory = row.item.categoryId;
          searchable = row.item.description;
        }
        return (
          (typeFilter === "all" || rowType === typeFilter) &&
          (statusFilter === "all" || rowStatus === statusFilter) &&
          (modeFilter === "all" || rowMode === modeFilter) &&
          (categoryFilter === "all" || rowCategory === categoryFilter) &&
          (effectiveAccountFilter === "all" || row.item.accountId === effectiveAccountFilter) &&
          (!needle || searchable.toLocaleLowerCase("pt-BR").includes(needle))
        );
      })
      .sort((a, b) => a.item.date.localeCompare(b.item.date));
  }, [
    transactions,
    virtualRecurring,
    adjustments,
    search,
    typeFilter,
    statusFilter,
    modeFilter,
    categoryFilter,
    effectiveAccountFilter,
  ]);

  function perform(
    action: (data: FormData) => Promise<void>,
    data: FormData,
    message: string,
  ) {
    setFeedback("");
    startTransition(async () => {
      try {
        await action(data);
        setFeedback(message);
      } catch (error) {
        setFeedback(
          error instanceof Error
            ? error.message
            : "Não foi possível concluir a ação.",
        );
      }
    });
  }
  function confirmDeleteTransaction() {
    if (!deleteTarget) return;
    const data = new FormData();
    data.set("transactionId", deleteTarget.id);
    startTransition(async () => {
      try {
        data.set("scope", deleteScope);
        await deleteTransactionAction(data);
        setFeedback("Movimentação excluída e saldos recalculados.");
        setDeleteTarget(null);
      } catch (error) {
        setFeedback(
          error instanceof Error
            ? error.message
            : "Não foi possível excluir a movimentação.",
        );
      }
    });
  }
  function settleTransaction(item: DashboardTransaction) {
    const data = new FormData();
    data.set("transactionId", item.id);
    perform(
      settleTransactionAction,
      data,
      item.type === "income" ? "Receita recebida." : "Despesa efetivada.",
    );
  }
  function settleRecurring(item: VirtualTransaction) {
    const data = new FormData();
    data.set("ruleId", item.groupId ?? "");
    data.set("occurrenceDate", item.date);
    perform(
      settleRecurringOccurrenceAction,
      data,
      item.type === "income" ? "Receita recebida." : "Despesa efetivada.",
    );
  }
  function endRecurring(ruleId: string) {
    if (
      !window.confirm(
        "Encerrar esta recorrência? As próximas ocorrências deixarão de ser projetadas.",
      )
    )
      return;
    const data = new FormData();
    data.set("ruleId", ruleId);
    perform(deactivateRecurringRuleAction, data, "Recorrência encerrada.");
  }
  function confirmDeleteRecurring() {
    if (!recurringDeleteTarget?.groupId) return;
    const data = new FormData();
    data.set("ruleId", recurringDeleteTarget.groupId);
    data.set("occurrenceDate", recurringDeleteTarget.date);
    startTransition(async () => {
      try {
        await deleteRecurringOccurrenceAction(data, recurringDeleteScope);
        setFeedback("Ocorrência removida conforme a opção escolhida.");
        setRecurringDeleteTarget(null);
      } catch (error) {
        setFeedback(
          error instanceof Error
            ? error.message
            : "Não foi possível excluir a ocorrência.",
        );
      }
    });
  }
  function deleteAdjustment(id: string) {
    if (
      !window.confirm(
        "Excluir este ajuste? O saldo será recalculado com base no histórico.",
      )
    )
      return;
    const data = new FormData();
    data.set("adjustmentId", id);
    perform(
      deleteBalanceAdjustmentAction,
      data,
      "Ajuste excluído e saldo recalculado.",
    );
  }

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow)] sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Movimentações do mês</h2>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Lançamentos, ajustes e recorrências do período.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <CalendarDays size={18} className="text-[var(--muted)]" />
          <button
            type="button"
            aria-label={hasActiveFilters ? "Filtros aplicados" : "Abrir filtros"}
            aria-expanded={filtersOpen}
            aria-controls="dashboard-movement-filters"
            title={hasActiveFilters ? "Filtros aplicados" : "Filtrar movimentações"}
            onClick={() => setFiltersOpen((open) => !open)}
            className={`relative inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${hasActiveFilters ? "border-[var(--green)] bg-[var(--green-soft)] text-[var(--green)]" : "border-[var(--border)] text-[var(--muted)] hover:bg-[var(--soft)]"}`}
          >
            <Filter size={17} />
            {hasActiveFilters && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[var(--green)] ring-2 ring-[var(--surface)]" />
            )}
          </button>
        </div>
      </div>
      {filtersOpen && (
        <div
          id="dashboard-movement-filters"
          className="mb-4 rounded-xl border border-[var(--border)] bg-[var(--soft)]/50 p-3 sm:p-4"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold">Filtrar movimentações</h3>
              <p className="mt-0.5 text-[11px] text-[var(--muted)]">
                Combine os critérios para refinar a lista.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {hasActiveFilters && (
                <span className="rounded-full bg-[var(--green-soft)] px-2 py-1 text-[10px] font-medium text-[var(--green)]">
                  Filtros ativos
                </span>
              )}
              <button
                type="button"
                onClick={clearFilters}
                disabled={!hasActiveFilters}
                className="rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-[var(--muted)] transition-colors hover:bg-[var(--soft)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Limpar filtros
              </button>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                aria-label="Fechar filtros"
                className="rounded-lg p-1.5 text-[var(--muted)] transition-colors hover:bg-[var(--soft)]"
              >
                <X size={15} />
              </button>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="grid gap-1.5 text-[11px] font-medium text-[var(--muted)] sm:col-span-2 lg:col-span-3">
              Buscar por descrição ou observação
              <input
                aria-label="Pesquisar"
                placeholder="Digite para pesquisar..."
                value={search}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setSearch(e.target.value)
                }
                className={field}
              />
            </label>
            <label className="grid gap-1.5 text-[11px] font-medium text-[var(--muted)]">
              Tipo de movimentação
              <select
                aria-label="Tipo"
                value={typeFilter}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                  setTypeFilter(e.target.value)
                }
                className={field}
              >
                <option value="all">Todos os tipos</option>
                <option value="income">Receitas</option>
                <option value="expense">Despesas</option>
                <option value="adjustment">Ajustes de saldo</option>
              </select>
            </label>
            <label className="grid gap-1.5 text-[11px] font-medium text-[var(--muted)]">
              Status
              <select
                aria-label="Status"
                value={statusFilter}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                  setStatusFilter(e.target.value)
                }
                className={field}
              >
                <option value="all">Todos os status</option>
                <option value="pending">Pendentes</option>
                <option value="settled">Efetivados / Ajustes</option>
              </select>
            </label>
            <label className="grid gap-1.5 text-[11px] font-medium text-[var(--muted)]">
              Frequência
              <select
                aria-label="Modo"
                value={modeFilter}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                  setModeFilter(e.target.value)
                }
                className={field}
              >
                <option value="all">Todos os lançamentos</option>
                <option value="single">Único</option>
                <option value="installment">Parcelados</option>
                <option value="recurring">Recorrentes</option>
                <option value="adjustment">Ajustes</option>
              </select>
            </label>
            <label className="grid gap-1.5 text-[11px] font-medium text-[var(--muted)]">
              Categoria
              <select
                aria-label="Categoria"
                value={categoryFilter}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                  setCategoryFilter(e.target.value)
                }
                className={field}
              >
                <option value="all">Todas as categorias</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1.5 text-[11px] font-medium text-[var(--muted)]">
              Conta
              <select
                aria-label="Conta"
                value={effectiveAccountFilter}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                  setAccountFilter(e.target.value)
                }
                className={field}
              >
                <option value="all">Todas as contas</option>
                {filterAccounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}{account.isArchived ? " · Arquivada" : ""}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      )}
      {feedback && (
        <p
          role="status"
          className="mb-3 rounded-lg bg-[var(--green-soft)] px-3 py-2 text-xs text-[var(--green)]"
        >
          {feedback}
        </p>
      )}
      {!rows.length ? (
        <div className="rounded-xl border border-dashed border-[var(--border)] p-8 text-center text-sm text-[var(--muted)]">
          Nenhuma movimentação encontrada com esses filtros.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[var(--border)]">
          <div className="divide-y divide-[var(--border)]">
            {rows.map((row) => {
              if (row.kind === "transaction") {
                const item = row.item;
                if (editingTransaction === item.id) return null;
                const account = accountLabel(accounts, item.accountId);
                const category =
                  categories.find((c) => c.id === item.categoryId)?.name ??
                  "Categoria removida";
                return (
                  <article
                    key={item.id}
                    className="flex min-w-0 items-center gap-3 p-3 sm:p-4"
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.type === "income" ? "bg-emerald-500/10 text-emerald-600" : "bg-rose-500/10 text-rose-500"}`}
                    >
                      {item.type === "income" ? (
                        <ArrowDownLeft size={16} />
                      ) : (
                        <ArrowUpRight size={16} />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {item.description}
                      </p>
                      <p className="mt-1 break-words text-xs text-[var(--muted)]">
                        {dateLabel(item.date)} · {category} · {account}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] ${item.status === "settled" ? "bg-emerald-500/10 text-emerald-600" : "bg-amber-500/10 text-amber-600"}`}
                        >
                          {item.status === "settled"
                            ? item.type === "income"
                              ? "Recebido"
                              : "Efetivado"
                            : "Pendente"}
                        </span>
                        {item.mode === "installment" && item.installmentNumber ? (
                          <span className="inline-flex rounded-full border border-[var(--border)] bg-[var(--soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--muted)]">
                            {item.installmentNumber}/{item.installmentCount ?? "–"}
                          </span>
                        ) : item.mode === "recurring" ? (
                          <span className="inline-flex rounded-full border border-[var(--border)] bg-[var(--soft)] px-2 py-0.5 text-[10px] text-[var(--muted)]">
                            Recorrente
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p
                        className={`text-sm font-semibold ${item.type === "income" ? "text-emerald-600" : "text-rose-500"}`}
                      >
                        {item.type === "income" ? "+" : "−"}
                        {money(item.amountCents)}
                      </p>
                      <div className="mt-1 flex flex-wrap justify-end gap-1">
                        {item.status === "pending" &&
                          item.date <= dateToday() && (
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => settleTransaction(item)}
                              className="rounded-lg bg-[var(--green)] px-2 py-1 text-[10px] font-semibold text-white disabled:opacity-50"
                            >
                              {item.type === "income" ? "Receber" : "Pagar"}
                            </button>
                          )}
                        <button
                          type="button"
                          title="Editar"
                          disabled={isPending}
                          onClick={() => {
                            setEditingRecurring(null);
                            setEditingAdjustment(null);
                            setEditingTransaction(item.id);
                          }}
                          className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--soft)]"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          title="Excluir"
                          disabled={isPending}
                          onClick={() => {
                            setDeleteTarget(item);
                            setDeleteScope("single");
                          }}
                          className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--soft)]"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              }
              if (row.kind === "recurring") {
                const item = row.item;
                const rule = recurringRules.find((r) => r.id === item.groupId);
                if (editingRecurring === item.groupId && rule) return null;
                const account = accountLabel(accounts, item.accountId);
                const category =
                  categories.find((c) => c.id === item.categoryId)?.name ??
                  "Categoria removida";
                return (
                  <article
                    key={item.id}
                    className="flex min-w-0 items-center gap-3 p-3 sm:p-4"
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.type === "income" ? "bg-emerald-500/10 text-emerald-600" : "bg-rose-500/10 text-rose-500"}`}
                    >
                      {item.type === "income" ? (
                        <ArrowDownLeft size={16} />
                      ) : (
                        <ArrowUpRight size={16} />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {item.description}
                      </p>
                      <p className="mt-1 break-words text-xs text-[var(--muted)]">
                        {dateLabel(item.date)} · {category} · {account} ·
                        Recorrente
                      </p>
                      <span className="mt-1 inline-flex rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-600">
                        Previsto
                      </span>
                    </div>
                    <div className="shrink-0 text-right">
                      <p
                        className={`text-sm font-semibold ${item.type === "income" ? "text-emerald-600" : "text-rose-500"}`}
                      >
                        {item.type === "income" ? "+" : "−"}
                        {money(item.amountCents)}
                      </p>
                      <div className="mt-1 flex flex-wrap justify-end gap-1">
                        <button
                          disabled={isPending}
                          onClick={() => settleRecurring(item)}
                          className="rounded-lg bg-[var(--green)] px-2 py-1 text-[10px] font-semibold text-white"
                        >
                          {item.type === "income" ? "Receber" : "Pagar"}
                        </button>
                        {rule && (
                          <>
                            <button
                              title="Editar regra"
                              disabled={isPending}
                              onClick={() => {
                                setEditingTransaction(null);
                                setEditingAdjustment(null);
                                setEditingRecurring(item.groupId ?? null);
                              }}
                              className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--soft)]"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              title="Excluir ocorrência"
                              disabled={isPending}
                              onClick={() => {
                                setRecurringDeleteTarget(item);
                                setRecurringDeleteScope("single");
                              }}
                              className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--soft)]"
                            >
                              <Trash2 size={14} />
                            </button>
                            <button
                              title="Encerrar recorrência"
                              disabled={isPending}
                              onClick={() => endRecurring(rule.id)}
                              className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--soft)]"
                            >
                              <X size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              }
              const item = row.item;
              if (editingAdjustment === item.id) return null;
              const account = accountLabel(accounts, item.accountId);
              return (
                <article
                  key={`adj-${item.id}`}
                  className="flex min-w-0 items-center gap-3 p-3 sm:p-4"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600">
                    ↔
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">Ajuste de saldo</p>
                    <p className="mt-1 break-words text-xs text-[var(--muted)]">
                      {dateLabel(item.date)} · {account} ·{" "}
                      {item.note || "Conciliação de saldo"}
                    </p>
                    <span className="mt-1 inline-flex rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-600">
                      Ajuste
                    </span>
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={`text-sm font-semibold ${item.deltaCents >= 0 ? "text-emerald-600" : "text-rose-500"}`}
                    >
                      {item.deltaCents >= 0 ? "+" : "−"}
                      {money(Math.abs(item.deltaCents))}
                    </p>
                    <div className="mt-1 flex justify-end gap-1">
                      <button
                        title="Editar ajuste"
                        disabled={isPending}
                        onClick={() => {
                          setEditingTransaction(null);
                          setEditingRecurring(null);
                          setEditingAdjustment(item.id);
                        }}
                        className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--soft)]"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        title="Excluir ajuste"
                        disabled={isPending}
                        onClick={() => deleteAdjustment(item.id)}
                        className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--soft)]"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
      {(editingTransaction || editingRecurring || editingAdjustment) && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-black/65 p-3 backdrop-blur-sm sm:p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isPending) {
              setEditingTransaction(null);
              setEditingRecurring(null);
              setEditingAdjustment(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="movement-editor-title"
            className="my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-2xl sm:max-h-[calc(100dvh-3rem)] sm:p-5"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
                  ORBE · edição
                </p>
                <h2
                  id="movement-editor-title"
                  className="mt-1 text-base font-semibold"
                >
                  Editar movimentação
                </h2>
              </div>
              <button
                type="button"
                aria-label="Fechar edição"
                disabled={isPending}
                onClick={() => {
                  setEditingTransaction(null);
                  setEditingRecurring(null);
                  setEditingAdjustment(null);
                }}
                className="rounded-xl p-2 text-[var(--muted)] hover:bg-[var(--soft)]"
              >
                <X size={18} />
              </button>
            </div>
            {editingTransaction &&
              (() => {
                const item = transactions.find(
                  (entry) => entry.id === editingTransaction,
                );
                return item ? (
                  <TransactionForm
                    accounts={accounts}
                    categories={categories}
                    transaction={item as TransactionFormData}
                    onCancel={() => setEditingTransaction(null)}
                    onSaved={() => setEditingTransaction(null)}
                  />
                ) : null;
              })()}
            {editingRecurring &&
              (() => {
                const rule = recurringRules.find(
                  (entry) => entry.id === editingRecurring,
                );
                const occurrence = virtualRecurring.find(
                  (entry) => entry.groupId === editingRecurring,
                );
                return rule && occurrence ? (
                  <RecurringRuleEditor
                    key={`${rule.id}-${occurrence.date}`}
                    rule={rule}
                    occurrenceDate={occurrence.date}
                    accounts={accounts}
                    categories={categories}
                    onCancel={() => setEditingRecurring(null)}
                    onSaved={() => setEditingRecurring(null)}
                  />
                ) : null;
              })()}
            {editingAdjustment &&
              (() => {
                const item = adjustments.find(
                  (entry) => entry.id === editingAdjustment,
                );
                return item ? (
                  <AdjustmentEditor
                    key={item.id}
                    adjustment={item}
                    accounts={accounts}
                    onCancel={() => setEditingAdjustment(null)}
                    onSaved={() => setEditingAdjustment(null)}
                  />
                ) : null;
              })()}
          </section>
        </div>
      )}
      {deleteTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-scope-title"
            className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl"
          >
            <h3 id="delete-scope-title" className="font-semibold">
              O que deseja excluir?
            </h3>
            <p className="mt-1 text-sm text-[var(--muted)]">
              A exclusão também recalcula os saldos das contas afetadas.
            </p>
            <div className="mt-4 grid gap-2">
              <label className="flex cursor-pointer gap-3 rounded-xl border border-[var(--border)] p-3">
                <input
                  type="radio"
                  checked={deleteScope === "single"}
                  onChange={() => setDeleteScope("single")}
                />
                <span>
                  <b className="block text-sm">Somente esta movimentação</b>
                  <small className="text-[var(--muted)]">
                    Exclui apenas o item selecionado.
                  </small>
                </span>
              </label>
              {(deleteTarget.mode === "installment" ||
                (deleteTarget.mode === "recurring" &&
                  Boolean(deleteTarget.recurrenceRuleId && deleteTarget.recurrenceDateKey))) && (
                <>
                  <label className="flex cursor-pointer gap-3 rounded-xl border border-[var(--border)] p-3">
                    <input
                      type="radio"
                      checked={deleteScope === "future"}
                      onChange={() => setDeleteScope("future")}
                    />
                    <span>
                      <b className="block text-sm">Esta e as próximas</b>
                      <small className="text-[var(--muted)]">
                        Preserva os itens anteriores.
                      </small>
                    </span>
                  </label>
                  <label className="flex cursor-pointer gap-3 rounded-xl border border-[var(--border)] p-3">
                    <input
                      type="radio"
                      checked={deleteScope === "all"}
                      onChange={() => setDeleteScope("all")}
                    />
                    <span>
                      <b className="block text-sm">
                        Todas as movimentações do grupo
                      </b>
                      <small className="text-[var(--muted)]">
                        Inclui movimentações efetivadas.
                      </small>
                    </span>
                  </label>
                </>
              )}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-[var(--border)] px-3 py-2 text-sm"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={confirmDeleteTransaction}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white"
              >
                {isPending ? "Excluindo..." : "Confirmar exclusão"}
              </button>
            </div>
          </section>
        </div>
      )}
      {recurringDeleteTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-recurring-title"
            className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl"
          >
            <h3 id="delete-recurring-title" className="font-semibold">
              Excluir ocorrência recorrente
            </h3>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Escolha o alcance da exclusão. Ocorrências efetivadas existentes
              também serão removidas quando estiverem no alcance escolhido.
            </p>
            <div className="mt-4 grid gap-2">
              <label className="flex cursor-pointer gap-3 rounded-xl border border-[var(--border)] p-3">
                <input
                  type="radio"
                  checked={recurringDeleteScope === "single"}
                  onChange={() => setRecurringDeleteScope("single")}
                />
                <span>
                  <b className="block text-sm">Somente esta ocorrência</b>
                  <small className="text-[var(--muted)]">
                    Cancela somente a data selecionada.
                  </small>
                </span>
              </label>
              <label className="flex cursor-pointer gap-3 rounded-xl border border-[var(--border)] p-3">
                <input
                  type="radio"
                  checked={recurringDeleteScope === "future"}
                  onChange={() => setRecurringDeleteScope("future")}
                />
                <span>
                  <b className="block text-sm">Esta e as próximas</b>
                  <small className="text-[var(--muted)]">
                    Remove as ocorrências a partir desta data e encerra a regra.
                  </small>
                </span>
              </label>
              <label className="flex cursor-pointer gap-3 rounded-xl border border-[var(--border)] p-3">
                <input
                  type="radio"
                  checked={recurringDeleteScope === "all"}
                  onChange={() => setRecurringDeleteScope("all")}
                />
                <span>
                  <b className="block text-sm">Todas as ocorrências</b>
                  <small className="text-[var(--muted)]">
                    Remove todo o histórico da regra e a encerra.
                  </small>
                </span>
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setRecurringDeleteTarget(null)}
                className="rounded-xl border border-[var(--border)] px-3 py-2 text-sm"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={confirmDeleteRecurring}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white"
              >
                {isPending ? "Excluindo..." : "Confirmar exclusão"}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

function RecurringRuleEditor({
  rule,
  occurrenceDate,
  accounts,
  categories,
  onCancel,
  onSaved,
}: {
  rule: DashboardRecurringRule;
  occurrenceDate: string;
  accounts: AccountOption[];
  categories: TransactionOption[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [type, setType] = useState(rule.type);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  const [scopeChoice, setScopeChoice] = useState<
    "single" | "future" | "all" | null
  >(null);
  const [pendingEntries, setPendingEntries] = useState<
    [string, FormDataEntryValue][]
  >([]);
  const filteredCategories = categories.filter(
    (category) => category.type === type,
  );
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    data.set("ruleId", rule.id);
    data.set("occurrenceDate", occurrenceDate);
    setPendingEntries(Array.from(data.entries()));
    setScopeChoice("single");
  }
  function confirm() {
    if (!scopeChoice) return;
    const data = new FormData();
    for (const [key, value] of pendingEntries) data.append(key, value);
    setMessage("");
    start(async () => {
      try {
        data.set("scope", scopeChoice);
        await updateRecurringRuleAction(data);
        setScopeChoice(null);
        onSaved();
      } catch (error) {
        setMessage(
          error instanceof Error ? error.message : "Erro ao salvar regra.",
        );
      }
    });
  }
  return (
    <>
      <form
        onSubmit={submit}
        className="grid gap-3 bg-[var(--soft)] p-3 sm:p-4"
      >
        <div className="flex items-center justify-between">
          <b className="text-sm">Editar recorrência</b>
          <button
            type="button"
            onClick={onCancel}
            className="text-xs text-[var(--muted)]"
          >
            Cancelar
          </button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="grid gap-1 text-xs">
            Descrição
            <input
              name="description"
              required
              maxLength={120}
              defaultValue={rule.description}
              className={field}
            />
          </label>
          <label className="grid gap-1 text-xs">
            Valor (R$)
            <input
              name="amount"
              required
              inputMode="decimal"
              defaultValue={decimalText(rule.amountCents)}
              className={field}
            />
          </label>
          <label className="grid gap-1 text-xs">
            Tipo
            <select
              name="type"
              value={type}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                setType(e.target.value as typeof type)
              }
              className={field}
            >
              <option value="expense">Despesa</option>
              <option value="income">Receita</option>
            </select>
          </label>
          <label className="grid gap-1 text-xs">
            Conta
            <select
              name="accountId"
              defaultValue={rule.accountId}
              className={field}
              required
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id} disabled={Boolean(a.isArchived && a.id !== rule.accountId)}>
                  {a.name}{a.isArchived ? " · Arquivada" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs">
            Categoria
            <select
              name="categoryId"
              key={type}
              defaultValue={rule.type === type ? rule.categoryId : ""}
              className={field}
              required
            >
              <option value="" disabled>
                Selecione
              </option>
              {filteredCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs">
            Início da regra (apenas para “Todas”)
            <input
              type="date"
              name="startDate"
              defaultValue={rule.startDate}
              className={field}
              required
            />
          </label>
          <label className="grid gap-1 text-xs sm:col-span-2">
            Frequência
            <select
              name="interval"
              defaultValue={rule.interval}
              className={field}
            >
              <option value="weekly">Semanal</option>
              <option value="fortnightly">Quinzenal</option>
              <option value="monthly">Mensal</option>
              <option value="yearly">Anual</option>
            </select>
          </label>
          <label className="grid gap-1 text-xs sm:col-span-2">
            Observações
            <textarea
              name="notes"
              defaultValue={rule.notes}
              maxLength={500}
              rows={2}
              className={field}
            />
          </label>
        </div>
        {message && <p className="text-xs text-rose-500">{message}</p>}
        <div className="flex justify-end">
          <button
            disabled={pending}
            className="rounded-lg bg-[var(--green)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            Salvar alterações
          </button>
        </div>
      </form>
      {scopeChoice && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="recurrence-scope-title"
            className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl"
          >
            <h3 id="recurrence-scope-title" className="font-semibold">
              Como deseja aplicar as alterações?
            </h3>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Escolha o alcance antes de confirmar.
            </p>
            <div className="mt-4 grid gap-2">
              <label className="flex cursor-pointer gap-3 rounded-xl border border-[var(--border)] p-3">
                <input
                  type="radio"
                  checked={scopeChoice === "single"}
                  onChange={() => setScopeChoice("single")}
                />
                <span>
                  <b className="block text-sm">Somente esta ocorrência</b>
                  <small className="text-[var(--muted)]">
                    Altera somente esta data, sem modificar as demais ocorrências.
                  </small>
                </span>
              </label>
              <label className="flex cursor-pointer gap-3 rounded-xl border border-[var(--border)] p-3">
                <input
                  type="radio"
                  checked={scopeChoice === "future"}
                  onChange={() => setScopeChoice("future")}
                />
                <span>
                  <b className="block text-sm">Esta e as próximas</b>
                  <small className="text-[var(--muted)]">
                    Encerra a regra atual e inicia uma nova a partir desta data.
                  </small>
                </span>
              </label>
              <label className="flex cursor-pointer gap-3 rounded-xl border border-[var(--border)] p-3">
                <input
                  type="radio"
                  checked={scopeChoice === "all"}
                  onChange={() => setScopeChoice("all")}
                />
                <span>
                  <b className="block text-sm">Todas as ocorrências</b>
                  <small className="text-[var(--muted)]">
                    Atualiza a regra e todas as ocorrências já registradas.
                  </small>
                </span>
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  setScopeChoice(null);
                  setPendingEntries([]);
                }}
                className="rounded-xl border border-[var(--border)] px-3 py-2 text-sm"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={confirm}
                className="rounded-xl bg-[var(--green)] px-4 py-2 text-sm font-semibold text-white"
              >
                {pending ? "Aplicando..." : "Confirmar alterações"}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

function AdjustmentEditor({
  adjustment,
  accounts,
  onCancel,
  onSaved,
}: {
  adjustment: DashboardAdjustment;
  accounts: AccountOption[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    data.set("adjustmentId", adjustment.id);
    setMessage("");
    start(async () => {
      try {
        await updateBalanceAdjustmentAction(data);
        onSaved();
      } catch (error) {
        setMessage(
          error instanceof Error ? error.message : "Erro ao atualizar ajuste.",
        );
      }
    });
  }
  return (
    <form onSubmit={submit} className="grid gap-3 bg-[var(--soft)] p-3 sm:p-4">
      <div className="flex items-center justify-between">
        <b className="text-sm">Editar ajuste de saldo</b>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs text-[var(--muted)]"
        >
          Cancelar
        </button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="grid gap-1 text-xs">
          Valor (positivo ou negativo)
          <input
            name="amount"
            required
            inputMode="decimal"
            defaultValue={decimalText(adjustment.deltaCents)}
            className={field}
          />
        </label>
        <label className="grid gap-1 text-xs">
          Data
          <input
            type="date"
            name="date"
            required
            defaultValue={adjustment.date}
            className={field}
          />
        </label>
        <label className="grid gap-1 text-xs">
          Conta
          <select
            name="accountId"
            required
            defaultValue={adjustment.accountId}
            className={field}
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id} disabled={Boolean(a.isArchived && a.id !== adjustment.accountId)}>
                {a.name}{a.isArchived ? " · Arquivada" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs">
          Observação
          <input
            name="note"
            maxLength={250}
            defaultValue={adjustment.note}
            className={field}
          />
        </label>
      </div>
      {message && <p className="text-xs text-rose-500">{message}</p>}
      <div className="flex justify-end">
        <button
          disabled={pending}
          className="rounded-lg bg-[var(--green)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
        >
          {pending ? "Salvando…" : "Salvar ajuste"}
        </button>
      </div>
    </form>
  );
}
