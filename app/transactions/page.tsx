import { Suspense } from "react";
import { Types } from "mongoose";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongodb";
import Account from "@/models/Account";
import Category from "@/models/Category";
import Transaction from "@/models/Transaction";
import { AppShell } from "@/components/layout/app-shell";
import type { AccountOption, TransactionOption } from "@/features/transactions/components/transaction-form";
import { TransactionList } from "@/features/transactions/components/transaction-list";
const DEFAULT_CATEGORIES = { income: ["Salário", "Rendimentos", "Freelance", "Vendas", "Outros"], expense: ["Moradia", "Alimentação", "Transporte", "Saúde", "Lazer", "Educação", "Compras", "Outros"] } as const;
function dateToInput(date: Date) { return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`; }
function money(cents: number) { return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); }
function LoadingTransactions() { return <div className="p-6 text-sm text-[var(--muted)]">Carregando lançamentos...</div>; }
async function TransactionsContent() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  await connectMongo();
  const userId = session.user.id;
  const userObjectId = new Types.ObjectId(userId);
  for (const type of ["income", "expense"] as const) for (const name of DEFAULT_CATEGORIES[type]) {
    await Category.updateOne({ userId, type, name }, { $setOnInsert: { userId: userObjectId, type, name, color: "#64748b", isDefault: true } }, { upsert: true });
  }
  const [accountDocs, categoryDocs, transactionDocs] = await Promise.all([
    Account.find({ userId, isArchived: false }).sort({ name: 1 }).lean(),
    Category.find({ userId }).sort({ type: 1, name: 1 }).lean(),
    Transaction.find({ userId }).sort({ date: -1, createdAt: -1 }).limit(100).lean(),
  ]);
  const accounts: AccountOption[] = accountDocs.map((account) => ({ id: String(account._id), name: account.name }));
  const categories: TransactionOption[] = categoryDocs.map((category) => ({ id: String(category._id), name: category.name, type: category.type }));
  const accountNames = new Map(accounts.map((account) => [account.id, account.name]));
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
  const items = transactionDocs.map((transaction) => ({ id: String(transaction._id), description: transaction.description, type: transaction.type, amountCents: transaction.amountCents, accountId: String(transaction.accountId), categoryId: String(transaction.categoryId), date: dateToInput(new Date(transaction.date)), status: transaction.status ?? "settled", notes: transaction.notes ?? "", categoryName: categoryNames.get(String(transaction.categoryId)) ?? "Categoria removida", accountName: accountNames.get(String(transaction.accountId)) ?? "Conta arquivada" }));
  const settled = items.filter((item) => item.status === "settled");
  const pending = items.filter((item) => item.status === "pending");
  const income = settled.filter((item) => item.type === "income").reduce((sum, item) => sum + item.amountCents, 0);
  const expense = settled.filter((item) => item.type === "expense").reduce((sum, item) => sum + item.amountCents, 0);
  const pendingIncome = pending.filter((item) => item.type === "income").reduce((sum, item) => sum + item.amountCents, 0);
  const pendingExpense = pending.filter((item) => item.type === "expense").reduce((sum, item) => sum + item.amountCents, 0);
  return <AppShell><div className="space-y-6"><header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-semibold">Lançamentos</h1><p className="mt-1 text-sm text-[var(--muted)]">Histórico das movimentações. Você pode filtrar, editar ou excluir registros.</p></div></header>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"><p className="text-xs text-[var(--muted)]">Receitas efetivadas</p><p className="mt-1 text-lg font-semibold text-emerald-600">{money(income)}</p></div>
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"><p className="text-xs text-[var(--muted)]">Despesas efetivadas</p><p className="mt-1 text-lg font-semibold text-rose-600">{money(expense)}</p></div>
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"><p className="text-xs text-[var(--muted)]">Resultado efetivado</p><p className={`mt-1 text-lg font-semibold ${income - expense >= 0 ? "text-emerald-600" : "text-rose-600"}`}>{money(income - expense)}</p></div>
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"><p className="text-xs text-[var(--muted)]">Saldo pendente (líquido)</p><p className={`mt-1 text-lg font-semibold ${pendingIncome - pendingExpense >= 0 ? "text-emerald-600" : "text-amber-600"}`}>{money(pendingIncome - pendingExpense)}</p><p className="mt-1 text-xs text-[var(--muted)]">Receber {money(pendingIncome)} · Pagar {money(pendingExpense)}</p></div>
    </div>
    
    <TransactionList items={items} accounts={accounts} categories={categories}/></div></AppShell>;
}
export default function TransactionsPage() { return <Suspense fallback={<LoadingTransactions/>}><TransactionsContent/></Suspense>; }
