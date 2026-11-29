import { Suspense } from "react";
import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongodb";
import Account from "@/models/Account";
import Category from "@/models/Category";
import Transaction from "@/models/Transaction";
import { Types } from "mongoose";
import { AppShellClient } from "./app-shell-client";
import type { AccountOption, TransactionOption } from "@/features/transactions/components/transaction-form";
const DEFAULT_CATEGORIES = { income: ["Salário", "Rendimentos", "Freelance", "Vendas", "Outros"], expense: ["Moradia", "Alimentação", "Transporte", "Saúde", "Lazer", "Educação", "Compras", "Outros"] } as const;
function AppShellFallback({ children }: { children: React.ReactNode }) { return <div className="min-h-screen bg-[var(--bg)]"><div className="mx-auto max-w-7xl p-6"><div className="animate-pulse space-y-4"><div className="h-10 w-40 rounded-xl bg-[var(--soft)]"/><div className="h-28 rounded-2xl bg-[var(--soft)]"/></div>{children}</div></div>; }
async function AppShellContent({ children }: { children: React.ReactNode }) {
 const session = await auth(); let accounts: AccountOption[]=[]; let categories: TransactionOption[]=[]; let searchItems: {label:string;detail:string;href:string;kind:"account"|"category"|"transaction"}[]=[]; let notifications: {id:string;description:string;date:string;amountCents:number;type:"income"|"expense"}[]=[];
 if(session?.user?.id){await connectMongo();const userId=session.user.id;const userObjectId=new Types.ObjectId(userId);for(const type of ["income","expense"] as const)for(const name of DEFAULT_CATEGORIES[type])await Category.updateOne({userId,type,name},{$setOnInsert:{userId:userObjectId,type,name,color:"#64748b",isDefault:true}},{upsert:true});const [accountDocs,categoryDocs,transactionDocs,pendingDocs]=await Promise.all([Account.find({userId,isArchived:false}).sort({name:1}).lean(),Category.find({userId}).sort({type:1,name:1}).lean(),Transaction.find({userId}).sort({date:-1}).limit(80).lean(),Transaction.find({userId,status:"pending",$expr:{$lte:["$date",{$add:["$$NOW",7*86400000]}]}}).sort({date:1}).limit(8).lean()]);accounts=accountDocs.map(a=>({id:String(a._id),name:a.name}));categories=categoryDocs.map(c=>({id:String(c._id),name:c.name,type:c.type}));searchItems=[...accountDocs.map(a=>({label:a.name,detail:"Conta financeira",href:"/accounts",kind:"account" as const})),...categoryDocs.map(c=>({label:c.name,detail:c.type==="income"?"Categoria de receita":"Categoria de despesa",href:"/?category="+String(c._id),kind:"category" as const})),...transactionDocs.map(t=>({label:t.description,detail:`${t.type==="income"?"Receita":"Despesa"} · ${(t.amountCents/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}`,href:"/?q="+encodeURIComponent(t.description)+"&month="+new Date(t.date).toISOString().slice(0,7),kind:"transaction" as const}))];notifications=pendingDocs.map(t=>({id:String(t._id),description:t.description,date:new Date(t.date).toISOString().slice(0,10),amountCents:t.amountCents,type:t.type}));}
 return <AppShellClient accounts={accounts} categories={categories} searchItems={searchItems} notifications={notifications}>{children}</AppShellClient>;
}
export function AppShell({children}:{children:React.ReactNode}){return <Suspense fallback={<AppShellFallback>{children}</AppShellFallback>}><AppShellContent>{children}</AppShellContent></Suspense>}
