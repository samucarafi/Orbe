"use client";
import { useState } from "react";
import { archiveAccountAction } from "../actions";
import { AccountForm, type AccountFormValues } from "./account-form";
import { BalanceAdjustmentForm } from "./balance-adjustment-form";
import { Landmark, Wallet, PiggyBank, BriefcaseBusiness, CircleEllipsis, Pencil, Archive } from "lucide-react";
import type { AccountType } from "@/models/Account";


const typeLabels: Record<AccountType, string> = { checking: "Conta corrente", savings: "Poupança", cash: "Dinheiro / carteira", investment: "Investimentos", other: "Outra conta" };
const icons = { checking: Landmark, savings: PiggyBank, cash: Wallet, investment: BriefcaseBusiness, other: CircleEllipsis };
function formatMoney(cents: number) { return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); }


export function AccountCard({ account }: { account: AccountFormValues & { adjustments?: { id: string; deltaCents: number; effectiveAt: string; note?: string }[] } }) {
  const [editing, setEditing] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const Icon = icons[account.type];
  if (editing) return <AccountForm account={account} onCancel={() => setEditing(false)} />;
  return (
    <article className="min-w-0 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow)]">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${account.color}22`, color: account.color }}><Icon size={21} /></span>
          <div className="min-w-0"><h3 className="break-words font-semibold">{account.name}</h3><p className="break-words text-xs text-[var(--muted)]">{account.institution || typeLabels[account.type]}</p></div>
        </div>
        <div className="flex shrink-0 gap-1">
          <button title="Editar" onClick={() => setEditing(true)} className="rounded-lg p-2 text-[var(--muted)] hover:bg-[var(--soft)]"><Pencil size={16}/></button>
          <form action={archiveAccountAction}><input type="hidden" name="accountId" value={account.id}/><button title="Arquivar" className="rounded-lg p-2 text-[var(--muted)] hover:bg-[var(--soft)]"><Archive size={16}/></button></form>
        </div>
      </div>
      <p className="mt-5 text-xs text-[var(--muted)]">Saldo atual</p>
      <p className="mt-1 break-words text-xl font-semibold">{formatMoney(account.currentBalanceCents ?? account.initialBalanceCents)}</p>
      <p className="mt-1 text-xs text-[var(--muted)]">Inicial: {formatMoney(account.initialBalanceCents)}</p>
      <p className="mt-2 text-xs text-[var(--muted)]">{typeLabels[account.type]}</p>
      <button type="button" onClick={() => setAdjusting((value) => !value)} className="mt-3 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-medium hover:bg-[var(--soft)]">{adjusting ? "Fechar ajuste" : "Ajustar saldo real"}</button>
      {adjusting && <BalanceAdjustmentForm accountId={account.id ?? ""} currentBalanceCents={account.currentBalanceCents ?? account.initialBalanceCents} onCancel={() => setAdjusting(false)} />}
      <button type="button" onClick={() => setHistoryOpen((value) => !value)} className="mt-2 text-xs font-medium text-[var(--green)]">{historyOpen ? "Ocultar histórico de ajustes" : `Histórico de ajustes${account.adjustments?.length ? ` (${account.adjustments.length})` : ""}`}</button>
      {historyOpen && <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--soft)] p-3"><p className="mb-2 text-xs font-semibold">Ajustes de saldo</p>{account.adjustments?.length ? <div className="space-y-2">{account.adjustments.slice().sort((a,b) => b.effectiveAt.localeCompare(a.effectiveAt)).map((adjustment) => <div key={adjustment.id} className="flex items-start justify-between gap-2 text-xs"><div><p>{new Date(adjustment.effectiveAt).toLocaleDateString("pt-BR")}</p>{adjustment.note && <p className="text-[var(--muted)]">{adjustment.note}</p>}</div><span className={`font-semibold ${adjustment.deltaCents >= 0 ? "text-emerald-600" : "text-rose-600"}`}>{adjustment.deltaCents >= 0 ? "+" : "−"}{formatMoney(Math.abs(adjustment.deltaCents))}</span></div>)}</div> : <p className="text-xs text-[var(--muted)]">Nenhum ajuste registrado.</p>}</div>}

    </article>
  );
}
