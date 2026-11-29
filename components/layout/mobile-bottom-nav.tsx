"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Wallet, Plus, CreditCard, MoreHorizontal, ChartNoAxesCombined, SlidersHorizontal, FileChartColumn, CircleHelp, Search, Bell, X, Sun, Moon } from "lucide-react";
import { useTheme } from "@/components/providers/theme-provider";

const moreLinks = [
  { href: "/investments", label: "Investimentos", icon: ChartNoAxesCombined },
  { href: "/planning", label: "Planejamento", icon: SlidersHorizontal },
  { href: "/reports", label: "Relatórios", icon: FileChartColumn },
  { href: "/help", label: "Ajuda e suporte", icon: CircleHelp },
];

function activePath(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function MobileBottomNav({ notificationCount = 0 }: { notificationCount?: number }) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive = moreLinks.some((item) => activePath(pathname, item.href)) || pathname.startsWith("/settings") || pathname.startsWith("/plans");

  function dispatch(name: string) {
    window.dispatchEvent(new Event(name));
    setMoreOpen(false);
  }

  return (
    <>
      {moreOpen && <button aria-label="Fechar menu Mais" onClick={() => setMoreOpen(false)} className="fixed inset-0 z-[55] bg-black/35 backdrop-blur-[1px] lg:hidden" />}
      {moreOpen && <section role="dialog" aria-label="Mais opções" className="fixed inset-x-3 bottom-[calc(5.2rem+env(safe-area-inset-bottom))] z-[60] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-2xl lg:hidden">
        <div className="mb-2 flex items-center justify-between px-1"><h2 className="text-sm font-semibold">Mais opções</h2><button onClick={() => setMoreOpen(false)} aria-label="Fechar" className="rounded-lg p-2 hover:bg-[var(--soft)]"><X size={16}/></button></div>
        <div className="grid grid-cols-2 gap-2">
          {moreLinks.map(({ href, label, icon: Icon }) => <Link key={href} href={href} onClick={() => setMoreOpen(false)} className={`flex min-h-14 items-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2.5 text-xs font-medium ${activePath(pathname, href) ? "bg-[var(--green-soft)] text-[var(--green)]" : "hover:bg-[var(--soft)]"}`}><Icon size={17}/>{label}</Link>)}
          <button onClick={() => dispatch("orbe:open-search")} className="flex min-h-14 items-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2.5 text-left text-xs font-medium hover:bg-[var(--soft)]"><Search size={17}/>Buscar no ORBE</button>
          <button onClick={() => dispatch("orbe:open-notifications")} className="flex min-h-14 items-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2.5 text-left text-xs font-medium hover:bg-[var(--soft)]"><Bell size={17}/>Notificações{notificationCount > 0 && <span className="ml-auto rounded-full bg-[var(--green)] px-1.5 py-0.5 text-[9px] text-white">{notificationCount > 9 ? "9+" : notificationCount}</span>}</button>
          <button onClick={toggleTheme} className="flex min-h-14 items-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2.5 text-left text-xs font-medium hover:bg-[var(--soft)]">{theme === "light" ? <Moon size={17}/> : <Sun size={17}/>}Tema {theme === "light" ? "escuro" : "claro"}</button>
        </div>
      </section>}

      <nav aria-label="Navegação inferior" className="fixed inset-x-0 bottom-0 z-[50] border-t border-[var(--border)] bg-[var(--surface)]/95 px-2 pt-1.5 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(20,35,28,.06)] backdrop-blur lg:hidden">
        <div className="mx-auto grid h-[58px] max-w-xl grid-cols-5 items-center">
          <Link href="/" aria-current={activePath(pathname, "/") ? "page" : undefined} className={`flex h-full flex-col items-center justify-center gap-1 text-[10px] font-medium ${activePath(pathname, "/") ? "text-[var(--green)]" : "text-[var(--muted)]"}`}><Home size={20}/><span>Início</span></Link>
          <Link href="/accounts" aria-current={activePath(pathname, "/accounts") ? "page" : undefined} className={`flex h-full flex-col items-center justify-center gap-1 text-[10px] font-medium ${activePath(pathname, "/accounts") ? "text-[var(--green)]" : "text-[var(--muted)]"}`}><Wallet size={20}/><span>Contas</span></Link>
          <button onClick={() => dispatch("orbe:open-quick-menu")} aria-label="Criar lançamento" className="mx-auto flex h-12 w-12 -translate-y-3 items-center justify-center rounded-2xl bg-[var(--green)] text-white shadow-lg shadow-[var(--green)]/25 transition active:scale-95"><Plus size={25}/></button>
          <Link href="/cards" aria-current={activePath(pathname, "/cards") ? "page" : undefined} className={`flex h-full flex-col items-center justify-center gap-1 text-[10px] font-medium ${activePath(pathname, "/cards") ? "text-[var(--green)]" : "text-[var(--muted)]"}`}><CreditCard size={20}/><span>Cartões</span></Link>
          <button onClick={() => setMoreOpen((value) => !value)} aria-expanded={moreOpen} className={`flex h-full flex-col items-center justify-center gap-1 text-[10px] font-medium ${moreOpen || moreActive ? "text-[var(--green)]" : "text-[var(--muted)]"}`}><MoreHorizontal size={21}/><span>Mais</span></button>
        </div>
      </nav>
    </>
  );
}
