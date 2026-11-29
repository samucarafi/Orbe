import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import { BookOpen, CircleHelp, CreditCard, Landmark, MessageCircle, TrendingUp } from "lucide-react";

const topics = [
  { title: "Contas e saldos", icon: Landmark, text: "Cadastre suas contas com saldo inicial. Receitas, despesas, ajustes e transferências atualizam o saldo sem alterar o valor inicial. Contas arquivadas continuam preservando o histórico." },
  { title: "Lançamentos", icon: BookOpen, text: "Use o botão + para criar receitas, despesas, recorrências, aportes e transferências. Lançamentos futuros ficam pendentes e precisam ser efetivados quando ocorrerem." },
  { title: "Planejamento", icon: CircleHelp, text: "Informe sua renda mensal e distribua limites por categoria em reais ou percentuais. O Dashboard compara os limites com despesas efetivadas e sinaliza quando o consumo se aproxima do teto." },
  { title: "Investimentos", icon: TrendingUp, text: "Registre um aporte pela janela rápida. Ao efetivar, o valor sai da conta bancária e entra no caixa disponível para alocação. Aplicações e resgates movimentam o caixa da carteira, não as despesas de consumo." },
  { title: "Cartões", icon: CreditCard, text: "Cadastre cartões e acompanhe limites e datas. A integração automática de compras, faturas e pagamentos com as contas está em desenvolvimento." },
  { title: "Relatórios", icon: MessageCircle, text: "Os relatórios usam movimentações efetivadas e dados registrados no ORBE. Cotações, custódia e rentabilidade de investimentos não são importadas automaticamente." },
];
const faqs = [
  ["Por que um lançamento futuro não altera meu saldo atual?", "Porque ele fica pendente. O saldo atual só muda quando você efetiva o lançamento; a projeção considera os compromissos futuros."],
  ["Aporte é uma despesa?", "Não. O aporte é uma transferência patrimonial: ao efetivar, reduz a conta bancária e aumenta o caixa disponível para investir. A aplicação transfere esse caixa para um ativo."],
  ["Criar uma categoria no Planejamento também atualiza o Dashboard?", "Sim. As categorias são compartilhadas por usuário. Depois de salvar, a nova categoria passa a aparecer nos formulários, filtros e seletores após a atualização dos dados."],
  ["O ORBE acessa minha corretora ou meu banco?", "Não nesta versão. Os registros financeiros e valores de mercado são informados manualmente pelo usuário."],
];

export default function HelpPage() {
  return <AppShell><div className="mx-auto max-w-4xl space-y-7">
    <header><p className="text-xs font-semibold uppercase tracking-[.16em] text-[var(--green)]">Central de ajuda</p><h1 className="mt-2 text-3xl font-semibold">Ajuda e suporte</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">Orientações para usar o ORBE, entender os saldos e aproveitar cada área com segurança.</p></header>
    <section className="grid gap-3 sm:grid-cols-2">{topics.map(({title,icon:Icon,text})=><article key={title} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><div className="mb-3 flex items-center gap-2 text-[var(--green)]"><Icon size={18}/><h2 className="font-semibold text-[var(--text)]">{title}</h2></div><p className="text-xs leading-6 text-[var(--muted)]">{text}</p></article>)}</section>
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><h2 className="mb-4 text-base font-semibold">Perguntas frequentes</h2><div className="divide-y divide-[var(--border)]">{faqs.map(([question,answer])=><details key={question} className="group py-3"><summary className="cursor-pointer list-none text-sm font-medium marker:hidden">{question}<span className="float-right text-[var(--green)] group-open:rotate-45">＋</span></summary><p className="mt-3 max-w-3xl text-xs leading-6 text-[var(--muted)]">{answer}</p></details>)}</div></section>
    <section className="rounded-2xl border border-[var(--green)]/25 bg-[var(--green-soft)] p-5"><h2 className="font-semibold">Precisa de ajuda com sua conta?</h2><p className="mt-2 text-xs leading-6 text-[var(--muted)]">Você pode revisar seu perfil e suas preferências nas configurações. O canal externo de atendimento ainda não está conectado nesta versão do ORBE.</p><Link href="/settings" className="mt-4 inline-flex rounded-xl bg-[var(--green)] px-4 py-2.5 text-xs font-semibold text-white">Abrir minha conta</Link></section>
  </div></AppShell>;
}
