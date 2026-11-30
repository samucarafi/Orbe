import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongodb";
import Account from "@/models/Account";
import InvestmentAsset from "@/models/InvestmentAsset";
import InvestmentContribution from "@/models/InvestmentContribution";
import InvestmentOperation from "@/models/InvestmentOperation";
import InvestmentWallet from "@/models/InvestmentWallet";
import InvestmentRecurringRule from "@/models/InvestmentRecurringRule";
import { AppShell } from "@/components/layout/app-shell";
import { allocateInvestmentAction, archiveAssetAction, redeemInvestmentAction, settleContributionAction, stopRecurringContributionAction, updateAssetValueAction, withdrawInvestmentCashAction, recordInvestmentReturnAction } from "@/features/investments/actions";
import { ArrowDownToLine, ArrowUpFromLine, BriefcaseBusiness, CircleDollarSign, Wallet } from "lucide-react";
import { OpenContributionButton } from "@/features/investments/components/open-contribution-button";
const money = (value: number) => (value / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const today = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`; };
const types: Record<string,string> = { fixed_income: "Renda fixa", stock: "Ações", fund: "Fundos", reit: "Fundos imobiliários", crypto: "Criptoativos", other: "Outros" };
function dateKey(date: Date) { return `${date.getUTCFullYear()}-${String(date.getUTCMonth()+1).padStart(2,"0")}-${String(date.getUTCDate()).padStart(2,"0")}`; }
function advanceDate(key: string, interval: string) {
  const [y,m,d] = key.split("-").map(Number); const date = new Date(Date.UTC(y,m-1,d,12));
  if (interval === "weekly") date.setUTCDate(date.getUTCDate()+7);
  else if (interval === "fortnightly") date.setUTCDate(date.getUTCDate()+14);
  else {
    const targetMonth = date.getUTCMonth() + (interval === "yearly" ? 12 : 1);
    const first = new Date(Date.UTC(date.getUTCFullYear(), targetMonth, 1, 12));
    const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth()+1, 0, 12)).getUTCDate();
    first.setUTCDate(Math.min(d,lastDay));
    return dateKey(first);
  }
  return dateKey(date);
}
async function syncRecurringContributions(userId: string) {
  const rules = await InvestmentRecurringRule.find({ userId, active: true }).lean();
  const todayKey = dateKey(new Date());
  for (const rule of rules) {
    let key = rule.startDate;
    const currentMonth = todayKey.slice(0, 7);
    let guard = 0;
    while (key.slice(0, 7) <= currentMonth && guard++ < 2400) {
      const date = new Date(`${key}T12:00:00.000Z`);
      await InvestmentContribution.updateOne(
        { recurringRuleId: rule._id, occurrenceKey: key },
        { $setOnInsert: { userId: rule.userId, accountId: rule.accountId, amountCents: rule.amountCents, date, notes: rule.notes, status: "pending", recurringRuleId: rule._id, occurrenceKey: key } },
        { upsert: true },
      );
      key = advanceDate(key, rule.interval);
    }
  }
}

async function syncSettledContributionMovements(userId: string) {
  const legacy = await InvestmentContribution.find({ userId, status: "settled", transactionId: { $exists: false } }).lean();
  if (!legacy.length) return;
  const Category = (await import("@/models/Category")).default;
  const Transaction = (await import("@/models/Transaction")).default;
  const category = await Category.findOneAndUpdate(
    { userId, type: "expense", name: "Investimentos" },
    { $setOnInsert: { userId, type: "expense", name: "Investimentos", color: "#0ea5e9", icon: "trending-up", isDefault: true } },
    { upsert: true, new: true },
  );
  for (const item of legacy) {
    const id = String(item._id);
    const movement = await Transaction.findOne({ userId, notes: { $regex: `ORBE_INVESTMENT_CONTRIBUTION:${id}` } }).select("_id").lean()
      ?? await Transaction.create({ userId, accountId: item.accountId, categoryId: category._id, type: "expense", description: "Aporte para investimentos", amountCents: item.amountCents, date: item.date, status: "settled", mode: "single", notes: `ORBE_INVESTMENT_CONTRIBUTION:${id}` });
    await InvestmentContribution.updateOne({ _id: item._id, userId, transactionId: { $exists: false } }, { $set: { transactionId: movement._id } });
  }
}

async function InvestmentsContent() {
  const session = await auth(); if (!session?.user?.id) redirect("/login"); await connectMongo();
  const userId = session.user.id;
  await InvestmentWallet.updateOne({ userId }, { $setOnInsert: { userId, availableCents: 0 } }, { upsert: true });
  await syncRecurringContributions(userId);
  await syncSettledContributionMovements(userId);
  const [wallet, accounts, assets, contributions, operations, recurringRules] = await Promise.all([
    InvestmentWallet.findOne({ userId }).lean(),
    Account.find({ userId, isArchived: { $ne: true } }).sort({ name: 1 }).lean(),
    InvestmentAsset.find({ userId, active: true }).sort({ createdAt: -1 }).lean(),
    InvestmentContribution.find({ userId }).sort({ date: -1 }).limit(500).lean(),
    InvestmentOperation.find({ userId }).sort({ date: -1 }).limit(500).lean(),
    InvestmentRecurringRule.find({ userId, active: true }).sort({ createdAt: -1 }).lean(),
  ]);
  const positions = assets.map((asset) => ({ ...asset, marketValue: asset.marketValueCents ?? asset.investedCents }));
  const investedTotal = positions.reduce((sum, item) => sum + item.marketValue, 0);
  const pendingContributions = contributions.filter((item) => item.status === "pending").reduce((sum, item) => sum + item.amountCents, 0);
  const operationLabel = (kind: string) => kind === "allocation" ? "Aplicação" : kind === "redemption" ? "Resgate" : kind === "dividend" ? "Dividendo recebido" : kind === "capital_gain" ? "Ganho de capital" : "Transferência para conta";
  const monthKeys = Array.from({ length: 12 }, (_, index) => { const date = new Date(); date.setDate(1); date.setMonth(date.getMonth() - (11 - index)); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`; });
  const monthlyInvestments = monthKeys.map((month) => {
    const contributionsInMonth = contributions.filter((item) => item.status === "settled" && dateKey(new Date(item.date)).slice(0, 7) === month).reduce((sum, item) => sum + item.amountCents, 0);
    const dividendsInMonth = operations.filter((item) => item.kind === "dividend" && dateKey(new Date(item.date)).slice(0, 7) === month).reduce((sum, item) => sum + item.amountCents, 0);
    const gainsInMonth = operations.filter((item) => item.kind === "capital_gain" && dateKey(new Date(item.date)).slice(0, 7) === month).reduce((sum, item) => sum + item.amountCents, 0);
    return { month, total: contributionsInMonth, returns: dividendsInMonth + gainsInMonth };
  });
  const maxMonthly = Math.max(1, ...monthlyInvestments.map((item) => item.total));
  return <AppShell><div className="space-y-7">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[.16em] text-[var(--green)]">Construção de patrimônio</p><h1 className="mt-2 text-3xl font-semibold">Investimentos</h1><p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">Registre aportes, acompanhe o dinheiro disponível e distribua entre seus ativos. Os aportes efetivados são descontados da conta bancária e não entram como despesa de consumo.</p></div><OpenContributionButton/></header>
    <section className="grid gap-3 sm:grid-cols-3"><div className="rounded-2xl border border-[var(--green)]/20 bg-[var(--green-soft)] p-5"><div className="flex items-center gap-2 text-xs text-[var(--muted)]"><Wallet size={15}/>Disponível para alocar</div><p className="mt-2 text-2xl font-semibold">{money(wallet?.availableCents ?? 0)}</p></div><div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><div className="flex items-center gap-2 text-xs text-[var(--muted)]"><BriefcaseBusiness size={15}/>Patrimônio alocado</div><p className="mt-2 text-2xl font-semibold">{money(investedTotal)}</p><p className="mt-1 text-[10px] text-[var(--muted)]">Usa o valor de mercado informado ou o custo líquido aplicado.</p></div><div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><div className="flex items-center gap-2 text-xs text-[var(--muted)]"><CircleDollarSign size={15}/>Aportes pendentes</div><p className="mt-2 text-2xl font-semibold">{money(pendingContributions)}</p><p className="mt-1 text-[10px] text-[var(--muted)]">Aguardando efetivação na conta de origem.</p></div></section>
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><div className="mb-4"><h2 className="font-semibold">Evolução mensal dos investimentos</h2><p className="mt-1 text-xs text-[var(--muted)]">Aportes efetivados nos últimos 12 meses. Rendimentos manuais aparecem identificados separadamente. Rendimentos manuais aparecem identificados separadamente.</p></div><div className="grid h-36 grid-cols-12 items-end gap-1.5 sm:gap-3">{monthlyInvestments.map((item) => <div key={item.month} className="flex h-full min-w-0 flex-col items-center justify-end gap-1"><div title={`${item.month}: ${money(item.total)}`} className="w-full rounded-t-md bg-[var(--green)]/80" style={{ height: `${Math.max(item.total > 0 ? 5 : 0, item.total / maxMonthly * 100)}%` }}/><span className="text-[8px] text-[var(--muted)] sm:text-[10px]">{item.month.slice(5)}</span></div>)}</div><div className="mt-3 flex flex-wrap gap-4 text-[10px] text-[var(--muted)]"><span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-[var(--green)]"/>Aportes e aplicações</span><span>Rendimentos registrados: {money(monthlyInvestments.reduce((sum, item) => sum + item.returns, 0))}</span></div></section>
    <section className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]"><div className="space-y-3"><div><h2 className="font-semibold">Carteira de ativos</h2><p className="mt-1 text-xs text-[var(--muted)]">Aloque o saldo disponível, registre resgates e atualize o valor de mercado.</p></div>{positions.length ? positions.map((asset)=><article key={String(asset._id)} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{asset.name}</h3><p className="mt-1 text-xs text-[var(--muted)]">{types[asset.type]}{asset.ticker ? ` · ${asset.ticker}` : ""}{asset.institution ? ` · ${asset.institution}` : ""}</p></div><div className="text-right"><p className="text-xs text-[var(--muted)]">Valor de mercado</p><p className="font-semibold">{money(asset.marketValue)}</p><p className="text-[10px] text-[var(--muted)]">Aplicado líquido: {money(asset.investedCents)}</p></div></div><div className="mt-4 grid gap-3 sm:grid-cols-2"><form action={allocateInvestmentAction} className="flex gap-2"><input type="hidden" name="assetId" value={String(asset._id)}/><input type="hidden" name="date" value={today()}/><input name="amount" required inputMode="decimal" placeholder="Aplicar R$" className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-transparent px-2.5 py-2 text-xs"/><button className="rounded-lg bg-[var(--green)] px-3 py-2 text-xs font-semibold text-white">Aplicar</button></form><form action={redeemInvestmentAction} className="flex gap-2"><input type="hidden" name="assetId" value={String(asset._id)}/><input type="hidden" name="date" value={today()}/><input name="amount" required inputMode="decimal" placeholder="Resgatar R$" className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-transparent px-2.5 py-2 text-xs"/><button className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold">Resgatar</button></form></div><details className="mt-3 border-t border-[var(--border)] pt-3"><summary className="cursor-pointer text-xs font-medium text-[var(--green)]">Registrar dividendo ou ganho de capital</summary><form action={recordInvestmentReturnAction} className="mt-3 grid gap-2 sm:grid-cols-3"><input type="hidden" name="assetId" value={String(asset._id)}/><select name="kind" className="min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-2 text-xs"><option value="dividend">Dividendo / provento</option><option value="capital_gain">Ganho de capital</option></select><input name="amount" required inputMode="decimal" placeholder="Valor R$" className="min-w-0 rounded-lg border border-[var(--border)] bg-transparent px-2 py-2 text-xs"/><input name="date" type="date" required defaultValue={today()} className="min-w-0 rounded-lg border border-[var(--border)] bg-transparent px-2 py-2 text-xs"/><input name="notes" placeholder="Observação (opcional)" className="min-w-0 rounded-lg border border-[var(--border)] bg-transparent px-2 py-2 text-xs sm:col-span-2"/><button className="rounded-lg bg-[var(--green)] px-3 py-2 text-xs font-semibold text-white">Registrar rendimento</button></form></details><details className="mt-3 border-t border-[var(--border)] pt-3"><summary className="cursor-pointer text-xs font-medium text-[var(--green)]">Atualizar valor de mercado</summary><form action={updateAssetValueAction} className="mt-3 flex gap-2"><input type="hidden" name="assetId" value={String(asset._id)}/><input name="marketValue" required defaultValue={(asset.marketValue/100).toFixed(2).replace(".",",")} className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-xs"/><button className="rounded-lg bg-[var(--green)] px-3 py-2 text-xs font-semibold text-white">Atualizar</button></form></details><form action={archiveAssetAction} className="mt-2 text-right"><input type="hidden" name="assetId" value={String(asset._id)}/><button className="text-[10px] text-rose-500">Arquivar ativo</button></form></article>) : <div className="rounded-2xl border border-dashed border-[var(--border)] p-8 text-center text-sm text-[var(--muted)]">Cadastre seu primeiro ativo para começar a acompanhar a carteira.</div>}</div>
      <div className="space-y-4"><section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><div className="mb-3 flex items-center gap-2"><ArrowDownToLine size={17}/><h2 className="font-semibold">Aportes registrados</h2></div><div className="space-y-3">{contributions.length ? contributions.map((item)=><div key={String(item._id)} className="flex items-center justify-between gap-3 border-b border-[var(--border)] pb-3 last:border-0"><div><p className="text-sm font-medium">{money(item.amountCents)}</p><p className="text-[10px] text-[var(--muted)]">{new Date(item.date).toLocaleDateString("pt-BR")} · {item.status === "settled" ? "Efetivado" : "Pendente"}</p></div>{item.status === "pending" ? <form action={settleContributionAction}><input type="hidden" name="contributionId" value={String(item._id)}/><button className="rounded-lg bg-[var(--green)] px-3 py-2 text-[10px] font-semibold text-white">Efetivar</button></form> : <span className="text-[10px] text-emerald-600">Na carteira</span>}</div>) : <p className="text-xs text-[var(--muted)]">Nenhum aporte registrado.</p>}</div></section>
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><h2 className="mb-3 font-semibold">Aportes recorrentes</h2>{recurringRules.length ? <div className="space-y-3">{recurringRules.map((rule)=><div key={String(rule._id)} className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3 last:border-0"><div><p className="text-sm font-medium">{money(rule.amountCents)} · {rule.interval === "weekly" ? "Semanal" : rule.interval === "fortnightly" ? "A cada 15 dias" : rule.interval === "yearly" ? "Anual" : "Mensal"}</p><p className="text-[10px] text-[var(--muted)]">Desde {new Date(`${rule.startDate}T12:00:00`).toLocaleDateString("pt-BR")} · ocorrências futuras pendentes</p></div><form action={stopRecurringContributionAction}><input type="hidden" name="ruleId" value={String(rule._id)}/><button className="rounded-lg border border-[var(--border)] px-3 py-2 text-[10px] font-semibold">Encerrar</button></form></div>)}</div> : <p className="text-xs text-[var(--muted)]">Nenhum aporte recorrente ativo.</p>}</section>
      <form action={withdrawInvestmentCashAction} className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><div className="flex items-center gap-2"><ArrowUpFromLine size={17}/><h2 className="font-semibold">Transferir para conta</h2></div><p className="text-xs text-[var(--muted)]">Retira dinheiro da carteira disponível e devolve para uma conta bancária.</p><label className="block text-xs">Conta de destino<select name="accountId" required className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm"><option value="">Selecione</option>{accounts.map((account)=><option key={String(account._id)} value={String(account._id)}>{account.name}</option>)}</select></label><div className="grid grid-cols-2 gap-2"><input name="amount" required inputMode="decimal" placeholder="Valor em R$" className="min-w-0 rounded-xl border border-[var(--border)] bg-transparent px-3 py-2.5 text-sm"/><input name="date" type="date" required defaultValue={today()} className="min-w-0 rounded-xl border border-[var(--border)] bg-transparent px-2 py-2.5 text-sm"/></div><button className="w-full rounded-xl border border-[var(--border)] px-4 py-2.5 text-xs font-semibold">Transferir saldo</button></form>
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><h2 className="mb-3 font-semibold">Últimas movimentações</h2>{operations.length ? <div className="space-y-2">{operations.slice(0,12).map((operation)=><div key={String(operation._id)} className="flex justify-between gap-2 text-xs"><div><p className="font-medium">{operationLabel(operation.kind)}</p><p className="text-[10px] text-[var(--muted)]">{new Date(operation.date).toLocaleDateString("pt-BR")}</p></div><b>{money(operation.amountCents)}</b></div>)}</div> : <p className="text-xs text-[var(--muted)]">Nenhuma aplicação ou resgate registrado.</p>}</section></div></section>
    <p className="text-[10px] leading-5 text-[var(--muted)]">O ORBE registra valores informados pelo usuário; não consulta automaticamente corretoras, cotações, rentabilidade ou custódia. Atualize o valor de mercado para refletir sua posição. A carteira disponível é controlada separadamente dos saldos bancários.</p>
  </div></AppShell>;
}
export default function InvestmentsPage() { return <Suspense fallback={<div className="p-6 text-sm text-[var(--muted)]">Carregando investimentos...</div>}><InvestmentsContent/></Suspense>; }
