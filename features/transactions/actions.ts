"use server";

import { Types } from "mongoose";
import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongodb";
import Account from "@/models/Account";
import Category from "@/models/Category";
import Transaction from "@/models/Transaction";
import { transactionSchema } from "@/validations/transaction";
import { revalidatePath } from "next/cache";

const DEFAULT_CATEGORIES = {
  income: ["Salário", "Rendimentos", "Freelance", "Vendas", "Outros"],
  expense: ["Moradia", "Alimentação", "Transporte", "Saúde", "Lazer", "Educação", "Compras", "Outros"],
} as const;
function decimalToCents(value: FormDataEntryValue | null): number {
  const source = String(value ?? "").trim().replace(/\s/g, "");
  const raw = source.includes(",") ? source.replace(/\./g, "").replace(",", ".") : source;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : Number.NaN;
}
function parseForm(formData: FormData) {
  return {
    description: String(formData.get("description") ?? "").trim(),
    type: String(formData.get("type") ?? "expense"),
    amountCents: decimalToCents(formData.get("amount")),
    accountId: String(formData.get("accountId") ?? ""),
    categoryId: String(formData.get("categoryId") ?? ""),
    date: String(formData.get("date") ?? ""),
    notes: String(formData.get("notes") ?? "").trim() || undefined,
  };
}
async function currentUserId() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Sessão expirada. Entre novamente.");
  return session.user.id;
}
async function validateRelations(userId: string, accountId: string, categoryId: string, type: string) {
  const [account, category] = await Promise.all([
    Account.findOne({ _id: accountId, userId, isArchived: false }).select("_id").lean(),
    Category.findOne({ _id: categoryId, userId, type }).select("_id").lean(),
  ]);
  if (!account) throw new Error("Conta inválida ou arquivada.");
  if (!category) throw new Error("Categoria inválida para este lançamento.");
}
export async function ensureDefaultCategoriesAction() {
  const userId = await currentUserId();
  await connectMongo();
  const userObjectId = new Types.ObjectId(userId);
  for (const type of ["income", "expense"] as const) {
    for (const name of DEFAULT_CATEGORIES[type]) {
      await Category.updateOne(
        { userId, type, name },
        { $setOnInsert: { userId: userObjectId, type, name, color: "#64748b", isDefault: true } },
        { upsert: true }
      );
    }
  }
}
export async function createTransactionAction(formData: FormData) {
  const userId = await currentUserId();
  const parsed = transactionSchema.safeParse(parseForm(formData));
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  await connectMongo();
  await validateRelations(userId, parsed.data.accountId, parsed.data.categoryId, parsed.data.type);
  await Transaction.create({ ...parsed.data, userId });
  revalidatePath("/transactions");
  revalidatePath("/accounts");
  revalidatePath("/");
}
export async function updateTransactionAction(formData: FormData) {
  const userId = await currentUserId();
  const transactionId = String(formData.get("transactionId") ?? "");
  const parsed = transactionSchema.safeParse(parseForm(formData));
  if (!transactionId || !parsed.success) throw new Error(parsed.success ? "Lançamento inválido." : parsed.error.issues[0]?.message);
  await connectMongo();
  await validateRelations(userId, parsed.data.accountId, parsed.data.categoryId, parsed.data.type);
  const result = await Transaction.updateOne({ _id: transactionId, userId }, { $set: parsed.data });
  if (!result.matchedCount) throw new Error("Lançamento não encontrado.");
  revalidatePath("/transactions");
  revalidatePath("/accounts");
  revalidatePath("/");
}
export async function deleteTransactionAction(formData: FormData) {
  const userId = await currentUserId();
  const transactionId = String(formData.get("transactionId") ?? "");
  if (!transactionId) throw new Error("Lançamento inválido.");
  await connectMongo();
  await Transaction.deleteOne({ _id: transactionId, userId });
  revalidatePath("/transactions");
  revalidatePath("/accounts");
  revalidatePath("/");
}
