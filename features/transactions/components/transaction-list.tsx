"use client";

import { useState, useTransition } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { deleteTransactionAction } from "../actions";
import {
  TransactionForm,
  type TransactionFormData,
  type TransactionOption,
  type AccountOption,
} from "./transaction-form";
import type { TransactionType } from "@/models/Transaction";

type Item = TransactionFormData & {
  categoryName: string;
  accountName: string;
};


function money(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}


function dateLabel(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR");
}


export function TransactionList({
  items,
  accounts,
  categories,
}: {
  items: Item[];
  accounts: AccountOption[];
  categories: TransactionOption[];
}) {
  const [filter, setFilter] = useState<"all" | TransactionType>("all");
  const [editing, setEditing] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const filtered = items.filter(
    (item) => filter === "all" || item.type === filter,
  );


  function handleDelete(id: string) {
    if (!window.confirm("Excluir este lançamento? Essa ação não poderá ser desfeita.")) {
      return;
    }

    const data = new FormData();
    data.set("transactionId", id);

    startTransition(async () => {
      await deleteTransactionAction(data);
    });
  }


  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Histórico</h2>
        <div className="flex gap-1 rounded-xl bg-[var(--soft)] p-1">
          <button
            onClick={() => setFilter("all")}
            className={`rounded-lg px-3 py-1.5 text-xs ${filter === "all" ? "bg-[var(--surface)] shadow-sm" : "text-[var(--muted)]"}`}
          >
            Todos
          </button>
          <button
            onClick={() => setFilter("income")}
            className={`rounded-lg px-3 py-1.5 text-xs ${filter === "income" ? "bg-[var(--surface)] shadow-sm" : "text-[var(--muted)]"}`}
          >
            Receitas
          </button>
          <button
            onClick={() => setFilter("expense")}
            className={`rounded-lg px-3 py-1.5 text-xs ${filter === "expense" ? "bg-[var(--surface)] shadow-sm" : "text-[var(--muted)]"}`}
          >
            Despesas
          </button>
        </div>
      </div>


      {!filtered.length ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] p-8 text-center text-sm text-[var(--muted)]">
          Nenhum lançamento encontrado.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
          <div className="divide-y divide-[var(--border)]">
            {filtered.map((item) => {
              if (editing === item.id) {
                return (
                  <div key={item.id} className="p-3 sm:p-4">
                    <TransactionForm
                      accounts={accounts}
                      categories={categories}
                      transaction={item}
                      onCancel={() => setEditing(null)}
                      onSaved={() => setEditing(null)}
                    />
                  </div>
                );
              }


              return (
                <article
                  key={item.id}
                  className="flex min-w-0 items-center gap-3 p-3 sm:p-4"
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.type === "income" ? "bg-emerald-500/10 text-emerald-600" : "bg-rose-500/10 text-rose-600"}`}
                  >
                    {item.type === "income" ? "↙" : "↗"}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="break-words text-sm font-medium">
                      {item.description}
                    </div>
                    <div className="mt-0.5 break-words text-xs text-[var(--muted)]">
                      {dateLabel(item.date)} · {item.categoryName} · {item.accountName}
                    </div>
                    {item.notes && (
                      <div className="mt-1 line-clamp-2 text-xs text-[var(--muted)]">
                        {item.notes}
                      </div>
                    )}
                  </div>

                  <div className="shrink-0 text-right">
                    <div
                      className={`text-sm font-semibold ${item.type === "income" ? "text-emerald-600" : "text-rose-600"}`}
                    >
                      {item.type === "income" ? "+" : "−"}
                      {money(item.amountCents)}
                    </div>
                    <div className="mt-1 flex justify-end gap-1">
                      <button
                        type="button"
                        title="Editar"
                        onClick={() => setEditing(item.id ?? null)}
                        className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--soft)]"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        title="Excluir"
                        disabled={isPending}
                        onClick={() => item.id && handleDelete(item.id)}
                        className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--soft)] disabled:opacity-50"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
