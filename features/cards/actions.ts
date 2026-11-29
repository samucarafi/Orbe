"use server";
import { Types } from "mongoose";
import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongodb";
import FinancialCard from "@/models/FinancialCard";
import { revalidatePath } from "next/cache";
function cents(value: FormDataEntryValue | null) { const raw = String(value ?? "").trim().replace(/\s/g, ""); const normalized = raw.includes(",") ? raw.replace(/\./g, "").replace(",", ".") : raw; const number = Number(normalized); return Number.isFinite(number) ? Math.round(number * 100) : NaN; }
async function owner() { const session = await auth(); if (!session?.user?.id) throw new Error("Sessão expirada."); return session.user.id; }
export async function createCardAction(formData: FormData) {
 const userId = await owner(); const name = String(formData.get("name") ?? "").trim(); const brand = String(formData.get("brand") ?? ""); const lastFour = String(formData.get("lastFour") ?? ""); const limitCents = cents(formData.get("limit")); const closingDay = Number(formData.get("closingDay")); const dueDay = Number(formData.get("dueDay")); const color = String(formData.get("color") ?? "#334155");
 if (!name || name.length > 60 || !["Visa","Mastercard","Elo","American Express","Hipercard","Outro"].includes(brand) || !/^\d{4}$/.test(lastFour) || !Number.isSafeInteger(limitCents) || limitCents <= 0 || !Number.isInteger(closingDay) || closingDay < 1 || closingDay > 31 || !Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31 || !/^#[0-9a-fA-F]{6}$/.test(color)) throw new Error("Confira os dados do cartão.");
 await connectMongo(); await FinancialCard.create({ userId, name, brand, lastFour, limitCents, closingDay, dueDay, color }); revalidatePath("/cards");
}
export async function deleteCardAction(formData: FormData) { const userId = await owner(); const id = String(formData.get("cardId") ?? ""); if (!Types.ObjectId.isValid(id)) throw new Error("Cartão inválido."); await connectMongo(); const result = await FinancialCard.deleteOne({ _id: id, userId }); if (!result.deletedCount) throw new Error("Cartão não encontrado."); revalidatePath("/cards"); }
export async function updateCardAction(formData: FormData) {
 const userId = await owner(); const cardId = String(formData.get("cardId") ?? ""); const name = String(formData.get("name") ?? "").trim(); const brand = String(formData.get("brand") ?? ""); const lastFour = String(formData.get("lastFour") ?? ""); const limitCents = cents(formData.get("limit")); const closingDay = Number(formData.get("closingDay")); const dueDay = Number(formData.get("dueDay")); const color = String(formData.get("color") ?? "#334155");
 if (!Types.ObjectId.isValid(cardId) || !name || name.length > 60 || !["Visa","Mastercard","Elo","American Express","Hipercard","Outro"].includes(brand) || !/^\d{4}$/.test(lastFour) || !Number.isSafeInteger(limitCents) || limitCents <= 0 || !Number.isInteger(closingDay) || closingDay < 1 || closingDay > 31 || !Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31 || !/^#[0-9a-fA-F]{6}$/.test(color)) throw new Error("Confira os dados do cartão.");
 await connectMongo(); const result = await FinancialCard.updateOne({ _id: cardId, userId, active: true }, { $set: { name, brand, lastFour, limitCents, closingDay, dueDay, color } }); if (!result.matchedCount) throw new Error("Cartão não encontrado."); revalidatePath("/cards");
}
