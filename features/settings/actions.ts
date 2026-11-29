"use server";
import bcrypt from "bcryptjs";
import { Types } from "mongoose";
import { auth, signOut } from "@/auth";
import { connectMongo } from "@/lib/mongodb";
import User from "@/models/User";
import Account from "@/models/Account";
import Category from "@/models/Category";
import Transaction from "@/models/Transaction";
import RecurringRule from "@/models/RecurringRule";
import BalanceAdjustment from "@/models/BalanceAdjustment";
import FinancialCard from "@/models/FinancialCard";
import FinancialGoal from "@/models/FinancialGoal";
import InvestmentAsset from "@/models/InvestmentAsset";
import InvestmentContribution from "@/models/InvestmentContribution";
import InvestmentOperation from "@/models/InvestmentOperation";
import InvestmentWallet from "@/models/InvestmentWallet";
import InvestmentRecurringRule from "@/models/InvestmentRecurringRule";
import PlanningPlan from "@/models/PlanningPlan";
import NotificationDevice from "@/models/NotificationDevice";
import { revalidatePath } from "next/cache";

async function currentUser() {
 const session = await auth();
 if (!session?.user?.id || !Types.ObjectId.isValid(session.user.id)) throw new Error("Sessão expirada. Entre novamente.");
 return session.user.id;
}
export async function updateProfileAction(formData: FormData) {
 const userId = await currentUser();
 const name = String(formData.get("name") ?? "").trim();
 if (name.length < 2 || name.length > 120) throw new Error("Informe um nome entre 2 e 120 caracteres.");
 await connectMongo();
 const result = await User.updateOne({ _id: userId }, { $set: { name } });
 if (!result.matchedCount) throw new Error("Usuário não encontrado.");
 revalidatePath("/settings"); revalidatePath("/");
}
export async function changePasswordAction(formData: FormData) {
 const userId = await currentUser();
 const currentPassword = String(formData.get("currentPassword") ?? "");
 const newPassword = String(formData.get("newPassword") ?? "");
 const confirmPassword = String(formData.get("confirmPassword") ?? "");
 if (newPassword.length < 8 || newPassword.length > 128) throw new Error("A nova senha deve ter entre 8 e 128 caracteres.");
 if (newPassword !== confirmPassword) throw new Error("A confirmação da nova senha não confere.");
 await connectMongo();
 const user = await User.findById(userId).select("+passwordHash");
 if (!user?.passwordHash) throw new Error("Não foi possível validar a senha desta conta.");
 if (!(await bcrypt.compare(currentPassword, user.passwordHash))) throw new Error("A senha atual está incorreta.");
 if (await bcrypt.compare(newPassword, user.passwordHash)) throw new Error("Escolha uma senha diferente da atual.");
 user.passwordHash = await bcrypt.hash(newPassword, 12);
 await user.save();
}
export async function deleteAccountAction(formData: FormData) {
 const userId = await currentUser();
 const confirmation = String(formData.get("confirmation") ?? "").trim();
 const password = String(formData.get("password") ?? "");
 if (confirmation !== "EXCLUIR MINHA CONTA") throw new Error("Digite EXCLUIR MINHA CONTA para confirmar.");
 await connectMongo();
 const user = await User.findById(userId).select("+passwordHash");
 if (!user?.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) throw new Error("Senha incorreta. A conta não foi excluída.");
 // Remoção por proprietário em todas as coleções pertencentes ao usuário.
 const owner = { userId: new Types.ObjectId(userId) };
 const mongoSession = await User.startSession();
 try {
  await mongoSession.withTransaction(async () => {
   const opts = { session: mongoSession };
   await Transaction.deleteMany(owner, opts);
   await Account.deleteMany(owner, opts);
   await Category.deleteMany(owner, opts);
   await RecurringRule.deleteMany(owner, opts);
   await BalanceAdjustment.deleteMany(owner, opts);
   await FinancialCard.deleteMany(owner, opts);
   await FinancialGoal.deleteMany(owner, opts);
   await InvestmentAsset.deleteMany(owner, opts);
   await InvestmentContribution.deleteMany(owner, opts);
   await InvestmentRecurringRule.deleteMany(owner, opts);
   await InvestmentOperation.deleteMany(owner, opts);
   await InvestmentWallet.deleteMany(owner, opts);
   await PlanningPlan.deleteMany(owner, opts);
   await NotificationDevice.deleteMany(owner, opts);
   await User.deleteOne({ _id: userId }, opts);
  });
 } finally { await mongoSession.endSession(); }
 await signOut({ redirectTo: "/login?accountDeleted=1" });
}
