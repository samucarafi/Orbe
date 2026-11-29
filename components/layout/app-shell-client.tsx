"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { QuickLauncher } from "./quick-launcher";
import type { AccountOption, TransactionOption } from "@/features/transactions/components/transaction-form";
type SearchItem={label:string;detail:string;href:string;kind:"account"|"category"|"transaction"};
type Notice={id:string;description:string;date:string;amountCents:number;type:"income"|"expense"};
type ModalKind = "transaction" | "account" | "contribution" | "transfer" | null;
export function AppShellClient({children,accounts,categories,searchItems,notifications}:{children:React.ReactNode;accounts:AccountOption[];categories:TransactionOption[];searchItems:SearchItem[];notifications:Notice[]}) {
  const [openMenu,setOpenMenu]=useState(false); const [modal,setModal]=useState<ModalKind>(null); const [transactionType,setTransactionType]=useState<"income"|"expense">("expense"); const [transactionMode,setTransactionMode]=useState<"single"|"installment"|"recurring">("single"); const router=useRouter();
  function openTransaction(type:"income"|"expense",mode:"single"|"installment"|"recurring"="single"){setTransactionType(type);setTransactionMode(mode);setModal("transaction");setOpenMenu(false);}
  function openContribution(){setModal("contribution");setOpenMenu(false);}
  useEffect(()=>{function onOpenContribution(){setModal("contribution");setOpenMenu(false);}window.addEventListener("orbe:open-contribution",onOpenContribution);return()=>window.removeEventListener("orbe:open-contribution",onOpenContribution);},[]);
  function saved(){setModal(null);router.refresh();}
  return <><Sidebar mobileOpen={openMenu} onClose={()=>setOpenMenu(false)}/><div className="lg:pl-[258px]"><Topbar onMenuClick={()=>setOpenMenu(true)} searchItems={searchItems} notifications={notifications}/><main className="mx-auto max-w-[1440px] px-4 pb-28 pt-6 sm:px-7 lg:px-9 lg:pb-10">{children}</main></div><QuickLauncher accounts={accounts} categories={categories} open={modal} type={transactionType} mode={transactionMode} onOpenTransaction={openTransaction} onOpenAccount={()=>{setModal("account");setOpenMenu(false);}} onOpenContribution={openContribution} onOpenTransfer={()=>{setModal("transfer");setOpenMenu(false);}} onClose={()=>{setModal(null);router.refresh();}} onSaved={saved}/></>;
}
