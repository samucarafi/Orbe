"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { QuickLauncher } from "./quick-launcher";
import type { AccountOption, TransactionOption } from "@/features/transactions/components/transaction-form";
export function AppShellClient({ children, accounts, categories }: { children: React.ReactNode; accounts: AccountOption[]; categories: TransactionOption[] }) {
  const [openMenu, setOpenMenu] = useState(false);
  const [modal, setModal] = useState<"transaction" | "account" | null>(null);
  const [transactionType, setTransactionType] = useState<"income" | "expense">("expense");
  const [transactionMode, setTransactionMode] = useState<"single" | "installment" | "recurring">("single");
  const router = useRouter();
  function openTransaction(type: "income" | "expense", mode: "single" | "installment" | "recurring" = "single") { setTransactionType(type); setTransactionMode(mode); setModal("transaction"); setOpenMenu(false); }
  return <>
    <Sidebar mobileOpen={openMenu} onClose={() => setOpenMenu(false)} />
    <div className="lg:pl-[258px]">
      <Topbar onMenuClick={() => setOpenMenu(true)} onNewAction={() => openTransaction("expense", "single")} />
      <main className="mx-auto max-w-[1440px] px-4 pb-28 pt-6 sm:px-7 lg:px-9 lg:pb-10">{children}</main>
    </div>
    <QuickLauncher accounts={accounts} categories={categories} open={modal} type={transactionType} mode={transactionMode} onOpenTransaction={openTransaction} onOpenAccount={() => { setModal("account"); setOpenMenu(false); }} onClose={() => { setModal(null); router.refresh(); }} onSaved={() => { setModal(null); router.push("/"); router.refresh(); }} />
  </>;
}
