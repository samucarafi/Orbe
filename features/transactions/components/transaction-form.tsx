"use client";
import { useState, useTransition } from "react";
import { createTransactionAction, updateTransactionAction } from "../actions";
import type { TransactionType } from "@/models/Transaction";

export type TransactionFormData = {
  id?: string;
  description: string;
  type: TransactionType;
  amountCents: number;
  accountId: string;
  categoryId: string;
  date: string;
  notes?: string;
};
export type TransactionOption = { id: string; name: string; type: TransactionType };
export type AccountOption = { id: string; name: string };
const fieldClass = "box-border w-full min-w-0 max-w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-sm";
function today() { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; }
export function TransactionForm({ accounts, categories, transaction, onSaved, onCancel }: { accounts: AccountOption[]; categories: TransactionOption[]; transaction?: TransactionFormData; onSaved?: () => void; onCancel?: () => void }) {
  const [type, setType] = useState<TransactionType>(transaction?.type ?? "expense");
  const [feedback, setFeedback] = useState("");
  const [isPending, startTransition] = useTransition();
  const options = categories.filter((category) => category.type === type);
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      try {
        if (transaction?.id) {
          formData.set("transactionId", transaction.id);
          await updateTransactionAction(formData);
        } else {
          await createTransactionAction(formData);
        }
        setFeedback(transaction ? "Lançamento atualizado." : "Lançamento cadastrado com sucesso.");
        onSaved?.();
      } catch (error) {
        setFeedback(error instanceof Error ? error.message : "Não foi possível salvar o lançamento.");
      }
    });
  }
  return <form onSubmit={handleSubmit} className="grid min-w-0 gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
    {transaction?.id && <input type="hidden" name="transactionId" value={transaction.id} />}
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{transaction ? "Editar lançamento" : "Novo lançamento"}</h2>{onCancel && <button type="button" onClick={onCancel} disabled={isPending} className="text-sm text-[var(--muted)]">Cancelar</button>}</div>
    <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
      <label className="grid min-w-0 gap-1.5 text-sm">Tipo
        <select name="type" value={type} onChange={(event) => setType(event.target.value as TransactionType)} className={fieldClass}><option value="expense">Despesa</option><option value="income">Receita</option></select>
      </label>
      <label className="grid min-w-0 gap-1.5 text-sm">Valor (R$)
        <input name="amount" required inputMode="decimal" defaultValue={transaction ? (transaction.amountCents / 100).toFixed(2).replace(".", ",") : ""} placeholder="0,00" className={fieldClass}/>
      </label>
      <label className="grid min-w-0 gap-1.5 text-sm">Descrição
        <input name="description" required maxLength={120} defaultValue={transaction?.description} placeholder={type === "income" ? "Ex.: Salário" : "Ex.: Mercado"} className={fieldClass}/>
      </label>
      <label className="grid min-w-0 gap-1.5 text-sm">Data
        <input name="date" type="date" required defaultValue={transaction?.date ?? today()} className={fieldClass}/>
      </label>
      <label className="grid min-w-0 gap-1.5 text-sm">Conta
        <select name="accountId" required defaultValue={transaction?.accountId ?? accounts[0]?.id ?? ""} className={fieldClass}><option value="" disabled>Selecione uma conta</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select>
      </label>
      <label className="grid min-w-0 gap-1.5 text-sm">Categoria
        <select name="categoryId" required key={type} defaultValue={transaction?.type === type ? transaction.categoryId : ""} className={fieldClass}><option value="" disabled>Selecione uma categoria</option>{options.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
      </label>
      <label className="grid min-w-0 gap-1.5 text-sm sm:col-span-2">Observações (opcional)
        <textarea name="notes" maxLength={500} defaultValue={transaction?.notes} rows={2} className={`${fieldClass} resize-y`}/>
      </label>
    </div>
    {feedback && <p role="status" className={`text-sm ${feedback.includes("sucesso") || feedback.includes("atualizado") ? "text-[var(--green)]" : "text-[var(--red)]"}`}>{feedback}</p>}
    <div className="flex flex-wrap justify-end gap-2"><button disabled={isPending || !accounts.length || !options.length} className="rounded-xl bg-[var(--green)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{isPending ? "Salvando..." : transaction ? "Salvar alterações" : "Cadastrar lançamento"}</button></div>
  </form>;
}
