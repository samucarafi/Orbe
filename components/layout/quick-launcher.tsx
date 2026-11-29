"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X, ArrowDownLeft, ArrowUpRight, Wallet, CreditCard, ArrowLeftRight, Repeat2 } from "lucide-react";
import { TransactionForm, type AccountOption, type TransactionOption } from "@/features/transactions/components/transaction-form";
import { AccountForm } from "@/features/accounts/components/account-form";
export function QuickLauncher({ accounts, categories, open, type, mode, onOpenTransaction, onOpenAccount, onClose, onSaved }: {
  accounts: AccountOption[]; categories: TransactionOption[]; open: "transaction" | "account" | null; type: "income" | "expense"; mode: "single" | "installment" | "recurring";
  onOpenTransaction: (type: "income" | "expense", mode?: "single" | "installment" | "recurring") => void; onOpenAccount: () => void; onClose: () => void; onSaved: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const router = useRouter();
  useEffect(() => { function onEscape(event: KeyboardEvent) { if (event.key === "Escape") { setMenuOpen(false); onClose(); } } window.addEventListener("keydown", onEscape); return () => window.removeEventListener("keydown", onEscape); }, [onClose]);
  const actions = [
    { label: "Despesa", detail: "Registrar um gasto", icon: ArrowUpRight, tone: "text-rose-500 bg-rose-500/10", run: () => { setMenuOpen(false); onOpenTransaction("expense"); } },
    { label: "Receita", detail: "Adicionar entrada", icon: ArrowDownLeft, tone: "text-emerald-500 bg-emerald-500/10", run: () => { setMenuOpen(false); onOpenTransaction("income"); } },
    { label: "Nova conta", detail: "Adicionar conta financeira", icon: Wallet, tone: "text-violet-500 bg-violet-500/10", run: () => { setMenuOpen(false); onOpenAccount(); } },
    { label: "Transferência", detail: "Entre contas · em breve", icon: ArrowLeftRight, tone: "text-blue-500 bg-blue-500/10", run: () => {}, disabled: true },
    { label: "Cartões", detail: "Gerenciar cartões e limites", icon: CreditCard, tone: "text-amber-500 bg-amber-500/10", run: () => { setMenuOpen(false); router.push("/cards"); } },
    { label: "Recorrência", detail: "Despesa ou receita fixa", icon: Repeat2, tone: "text-teal-500 bg-teal-500/10", run: () => { setMenuOpen(false); onOpenTransaction("expense", "recurring"); } },
  ];
  return <>
    {menuOpen && <div className="fixed inset-0 z-[70] bg-black/35 backdrop-blur-[2px]" onClick={() => setMenuOpen(false)} />}
    {menuOpen && <div className="fixed bottom-24 right-4 z-[71] w-[min(340px,calc(100vw-2rem))] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-2xl sm:bottom-24 sm:right-8"><div className="mb-2 flex items-center justify-between px-1"><span className="text-sm font-semibold">Criar novo</span><button onClick={() => setMenuOpen(false)} aria-label="Fechar menu"><X size={17}/></button></div><div className="grid grid-cols-2 gap-2">{actions.map(({label,detail,icon:Icon,tone,run,disabled})=><button key={label} disabled={disabled} onClick={run} className="flex min-h-[88px] flex-col items-start gap-2 rounded-xl border border-[var(--border)] p-3 text-left transition hover:bg-[var(--soft)] disabled:cursor-not-allowed disabled:opacity-50"><span className={`flex h-8 w-8 items-center justify-center rounded-lg ${tone}`}><Icon size={16}/></span><span className="text-xs font-semibold">{label}</span><span className="text-[10px] text-[var(--muted)]">{detail}</span></button>)}</div></div>}
    <button onClick={() => setMenuOpen(!menuOpen)} aria-label="Criar lançamento ou conta" className="fixed bottom-5 right-5 z-[72] flex h-14 w-14 items-center justify-center rounded-full bg-[var(--green)] text-white shadow-xl transition hover:scale-105 sm:bottom-7 sm:right-8"><Plus size={24} className={menuOpen ? "rotate-45 transition" : "transition"}/></button>
    {open && <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/45 p-2 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xl sm:rounded-3xl sm:p-5"><div className="mb-3 flex items-center justify-between"><h2 className="text-base font-semibold">{open === "account" ? "Adicionar conta" : type === "income" ? "Nova receita" : "Nova despesa"}</h2><button onClick={onClose} className="rounded-lg p-2 text-[var(--muted)] hover:bg-[var(--soft)]" aria-label="Fechar"><X size={18}/></button></div>{open === "account" ? <AccountForm initialOpen onCancel={onClose}/> : <TransactionForm key={type} accounts={accounts} categories={categories} onSaved={onSaved} initialType={type} initialMode={mode} onCancel={onClose}/>}</div></div>}
  </>;
}
