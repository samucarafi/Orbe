"use client";
import { useState, useTransition } from "react";
import { createContributionAction, createRecurringContributionAction } from "../actions";
import type { AccountOption } from "@/features/transactions/components/transaction-form";
function today() { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; }
const field = "mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm";
export function ContributionForm({ accounts, onCancel, onSaved }: { accounts: AccountOption[]; onCancel: () => void; onSaved: () => void }) {
  const [pending, startTransition] = useTransition(); const [feedback, setFeedback] = useState("");
  const [kind, setKind] = useState<"single" | "recurring">("single");
  function submit(formData: FormData) { setFeedback(""); startTransition(async () => { try { if (kind === "recurring") await createRecurringContributionAction(formData); else await createContributionAction(formData); onSaved(); } catch (error) { setFeedback(error instanceof Error ? error.message : "Não foi possível registrar o aporte."); } }); }
  return <form action={submit} className="space-y-4">
    <p className="text-xs leading-5 text-[var(--muted)]">Aportes pontuais ou recorrentes ficam pendentes até a efetivação. O valor só sai da conta de origem quando você efetivar cada ocorrência.</p>
    <div className="grid grid-cols-2 rounded-xl bg-[var(--soft)] p-1"><button type="button" onClick={() => setKind("single")} className={`rounded-lg px-3 py-2 text-xs font-semibold ${kind === "single" ? "bg-[var(--surface)] shadow-sm" : "text-[var(--muted)]"}`}>Pontual</button><button type="button" onClick={() => setKind("recurring")} className={`rounded-lg px-3 py-2 text-xs font-semibold ${kind === "recurring" ? "bg-[var(--surface)] shadow-sm" : "text-[var(--muted)]"}`}>Recorrente</button></div>
    <label className="block text-xs font-medium">Conta de origem<select name="accountId" required className={field} defaultValue=""><option value="" disabled>Selecione uma conta</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><label className="block text-xs font-medium">Valor (R$)<input name="amount" required inputMode="decimal" placeholder="500,00" className={field}/></label><label className="block text-xs font-medium">Data inicial<input name="date" type="date" required defaultValue={today()} className={field}/></label></div>
    {kind === "recurring" && <label className="block text-xs font-medium">Frequência<select name="interval" className={field} defaultValue="monthly"><option value="weekly">Semanal</option><option value="fortnightly">A cada 15 dias</option><option value="monthly">Mensal</option><option value="yearly">Anual</option></select></label>}
    <label className="block text-xs font-medium">Observação (opcional)<input name="notes" maxLength={250} placeholder="Ex.: investimento mensal" className={field}/></label>
    {feedback && <p role="alert" className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs text-rose-600">{feedback}</p>}
    <div className="flex justify-end gap-2 pt-1"><button type="button" onClick={onCancel} disabled={pending} className="rounded-xl border border-[var(--border)] px-4 py-2.5 text-xs font-semibold">Cancelar</button><button disabled={pending || accounts.length === 0} className="rounded-xl bg-[var(--green)] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{pending ? "Salvando..." : kind === "single" ? "Registrar aporte" : "Criar recorrência"}</button></div>
    {accounts.length === 0 && <p className="text-xs text-amber-600">Cadastre uma conta ativa antes de registrar um aporte.</p>}
  </form>;
}
