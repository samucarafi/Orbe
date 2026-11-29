"use client";
import { useState, useTransition } from "react";
import { createAccountTransferAction } from "../actions";
import type { AccountOption } from "@/features/transactions/components/transaction-form";
const field = "mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm";
export function TransferForm({ accounts, onCancel, onSaved }: { accounts: AccountOption[]; onCancel: () => void; onSaved: () => void }) {
  const [pending, startTransition] = useTransition(); const [feedback, setFeedback] = useState(""); const [fromAccount, setFromAccount] = useState("");
  function submit(formData: FormData) { setFeedback(""); startTransition(async () => { try { await createAccountTransferAction(formData); onSaved(); } catch (error) { setFeedback(error instanceof Error ? error.message : "Não foi possível realizar a transferência."); } }); }
  return <form action={submit} className="space-y-4">
    <p className="text-xs leading-5 text-[var(--muted)]">A transferência movimenta o saldo entre duas contas sem ser contabilizada como receita ou despesa. Ela aparece no histórico como dois ajustes vinculados e é efetivada imediatamente.</p>
    <label className="block text-xs font-medium">Conta de origem<select name="fromAccountId" required value={fromAccount} onChange={(event) => setFromAccount(event.target.value)} className={field}><option value="">Selecione a conta de origem</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
    <label className="block text-xs font-medium">Conta de destino<select name="toAccountId" required defaultValue="" className={field}><option value="">Selecione a conta de destino</option>{accounts.filter((account) => account.id !== fromAccount).map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
    <label className="block text-xs font-medium">Valor (R$)<input name="amount" required inputMode="decimal" placeholder="250,00" className={field}/></label>
    <label className="block text-xs font-medium">Descrição (opcional)<input name="description" maxLength={120} placeholder="Ex.: Reserva mensal" className={field}/></label>
    {feedback && <p role="alert" className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs text-rose-600">{feedback}</p>}
    <div className="flex justify-end gap-2 pt-1"><button type="button" onClick={onCancel} disabled={pending} className="rounded-xl border border-[var(--border)] px-4 py-2.5 text-xs font-semibold">Cancelar</button><button disabled={pending || accounts.length < 2} className="rounded-xl bg-[var(--green)] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{pending ? "Transferindo..." : "Confirmar transferência"}</button></div>
    {accounts.length < 2 && <p className="text-xs text-amber-600">Você precisa de pelo menos duas contas ativas para transferir.</p>}
  </form>;
}
