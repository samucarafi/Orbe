"use client";

import { useState, useTransition } from "react";
import { adjustAccountBalanceAction } from "../actions";

function formatMoney(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}


export function BalanceAdjustmentForm({ accountId, currentBalanceCents, onCancel }: { accountId: string; currentBalanceCents: number; onCancel: () => void }) {
  const [feedback, setFeedback] = useState("");
  const [pending, startTransition] = useTransition();
  function handleSubmit(formData: FormData) {
    setFeedback("");
    startTransition(async () => {
      try {
        await adjustAccountBalanceAction(formData);
        setFeedback("Saldo ajustado com sucesso.");
        onCancel();
      } catch (error) {
        setFeedback(error instanceof Error ? error.message : "Não foi possível ajustar o saldo.");
      }
    });
  }
  return <form action={handleSubmit} className="mt-4 grid gap-3 rounded-xl border border-[var(--border)] bg-[var(--soft)] p-3">
    <input type="hidden" name="accountId" value={accountId}/>
    <div><p className="text-sm font-semibold">Ajustar saldo real</p><p className="text-xs text-[var(--muted)]">Saldo registrado: {formatMoney(currentBalanceCents)}</p></div>
    <label className="grid gap-1 text-sm">Saldo atual no banco
      <input name="actualBalance" required inputMode="decimal" defaultValue={(currentBalanceCents / 100).toFixed(2).replace(".", ",")} className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2" placeholder="0,00"/>
    </label>
    <label className="grid gap-1 text-sm">Observação (opcional)
      <input name="note" maxLength={250} className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2" placeholder="Ex.: conciliação bancária"/>
    </label>
    {feedback && <p role="status" className="text-xs text-emerald-600">{feedback}</p>}
    <div className="flex justify-end gap-2"><button type="button" disabled={pending} onClick={onCancel} className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs">Cancelar</button><button disabled={pending} className="rounded-lg bg-[var(--green)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60">{pending ? "Ajustando…" : "Salvar saldo real"}</button></div>
  </form>;
}
