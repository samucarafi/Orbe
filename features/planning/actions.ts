"use server";
import { Types } from "mongoose";
import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongodb";
import Category from "@/models/Category";
import PlanningPlan from "@/models/PlanningPlan";
import { revalidatePath } from "next/cache";

function cents(value: unknown): number {
  const source = String(value ?? "").trim().replace(/\s/g, "");
  const normalized = source.includes(",") ? source.replace(/\./g, "").replace(",", ".") : source;
  const number = Number(normalized);
  return Number.isFinite(number) ? Math.round(number * 100) : Number.NaN;
}
async function owner() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Sessão expirada. Entre novamente.");
  return session.user.id;
}
export async function savePlanningPlanAction(formData: FormData) {
  const userId = await owner();
  const month = String(formData.get("month") ?? "");
  const incomeMode = String(formData.get("incomeMode") ?? "fixed");
  const incomeCents = cents(formData.get("income"));
  const investmentMode = String(formData.get("investmentMode") ?? "amount");
  const investmentValue = Number(formData.get("investmentValue") ?? 0);
  let allocations: unknown;
  try { allocations = JSON.parse(String(formData.get("allocations") ?? "[]")); }
  catch { throw new Error("Distribuição por categoria inválida."); }
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !["fixed", "variable"].includes(incomeMode) || !Number.isSafeInteger(incomeCents) || incomeCents < 0 || !["amount", "percent"].includes(investmentMode) || !Number.isFinite(investmentValue) || investmentValue < 0 || (investmentMode === "percent" && investmentValue > 100) || !Array.isArray(allocations) || allocations.length > 100) throw new Error("Confira o mês e a renda informados.");
  const normalized = allocations.map((item) => {
    const row = item as { categoryId?: unknown; mode?: unknown; value?: unknown };
    const categoryId = String(row.categoryId ?? "");
    const mode = String(row.mode ?? "amount");
    const value = Number(row.value);
    if (!Types.ObjectId.isValid(categoryId) || !["amount", "percent"].includes(mode) || !Number.isFinite(value) || value < 0) throw new Error("Existe uma distribuição inválida.");
    if (mode === "percent" && value > 100) throw new Error("O percentual por categoria não pode ultrapassar 100%.");
    const amountCents = mode === "amount" ? Math.round(value * 100) : 0;
    const percentageBps = mode === "percent" ? Math.round(value * 100) : 0;
    const computedCents = mode === "amount" ? amountCents : Math.round(incomeCents * percentageBps / 10000);
    if (!Number.isSafeInteger(amountCents) || !Number.isSafeInteger(computedCents)) throw new Error("O valor de uma categoria ultrapassa o limite permitido.");
    return { categoryId, mode, amountCents, percentageBps, computedCents };
  });
  if (new Set(normalized.map((row) => row.categoryId)).size !== normalized.length) throw new Error("Uma categoria foi informada mais de uma vez.");
  const investmentAmountCents = investmentMode === "amount" ? Math.round(investmentValue * 100) : 0;
  const investmentPercentageBps = investmentMode === "percent" ? Math.round(investmentValue * 100) : 0;
  const investmentTargetCents = investmentMode === "amount" ? investmentAmountCents : Math.round(incomeCents * investmentPercentageBps / 10000);
  const total = normalized.reduce((sum, row) => sum + row.computedCents, 0) + investmentTargetCents;
  if (!Number.isSafeInteger(investmentTargetCents) || !Number.isSafeInteger(total)) throw new Error("A distribuição ultrapassa o limite de valores permitido.");
  if (total > incomeCents) throw new Error("A distribuição ultrapassa a renda mensal. Ajuste os valores antes de salvar.");
  await connectMongo();
  const categoryIds = normalized.map((row) => new Types.ObjectId(row.categoryId));
  const validCount = await Category.countDocuments({ userId, _id: { $in: categoryIds }, type: "expense" });
  if (validCount !== categoryIds.length) throw new Error("Uma ou mais categorias não pertencem à sua conta ou não são categorias de despesa.");
  await PlanningPlan.findOneAndUpdate(
    { userId, month },
    { $set: { incomeMode, incomeCents, investmentMode, investmentAmountCents, investmentPercentageBps, allocations: normalized.map(({ categoryId, mode, amountCents, percentageBps }) => ({ categoryId: new Types.ObjectId(categoryId), mode, amountCents, percentageBps })) }, $setOnInsert: { userId: new Types.ObjectId(userId), month } },
    { upsert: true, new: true, runValidators: true },
  );
  revalidatePath("/planning"); revalidatePath("/"); revalidatePath("/reports");
}

export async function createCategoryAction(formData: FormData) {
  const userId = await owner();
  const name = String(formData.get("name") ?? "").trim().replace(/\s+/g, " ");
  const type = String(formData.get("type") ?? "expense") as "income" | "expense";
  const color = String(formData.get("color") ?? "#64748b");
  if (name.length < 2 || name.length > 50 || !["income", "expense"].includes(type) || !/^#[0-9a-fA-F]{6}$/.test(color)) {
    throw new Error("Informe um nome, tipo e cor válidos para a categoria.");
  }
  await connectMongo();
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const duplicate = await Category.findOne({ userId, type, name: { $regex: new RegExp(`^${escapedName}$`, "i") } }).select("_id").lean();
  if (duplicate) throw new Error("Já existe uma categoria com esse nome e tipo.");
  await Category.create({ userId: new Types.ObjectId(userId), name, type, color, isDefault: false });
  revalidatePath("/");
  revalidatePath("/planning");
  revalidatePath("/transactions");
  revalidatePath("/reports");
}
