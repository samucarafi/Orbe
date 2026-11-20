"use server";

import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongodb";
import Account from "@/models/Account";
import { accountSchema } from "@/validations/account";
import { revalidatePath } from "next/cache";


function decimalToCents(value: FormDataEntryValue | null): number {
  const source = String(value ?? "0").trim().replace(/\s/g, "");
  const raw = source.includes(",") ? source.replace(/\./g, "").replace(",", ".") : source;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return Number.NaN;
  return Math.round(parsed * 100);
}


function formToInput(formData: FormData) {
  return {
    name: String(formData.get("name") ?? "").trim(),
    institution: String(formData.get("institution") ?? "").trim() || undefined,
    type: String(formData.get("type") ?? "checking"),
    initialBalanceCents: decimalToCents(formData.get("initialBalance")),
    currency: "BRL",
    color: String(formData.get("color") ?? "#64748b"),
    icon: String(formData.get("icon") ?? "").trim() || undefined,
  };
}


async function getUserId() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Sessão expirada. Entre novamente.");
  return session.user.id;
}


export async function createAccountAction(formData: FormData) {
  const userId = await getUserId();
  const parsed = accountSchema.safeParse(formToInput(formData));
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos.");

  await connectMongo();
  await Account.create({ ...parsed.data, userId });
  revalidatePath("/accounts");
}


export async function updateAccountAction(formData: FormData) {
  const userId = await getUserId();
  const accountId = String(formData.get("accountId") ?? "");
  const parsed = accountSchema.safeParse(formToInput(formData));
  if (!accountId || !parsed.success) throw new Error(parsed.success ? "Conta inválida." : parsed.error.issues[0]?.message);

  await connectMongo();
  const result = await Account.updateOne(
    { _id: accountId, userId, isArchived: false },
    { $set: parsed.data },
  );
  if (!result.matchedCount) throw new Error("Conta não encontrada.");
  revalidatePath("/accounts");
}


export async function archiveAccountAction(formData: FormData) {
  const userId = await getUserId();
  const accountId = String(formData.get("accountId") ?? "");
  if (!accountId) throw new Error("Conta inválida.");

  await connectMongo();
  await Account.updateOne({ _id: accountId, userId }, { $set: { isArchived: true } });
  revalidatePath("/accounts");
}
