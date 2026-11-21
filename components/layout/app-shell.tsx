import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongodb";
import Account from "@/models/Account";
import Category from "@/models/Category";
import { Types } from "mongoose";
import { AppShellClient } from "./app-shell-client";
import type { AccountOption, TransactionOption } from "@/features/transactions/components/transaction-form";
const DEFAULT_CATEGORIES = { income: ["Salário", "Rendimentos", "Freelance", "Vendas", "Outros"], expense: ["Moradia", "Alimentação", "Transporte", "Saúde", "Lazer", "Educação", "Compras", "Outros"] } as const;
export async function AppShell({ children }: { children: React.ReactNode }) {
  const session = await auth();
  let accounts: AccountOption[] = [];
  let categories: TransactionOption[] = [];
  if (session?.user?.id) {
    await connectMongo();
    const userId = session.user.id;
    const userObjectId = new Types.ObjectId(userId);
    for (const type of ["income", "expense"] as const) for (const name of DEFAULT_CATEGORIES[type]) {
      await Category.updateOne({ userId, type, name }, { $setOnInsert: { userId: userObjectId, type, name, color: "#64748b", isDefault: true } }, { upsert: true });
    }
    const [accountDocs, categoryDocs] = await Promise.all([Account.find({ userId, isArchived: false }).sort({ name: 1 }).lean(), Category.find({ userId }).sort({ type: 1, name: 1 }).lean()]);
    accounts = accountDocs.map((account) => ({ id: String(account._id), name: account.name }));
    categories = categoryDocs.map((category) => ({ id: String(category._id), name: category.name, type: category.type }));
  }
  return <AppShellClient accounts={accounts} categories={categories}>{children}</AppShellClient>;
}
