import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongodb";
import Account from "@/models/Account";
import Transaction from "@/models/Transaction";
import BalanceAdjustment from "@/models/BalanceAdjustment";
import InvestmentContribution from "@/models/InvestmentContribution";
import InvestmentOperation from "@/models/InvestmentOperation";
import { calculateAccountBalance } from "@/lib/finance";
import { AppShell } from "@/components/layout/app-shell";
import { AccountForm } from "@/features/accounts/components/account-form";
import { AccountCard } from "@/features/accounts/components/account-card";
import type { AccountType } from "@/models/Account";

function LoadingAccounts() {
  return <div className="p-6 text-sm text-[var(--muted)]">Carregando contas...</div>;
}

function formatMoney(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

async function AccountsContent() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  await connectMongo();
  const now = new Date();
  const [accounts, transactions, adjustments, contributions, investmentWithdrawals] = await Promise.all([
    Account.find({ userId: session.user.id }).sort({ isArchived: 1, name: 1 }).lean(),
    Transaction.find({ userId: session.user.id, date: { $lte: now } }).lean(),
    BalanceAdjustment.find({ userId: session.user.id, effectiveAt: { $lte: now } }).lean(),
    InvestmentContribution.find({ userId: session.user.id, status: "settled", transactionId: { $exists: false }, date: { $lte: now } }).lean(),
    InvestmentOperation.find({ userId: session.user.id, kind: "withdrawal", date: { $lte: now } }).lean(),
  ]);

  const accountValues = accounts.map((account) => {
    const accountTransactions = transactions.filter(
      (transaction) => String(transaction.accountId) === String(account._id),
    );
    const accountAdjustments = adjustments.filter(
      (adjustment) => String(adjustment.accountId) === String(account._id),
    );
    const adjustmentCents = accountAdjustments.reduce(
      (sum, adjustment) => sum + adjustment.deltaCents,
      0,
    );

    return {
      id: String(account._id),
      name: account.name,
      institution: account.institution ?? "",
      type: account.type as AccountType,
      initialBalanceCents: account.initialBalanceCents,
      currentBalanceCents: calculateAccountBalance(
        account.initialBalanceCents,
        accountTransactions,
        adjustmentCents,
      ) - contributions.filter((item) => String(item.accountId) === String(account._id)).reduce((sum, item) => sum + item.amountCents, 0)
        + investmentWithdrawals.filter((item) => String(item.accountId) === String(account._id)).reduce((sum, item) => sum + item.amountCents, 0),
      color: account.color,
      icon: account.icon ?? "",
      isArchived: Boolean(account.isArchived),
      adjustments: accountAdjustments.map((adjustment) => ({
        id: String(adjustment._id),
        deltaCents: adjustment.deltaCents,
        effectiveAt: new Date(adjustment.effectiveAt).toISOString(),
        note: adjustment.note ?? "",
      })),
    };
  });

  const activeAccounts = accountValues.filter((account) => !account.isArchived);
  const archivedAccounts = accountValues.filter((account) => account.isArchived);
  const activeTotalCents = activeAccounts.reduce(
    (sum, account) => sum + account.currentBalanceCents,
    0,
  );
  const archivedTotalCents = archivedAccounts.reduce(
    (sum, account) => sum + account.currentBalanceCents,
    0,
  );

  return (
    <AppShell>
      <div className="space-y-6">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-[var(--muted)]">Organização financeira</p>
            <h1 className="text-2xl font-semibold">Contas</h1>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Gerencie suas contas, acompanhe saldos e preserve o histórico financeiro.
            </p>
          </div>
          <AccountForm />
        </header>

        <section className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <p className="text-sm text-[var(--muted)]">Saldo em contas ativas</p>
            <p className="mt-1 text-2xl font-semibold">{formatMoney(activeTotalCents)}</p>
            <p className="mt-2 text-xs text-[var(--muted)]">
              {activeAccounts.length} {activeAccounts.length === 1 ? "conta ativa" : "contas ativas"}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <p className="text-sm text-[var(--muted)]">Saldo histórico arquivado</p>
            <p className="mt-1 text-2xl font-semibold">{formatMoney(archivedTotalCents)}</p>
            <p className="mt-2 text-xs text-[var(--muted)]">
              Preservado para consulta; não aceita novos lançamentos.
            </p>
          </div>
        </section>

        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold">Contas ativas</h2>
            <p className="text-xs text-[var(--muted)]">
              Disponíveis para novos lançamentos e ajustes de saldo.
            </p>
          </div>
          {activeAccounts.length ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {activeAccounts.map((account) => (
                <AccountCard key={account.id} account={account} />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[var(--border)] p-8 text-center">
              <h3 className="font-medium">Nenhuma conta ativa</h3>
              <p className="mt-2 text-sm text-[var(--muted)]">
                Cadastre uma conta ou restaure uma conta arquivada para voltar a movimentar seu dinheiro.
              </p>
            </div>
          )}
        </section>

        {archivedAccounts.length > 0 && (
          <section className="space-y-3">
            <div>
              <h2 className="text-base font-semibold">Contas arquivadas</h2>
              <p className="text-xs text-[var(--muted)]">
                O histórico e os saldos permanecem disponíveis. Restaure uma conta para voltar a utilizá-la.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {archivedAccounts.map((account) => (
                <AccountCard key={account.id} account={account} />
              ))}
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}

export default function AccountsPage() {
  return (
    <Suspense fallback={<LoadingAccounts />}>
      <AccountsContent />
    </Suspense>
  );
}
