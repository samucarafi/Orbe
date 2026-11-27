"use client";
import { useMemo, useState, useTransition } from "react";
import { ArrowDownLeft, ArrowUpRight, CalendarDays, Pencil, Trash2, X } from "lucide-react";
import { TransactionForm, type TransactionFormData, type TransactionOption, type AccountOption } from "@/features/transactions/components/transaction-form";
import { settleTransactionAction, settleRecurringOccurrenceAction, deactivateRecurringRuleAction, updateRecurringRuleAction, deleteTransactionAction } from "@/features/transactions/actions";
import { updateBalanceAdjustmentAction, deleteBalanceAdjustmentAction } from "@/features/accounts/actions";
import type { DashboardTransaction, DashboardRecurringRule, DashboardAdjustment } from "../dashboard-view";


type VirtualTransaction = DashboardTransaction & { virtual?: true };
type Row = { kind: "transaction"; item: DashboardTransaction } | { kind: "recurring"; item: VirtualTransaction } | { kind: "adjustment"; item: DashboardAdjustment };
const money = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dateLabel = (date: string) => { const [y, m, d] = date.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("pt-BR"); };
const dateToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
const decimalText = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");
const field = "w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-xs";


export function DashboardMovements({ transactions, virtualRecurring, adjustments, recurringRules, accounts, categories }: {
  transactions: DashboardTransaction[];
  virtualRecurring: VirtualTransaction[];
  adjustments: DashboardAdjustment[];
  recurringRules: DashboardRecurringRule[];
  accounts: AccountOption[];
  categories: TransactionOption[];
}) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [modeFilter, setModeFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [accountFilter, setAccountFilter] = useState("all");
  const [editingTransaction, setEditingTransaction] = useState<string | null>(null);
  const [editingRecurring, setEditingRecurring] = useState<string | null>(null);
  const [editingAdjustment, setEditingAdjustment] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState("");

  const rows = useMemo<Row[]>(() => {
    const all: Row[] = [
      ...transactions.map((item): Row => ({ kind: "transaction", item })),
      ...virtualRecurring.map((item): Row => ({ kind: "recurring", item })),
      ...adjustments.map((item): Row => ({ kind: "adjustment", item })),
    ];
    const needle = search.trim().toLocaleLowerCase("pt-BR");
    return all.filter((row) => {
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
      return (typeFilter === "all" || rowType === typeFilter)
        && (statusFilter === "all" || rowStatus === statusFilter)
        && (modeFilter === "all" || rowMode === modeFilter)
        && (categoryFilter === "all" || rowCategory === categoryFilter)
        && (accountFilter === "all" || row.item.accountId === accountFilter)
        && (!needle || searchable.toLocaleLowerCase("pt-BR").includes(needle));
    }).sort((a, b) => a.item.date.localeCompare(b.item.date));
  }, [transactions, virtualRecurring, adjustments, search, typeFilter, statusFilter, modeFilter, categoryFilter, accountFilter]);


  function perform(action: (data: FormData) => Promise<void>, data: FormData, message: string) {
    setFeedback("");
    startTransition(async () => {
      try { await action(data); setFeedback(message); }
      catch (error) { setFeedback(error instanceof Error ? error.message : "Não foi possível concluir a ação."); }
    });
  }
  function deleteTransaction(id: string) {
    if (!window.confirm("Excluir este lançamento? Essa ação não poderá ser desfeita.")) return;
    const data = new FormData(); data.set("transactionId", id); perform(deleteTransactionAction, data, "Lançamento excluído.");
  }
  function settleTransaction(item: DashboardTransaction) {
    const data = new FormData(); data.set("transactionId", item.id); perform(settleTransactionAction, data, item.type === "income" ? "Receita recebida." : "Despesa efetivada.");
  }
  function settleRecurring(item: VirtualTransaction) {
    const data = new FormData(); data.set("ruleId", item.groupId ?? ""); data.set("occurrenceDate", item.date); perform(settleRecurringOccurrenceAction, data, item.type === "income" ? "Receita recebida." : "Despesa efetivada.");
  }
  function endRecurring(ruleId: string) {
    if (!window.confirm("Encerrar esta recorrência? As próximas ocorrências deixarão de ser projetadas.")) return;
    const data = new FormData(); data.set("ruleId", ruleId); perform(deactivateRecurringRuleAction, data, "Recorrência encerrada.");
  }
  function deleteAdjustment(id: string) {
    if (!window.confirm("Excluir este ajuste? O saldo será recalculado com base no histórico.")) return;
    const data = new FormData(); data.set("adjustmentId", id); perform(deleteBalanceAdjustmentAction, data, "Ajuste excluído e saldo recalculado.");
  }

  return <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow)] sm:p-5">
    <div className="mb-4 flex items-center justify-between gap-2"><div><h2 className="text-sm font-semibold">Movimentações do mês</h2><p className="mt-1 text-xs text-[var(--muted)]">Lançamentos, ajustes e recorrências do período.</p></div><CalendarDays size={18} className="text-[var(--muted)]"/></div>
    <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      <input aria-label="Pesquisar" placeholder="Buscar descrição ou observação" value={search} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearch(e.target.value)} className={field}/>
      <select aria-label="Tipo" value={typeFilter} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setTypeFilter(e.target.value)} className={field}><option value="all">Todos os tipos</option><option value="income">Receitas</option><option value="expense">Despesas</option><option value="adjustment">Ajustes de saldo</option></select>
      <select aria-label="Status" value={statusFilter} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setStatusFilter(e.target.value)} className={field}><option value="all">Todos os status</option><option value="pending">Pendentes</option><option value="settled">Efetivados / Ajustes</option></select>
      <select aria-label="Modo" value={modeFilter} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setModeFilter(e.target.value)} className={field}><option value="all">Todos os lançamentos</option><option value="single">Único</option><option value="installment">Parcelados</option><option value="recurring">Recorrentes</option><option value="adjustment">Ajustes</option></select>
      <select aria-label="Categoria" value={categoryFilter} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setCategoryFilter(e.target.value)} className={field}><option value="all">Todas as categorias</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
      <select aria-label="Conta" value={accountFilter} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setAccountFilter(e.target.value)} className={field}><option value="all">Todas as contas</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select>
    </div>
    {feedback && <p role="status" className="mb-3 rounded-lg bg-[var(--green-soft)] px-3 py-2 text-xs text-[var(--green)]">{feedback}</p>}
    {!rows.length ? <div className="rounded-xl border border-dashed border-[var(--border)] p-8 text-center text-sm text-[var(--muted)]">Nenhuma movimentação encontrada com esses filtros.</div> : <div className="overflow-hidden rounded-2xl border border-[var(--border)]"><div className="divide-y divide-[var(--border)]">
      {rows.map((row) => {
        if (row.kind === "transaction") {
          const item = row.item;
          if (editingTransaction === item.id) return <div key={item.id} className="p-3 sm:p-4"><TransactionForm accounts={accounts} categories={categories} transaction={item as TransactionFormData} onCancel={() => setEditingTransaction(null)} onSaved={() => setEditingTransaction(null)}/></div>;
          const account = accounts.find((a) => a.id === item.accountId)?.name ?? "Conta arquivada";
          const category = categories.find((c) => c.id === item.categoryId)?.name ?? "Categoria removida";
          return <article key={item.id} className="flex min-w-0 items-center gap-3 p-3 sm:p-4"><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.type === "income" ? "bg-emerald-500/10 text-emerald-600" : "bg-rose-500/10 text-rose-500"}`}>{item.type === "income" ? <ArrowDownLeft size={16}/> : <ArrowUpRight size={16}/>}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{item.description}</p><p className="mt-1 break-words text-xs text-[var(--muted)]">{dateLabel(item.date)} · {category} · {account}</p><span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] ${item.status === "settled" ? "bg-emerald-500/10 text-emerald-600" : "bg-amber-500/10 text-amber-600"}`}>{item.status === "settled" ? item.type === "income" ? "Recebido" : "Efetivado" : "Pendente"}{item.mode === "installment" && item.installmentNumber ? ` · ${item.installmentNumber}/${item.installmentCount ?? "–"}` : item.mode === "recurring" ? " · Recorrente" : ""}</span></div><div className="shrink-0 text-right"><p className={`text-sm font-semibold ${item.type === "income" ? "text-emerald-600" : "text-rose-500"}`}>{item.type === "income" ? "+" : "−"}{money(item.amountCents)}</p><div className="mt-1 flex flex-wrap justify-end gap-1">{item.status === "pending" && item.date <= dateToday() && <button type="button" disabled={isPending} onClick={() => settleTransaction(item)} className="rounded-lg bg-[var(--green)] px-2 py-1 text-[10px] font-semibold text-white disabled:opacity-50">{item.type === "income" ? "Receber" : "Pagar"}</button>}<button type="button" title="Editar" disabled={isPending} onClick={() => setEditingTransaction(item.id)} className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--soft)]"><Pencil size={14}/></button><button type="button" title="Excluir" disabled={isPending} onClick={() => deleteTransaction(item.id)} className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--soft)]"><Trash2 size={14}/></button></div></div></article>;
        }
        if (row.kind === "recurring") {
          const item = row.item; const rule = recurringRules.find((r) => r.id === item.groupId);
          if (editingRecurring === item.groupId && rule) return <RecurringRuleEditor key={rule.id} rule={rule} accounts={accounts} categories={categories} onCancel={() => setEditingRecurring(null)} onSaved={() => setEditingRecurring(null)}/>;
          const account = accounts.find((a) => a.id === item.accountId)?.name ?? "Conta arquivada";
          const category = categories.find((c) => c.id === item.categoryId)?.name ?? "Categoria removida";
          return <article key={item.id} className="flex min-w-0 items-center gap-3 p-3 sm:p-4"><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.type === "income" ? "bg-emerald-500/10 text-emerald-600" : "bg-rose-500/10 text-rose-500"}`}>{item.type === "income" ? <ArrowDownLeft size={16}/> : <ArrowUpRight size={16}/>}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{item.description}</p><p className="mt-1 break-words text-xs text-[var(--muted)]">{dateLabel(item.date)} · {category} · {account} · Recorrente</p><span className="mt-1 inline-flex rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-600">Previsto</span></div><div className="shrink-0 text-right"><p className={`text-sm font-semibold ${item.type === "income" ? "text-emerald-600" : "text-rose-500"}`}>{item.type === "income" ? "+" : "−"}{money(item.amountCents)}</p><div className="mt-1 flex flex-wrap justify-end gap-1"><button disabled={isPending} onClick={() => settleRecurring(item)} className="rounded-lg bg-[var(--green)] px-2 py-1 text-[10px] font-semibold text-white">{item.type === "income" ? "Receber" : "Pagar"}</button>{rule && <><button title="Editar regra" disabled={isPending} onClick={() => setEditingRecurring(item.groupId ?? null)} className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--soft)]"><Pencil size={14}/></button><button title="Encerrar recorrência" disabled={isPending} onClick={() => endRecurring(rule.id)} className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--soft)]"><X size={14}/></button></>}</div></div></article>;
        }
        const item = row.item;
        if (editingAdjustment === item.id) return <AdjustmentEditor key={item.id} adjustment={item} accounts={accounts} onCancel={() => setEditingAdjustment(null)} onSaved={() => setEditingAdjustment(null)}/>;
        const account = accounts.find((a) => a.id === item.accountId)?.name ?? "Conta arquivada";
        return <article key={`adj-${item.id}`} className="flex min-w-0 items-center gap-3 p-3 sm:p-4"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600">↔</span><div className="min-w-0 flex-1"><p className="text-sm font-medium">Ajuste de saldo</p><p className="mt-1 break-words text-xs text-[var(--muted)]">{dateLabel(item.date)} · {account} · {item.note || "Conciliação de saldo"}</p><span className="mt-1 inline-flex rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-600">Ajuste</span></div><div className="shrink-0 text-right"><p className={`text-sm font-semibold ${item.deltaCents >= 0 ? "text-emerald-600" : "text-rose-500"}`}>{item.deltaCents >= 0 ? "+" : "−"}{money(Math.abs(item.deltaCents))}</p><div className="mt-1 flex justify-end gap-1"><button title="Editar ajuste" disabled={isPending} onClick={() => setEditingAdjustment(item.id)} className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--soft)]"><Pencil size={14}/></button><button title="Excluir ajuste" disabled={isPending} onClick={() => deleteAdjustment(item.id)} className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--soft)]"><Trash2 size={14}/></button></div></div></article>;
      })}
    </div></div>}
  </section>;
}


function RecurringRuleEditor({ rule, accounts, categories, onCancel, onSaved }: { rule: DashboardRecurringRule; accounts: AccountOption[]; categories: TransactionOption[]; onCancel: () => void; onSaved: () => void }) {
  const [type, setType] = useState(rule.type); const [pending, start] = useTransition(); const [message, setMessage] = useState("");
  const filteredCategories = categories.filter((category) => category.type === type);
  function submit(event: React.FormEvent<HTMLFormElement>) { event.preventDefault(); const data = new FormData(event.currentTarget); data.set("ruleId", rule.id); setMessage(""); start(async () => { try { await updateRecurringRuleAction(data); onSaved(); } catch (error) { setMessage(error instanceof Error ? error.message : "Erro ao salvar regra."); } }); }
  return <form onSubmit={submit} className="grid gap-3 bg-[var(--soft)] p-3 sm:p-4"><div className="flex items-center justify-between"><b className="text-sm">Editar recorrência</b><button type="button" onClick={onCancel} className="text-xs text-[var(--muted)]">Cancelar</button></div><div className="grid gap-2 sm:grid-cols-2"><label className="grid gap-1 text-xs">Descrição<input name="description" required maxLength={120} defaultValue={rule.description} className={field}/></label><label className="grid gap-1 text-xs">Valor (R$)<input name="amount" required inputMode="decimal" defaultValue={decimalText(rule.amountCents)} className={field}/></label><label className="grid gap-1 text-xs">Tipo<select name="type" value={type} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setType(e.target.value as typeof type)} className={field}><option value="expense">Despesa</option><option value="income">Receita</option></select></label><label className="grid gap-1 text-xs">Conta<select name="accountId" defaultValue={rule.accountId} className={field} required>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label className="grid gap-1 text-xs">Categoria<select name="categoryId" key={type} defaultValue={rule.type === type ? rule.categoryId : ""} className={field} required><option value="" disabled>Selecione</option>{filteredCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label className="grid gap-1 text-xs">Início<input type="date" name="startDate" defaultValue={rule.startDate} className={field} required/></label><label className="grid gap-1 text-xs sm:col-span-2">Frequência<select name="interval" defaultValue={rule.interval} className={field}><option value="weekly">Semanal</option><option value="fortnightly">Quinzenal</option><option value="monthly">Mensal</option><option value="yearly">Anual</option></select></label><label className="grid gap-1 text-xs sm:col-span-2">Observações<textarea name="notes" defaultValue={rule.notes} maxLength={500} rows={2} className={field}/></label></div>{message && <p className="text-xs text-rose-500">{message}</p>}<div className="flex justify-end"><button disabled={pending} className="rounded-lg bg-[var(--green)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{pending ? "Salvando…" : "Salvar recorrência"}</button></div></form>;
}


function AdjustmentEditor({ adjustment, accounts, onCancel, onSaved }: { adjustment: DashboardAdjustment; accounts: AccountOption[]; onCancel: () => void; onSaved: () => void }) {
  const [pending, start] = useTransition(); const [message, setMessage] = useState("");
  function submit(event: React.FormEvent<HTMLFormElement>) { event.preventDefault(); const data = new FormData(event.currentTarget); data.set("adjustmentId", adjustment.id); setMessage(""); start(async () => { try { await updateBalanceAdjustmentAction(data); onSaved(); } catch (error) { setMessage(error instanceof Error ? error.message : "Erro ao atualizar ajuste."); } }); }
  return <form onSubmit={submit} className="grid gap-3 bg-[var(--soft)] p-3 sm:p-4"><div className="flex items-center justify-between"><b className="text-sm">Editar ajuste de saldo</b><button type="button" onClick={onCancel} className="text-xs text-[var(--muted)]">Cancelar</button></div><div className="grid gap-2 sm:grid-cols-2"><label className="grid gap-1 text-xs">Valor (positivo ou negativo)<input name="amount" required inputMode="decimal" defaultValue={decimalText(adjustment.deltaCents)} className={field}/></label><label className="grid gap-1 text-xs">Data<input type="date" name="date" required defaultValue={adjustment.date} className={field}/></label><label className="grid gap-1 text-xs">Conta<select name="accountId" required defaultValue={adjustment.accountId} className={field}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label className="grid gap-1 text-xs">Observação<input name="note" maxLength={250} defaultValue={adjustment.note} className={field}/></label></div>{message && <p className="text-xs text-rose-500">{message}</p>}<div className="flex justify-end"><button disabled={pending} className="rounded-lg bg-[var(--green)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{pending ? "Salvando…" : "Salvar ajuste"}</button></div></form>;
}
