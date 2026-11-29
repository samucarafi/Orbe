import { AppShell } from "@/components/layout/app-shell";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { connectMongo } from "@/lib/mongodb";
import Transaction from "@/models/Transaction";
import Category from "@/models/Category";
import PlanningPlan from "@/models/PlanningPlan";
import InvestmentAsset from "@/models/InvestmentAsset";
import InvestmentWallet from "@/models/InvestmentWallet";
import InvestmentContribution from "@/models/InvestmentContribution";
import { BarChart3, TrendingDown, TrendingUp, Wallet, BriefcaseBusiness, ChartNoAxesCombined } from "lucide-react";
const money = (value: number) => (value / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export async function ReportsPageContent() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  await connectMongo();
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const [transactions, categories, plan, assets, wallet, contributions] = await Promise.all([
    Transaction.find({ userId: session.user.id, date: { $gte: from, $lte: now }, status: { $in: ["settled", "realized"] } }).lean(),
    Category.find({ userId: session.user.id }).lean(),
    PlanningPlan.findOne({ userId: session.user.id, month: monthKey }).lean(),
    InvestmentAsset.find({ userId: session.user.id, active: true }).lean(),
    InvestmentWallet.findOne({ userId: session.user.id }).lean(),
    InvestmentContribution.find({ userId: session.user.id, status: "settled", date: { $gte: monthStart, $lte: now } }).lean(),
  ]);
  const monthly = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const items = transactions.filter((item) => { const value = new Date(item.date); return value.getFullYear() === date.getFullYear() && value.getMonth() === date.getMonth(); });
    const income = items.filter((item) => item.type === "income").reduce((sum, item) => sum + item.amountCents, 0);
    const expense = items.filter((item) => item.type === "expense").reduce((sum, item) => sum + item.amountCents, 0);
    return { key, label: date.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""), income, expense, net: income - expense };
  });
  const income = monthly.reduce((sum, item) => sum + item.income, 0);
  const expense = monthly.reduce((sum, item) => sum + item.expense, 0);
  const max = Math.max(1, ...monthly.flatMap((item) => [item.income, item.expense]));
  const byCategory = categories.filter((category) => category.type === "expense").map((category) => ({ id: String(category._id), name: category.name, total: transactions.filter((item) => String(item.categoryId) === String(category._id) && item.type === "expense").reduce((sum, item) => sum + item.amountCents, 0) })).filter((item) => item.total > 0).sort((a, b) => b.total - a.total).slice(0, 8);
  const investedTotal = assets.reduce((sum, asset) => sum + (asset.marketValueCents ?? asset.investedCents ?? 0), 0);
  const monthlyContributions = contributions.reduce((sum, item) => sum + item.amountCents, 0);
  const planRows = (plan?.allocations ?? []).map((allocation) => {
    const category = categories.find((item) => String(item._id) === String(allocation.categoryId));
    const limitCents = allocation.mode === "amount" ? allocation.amountCents : Math.round((plan?.incomeCents ?? 0) * allocation.percentageBps / 10000);
    const spentCents = transactions.filter((item) => item.type === "expense" && String(item.categoryId) === String(allocation.categoryId) && new Date(item.date) >= monthStart).reduce((sum, item) => sum + item.amountCents, 0);
    return { id: String(allocation.categoryId), name: category?.name ?? "Categoria", limitCents, spentCents };
  }).filter((item) => item.limitCents > 0).sort((a, b) => b.spentCents / b.limitCents - a.spentCents / a.limitCents);
  const investmentTarget = plan ? (plan.investmentMode === "amount" ? plan.investmentAmountCents ?? 0 : Math.round(plan.incomeCents * (plan.investmentPercentageBps ?? 0) / 10000)) : 0;
  const categoryMax = Math.max(1, ...byCategory.map((item) => item.total));
  return <AppShell><div className="space-y-7">
    <header><p className="text-xs font-semibold uppercase tracking-[.16em] text-[var(--green)]">Visão analítica</p><h1 className="mt-2 text-3xl font-semibold">Relatórios</h1><p className="mt-2 text-sm text-[var(--muted)]">Acompanhe fluxo financeiro, orçamento por categoria e evolução da carteira de investimentos.</p></header>
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><div className="flex items-center gap-2 text-xs text-[var(--muted)]"><TrendingUp size={15}/>Receitas · 6 meses</div><p className="mt-2 text-2xl font-semibold">{money(income)}</p></div>
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><div className="flex items-center gap-2 text-xs text-[var(--muted)]"><TrendingDown size={15}/>Despesas · 6 meses</div><p className="mt-2 text-2xl font-semibold">{money(expense)}</p></div>
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><div className="flex items-center gap-2 text-xs text-[var(--muted)]"><Wallet size={15}/>Resultado líquido</div><p className={`mt-2 text-2xl font-semibold ${income - expense >= 0 ? "text-[var(--green)]" : "text-rose-500"}`}>{money(income - expense)}</p></div>
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><div className="flex items-center gap-2 text-xs text-[var(--muted)]"><BriefcaseBusiness size={15}/>Patrimônio investido</div><p className="mt-2 text-2xl font-semibold">{money(investedTotal)}</p><p className="mt-1 text-[10px] text-[var(--muted)]">+ {money(wallet?.availableCents ?? 0)} disponíveis para alocar</p></div>
    </section>
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(300px,.8fr)]">
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><div className="flex items-center gap-2"><BarChart3 size={18}/><h2 className="font-semibold">Fluxo mensal</h2></div><div className="mt-6 flex h-64 items-end justify-around gap-3 border-b border-[var(--border)] pb-2">{monthly.map((item) => <div key={item.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"><div className="flex h-[88%] w-full items-end justify-center gap-1"><div title={`Receitas ${money(item.income)}`} className="w-[42%] max-w-8 rounded-t-md bg-emerald-500/80" style={{ height: `${Math.max(2, item.income / max * 100)}%` }}/><div title={`Despesas ${money(item.expense)}`} className="w-[42%] max-w-8 rounded-t-md bg-rose-500/75" style={{ height: `${Math.max(2, item.expense / max * 100)}%` }}/></div><span className="text-[10px] capitalize text-[var(--muted)]">{item.label}</span></div>)}</div><div className="mt-4 flex gap-4 text-[11px] text-[var(--muted)]"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-emerald-500"/>Receitas</span><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-rose-500"/>Despesas</span></div></section>
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><h2 className="font-semibold">Despesas por categoria</h2><p className="mt-1 text-xs text-[var(--muted)]">Categorias com maior volume nos últimos seis meses.</p><div className="mt-5 space-y-4">{byCategory.length ? byCategory.map((item) => <div key={item.id}><div className="mb-1.5 flex justify-between gap-2 text-xs"><span>{item.name}</span><b>{money(item.total)}</b></div><div className="h-2 overflow-hidden rounded-full bg-[var(--soft)]"><div className="h-full rounded-full bg-[var(--green)]" style={{ width: `${Math.max(3, item.total / categoryMax * 100)}%` }}/></div></div>) : <p className="py-8 text-center text-sm text-[var(--muted)]">Sem despesas efetivadas no período.</p>}</div></section>
    </div>
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">Planejamento · mês atual</h2><p className="mt-1 text-xs text-[var(--muted)]">Comparação entre limites definidos e despesas efetivadas.</p></div><span className="text-xs text-[var(--muted)]">Aportes no mês: <b className="text-[var(--text)]">{money(monthlyContributions)}</b>{investmentTarget > 0 ? ` · Meta de investimento: ${money(investmentTarget)}` : ""}</span></div>{planRows.length ? <div className="mt-5 grid gap-4 md:grid-cols-2">{planRows.map((item) => { const percent = Math.round(item.spentCents / item.limitCents * 100); return <div key={item.id}><div className="mb-1.5 flex justify-between gap-2 text-xs"><span>{item.name}</span><b>{money(item.spentCents)} / {money(item.limitCents)}</b></div><div className="h-2 overflow-hidden rounded-full bg-[var(--soft)]"><div className={`h-full rounded-full ${percent >= 100 ? "bg-rose-500" : percent >= 85 ? "bg-amber-500" : "bg-[var(--green)]"}`} style={{ width: `${Math.min(100, percent)}%` }}/></div></div>; })}</div> : <p className="py-8 text-center text-sm text-[var(--muted)]">Ainda não há limites definidos no planejamento deste mês.</p>}</section>
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><div className="flex items-center gap-2"><ChartNoAxesCombined size={18}/><h2 className="font-semibold">Detalhamento mensal</h2></div><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm"><thead className="text-xs text-[var(--muted)]"><tr><th className="pb-3 font-medium">Mês</th><th className="pb-3 font-medium">Receitas</th><th className="pb-3 font-medium">Despesas</th><th className="pb-3 text-right font-medium">Resultado</th></tr></thead><tbody>{monthly.map((item) => <tr key={item.key} className="border-t border-[var(--border)]"><td className="py-3 capitalize">{new Date(`${item.key}-02T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</td><td className="py-3 text-emerald-600">{money(item.income)}</td><td className="py-3 text-rose-500">{money(item.expense)}</td><td className={`py-3 text-right font-semibold ${item.net >= 0 ? "text-[var(--green)]" : "text-rose-500"}`}>{money(item.net)}</td></tr>)}</tbody></table></div></section>
    <p className="text-[11px] text-[var(--muted)]">Os relatórios consideram apenas movimentações efetivadas. Aportes e aplicações são transferências patrimoniais, não despesas de consumo. O ORBE não consulta automaticamente corretoras ou cotações.</p>
  </div></AppShell>;
}
