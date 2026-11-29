"use client";
import { usePathname } from "next/navigation";
import {
  X,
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
export function Sidebar({
  mobileOpen,
  onClose,
}: {
  mobileOpen: boolean;
  onClose: () => void;
}) {
  const path = usePathname();
  return (
    <>
      {mobileOpen && (
        <button
          aria-label="Fechar menu"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[258px] flex-col overflow-y-auto overscroll-contain border-r border-[var(--border)] bg-[var(--surface)] px-5 py-5 transition-transform ${mobileOpen ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0`}
      >
        <div className="mb-9 flex shrink-0 items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--green)] text-white">
              <Orbit size={22} />
            </span>
            <div>
              <div className="text-[19px] font-semibold tracking-[.08em]">
                ORBE
              </div>
              <div className="text-[10px] tracking-[.16em] text-[var(--muted)]">
                FINANÇAS EM EQUILÍBRIO
              </div>
            </div>
          </div>
          <button className="lg:hidden" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        <p className="mb-2 shrink-0 px-2 text-[10px] font-semibold uppercase tracking-[.15em] text-[var(--muted)]">
          Menu principal
        </p>
        <nav className="flex shrink-0 flex-col gap-1">
          {nav.map(([label, href, Icon]) => (
            <a
              key={label}
              href={href}
              onClick={onClose}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium ${(path === href || (href !== "/" && path.startsWith(href))) ? "bg-[var(--green-soft)] text-[var(--green)]" : "text-[var(--muted)] hover:bg-[var(--soft)]"}`}
            >
              <Icon size={18} />
              {label}
              {path === href && (
                <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[var(--green)]" />
              )}
            </a>
          ))}
        </nav>
        <div className="mt-auto shrink-0">
          <div className="mb-4 rounded-2xl border border-[var(--border)] bg-[var(--soft)] p-4">
            <div className="mb-2 flex items-center gap-2 text-[var(--green)]">
              <Sparkles size={16} />
              <b className="text-xs">ORBE Plus</b>
            </div>
            <p className="mb-3 text-xs leading-5 text-[var(--muted)]">
              Análises avançadas e acompanhamento patrimonial sem limites.
            </p>
            <a href="/plans" onClick={onClose} className="block w-full rounded-lg bg-[var(--green)] px-3 py-2 text-center text-xs font-semibold text-white hover:opacity-90">
              Conhecer planos
            </a>
          </div>
          <a
            href="/settings"
            className={`flex gap-3 rounded-xl px-3 py-2.5 text-sm ${path.startsWith("/settings") ? "bg-[var(--green-soft)] text-[var(--green)]" : "text-[var(--muted)] hover:bg-[var(--soft)]"}`}
          >
            <Settings size={18} />
            Configurações
          </a>
          <a
            href="/help"
            className={`flex gap-3 rounded-xl px-3 py-2.5 text-sm ${path.startsWith("/help") ? "bg-[var(--green-soft)] text-[var(--green)]" : "text-[var(--muted)] hover:bg-[var(--soft)]"}`}
          >
            <CircleHelp size={18} />
            Ajuda e suporte
          </a>
          <a href="/settings" onClick={onClose} className="mt-4 flex items-center gap-3 rounded-xl border-t border-[var(--border)] pt-4 hover:bg-[var(--soft)]">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#d9e9df] text-[#37654f]"><UserRound size={17}/></span>
            <span className="min-w-0"><span className="block text-sm font-medium">Minha conta</span><span className="block text-xs text-[var(--muted)]">Perfil e assinatura</span></span>
          </a>
          <div className="mt-2">
            <LogoutButton />
          </div>
        </div>
      </aside>
    </>
  );
}
