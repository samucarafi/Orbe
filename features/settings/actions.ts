"use server";
import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongodb";
import User from "@/models/User";
import { revalidatePath } from "next/cache";
export async function updateProfileAction(formData: FormData) {
 const session = await auth(); if (!session?.user?.id) throw new Error("Sessão expirada.");
 const name = String(formData.get("name") ?? "").trim(); if (name.length < 2 || name.length > 120) throw new Error("Informe um nome entre 2 e 120 caracteres.");
 await connectMongo(); const result = await User.updateOne({ _id: session.user.id }, { $set: { name } }); if (!result.matchedCount) throw new Error("Usuário não encontrado."); revalidatePath("/settings"); revalidatePath("/");
}
