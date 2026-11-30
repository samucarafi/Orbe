"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { MobileBottomNav } from "./mobile-bottom-nav";
import { QuickLauncher } from "./quick-launcher";
import { PushNotificationsControl } from "@/components/providers/push-notifications-control";
import type { AccountOption, TransactionOption } from "@/types/finance";
import type { SearchItem, ShellNotification } from "@/types/app-shell";

type ModalKind = "transaction" | "account" | "contribution" | "transfer" | null;

export function AppShellClient({
  children,
  accounts,
  categories,
  searchItems,
  notifications,
}: {
  children: React.ReactNode;
  accounts: AccountOption[];
  categories: TransactionOption[];
  searchItems: SearchItem[];
  notifications: ShellNotification[];
}) {
  const [modal, setModal] = useState<ModalKind>(null);
  const [transactionType, setTransactionType] = useState<"income" | "expense">("expense");
  const [transactionMode, setTransactionMode] = useState<"single" | "installment" | "recurring">("single");
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => { const open = () => setModal("contribution"); window.addEventListener("orbe:open-contribution", open); return () => window.removeEventListener("orbe:open-contribution", open); }, []);

  const openTransaction = useCallback((type: "income" | "expense", mode: "single" | "installment" | "recurring" = "single") => {
    setTransactionType(type);
    setTransactionMode(mode);
    setModal("transaction");
  }, []);
  const openContribution = useCallback(() => setModal("contribution"), []);
  const openAccount = useCallback(() => setModal("account"), []);
  const openTransfer = useCallback(() => setModal("transfer"), []);
  const closeModal = useCallback(() => setModal(null), []);
  const saved = useCallback(() => {
    setModal(null);
    router.refresh();
  }, [router]);

  return (
    <>
      <Sidebar />
      <div className="min-h-dvh lg:pl-[258px]">
        <Topbar searchItems={searchItems} notifications={notifications} />
        <main className="mx-auto min-h-[calc(100dvh-64px)] max-w-[1440px] px-3 pb-28 pt-4 sm:px-6 sm:pt-6 lg:px-9 lg:pb-10">
          <PushNotificationsControl variant="banner" />
          <div key={pathname} className="page-enter">
            {children}
          </div>
        </main>
      </div>
      <MobileBottomNav />
      <QuickLauncher
        accounts={accounts}
        categories={categories}
        open={modal}
        type={transactionType}
        mode={transactionMode}
        onOpenTransaction={openTransaction}
        onOpenAccount={openAccount}
        onOpenContribution={openContribution}
        onOpenTransfer={openTransfer}
        onClose={closeModal}
        onSaved={saved}
      />
    </>
  );
}
