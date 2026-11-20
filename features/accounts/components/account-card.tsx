"use client";
import { useState } from "react";
import { archiveAccountAction } from "../actions";
import { AccountForm, type AccountFormValues } from "./account-form";
import { Landmark, Wallet, PiggyBank, BriefcaseBusiness, CircleEllipsis, Pencil, Archive } from "lucide-react";
import type { AccountType } from "@/models/Account";


const typeLabels: Record<AccountType, string> = { checking: "Conta corrente", savings: "Poupança", cash: "Dinheiro / carteira", investment: "Investimentos", other: "Outra conta" };
const icons = { checking: Landmark, savings: PiggyBank, cash: Wallet, investment: BriefcaseBusiness, other: CircleEllipsis };
function formatMoney(cents: number) { return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); }


export function AccountCard({ account }: { account: AccountFormValues }) {
  const [editing, setEditing] = useState(false);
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
    </article>
  );
}
