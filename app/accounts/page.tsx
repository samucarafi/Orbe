import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongodb";
import Account from "@/models/Account";
import Transaction from "@/models/Transaction";
import BalanceAdjustment from "@/models/BalanceAdjustment";
import { calculateAccountBalance } from "@/lib/finance";
import { AppShell } from "@/components/layout/app-shell";
import { AccountForm } from "@/features/accounts/components/account-form";
import { AccountCard } from "@/features/accounts/components/account-card";
import type { AccountType } from "@/models/Account";


function LoadingAccounts() { return <div className="p-6 text-sm text-[var(--muted)]">Carregando contas...</div>; }
function formatMoney(cents: number) { return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); }


async function AccountsContent() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  await connectMongo();
  const now = new Date();
  const [accounts, transactions, adjustments] = await Promise.all([
    Account.find({ userId: session.user.id, isArchived: false }).sort({ createdAt: -1 }).lean(),
    Transaction.find({ userId: session.user.id, date: { $lte: now } }).lean(),
    BalanceAdjustment.find({ userId: session.user.id, effectiveAt: { $lte: now } }).lean(),
  ]);
  const accountValues = accounts.map((account) => {
    const accountTransactions = transactions.filter((transaction) => String(transaction.accountId) === String(account._id));
    const accountAdjustments = adjustments.filter((adjustment) => String(adjustment.accountId) === String(account._id));
    const adjustmentCents = accountAdjustments.reduce((sum, adjustment) => sum + adjustment.deltaCents, 0);
    return {
      id: String(account._id), name: account.name, institution: account.institution ?? "", type: account.type as AccountType,
      initialBalanceCents: account.initialBalanceCents,
      currentBalanceCents: calculateAccountBalance(account.initialBalanceCents, accountTransactions, adjustmentCents),
      color: account.color, icon: account.icon ?? "",
      adjustments: accountAdjustments.map((adjustment) => ({ id: String(adjustment._id), deltaCents: adjustment.deltaCents, effectiveAt: new Date(adjustment.effectiveAt).toISOString(), note: adjustment.note ?? "" })),
    };
  });
  const totalCents = accountValues.reduce((sum, account) => sum + account.currentBalanceCents, 0);
  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-semibold">Contas</h1><p className="mt-1 text-sm text-[var(--muted)]">Organize bancos, carteiras e contas de investimento.</p></div><AccountForm /></div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><p className="text-sm text-[var(--muted)]">Saldo total</p><p className="mt-1 text-2xl font-semibold">{formatMoney(totalCents)}</p><p className="mt-2 text-xs text-[var(--muted)]">Saldos atuais, considerando os lançamentos</p></div>
        {accountValues.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{accountValues.map(account => <AccountCard key={account.id} account={account}/>)}</div> : <div className="rounded-2xl border border-dashed border-[var(--border)] p-10 text-center"><h2 className="font-medium">Nenhuma conta cadastrada</h2><p className="mt-2 text-sm text-[var(--muted)]">Cadastre sua primeira conta para começar a organizar seu dinheiro.</p></div>}
      </div>
    </AppShell>
  );
}
export default function AccountsPage() { return <Suspense fallback={<LoadingAccounts/>}><AccountsContent/></Suspense>; }
