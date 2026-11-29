"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Orbit,
  LayoutDashboard,
  Wallet,
  CreditCard,
  ChartNoAxesCombined,
  SlidersHorizontal,
  FileChartColumn,
  Settings,
  CircleHelp,
  Sparkles,
  UserRound,
} from "lucide-react";
import { LogoutButton } from "../auth/logout-button";

const nav = [
  ["Visão geral", "/", LayoutDashboard],
  ["Contas", "/accounts", Wallet],
  ["Cartões", "/cards", CreditCard],
  ["Investimentos", "/investments", ChartNoAxesCombined],
  ["Planejamento", "/planning", SlidersHorizontal],
  ["Relatórios", "/reports", FileChartColumn],
] as const;

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
}

export function Sidebar() {
  const path = usePathname();

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[258px] flex-col overflow-y-auto overscroll-contain border-r border-[var(--border)] bg-[var(--surface)] px-5 py-5 lg:flex">
      <Link href="/" className="mb-8 flex shrink-0 items-center gap-2.5" aria-label="ORBE — Visão geral">
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--green)] text-white">
          <Orbit size={22} />
        </span>
        <span>
          <span className="block text-[19px] font-semibold tracking-[.08em]">ORBE</span>
          <span className="block text-[10px] tracking-[.16em] text-[var(--muted)]">FINANÇAS EM EQUILÍBRIO</span>
        </span>
      </Link>

      <p className="mb-2 shrink-0 px-2 text-[10px] font-semibold uppercase tracking-[.15em] text-[var(--muted)]">Menu principal</p>
      <nav aria-label="Navegação principal" className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain pb-4">
        {nav.map(([label, href, Icon]) => {
          const active = isActive(path, href);
          return (
            <Link
              key={label}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors ${active ? "bg-[var(--green-soft)] text-[var(--green)]" : "text-[var(--muted)] hover:bg-[var(--soft)]"}`}
            >
              <Icon size={18} />
              {label}
              {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[var(--green)]" />}
            </Link>
          );
        })}
      </nav>

      <div className="mt-4 shrink-0 border-t border-[var(--border)] pt-4">
        <div className="mb-4 rounded-2xl border border-[var(--border)] bg-[var(--soft)] p-4">
          <div className="mb-2 flex items-center gap-2 text-[var(--green)]"><Sparkles size={16} /><b className="text-xs">ORBE Plus</b></div>
          <p className="mb-3 text-xs leading-5 text-[var(--muted)]">Análises avançadas e acompanhamento patrimonial sem limites.</p>
          <Link href="/plans" className="block w-full rounded-lg bg-[var(--green)] px-3 py-2 text-center text-xs font-semibold text-white hover:opacity-90">Conhecer planos</Link>
        </div>
        <Link href="/settings" className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${isActive(path, "/settings") ? "bg-[var(--green-soft)] text-[var(--green)]" : "text-[var(--muted)] hover:bg-[var(--soft)]"}`}>
          <Settings size={18} /> Configurações
        </Link>
        <Link href="/help" className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${isActive(path, "/help") ? "bg-[var(--green-soft)] text-[var(--green)]" : "text-[var(--muted)] hover:bg-[var(--soft)]"}`}>
          <CircleHelp size={18} /> Ajuda e suporte
        </Link>
        <Link href="/settings" className="mt-3 flex items-center gap-3 rounded-xl border-t border-[var(--border)] pt-4 hover:bg-[var(--soft)]">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#d9e9df] text-[#37654f]"><UserRound size={17} /></span>
          <span><span className="block text-sm font-medium">Minha conta</span><span className="block text-xs text-[var(--muted)]">Perfil e assinatura</span></span>
        </Link>
        <div className="mt-2"><LogoutButton /></div>
      </div>
    </aside>
  );
}
