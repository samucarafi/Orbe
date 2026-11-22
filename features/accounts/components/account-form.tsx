"use client";

import { useState, useTransition } from "react";
import { createAccountAction, updateAccountAction } from "../actions";
import type { AccountType } from "@/models/Account";

export type AccountFormValues = {
  id?: string;
  name: string;
  institution?: string;
  type: AccountType;
  initialBalanceCents: number;
  currentBalanceCents?: number;
  color: string;
  icon?: string;
};


const typeLabels: Record<AccountType, string> = {
  checking: "Conta corrente",
  savings: "Poupança",
  cash: "Dinheiro / carteira",
  investment: "Conta de investimentos",
  other: "Outra",
};


export function AccountForm({
  account,
  onCancel,
  initialOpen = false,
}: {
  account?: AccountFormValues;
  onCancel?: () => void;
  initialOpen?: boolean;
}) {
  const [open, setOpen] = useState(Boolean(account) || initialOpen);
  const [feedback, setFeedback] = useState("");
  const [isPending, startTransition] = useTransition();
  const isEditing = Boolean(account?.id);

  if (!open) {
    return (
      <div className="flex min-w-0 flex-col items-start gap-2">
        <button
          type="button"
          onClick={() => {
            setFeedback("");
            setOpen(true);
          }}
          className="rounded-xl bg-[var(--green)] px-4 py-2.5 text-sm font-semibold text-white"
        >
          + Nova conta
        </button>
        {feedback && <p role="status" className="text-sm text-emerald-600">{feedback}</p>}
      </div>
    );
  }


  function handleSubmit(formData: FormData) {
    setFeedback("");
    startTransition(async () => {
      try {
        if (isEditing) {
          await updateAccountAction(formData);
        } else {
          await createAccountAction(formData);
        }
        setOpen(false);
        onCancel?.();
        setFeedback(isEditing ? "Conta atualizada com sucesso." : "Conta cadastrada com sucesso.");
      } catch (error) {
        setFeedback(error instanceof Error ? error.message : "Não foi possível salvar a conta.");
      }
    });
  }


  const inputClass = "box-border w-full min-w-0 max-w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5";


  return (
    <form
      action={handleSubmit}
      className="grid min-w-0 max-w-full gap-4 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
    >
      {account?.id && <input type="hidden" name="accountId" value={account.id} />}

      <div className="flex min-w-0 items-center justify-between gap-3">
        <h2 className="min-w-0 font-semibold">{account ? "Editar conta" : "Nova conta"}</h2>
        <button
          type="button"
          disabled={isPending}
          onClick={() => {
            setOpen(false);
            onCancel?.();
          }}
          className="shrink-0 text-sm text-[var(--muted)]"
        >
          Cancelar
        </button>
      </div>


      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1 text-sm">
          Nome da conta
          <input required name="name" defaultValue={account?.name} maxLength={80} placeholder="Ex.: Nubank" className={inputClass} />
        </label>
        <label className="grid min-w-0 gap-1 text-sm">
          Instituição
          <input name="institution" defaultValue={account?.institution} maxLength={100} placeholder="Banco ou instituição" className={inputClass} />
        </label>
        <label className="grid min-w-0 gap-1 text-sm">
          Tipo
          <select name="type" defaultValue={account?.type ?? "checking"} className={inputClass}>
            {Object.entries(typeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        {!isEditing && <label className="grid min-w-0 gap-1 text-sm">
          Saldo inicial (R$)
          <input name="initialBalance" inputMode="decimal" defaultValue="0,00" placeholder="0,00" className={inputClass} />
          <span className="text-xs text-[var(--muted)]">Valor usado apenas para iniciar o controle desta conta.</span>
        </label>}
        {isEditing && <div className="grid min-w-0 gap-1 text-sm"><span>Saldo inicial</span><p className={`${inputClass} text-[var(--muted)]`}>{(account!.initialBalanceCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p><span className="text-xs text-[var(--muted)]">O saldo inicial não pode ser alterado após a criação. Use Ajustar saldo real para conciliar.</span></div>}
        <label className="grid min-w-0 gap-1 text-sm">
          Cor
          <input name="color" type="color" defaultValue={account?.color ?? "#1e8b61"} className={`${inputClass} h-11 p-1`} />
        </label>
        <label className="grid min-w-0 gap-1 text-sm">
          Ícone (opcional)
          <input name="icon" defaultValue={account?.icon} maxLength={40} placeholder="wallet, bank, cash..." className={inputClass} />
        </label>
      </div>


      {feedback && <p role="alert" className="text-sm text-red-500">{feedback}</p>}

      <div className="flex min-w-0 flex-wrap justify-end gap-2">
        <button
          type="submit"
          disabled={isPending}
          className="max-w-full rounded-xl bg-[var(--green)] px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-60"
        >
          {isPending ? "Salvando..." : account ? "Salvar alterações" : "Cadastrar conta"}
        </button>
      </div>
    </form>
  );
}
