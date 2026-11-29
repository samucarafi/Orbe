"use client";
import { useState, useTransition } from "react";
import { ArrowRight, Calculator, Copy, Wallet } from "lucide-react";
import { createCategoryAction, savePlanningPlanAction } from "./actions";

type Category = { id: string; name: string; type?: "income" | "expense" };
type Allocation = { categoryId: string; mode: "amount" | "percent"; value: number };
type Plan = { month: string; incomeMode: "fixed" | "variable"; incomeCents: number; investmentMode: "amount" | "percent"; investmentAmountCents: number; investmentPercentageBps: number; allocations: { categoryId: string; mode: "amount" | "percent"; amountCents: number; percentageBps: number }[] };
const money = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
function centsFromInput(value: string) { const text = value.trim(); const raw = text.includes(",") ? text.replace(/\./g, "").replace(",", ".") : text; const parsed = Number(raw); return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0; }
export function PlanningWorkspace({ categories, allCategories, plans, initialMonth }: { categories: Category[]; allCategories: Category[]; plans: Plan[]; initialMonth: string }) {
  const [month, setMonth] = useState(initialMonth);
  const activePlan = plans.find((plan) => plan.month === month);
  const [income, setIncome] = useState(String((activePlan?.incomeCents ?? 0) / 100).replace(".", ","));
  const [incomeMode, setIncomeMode] = useState<"fixed" | "variable">(activePlan?.incomeMode ?? "fixed");
  const [investmentMode, setInvestmentMode] = useState<"amount" | "percent">(activePlan?.investmentMode ?? "amount");
  const [investmentValue, setInvestmentValue] = useState((activePlan?.investmentMode === "percent" ? (activePlan.investmentPercentageBps / 100) : (activePlan?.investmentAmountCents ?? 0) / 100).toString().replace(".", ","));
  const [allocations, setAllocations] = useState<Allocation[]>(categories.map((category) => {
    const item = activePlan?.allocations.find((allocation) => allocation.categoryId === category.id);
    return item ? { categoryId: category.id, mode: item.mode, value: item.mode === "amount" ? item.amountCents / 100 : item.percentageBps / 100 } : { categoryId: category.id, mode: "amount", value: 0 };
  }));
  const [feedback, setFeedback] = useState("");
  const [categoryFeedback, setCategoryFeedback] = useState("");
  const [categoryPending, startCategoryTransition] = useTransition();
  const currentAllocations = categories.map((category) => allocations.find((item) => item.categoryId === category.id) ?? { categoryId: category.id, mode: "amount" as const, value: 0 });
  const incomeCents = centsFromInput(income);
  const computed = currentAllocations.map((allocation) => ({ ...allocation, cents: allocation.mode === "amount" ? Math.round(allocation.value * 100) : Math.round(incomeCents * allocation.value / 100) }));
  const investmentText = investmentValue.trim();
  const investmentNumber = (Number(investmentText.includes(",") ? investmentText.replace(/\./g, "").replace(",", ".") : investmentText) || 0);
  const investmentTargetCents = investmentMode === "amount" ? Math.round(investmentNumber * 100) : Math.round(incomeCents * investmentNumber / 100);
  const allocated = computed.reduce((sum, item) => sum + item.cents, 0) + investmentTargetCents;
  const remaining = incomeCents - allocated;
  function changeMonth(value: string) {
    setMonth(value);
    const next = plans.find((plan) => plan.month === value);
    setIncome(String((next?.incomeCents ?? (incomeMode === "fixed" ? incomeCents : 0)) / 100).replace(".", ","));
    setIncomeMode(next?.incomeMode ?? incomeMode);
    const nextInvestmentMode = next?.investmentMode ?? "amount";
    setInvestmentMode(nextInvestmentMode);
    setInvestmentValue(String(nextInvestmentMode === "percent" ? (next?.investmentPercentageBps ?? 0) / 100 : (next?.investmentAmountCents ?? 0) / 100).replace(".", ","));
    setAllocations(categories.map((category) => {
      const item = next?.allocations.find((allocation) => allocation.categoryId === category.id);
      return item ? { categoryId: category.id, mode: item.mode, value: item.mode === "amount" ? item.amountCents / 100 : item.percentageBps / 100 } : { categoryId: category.id, mode: "amount", value: 0 };
    }));
  }
  function createCategory(formData: FormData) {
    setCategoryFeedback("");
    startCategoryTransition(async () => {
      try {
        await createCategoryAction(formData);
        setCategoryFeedback("Categoria criada e sincronizada com o Dashboard.");
      } catch (error) {
        setCategoryFeedback(error instanceof Error ? error.message : "Não foi possível criar a categoria.");
      }
    });
  }
  function copyPrevious() {
    const [year, monthNumber] = month.split("-").map(Number);
    const previous = new Date(year, monthNumber - 2, 1);
    const key = `${previous.getFullYear()}-${String(previous.getMonth() + 1).padStart(2, "0")}`;
    const source = plans.find((plan) => plan.month === key);
    if (!source) { setFeedback("Não existe planejamento salvo para o mês anterior."); return; }
    setIncome(String(source.incomeCents / 100).replace(".", ","));
    setIncomeMode(source.incomeMode);
    setInvestmentMode(source.investmentMode);
    setInvestmentValue(String(source.investmentMode === "percent" ? source.investmentPercentageBps / 100 : source.investmentAmountCents / 100).replace(".", ","));
    setAllocations(categories.map((category) => {
      const item = source.allocations.find((allocation) => allocation.categoryId === category.id);
      return item ? { categoryId: category.id, mode: item.mode, value: item.mode === "amount" ? item.amountCents / 100 : item.percentageBps / 100 } : { categoryId: category.id, mode: "amount", value: 0 };
    }));
    setFeedback("Distribuição do mês anterior carregada. Salve para aplicar neste mês.");
  }
  return <div className="space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[.16em] text-[var(--green)]">Organize sua renda</p><h1 className="mt-2 text-3xl font-semibold">Planejamento financeiro</h1><p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">Defina quanto deseja destinar a cada categoria e acompanhe no Dashboard o que já foi consumido.</p></div><button type="button" onClick={copyPrevious} className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2.5 text-sm font-medium hover:bg-[var(--soft)]"><Copy size={16}/> Reaproveitar mês anterior</button></header>
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="mb-3"><h2 className="font-semibold">Categorias compartilhadas</h2><p className="mt-1 text-xs text-[var(--muted)]">As categorias pertencem ao seu cadastro e são reutilizadas no Dashboard, nos lançamentos, filtros e planejamento. Ao criar uma nova, ela aparece nas demais áreas após atualizar os dados.</p></div>
        <form action={createCategory} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_150px_70px_auto]">
          <input name="name" required minLength={2} maxLength={50} placeholder="Nome da categoria" className="rounded-lg border border-[var(--border)] bg-transparent px-3 py-2.5 text-sm"/>
          <select name="type" defaultValue="expense" className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm"><option value="expense">Despesa</option><option value="income">Receita</option></select>
          <input aria-label="Cor da categoria" type="color" name="color" defaultValue="#64748b" className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1"/>
          <button disabled={categoryPending} className="rounded-lg bg-[var(--green)] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{categoryPending ? "Criando..." : "Criar categoria"}</button>
        </form>
        {categoryFeedback && <p role="status" className="mt-3 text-xs text-[var(--green)]">{categoryFeedback}</p>}
        <div className="mt-3 flex flex-wrap gap-2">{allCategories.map((category) => <span key={category.id} className="rounded-full border border-[var(--border)] px-2.5 py-1 text-[10px] text-[var(--muted)]">{category.name} · {category.type === "income" ? "Receita" : "Despesa"}</span>)}</div>
      </section>
    <form action={savePlanningPlanAction} onSubmit={() => setFeedback("Salvando planejamento...")} className="space-y-5">
      <input type="hidden" name="month" value={month}/><input type="hidden" name="investmentMode" value={investmentMode}/><input type="hidden" name="investmentValue" value={investmentNumber}/><input type="hidden" name="allocations" value={JSON.stringify(currentAllocations.map((item) => ({ categoryId: item.categoryId, mode: item.mode, value: item.value })))}/>
      <section className="grid gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 md:grid-cols-[1fr_1fr_1fr]">
        <label className="text-xs font-medium text-[var(--muted)]">Mês do planejamento<input type="month" value={month} onChange={(event) => changeMonth(event.target.value)} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-3 text-sm text-[var(--text)]"/></label>
        <label className="text-xs font-medium text-[var(--muted)]">Renda disponível (R$)<input name="income" value={income} onChange={(event) => setIncome(event.target.value)} inputMode="decimal" required placeholder="Ex.: 5000,00" className="mt-2 w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-3 text-sm text-[var(--text)]"/></label>
        <label className="text-xs font-medium text-[var(--muted)]">Tipo de renda<select name="incomeMode" value={incomeMode} onChange={(event) => setIncomeMode(event.target.value as "fixed" | "variable")} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm text-[var(--text)]"><option value="fixed">Fixa</option><option value="variable">Variável</option></select></label>
      </section>
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><div className="mb-4 flex items-center justify-between gap-3"><div><h2 className="font-semibold">Distribuição por categoria</h2><p className="mt-1 text-xs text-[var(--muted)]">Use um valor em reais ou um percentual da renda em cada categoria.</p></div><Calculator size={20} className="text-[var(--green)]"/></div>
        {categories.length ? <div className="space-y-3">{categories.map((category) => { const item = currentAllocations.find((entry) => entry.categoryId === category.id) ?? { categoryId: category.id, mode: "amount" as const, value: 0 }; const actual = computed.find((entry) => entry.categoryId === category.id)?.cents ?? 0; return <div key={category.id} className="grid items-center gap-3 rounded-xl border border-[var(--border)] p-3 sm:grid-cols-[minmax(0,1fr)_125px_150px_120px]"><div className="font-medium text-sm">{category.name}</div><select aria-label={`Tipo de limite para ${category.name}`} value={item.mode} onChange={(event) => setAllocations(currentAllocations.map((entry) => entry.categoryId === category.id ? { ...entry, mode: event.target.value as "amount" | "percent", value: 0 } : entry))} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-2 text-xs"><option value="amount">Valor em R$</option><option value="percent">Percentual</option></select><label className="relative"><span className="sr-only">{item.mode === "amount" ? "Limite em reais" : "Percentual"}</span><input type="number" min="0" max={item.mode === "percent" ? 100 : undefined} step="0.01" value={item.value || ""} onChange={(event) => setAllocations(currentAllocations.map((entry) => entry.categoryId === category.id ? { ...entry, value: Number(event.target.value) || 0 } : entry))} placeholder="0,00" className="w-full rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 pr-10 text-sm"/><span className="absolute right-3 top-2.5 text-xs text-[var(--muted)]">{item.mode === "amount" ? "R$" : "%"}</span></label><div className="text-right text-xs font-semibold tabular-nums">{money(actual)}</div></div>; })}</div> : <p className="py-8 text-center text-sm text-[var(--muted)]">Cadastre categorias de despesas para começar seu planejamento.</p>}
      </section>
      <section className="rounded-2xl border border-[var(--green)]/25 bg-[var(--green-soft)] p-5"><div className="mb-3"><h2 className="font-semibold">Reserva para investimentos</h2><p className="mt-1 text-xs text-[var(--muted)]">Separe uma parte da renda para investir. O valor ficará reservado no planejamento; o dinheiro só entra na carteira quando você registrar e efetivar um aporte.</p></div><div className="grid gap-3 sm:grid-cols-[160px_minmax(0,240px)_1fr]"><select aria-label="Tipo de reserva para investimentos" value={investmentMode} onChange={(event) => setInvestmentMode(event.target.value as "amount" | "percent")} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"><option value="amount">Valor em reais</option><option value="percent">Percentual da renda</option></select><label className="relative"><span className="sr-only">Valor reservado para investimentos</span><input type="text" inputMode="decimal" value={investmentValue} onChange={(event) => setInvestmentValue(event.target.value)} minLength={1} className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 pr-10 text-sm"/><span className="absolute right-3 top-2.5 text-xs text-[var(--muted)]">{investmentMode === "amount" ? "R$" : "%"}</span></label><div className="flex items-center text-sm font-semibold">Planejado: {money(investmentTargetCents)}</div></div></section>
      <section className="grid gap-3 sm:grid-cols-3"><div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"><p className="text-xs text-[var(--muted)]">Renda planejada</p><p className="mt-2 text-xl font-semibold">{money(incomeCents)}</p></div><div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"><p className="text-xs text-[var(--muted)]">Distribuído</p><p className="mt-2 text-xl font-semibold">{money(allocated)}</p></div><div className={`rounded-2xl border p-4 ${remaining < 0 ? "border-rose-500/30 bg-rose-500/5" : "border-[var(--green)]/30 bg-[var(--green-soft)]"}`}><p className="text-xs text-[var(--muted)]">{remaining < 0 ? "Valor acima da renda" : "Ainda não distribuído"}</p><p className="mt-2 text-xl font-semibold">{money(Math.abs(remaining))}</p></div></section>
      {feedback && <p aria-live="polite" className="text-xs text-[var(--muted)]">{feedback}</p>}
      <button disabled={remaining < 0 || incomeCents < 0 || investmentNumber < 0 || (investmentMode === "percent" && investmentNumber > 100)} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--green)] px-5 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto">Salvar planejamento <ArrowRight size={16}/></button>
    </form>
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--soft)] p-4 text-xs leading-5 text-[var(--muted)]"><Wallet size={15} className="mb-2 text-[var(--green)]"/>O limite é comparado às despesas efetivadas na categoria. Aportes para investimentos são tratados separadamente e não entram como despesa de consumo.</div>
  </div>;
}
