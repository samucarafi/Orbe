"use client";

import { useState, useTransition } from "react";
import { createTransactionAction, updateTransactionAction } from "../actions";
import type { TransactionStatus, TransactionType } from "@/models/Transaction";

export type TransactionFormData = {
  id?: string;
  description: string;
  type: TransactionType;
  amountCents: number;
  accountId: string;
  categoryId: string;
  date: string;
  status: TransactionStatus;
  notes?: string;
  mode?: "single" | "installment" | "recurring";
};
export type TransactionOption = {
  id: string;
  name: string;
  type: TransactionType;
};
export type AccountOption = { id: string; name: string; isArchived?: boolean };
const fieldClass =
  "box-border w-full min-w-0 max-w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-sm";
function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function TransactionForm({
  accounts,
  categories,
  transaction,
  onSaved,
  onCancel,
  initialType = "expense",
  initialMode = "single",
}: {
  accounts: AccountOption[];
  categories: TransactionOption[];
  transaction?: TransactionFormData;
  onSaved?: () => void;
  onCancel?: () => void;
  initialType?: TransactionType;
  initialMode?: "single" | "installment" | "recurring";
}) {
  const [type, setType] = useState<TransactionType>(
    transaction?.type ?? initialType,
  );
  const [mode, setMode] = useState<"single" | "installment" | "recurring">(
    initialMode,
  );
  const [status, setStatus] = useState<TransactionStatus>(
    transaction?.status ?? "settled",
  );
  const [date, setDate] = useState(transaction?.date ?? today());
  const isFutureDate = date > today();
  const [feedback, setFeedback] = useState("");
  const [isPending, startTransition] = useTransition();
  const [scopeDialogOpen, setScopeDialogOpen] = useState(false);
  const [installmentScope, setInstallmentScope] = useState<
    "single" | "future" | "all"
  >("single");
  const [pendingEditEntries, setPendingEditEntries] = useState<
    [string, FormDataEntryValue][]
  >([]);
  const options = categories.filter((category) => category.type === type);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    const formElement = event.currentTarget;
    const formData = new FormData(formElement);
    if (transaction?.id && transaction.mode === "installment") {
      setPendingEditEntries(Array.from(formData.entries()));
      setInstallmentScope("single");
      setScopeDialogOpen(true);
      return;
    }
    startTransition(async () => {
      try {
        if (transaction?.id) {
          formData.set("transactionId", transaction.id);
          await updateTransactionAction(formData);
          setFeedback("Lançamento atualizado.");
          onSaved?.();
        } else {
          await createTransactionAction(formData);
          formElement.reset();
          setType("expense");
          setMode("single");
          setStatus("settled");
          setFeedback("Lançamento cadastrado com sucesso.");
          onSaved?.();
        }
      } catch (error) {
        setFeedback(
          error instanceof Error
            ? error.message
            : "Não foi possível salvar o lançamento.",
        );
      }
    });
  }

  function confirmInstallmentEdit() {
    const formData = new FormData();
    for (const [key, value] of pendingEditEntries) formData.append(key, value);
    formData.set("transactionId", transaction?.id ?? "");
    formData.set("installmentScope", installmentScope);
    startTransition(async () => {
      try {
        await updateTransactionAction(formData);
        setScopeDialogOpen(false);
        onSaved?.();
      } catch (error) {
        setFeedback(
          error instanceof Error
            ? error.message
            : "Não foi possível atualizar o parcelamento.",
        );
      }
    });
  }

  return (
    <>
      <form
        onSubmit={handleSubmit}
        className="grid min-w-0 gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
      >
        {transaction?.id && (
          <input type="hidden" name="transactionId" value={transaction.id} />
        )}
        {transaction?.id && transaction.mode === "installment" && (
          <input
            type="hidden"
            name="installmentScope"
            value={installmentScope}
          />
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">
            {transaction ? "Editar lançamento" : "Novo lançamento"}
          </h2>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={isPending}
              className="text-sm text-[var(--muted)]"
            >
              Cancelar
            </button>
          )}
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          {!transaction && (
            <label className="grid min-w-0 gap-1.5 text-sm sm:col-span-2">
              Tipo de lançamento
              <select
                name="mode"
                value={mode}
                onChange={(event) => setMode(event.target.value as typeof mode)}
                className={fieldClass}
              >
                <option value="single">Único</option>
                <option value="installment">Parcelado</option>
                <option value="recurring">Recorrente / fixo</option>
              </select>
            </label>
          )}
          <label className="grid min-w-0 gap-1.5 text-sm">
            Tipo
            <select
              name="type"
              value={type}
              onChange={(event) =>
                setType(event.target.value as TransactionType)
              }
              className={fieldClass}
            >
              <option value="expense">Despesa</option>
              <option value="income">Receita</option>
            </select>
          </label>
          <label className="grid min-w-0 gap-1.5 text-sm">
            {mode === "installment" && !transaction
              ? "Valor total (R$)"
              : "Valor (R$)"}
            <input
              name="amount"
              required
              inputMode="decimal"
              defaultValue={
                transaction
                  ? (transaction.amountCents / 100).toFixed(2).replace(".", ",")
                  : ""
              }
              placeholder="0,00"
              className={fieldClass}
            />
          </label>
          <label className="grid min-w-0 gap-1.5 text-sm">
            Descrição
            <input
              name="description"
              required
              maxLength={120}
              defaultValue={transaction?.description}
              placeholder={type === "income" ? "Ex.: Salário" : "Ex.: Mercado"}
              className={fieldClass}
            />
          </label>
          <label className="grid min-w-0 gap-1.5 text-sm">
            Data{" "}
            {mode === "installment" && !transaction
              ? "(1ª parcela)"
              : mode === "recurring" && !transaction
                ? "(início)"
                : ""}
            <input
              name="date"
              type="date"
              required
              value={date}
              onChange={(event) => {
                const nextDate = event.target.value;
                setDate(nextDate);
                if (nextDate > today()) setStatus("pending");
              }}
              className={fieldClass}
            />
          </label>
          <label className="grid min-w-0 gap-1.5 text-sm">
            Conta
            <select
              name="accountId"
              required
              defaultValue={transaction?.accountId ?? accounts[0]?.id ?? ""}
              className={fieldClass}
            >
              <option value="" disabled>
                Selecione uma conta
              </option>
              {accounts.map((account) => (
                <option
                  key={account.id}
                  value={account.id}
                  disabled={Boolean(account.isArchived && account.id !== transaction?.accountId)}
                >
                  {account.name}{account.isArchived ? " · Arquivada" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="grid min-w-0 gap-1.5 text-sm">
            Categoria
            <select
              name="categoryId"
              required
              key={type}
              defaultValue={
                transaction?.type === type ? transaction.categoryId : ""
              }
              className={fieldClass}
            >
              <option value="" disabled>
                Selecione uma categoria
              </option>
              {options.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          {mode !== "recurring" && (
            <label className="grid min-w-0 gap-1.5 text-sm">
              Status
              <select
                name="status"
                value={isFutureDate ? "pending" : status}
                onChange={(event) =>
                  setStatus(event.target.value as TransactionStatus)
                }
                className={fieldClass}
              >
                <option value="settled" disabled={isFutureDate}>
                  {type === "income" ? "Recebido" : "Pago / efetivado"}
                </option>
                <option value="pending">Pendente</option>
              </select>
              {isFutureDate && (
                <span className="text-xs text-[var(--muted)]">
                  Movimentações futuras são automaticamente pendentes.
                </span>
              )}
            </label>
          )}
          {!transaction && mode === "installment" && (
            <label className="grid min-w-0 gap-1.5 text-sm">
              Quantidade de parcelas
              <input
                name="count"
                type="number"
                min={2}
                max={60}
                defaultValue={2}
                required
                className={fieldClass}
              />
            </label>
          )}
          {!transaction && mode === "recurring" && (
            <label className="grid min-w-0 gap-1.5 text-sm">
              Frequência
              <select
                name="interval"
                defaultValue="monthly"
                className={fieldClass}
              >
                <option value="weekly">Semanal</option>
                <option value="fortnightly">Quinzenal</option>
                <option value="monthly">Mensal</option>
                <option value="yearly">Anual</option>
              </select>
            </label>
          )}
          <label className="grid min-w-0 gap-1.5 text-sm sm:col-span-2">
            Observações (opcional)
            <textarea
              name="notes"
              maxLength={500}
              defaultValue={transaction?.notes}
              rows={2}
              className={`${fieldClass} resize-y`}
            />
          </label>
        </div>
        {feedback && (
          <p
            role="status"
            className={`text-sm ${feedback.includes("sucesso") || feedback.includes("atualizado") ? "text-[var(--green)]" : "text-[var(--red)]"}`}
          >
            {feedback}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <button
            disabled={isPending || !accounts.length || !options.length}
            className="rounded-xl bg-[var(--green)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {isPending
              ? "Salvando..."
              : transaction
                ? "Salvar alterações"
                : "Cadastrar lançamento"}
          </button>
        </div>
      </form>
      {scopeDialogOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isPending)
              setScopeDialogOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="installment-edit-scope-title"
            className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl"
          >
            <h3 id="installment-edit-scope-title" className="font-semibold">
              Como deseja aplicar as alterações?
            </h3>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Escolha quais parcelas deste parcelamento serão atualizadas.
            </p>
            <div className="mt-4 grid gap-2">
              <label className="flex cursor-pointer gap-3 rounded-xl border border-[var(--border)] p-3">
                <input
                  type="radio"
                  name="installment-edit-scope"
                  checked={installmentScope === "single"}
                  onChange={() => setInstallmentScope("single")}
                />
                <span>
                  <b className="block text-sm">Somente esta parcela</b>
                  <small className="text-[var(--muted)]">
                    Altera apenas a parcela selecionada.
                  </small>
                </span>
              </label>
              <label className="flex cursor-pointer gap-3 rounded-xl border border-[var(--border)] p-3">
                <input
                  type="radio"
                  name="installment-edit-scope"
                  checked={installmentScope === "future"}
                  onChange={() => setInstallmentScope("future")}
                />
                <span>
                  <b className="block text-sm">Esta e as próximas</b>
                  <small className="text-[var(--muted)]">
                    Altera a parcela selecionada e as posteriores.
                  </small>
                </span>
              </label>
              <label className="flex cursor-pointer gap-3 rounded-xl border border-[var(--border)] p-3">
                <input
                  type="radio"
                  name="installment-edit-scope"
                  checked={installmentScope === "all"}
                  onChange={() => setInstallmentScope("all")}
                />
                <span>
                  <b className="block text-sm">Todas as parcelas</b>
                  <small className="text-[var(--muted)]">
                    Inclui parcelas já efetivadas.
                  </small>
                </span>
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setScopeDialogOpen(false)}
                className="rounded-xl border border-[var(--border)] px-3 py-2 text-sm"
              >
                Voltar à edição
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={confirmInstallmentEdit}
                className="rounded-xl bg-[var(--green)] px-4 py-2 text-sm font-semibold text-white"
              >
                {isPending ? "Aplicando..." : "Confirmar alterações"}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
