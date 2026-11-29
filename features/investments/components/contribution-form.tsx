"use client";
import { useState, useTransition } from "react";
import { createContributionAction } from "../actions";
import type { AccountOption } from "@/features/transactions/components/transaction-form";
function today() { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; }
const field = "mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm";
export function ContributionForm({ accounts, onCancel, onSaved }: { accounts: AccountOption[]; onCancel: () => void; onSaved: () => void }) {
  const [pending, startTransition] = useTransition(); const [feedback, setFeedback] = useState("");
  function submit(formData: FormData) { setFeedback(""); startTransition(async () => { try { await createContributionAction(formData); onSaved(); } catch (error) { setFeedback(error instanceof Error ? error.message : "Não foi possível registrar o aporte."); } }); }
  return <form action={submit} className="space-y-4">
    <p className="text-xs leading-5 text-[var(--muted)]">O aporte ficará pendente até você efetivá-lo. Ao efetivar, o valor sai da conta escolhida e entra no saldo disponível para alocação.</p>
    <label className="block text-xs font-medium">Conta de origem<select name="accountId" required className={field} defaultValue=""><option value="" disabled>Selecione uma conta</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><label className="block text-xs font-medium">Valor (R$)<input name="amount" required inputMode="decimal" placeholder="500,00" className={field}/></label><label className="block text-xs font-medium">Data<input name="date" type="date" required defaultValue={today()} className={field}/></label></div>
    <label className="block text-xs font-medium">Observação (opcional)<input name="notes" maxLength={250} placeholder="Ex.: aporte mensal" className={field}/></label>
    {feedback && <p role="alert" className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs text-rose-600">{feedback}</p>}
    <div className="flex justify-end gap-2 pt-1"><button type="button" onClick={onCancel} disabled={pending} className="rounded-xl border border-[var(--border)] px-4 py-2.5 text-xs font-semibold">Cancelar</button><button disabled={pending || accounts.length === 0} className="rounded-xl bg-[var(--green)] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{pending ? "Salvando..." : "Registrar aporte"}</button></div>
    {accounts.length === 0 && <p className="text-xs text-amber-600">Cadastre uma conta ativa antes de registrar um aporte.</p>}
  </form>;
}
