import { Suspense } from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { connectMongo } from "@/lib/mongodb";
import User from "@/models/User";
import { Check, Sparkles, Wallet } from "lucide-react";

const freeFeatures = ["Contas e movimentações", "Planejamento por categoria", "Acompanhamento de investimentos", "Cartões e relatórios", "Histórico e alertas no Dashboard"];
const plusFeatures = ["Tudo do plano gratuito", "Relatórios avançados e análises patrimoniais", "Mais recursos de acompanhamento", "Ferramentas adicionais de organização"];

async function PlansContent() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  await connectMongo();
  const user = await User.findById(session.user.id).select("plan").lean();
  const currentPlan = user?.plan === "plus" ? "plus" : "free";
  return <AppShell><div className="mx-auto max-w-5xl space-y-7">
    <header><p className="text-xs font-semibold uppercase tracking-[.16em] text-[var(--green)]">ORBE</p><h1 className="mt-2 text-3xl font-semibold">Conheça os planos</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">Escolha o nível de acompanhamento que faz sentido para sua organização financeira.</p></header>
    <div className="grid gap-4 md:grid-cols-2">
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6"><div className="flex items-center gap-2 text-[var(--green)]"><Wallet size={19}/><h2 className="font-semibold">ORBE Gratuito</h2></div><p className="mt-4 text-3xl font-semibold">Gratuito</p><p className="mt-1 text-xs text-[var(--muted)]">Para organizar sua vida financeira.</p><ul className="mt-6 space-y-3">{freeFeatures.map((feature)=><li key={feature} className="flex items-start gap-2 text-sm"><Check size={16} className="mt-0.5 shrink-0 text-[var(--green)]"/>{feature}</li>)}</ul>{currentPlan === "free" ? <span className="mt-7 inline-flex rounded-xl bg-[var(--green-soft)] px-4 py-2.5 text-xs font-semibold text-[var(--green)]">Seu plano atual</span> : <span className="mt-7 inline-flex rounded-xl border border-[var(--border)] px-4 py-2.5 text-xs font-semibold">Disponível</span>}</section>
      <section className="rounded-2xl border border-[var(--green)]/40 bg-[var(--surface)] p-6"><div className="flex items-center gap-2 text-[var(--green)]"><Sparkles size={19}/><h2 className="font-semibold">ORBE Plus</h2></div><p className="mt-4 text-3xl font-semibold">Em breve</p><p className="mt-1 text-xs text-[var(--muted)]">Para quem deseja análises mais profundas.</p><ul className="mt-6 space-y-3">{plusFeatures.map((feature)=><li key={feature} className="flex items-start gap-2 text-sm"><Check size={16} className="mt-0.5 shrink-0 text-[var(--green)]"/>{feature}</li>)}</ul>{currentPlan === "plus" ? <span className="mt-7 inline-flex rounded-xl bg-[var(--green-soft)] px-4 py-2.5 text-xs font-semibold text-[var(--green)]">Seu plano atual</span> : <button disabled className="mt-7 cursor-not-allowed rounded-xl border border-[var(--border)] px-4 py-2.5 text-xs font-semibold text-[var(--muted)]">Assinaturas ainda não disponíveis</button>}</section>
    </div>
    <p className="text-xs leading-5 text-[var(--muted)]">Esta página apresenta os planos previstos. O ORBE ainda não possui checkout, cobrança recorrente ou contratação automática do plano Plus; nenhuma cobrança será realizada.</p>
    <Link href="/settings" className="inline-flex text-sm font-semibold text-[var(--green)] hover:underline">Voltar para minha conta</Link>
  </div></AppShell>;
}

export default function PlansPage() {
  return <Suspense fallback={<div className="p-6 text-sm text-[var(--muted)]">Carregando planos...</div>}><PlansContent /></Suspense>;
}
