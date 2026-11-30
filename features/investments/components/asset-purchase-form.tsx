"use client";

import { useEffect, useMemo, useState } from "react";
import { createAssetAndBuyAction } from "@/features/investments/actions";
import { Plus, Search, Sparkles, TrendingUp, X } from "lucide-react";

type AssetKind = "stock" | "fund" | "reit" | "crypto" | "fixed_income" | "other";
type SearchResult = { ticker: string; name: string; price: number | null; logo: string | null };
const kinds: { value: AssetKind; label: string }[] = [
  { value: "stock", label: "Ações" }, { value: "reit", label: "FIIs" },
  { value: "fund", label: "ETFs e fundos listados" }, { value: "crypto", label: "Criptoativos" },
  { value: "fixed_income", label: "Renda fixa / Tesouro" }, { value: "other", label: "Outros" },
];
const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function AssetPurchaseForm() {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<AssetKind>("stock");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [selected, setSelected] = useState<SearchResult | null>(null);
  const [searching, setSearching] = useState(false);
  const [quantity, setQuantity] = useState("1");
  const [unitPrice, setUnitPrice] = useState("");
  const [fees, setFees] = useState("0");
  const [rate, setRate] = useState("");
  const [fixedProduct, setFixedProduct] = useState("CDB");
  const [indexer, setIndexer] = useState("CDI");
  const [institution, setInstitution] = useState("");
  const [manualName, setManualName] = useState("");
  const [message, setMessage] = useState("");

  const searchType = kind === "fixed_income" && fixedProduct.startsWith("Tesouro") ? "treasury" : kind;

  useEffect(() => {
    if (!["stock", "fund", "reit", "crypto", "treasury"].includes(searchType) || query.trim().length < 2 || selected) {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const response = await fetch(`/api/investments/search?q=${encodeURIComponent(query.trim())}&type=${searchType}`, { signal: controller.signal });
        const data = await response.json() as { results?: SearchResult[]; message?: string };
        setResults(data.results ?? []);
        setMessage(data.message ?? "");
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) setMessage("Não foi possível buscar os ativos.");
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 350);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [searchType, query, selected]);

  const total = useMemo(() => {
    const q = Number(quantity.replace(",", ".")) || 0;
    const p = Number(unitPrice.replace(/\./g, "").replace(",", ".")) || 0;
    const f = Number(fees.replace(/\./g, "").replace(",", ".")) || 0;
    return Math.max(0, q * p + f);
  }, [quantity, unitPrice, fees]);

  function choose(item: SearchResult) {
    setSelected(item);
    setQuery(item.ticker);
    setManualName(item.name);
    if (item.price !== null) setUnitPrice(item.price.toFixed(2).replace(".", ","));
    setResults([]);
  }
  function resetSearch() {
    setSelected(null); setQuery(""); setManualName(""); setUnitPrice(""); setResults([]); setSearching(false); setMessage("");
  }

  return <>
    <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-xl bg-[var(--green)] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-90"><Plus size={16}/> Registrar investimento</button>
    {open && <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/55 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-label="Registrar investimento" className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl sm:rounded-3xl">
    <div className="flex items-start gap-3 border-b border-[var(--border)] bg-[var(--green-soft)]/50 p-4 sm:p-5">
      <span className="rounded-xl bg-[var(--green)]/10 p-2 text-[var(--green)]"><TrendingUp size={19}/></span>
      <div className="min-w-0 flex-1"><h2 className="font-semibold">Registrar investimento</h2><p className="mt-1 text-xs text-[var(--muted)]">Escolha o tipo, encontre o ativo e registre a primeira compra. O preço de mercado é preenchido quando disponível.</p></div><button type="button" onClick={() => setOpen(false)} aria-label="Fechar" className="rounded-lg p-2 text-[var(--muted)] hover:bg-black/5"><X size={18}/></button>
    </div>
    <form action={createAssetAndBuyAction} className="grid min-w-0 gap-4 p-4 sm:p-5">
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="min-w-0 text-xs font-medium">Tipo de investimento
          <select name="type" value={kind} onChange={(event) => { setKind(event.target.value as AssetKind); resetSearch(); }} className="mt-1.5 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm">
            {kinds.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
        <label className="relative min-w-0 text-xs font-medium">{["stock", "fund", "reit", "crypto"].includes(kind) || searchType === "treasury" ? "Buscar por nome ou código" : "Nome do investimento"}
          <span className="relative mt-1.5 block">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"/>
            <input value={query} onChange={(event) => { setQuery(event.target.value); setSelected(null); setManualName(event.target.value); setResults([]); setSearching(false); setMessage(""); }} placeholder={kind === "fixed_income" ? "Ex.: CDB 110% CDI ou Tesouro Selic" : kind === "crypto" ? "Ex.: BTC ou Bitcoin" : "Ex.: PETR4 ou Petrobras"} className="w-full min-w-0 rounded-xl border border-[var(--border)] bg-transparent py-2.5 pl-9 pr-3 text-sm" autoComplete="off"/>
          </span>
          {searching && <span className="mt-1 block text-[10px] text-[var(--muted)]">Buscando opções…</span>}{message && <span className="mt-1 block text-[10px] text-[var(--muted)]">{message}</span>}
          {results.length > 0 && <div className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 shadow-xl">{results.map((item) => <button type="button" key={item.ticker} onClick={() => choose(item)} className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-[var(--green-soft)]"><span className="min-w-0"><b className="block text-xs">{item.ticker}</b><span className="block truncate text-[10px] text-[var(--muted)]">{item.name}</span></span><span className="shrink-0 text-xs font-semibold">{item.price === null ? "—" : money(item.price)}</span></button>)}</div>}
        </label>
      </div>
      <input type="hidden" name="ticker" value={selected?.ticker ?? (["stock","fund","reit","crypto"].includes(kind) || searchType === "treasury" ? (selected?.ticker ?? query.trim().toUpperCase()) : "")}/>
      <input type="hidden" name="name" value={selected?.name ?? manualName}/>
      {selected && <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--green-soft)] px-3 py-2.5"><span className="min-w-0 text-xs"><b>{selected.ticker}</b><span className="ml-2 text-[var(--muted)]">{selected.name}</span></span><button type="button" onClick={resetSearch} className="shrink-0 text-xs font-semibold text-[var(--green)]">Alterar</button></div>}
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="min-w-0 text-xs font-medium">Corretora / instituição
          <input name="institution" value={institution} onChange={(event) => setInstitution(event.target.value)} placeholder="Ex.: Nu Invest, XP, Tesouro Direto" className="mt-1.5 w-full min-w-0 rounded-xl border border-[var(--border)] bg-transparent px-3 py-2.5 text-sm"/>
        </label>
        {kind === "fixed_income" ? <div className="grid min-w-0 grid-cols-2 gap-2">
          <label className="col-span-2 min-w-0 text-xs font-medium">Produto<select name="fixedProduct" value={fixedProduct} onChange={(event) => { setFixedProduct(event.target.value); resetSearch(); }} className="mt-1.5 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2 py-2.5 text-sm"><option>CDB</option><option>LCI</option><option>LCA</option><option>Debênture</option><option>Tesouro Selic</option><option>Tesouro IPCA+</option><option>Tesouro Prefixado</option></select></label>
          <label className="min-w-0 text-xs font-medium">Indexador<select name="indexer" value={indexer} onChange={(event) => setIndexer(event.target.value)} className="mt-1.5 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2 py-2.5 text-sm"><option>CDI</option><option>IPCA</option><option>SELIC</option><option>Prefixado</option><option>IGP-M</option></select></label>
          <label className="min-w-0 text-xs font-medium">Taxa (% a.a. ou % CDI)<input name="ratePercent" value={rate} onChange={(event) => setRate(event.target.value)} placeholder={indexer === "CDI" ? "Ex.: 110" : "Ex.: 6,5"} className="mt-1.5 w-full min-w-0 rounded-xl border border-[var(--border)] bg-transparent px-2 py-2.5 text-sm"/></label>
        </div> : <label className="min-w-0 text-xs font-medium">Quantidade<input name="quantity" value={quantity} onChange={(event) => setQuantity(event.target.value)} required inputMode="decimal" className="mt-1.5 w-full min-w-0 rounded-xl border border-[var(--border)] bg-transparent px-3 py-2.5 text-sm"/></label>}
      </div>
      <div className="grid min-w-0 gap-3 sm:grid-cols-3">
        <label className="min-w-0 text-xs font-medium">{kind === "fixed_income" ? (fixedProduct.startsWith("Tesouro") ? "Preço unitário do título (R$)" : "Valor aplicado (R$)") : "Preço unitário (R$)"}
          <input name="unitPrice" value={unitPrice} onChange={(event) => setUnitPrice(event.target.value)} required inputMode="decimal" placeholder="0,00" className="mt-1.5 w-full min-w-0 rounded-xl border border-[var(--border)] bg-transparent px-3 py-2.5 text-sm"/>
        </label>
        {kind !== "fixed_income" && <label className="min-w-0 text-xs font-medium">Taxas (R$)<input name="fees" value={fees} onChange={(event) => setFees(event.target.value)} inputMode="decimal" className="mt-1.5 w-full min-w-0 rounded-xl border border-[var(--border)] bg-transparent px-3 py-2.5 text-sm"/></label>}
        <label className="min-w-0 text-xs font-medium">Data da compra<input name="date" type="date" defaultValue={new Date().toISOString().slice(0,10)} required className="mt-1.5 w-full min-w-0 rounded-xl border border-[var(--border)] bg-transparent px-3 py-2.5 text-sm"/></label>
      </div>
      <input type="hidden" name="amount" value={total.toFixed(2).replace(".", ",")}/>
      <input type="hidden" name="notes" value={kind === "fixed_income" ? `${fixedProduct} · ${indexer}${rate ? ` ${rate}%` : ""}` : ""}/>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--surface-hover,var(--green-soft))] p-3">
        <div><span className="text-[10px] text-[var(--muted)]">Total estimado da compra</span><p className="text-lg font-semibold">{money(total)}</p></div>
        <button type="submit" disabled={!manualName.trim() || !unitPrice.trim()} className="inline-flex items-center gap-2 rounded-xl bg-[var(--green)] px-5 py-3 text-xs font-semibold text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-50"><Sparkles size={15}/>Registrar compra</button>
      </div>
      <p className="text-[10px] leading-4 text-[var(--muted)]">Para ativos negociados, a busca tenta preencher a cotação unitária; confirme o preço executado. Em renda fixa, informe o valor aplicado e as condições contratadas.</p>
    </form>
      </section>
    </div>}
  </>;
}
