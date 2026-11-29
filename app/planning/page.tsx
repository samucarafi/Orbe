import { Suspense } from "react";
import { Types } from "mongoose";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongodb";
import Category from "@/models/Category";
import PlanningPlan from "@/models/PlanningPlan";
import { AppShell } from "@/components/layout/app-shell";
import { PlanningWorkspace } from "@/features/planning/planning-workspace";
async function PlanningContent() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  await connectMongo();
  const defaultExpenseCategories = ["Moradia", "Alimentação", "Transporte", "Saúde", "Lazer", "Educação", "Compras", "Outros"];
  for (const name of defaultExpenseCategories) {
    await Category.updateOne({ userId: session.user.id, type: "expense", name }, { $setOnInsert: { userId: new Types.ObjectId(session.user.id), type: "expense", name, color: "#64748b", isDefault: true } }, { upsert: true });
  }
  const [categoryDocs, allCategoryDocs, planDocs] = await Promise.all([
    Category.find({ userId: session.user.id, type: "expense" }).sort({ name: 1 }).lean(),
    Category.find({ userId: session.user.id }).sort({ type: 1, name: 1 }).lean(),
    PlanningPlan.find({ userId: session.user.id }).sort({ month: -1 }).limit(24).lean(),
  ]);
  const currentDate = new Date();
  const initialMonth = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}`;
  const categories = categoryDocs.map((category) => ({ id: String(category._id), name: category.name }));
  const allCategories = allCategoryDocs.map((category) => ({ id: String(category._id), name: category.name, type: category.type as "income" | "expense" }));
  const plans = planDocs.map((plan) => ({
    month: plan.month,
    incomeMode: plan.incomeMode as "fixed" | "variable",
    incomeCents: plan.incomeCents,
    investmentMode: plan.investmentMode as "amount" | "percent",
    investmentAmountCents: plan.investmentAmountCents ?? 0,
    investmentPercentageBps: plan.investmentPercentageBps ?? 0,
    allocations: plan.allocations.map((item) => ({ categoryId: String(item.categoryId), mode: item.mode as "amount" | "percent", amountCents: item.amountCents, percentageBps: item.percentageBps })),
  }));
  return <AppShell><PlanningWorkspace categories={categories} allCategories={allCategories} plans={plans} initialMonth={initialMonth}/></AppShell>;
}
export default function PlanningPage() {
  return <Suspense fallback={<div className="p-6 text-sm text-[var(--muted)]">Carregando planejamento...</div>}><PlanningContent/></Suspense>;
}
