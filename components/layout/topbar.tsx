"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Search, Bell, Sun, Moon, X, ArrowUpRight, ArrowDownLeft, CalendarClock, UserRound } from "lucide-react";
import { useTheme } from "@/components/providers/theme-provider";
import type { SearchItem, ShellNotification } from "@/types/app-shell";

const labels: Record<string, string> = {
  "/": "Visão geral", "/accounts": "Contas", "/cards": "Cartões",
  "/investments": "Investimentos", "/planning": "Planejamento",
  "/reports": "Relatórios", "/settings": "Minha conta",
  "/help": "Ajuda e suporte", "/plans": "Conhecer planos",
};
const money = (value: number) => (value / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function Topbar({ searchItems = [], notifications = [] }: { searchItems?: SearchItem[]; notifications?: ShellNotification[] }) {
  const { theme, toggleTheme } = useTheme();
  const pathname = usePathname();
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [noticeOpen, setNoticeOpen] = useState(false);
  const current = labels[pathname] ?? Object.entries(labels).find(([href]) => href !== "/" && pathname.startsWith(href))?.[1] ?? "ORBE";

  const results = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("pt-BR");
    const pages: SearchItem[] = Object.entries(labels).map(([href, label]) => ({ label, detail: "Navegar para seção", href, kind: "page" }));
    const all = [...pages, ...searchItems];
    return (normalized ? all.filter((item) => `${item.label} ${item.detail}`.toLocaleLowerCase("pt-BR").includes(normalized)) : pages).slice(0, 8);
  }, [query, searchItems]);

  useEffect(() => {
    const openSearch = () => { setSearchOpen(true); setNoticeOpen(false); };
    const openNotifications = () => { setNoticeOpen(true); setSearchOpen(false); };
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault(); openSearch();
      }
    };
    window.addEventListener("orbe:open-search", openSearch);
    window.addEventListener("orbe:open-notifications", openNotifications);
    window.addEventListener("keydown", onShortcut);
    return () => {
      window.removeEventListener("orbe:open-search", openSearch);
      window.removeEventListener("orbe:open-notifications", openNotifications);
      window.removeEventListener("keydown", onShortcut);
    };
  }, []);

  function openResult(item: SearchItem) {
    setSearchOpen(false);
    setQuery("");
    router.push(item.href);
  }

  return (
    <>
      <header className="sticky top-0 z-30 flex min-h-[calc(64px+env(safe-area-inset-top))] items-center justify-between border-b border-[var(--border)] bg-[var(--surface)]/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur sm:px-7 lg:min-h-[72px] lg:px-9 lg:pt-0">
        <div className="min-w-0 truncate text-base font-semibold text-[var(--text)] lg:text-sm lg:font-normal lg:text-[var(--muted)]">
          <span className="hidden lg:inline">Finanças pessoais <span className="mx-2">/</span></span>
          <span className="lg:font-medium lg:text-[var(--text)]">{current}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1 sm:gap-3">
          <div className="flex items-center gap-0.5 sm:gap-1">
            <button onClick={() => { setSearchOpen(true); setNoticeOpen(false); }} aria-label="Buscar no ORBE" className="flex h-9 w-9 items-center justify-center gap-2 rounded-lg text-xs text-[var(--muted)] hover:bg-[var(--soft)] sm:w-auto sm:border sm:border-[var(--border)] sm:px-3"><Search size={15} /><span className="hidden sm:inline">Buscar</span><kbd className="hidden rounded border border-[var(--border)] px-1.5 py-0.5 text-[10px] lg:inline">Ctrl K</kbd></button>
            <button onClick={toggleTheme} aria-label="Alternar tema" className="rounded-lg p-2 text-[var(--muted)] hover:bg-[var(--soft)]">{theme === "light" ? <Moon size={18} /> : <Sun size={18} />}</button>
            <div className="relative">
              <button onClick={() => { setNoticeOpen(!noticeOpen); setSearchOpen(false); }} aria-label="Notificações" aria-expanded={noticeOpen} className="relative rounded-lg p-2 text-[var(--muted)] hover:bg-[var(--soft)]"><Bell size={18} />{notifications.length > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--green)] px-1 text-[9px] font-bold text-white">{notifications.length > 9 ? "9+" : notifications.length}</span>}</button>
            </div>
          </div>
          <Link href="/settings" aria-label="Minha conta e perfil" title="Minha conta" className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--soft)] text-[var(--text)] transition hover:border-[var(--green)] hover:text-[var(--green)]"><UserRound size={19} /></Link>
        </div>
      </header>

      {searchOpen && <div className="fixed inset-0 z-[100] flex items-start justify-center bg-black/45 p-3 pt-[max(10vh,env(safe-area-inset-top))] backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) setSearchOpen(false); }}>
        <div role="dialog" aria-modal="true" aria-label="Buscar no ORBE" className="w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl">
          <div className="flex items-center gap-3 border-b border-[var(--border)] px-4"><Search size={18} className="text-[var(--muted)]" /><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") setSearchOpen(false); if (event.key === "Enter" && results[0]) openResult(results[0]); }} placeholder="Buscar páginas, contas, categorias ou lançamentos..." className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none" /><button onClick={() => setSearchOpen(false)} aria-label="Fechar busca" className="rounded-lg p-2 text-[var(--muted)] hover:bg-[var(--soft)]"><X size={17} /></button></div>
          <div className="max-h-[55dvh] overflow-y-auto p-2">{results.length ? results.map((item, index) => <button key={`${item.kind}-${item.href}-${item.label}-${index}`} onClick={() => openResult(item)} className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl px-3 py-3 text-left hover:bg-[var(--soft)]"><span><b className="block text-xs font-medium">{item.label}</b><span className="mt-1 block text-[10px] text-[var(--muted)]">{item.detail}</span></span><span className="text-[9px] uppercase tracking-wide text-[var(--muted)]">{item.kind === "transaction" ? "Lançamento" : item.kind === "account" ? "Conta" : item.kind === "category" ? "Categoria" : "Página"}</span></button>) : <p className="p-8 text-center text-xs text-[var(--muted)]">Nenhum resultado encontrado.</p>}</div>
          <div className="border-t border-[var(--border)] px-4 py-2 text-[10px] text-[var(--muted)]">Pesquise por nome, descrição ou seção do ORBE.</div>
        </div>
      </div>}
      {noticeOpen && <div className="fixed inset-0 z-[90] bg-black/25 sm:hidden" onClick={() => setNoticeOpen(false)} />}
      {noticeOpen && <div className="fixed inset-x-3 top-[calc(4.5rem+env(safe-area-inset-top))] z-[95] sm:absolute sm:inset-x-auto sm:right-8 sm:top-[4.5rem]"><NotificationPanel notifications={notifications} onClose={() => setNoticeOpen(false)} /></div>}
    </>
  );
}

function NotificationPanel({ notifications, onClose }: { notifications: ShellNotification[]; onClose: () => void }) {
  return <div className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-2xl">
    <div className="flex items-center justify-between px-1 pb-2"><div><h3 className="text-sm font-semibold">Lembretes</h3><p className="text-[10px] text-[var(--muted)]">Pendências, vencimentos e orçamento</p></div><button onClick={onClose} aria-label="Fechar notificações" className="rounded-lg p-1.5 hover:bg-[var(--soft)]"><X size={15} /></button></div>
    {notifications.length ? <div className="max-h-[55dvh] space-y-1 overflow-y-auto">{notifications.map((item) => <Link key={item.id} href="/" onClick={onClose} className="flex items-start gap-3 rounded-xl p-3 hover:bg-[var(--soft)]"><span className={`mt-0.5 rounded-lg p-2 ${item.type === "income" ? "bg-emerald-500/10 text-emerald-600" : "bg-rose-500/10 text-rose-500"}`}>{item.type === "income" ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}</span><span className="min-w-0 flex-1"><b className="block truncate text-xs">{item.description}</b><span className="mt-1 block text-[10px] text-[var(--muted)]">{new Date(`${item.date}T12:00:00`).toLocaleDateString("pt-BR")} · {money(item.amountCents)}</span></span></Link>)}</div> : <div className="px-3 py-8 text-center"><CalendarClock className="mx-auto text-[var(--muted)]" size={24} /><p className="mt-2 text-xs font-medium">Tudo em dia</p><p className="mt-1 text-[10px] text-[var(--muted)]">Nenhum lançamento pendente próximo.</p></div>}
    <Link href="/" onClick={onClose} className="mt-2 block border-t border-[var(--border)] px-2 pt-3 text-center text-xs font-semibold text-[var(--green)]">Ver movimentações</Link>
  </div>;
}
