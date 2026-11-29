"use client";

import { useState, useTransition } from "react";
import {
  Archive,
  BriefcaseBusiness,
  CircleEllipsis,
  Landmark,
  Pencil,
  PiggyBank,
  Wallet,
} from "lucide-react";
import type { AccountType } from "@/models/Account";
import { archiveAccountAction, restoreAccountAction } from "../actions";
import { AccountForm, type AccountFormValues } from "./account-form";
import { BalanceAdjustmentForm } from "./balance-adjustment-form";

const typeLabels: Record<AccountType, string> = {
  checking: "Conta corrente",
  savings: "Poupança",
  cash: "Dinheiro / carteira",
  investment: "Investimentos",
  other: "Outra conta",
};

const icons = {
  checking: Landmark,
  savings: PiggyBank,
  cash: Wallet,
  investment: BriefcaseBusiness,
  other: CircleEllipsis,
};

function formatMoney(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

type AccountCardData = AccountFormValues & {
  isArchived?: boolean;
  adjustments?: {
    id: string;
    deltaCents: number;
    effectiveAt: string;
    note?: string;
  }[];
};

export function AccountCard({ account }: { account: AccountCardData }) {
  const [editing, setEditing] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [pending, startTransition] = useTransition();
  const Icon = icons[account.type];

  function runAccountAction(
    action: (data: FormData) => Promise<void>,
    successMessage: string,
  ) {
    const data = new FormData();
    data.set("accountId", account.id ?? "");
    setFeedback("");
    startTransition(async () => {
      try {
        await action(data);
        setFeedback(successMessage);
      } catch (error) {
        setFeedback(
          error instanceof Error ? error.message : "Não foi possível concluir a ação.",
        );
      }
    });
  }

  if (editing && !account.isArchived) {
    return <AccountForm account={account} onCancel={() => setEditing(false)} />;
  }

  return (
    <article className="min-w-0 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow)]">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
            style={{
              backgroundColor: `${account.color}22`,
              color: account.color,
            }}
          >
            <Icon size={21} />
          </span>
          <div className="min-w-0">
            <h3 className="break-words font-semibold">{account.name}</h3>
            <p className="break-words text-xs text-[var(--muted)]">
              {account.institution || typeLabels[account.type]}
            </p>
            {account.isArchived && (
              <span className="mt-1 inline-flex rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-600">
                Arquivada · histórico preservado
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 gap-1">
          {!account.isArchived ? (
            <>
              <button
                type="button"
                title="Editar conta"
                onClick={() => setEditing(true)}
                className="rounded-lg p-2 text-[var(--muted)] hover:bg-[var(--soft)]"
              >
                <Pencil size={16} />
              </button>
              <button
                type="button"
                title="Arquivar conta"
                disabled={pending}
                onClick={() => {
                  if (
                    window.confirm(
                      `Arquivar a conta "${account.name}"? O histórico e o saldo serão preservados. Contas com recorrências ou movimentações pendentes precisam ser resolvidas antes.`,
                    )
                  ) {
                    runAccountAction(archiveAccountAction, "Conta arquivada.");
                  }
                }}
                className="rounded-lg p-2 text-[var(--muted)] hover:bg-[var(--soft)] disabled:opacity-50"
              >
                <Archive size={16} />
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                runAccountAction(restoreAccountAction, "Conta restaurada.")
              }
              className="rounded-lg px-3 py-2 text-xs font-semibold text-[var(--green)] hover:bg-[var(--green-soft)] disabled:opacity-50"
            >
              {pending ? "Aguarde..." : "Restaurar"}
            </button>
          )}
        </div>
      </div>

      <p className="mt-5 text-xs text-[var(--muted)]">Saldo atual</p>
      <p className="mt-1 break-words text-xl font-semibold">
        {formatMoney(account.currentBalanceCents ?? account.initialBalanceCents)}
      </p>
      <p className="mt-1 text-xs text-[var(--muted)]">
        Saldo inicial: {formatMoney(account.initialBalanceCents)}
      </p>
      <p className="mt-2 text-xs text-[var(--muted)]">{typeLabels[account.type]}</p>

      {!account.isArchived && (
        <button
          type="button"
          onClick={() => setAdjusting((value) => !value)}
          className="mt-3 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-medium hover:bg-[var(--soft)]"
        >
          {adjusting ? "Fechar ajuste" : "Ajustar saldo real"}
        </button>
      )}
      {adjusting && !account.isArchived && (
        <BalanceAdjustmentForm
          accountId={account.id ?? ""}
          currentBalanceCents={
            account.currentBalanceCents ?? account.initialBalanceCents
          }
          onCancel={() => setAdjusting(false)}
        />
      )}

      <button
        type="button"
        onClick={() => setHistoryOpen((value) => !value)}
        className="mt-2 text-xs font-medium text-[var(--green)]"
      >
        {historyOpen
          ? "Ocultar histórico de ajustes"
          : `Histórico de ajustes${account.adjustments?.length ? ` (${account.adjustments.length})` : ""}`}
      </button>

      {historyOpen && (
        <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--soft)] p-3">
          <p className="mb-2 text-xs font-semibold">Ajustes de saldo</p>
          {account.adjustments?.length ? (
            <div className="space-y-2">
              {account.adjustments
                .slice()
                .sort((a, b) => b.effectiveAt.localeCompare(a.effectiveAt))
                .map((adjustment) => (
                  <div
                    key={adjustment.id}
                    className="flex items-start justify-between gap-2 text-xs"
                  >
                    <div>
                      <p>
                        {new Date(adjustment.effectiveAt).toLocaleDateString("pt-BR")}
                      </p>
                      {adjustment.note && (
                        <p className="text-[var(--muted)]">{adjustment.note}</p>
                      )}
                    </div>
                    <span
                      className={`font-semibold ${adjustment.deltaCents >= 0 ? "text-emerald-600" : "text-rose-600"}`}
                    >
                      {adjustment.deltaCents >= 0 ? "+" : "−"}
                      {formatMoney(Math.abs(adjustment.deltaCents))}
                    </span>
                  </div>
                ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--muted)]">Nenhum ajuste registrado.</p>
          )}
        </div>
      )}

      {feedback && (
        <p role="status" className="mt-3 text-xs text-[var(--muted)]">
          {feedback}
        </p>
      )}
    </article>
  );
}
