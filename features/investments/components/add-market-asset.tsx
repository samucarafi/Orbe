"use client";

import { useEffect, useRef, useState } from "react";
import { createAssetAction } from "@/features/investments/actions";

type AssetType = "stock" | "reit" | "fund" | "crypto" | "fixed_income";
type SearchResult = {
  symbol?: string;
  name?: string;
  shortName?: string;
  longName?: string;
  assetType?: string;
  subType?: string;
  bondType?: string;
  maturityDate?: string;
};

const assetTypeOptions: { value: AssetType; label: string }[] = [
  { value: "stock", label: "Ações" },
  { value: "reit", label: "Fundos imobiliários (FIIs)" },
  { value: "fund", label: "ETFs e fundos listados" },
  { value: "crypto", label: "Criptoativos" },
  { value: "fixed_income", label: "Renda fixa / Tesouro Direto" },
];

export function AddMarketAsset() {
  const [assetType, setAssetType] = useState<AssetType>("stock");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<SearchResult | null>(null);
  const [referencePriceCents, setReferencePriceCents] = useState(0);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteMessage, setQuoteMessage] = useState("");
  const requestId = useRef(0);
  const suppressSearch = useRef(false);

  useEffect(() => {
    const term = query.trim();
    if (suppressSearch.current) { suppressSearch.current = false; return; }
    if (term.length < 2) return;
    const id = ++requestId.current;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setBusy(true);
      setError("");
      try {
        const searchType = assetType === "crypto" ? "crypto" : assetType === "fixed_income" ? "treasury" : "listed";
        const response = await fetch(`/api/investments/market?kind=search&type=${searchType}&q=${encodeURIComponent(term)}`, { signal: controller.signal });
        const payload: unknown = await response.json();
        if (!response.ok) {
          const record = typeof payload === "object" && payload !== null ? payload as Record<string, unknown> : {};
          throw new Error(typeof record.error === "string" ? record.error : "Não foi possível pesquisar na brapi.");
        }
        const record = typeof payload === "object" && payload !== null ? payload as Record<string, unknown> : {};
        const rows = Array.isArray(record.results) ? record.results as SearchResult[] : [];
        if (id === requestId.current) setResults(rows.slice(0, 12));
      } catch (reason) {
        if (controller.signal.aborted) return;
        setResults([]);
        setError(reason instanceof Error ? reason.message : "Falha na pesquisa de ativos.");
      } finally {
        if (id === requestId.current) setBusy(false);
      }
    }, 400);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [assetType, query]);

  async function choose(item: SearchResult) {
    setSelected(item);
    suppressSearch.current = true;
    setReferencePriceCents(0);
    setQuoteMessage("");
    setQuery(String(item.symbol ?? item.bondType ?? item.shortName ?? item.name ?? ""));
    setResults([]);
    const selectedSymbol = String(item.symbol ?? item.bondType ?? "").trim();
    if (!selectedSymbol) return;
    setQuoteLoading(true);
    try {
      const quoteType = assetType === "crypto" ? "crypto" : assetType === "fixed_income" ? "treasury" : "listed";
      const response = await fetch(`/api/investments/market?kind=quote&type=${quoteType}&symbol=${encodeURIComponent(selectedSymbol)}`);
      const payload: unknown = await response.json();
      const root = typeof payload === "object" && payload !== null ? payload as Record<string, unknown> : {};
      const first = Array.isArray(root.results) ? root.results[0] : Array.isArray(root.coins) ? root.coins[0] : undefined;
      const itemRecord = typeof first === "object" && first !== null ? first as Record<string, unknown> : {};
      const dataRecord = typeof itemRecord.data === "object" && itemRecord.data !== null ? itemRecord.data as Record<string, unknown> : itemRecord;
      const price = Number(dataRecord.regularMarketPrice ?? dataRecord.sellPrice ?? dataRecord.basePrice ?? dataRecord.buyPrice);
      if (response.ok && Number.isFinite(price) && price > 0) setReferencePriceCents(Math.round(price * 100));
      else setQuoteMessage("Cotação não disponível para este ativo agora. Você poderá informar o preço na compra.");
    } catch {
      setQuoteMessage("Não foi possível consultar a cotação agora. Você poderá informar o preço na compra.");
    } finally { setQuoteLoading(false); }
  }

  const symbol = String(selected?.symbol ?? selected?.bondType ?? "").trim();
  const name = String(selected?.shortName ?? selected?.longName ?? selected?.name ?? selected?.bondType ?? symbol).trim();
  return (
    <details className="rounded-2xl border border-[var(--green)]/25 bg-[var(--green-soft)]/30 p-4" open>
      <summary className="cursor-pointer list-none text-sm font-semibold text-[var(--green)]">+ Adicionar ativo à carteira</summary>
      <p className="mt-2 text-xs text-[var(--muted)]">Escolha o tipo e comece a digitar. As sugestões aparecem automaticamente; a busca fica em cache por 30 dias para evitar chamadas repetidas à API.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-[220px_minmax(0,1fr)]">
        <select value={assetType} onChange={(event) => { setAssetType(event.target.value as AssetType); setResults([]); setSelected(null); setQuery(""); setBusy(false); setError(""); setReferencePriceCents(0); }} className="min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-xs">
          {assetTypeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <input value={query} onChange={(event) => { setQuery(event.target.value); setSelected(null); setResults([]); setBusy(false); setError(""); setReferencePriceCents(0); }} placeholder={assetType === "crypto" ? "Digite BTC, Ethereum..." : assetType === "fixed_income" ? "Digite Tesouro Selic, Tesouro IPCA..." : "Digite PETR4, MXRF11, IVVB11..."} className="min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-xs" autoComplete="off" />
      </div>
      {busy && <p className="mt-2 text-xs text-[var(--muted)]">Buscando opções...</p>}
      {error && <p role="alert" className="mt-2 text-xs text-rose-500">{error}</p>}
      {!busy && query.trim().length >= 2 && results.length === 0 && !error && !selected && <p className="mt-2 text-xs text-[var(--muted)]">Nenhuma opção encontrada para esse tipo de investimento.</p>}
      {results.length > 0 && <div className="mt-2 max-h-64 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]">{results.map((item, index) => {
        const itemSymbol = String(item.symbol ?? item.bondType ?? "").trim();
        const itemName = String(item.shortName ?? item.longName ?? item.name ?? item.bondType ?? itemSymbol).trim();
        return <button type="button" key={`${itemSymbol || itemName}-${index}`} onClick={() => choose(item)} className="flex w-full items-center justify-between gap-3 border-b border-[var(--border)] px-3 py-2.5 text-left last:border-0 hover:bg-[var(--green-soft)]"><span className="min-w-0"><b className="block text-xs">{itemSymbol || itemName}</b><small className="block truncate text-[10px] text-[var(--muted)]">{itemName}{item.maturityDate ? ` · Vencimento ${item.maturityDate}` : ""}</small></span><span className="shrink-0 text-[10px] font-semibold text-[var(--green)]">Selecionar</span></button>;
      })}</div>}
      {selected && <form action={createAssetAction} className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--green)]/30 bg-[var(--surface)] p-3">
        <input type="hidden" name="name" value={name || symbol} />
        <input type="hidden" name="type" value={assetType} />
        <input type="hidden" name="ticker" value={symbol} />
        {assetType === "fixed_income" && <input type="hidden" name="treasurySymbol" value={symbol} />}
        <input type="hidden" name="maturityDate" value={selected.maturityDate ?? ""} />
        <input type="hidden" name="referencePriceCents" value={referencePriceCents} />
        <span className="min-w-0 flex-1"><strong className="block text-xs">{symbol || name}</strong><small className="block truncate text-[10px] text-[var(--muted)]">{name} · {quoteLoading ? "consultando preço..." : referencePriceCents > 0 ? `Preço de referência: R$ ${(referencePriceCents / 100).toFixed(2).replace(".", ",")}` : "preço pode ser informado na compra"}</small>{quoteMessage && <small className="mt-1 block text-[10px] text-amber-600">{quoteMessage}</small>}</span>
        <button type="submit" disabled={quoteLoading} className="shrink-0 rounded-lg bg-[var(--green)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60">Adicionar à carteira</button>
      </form>}
      {assetType === "fixed_income" && <p className="mt-3 text-[10px] leading-5 text-[var(--muted)]">Tesouro Direto pode ser pesquisado na API. CDB, LCI e LCA são produtos emitidos por instituições e devem ser cadastrados com nome, indexador, percentual contratado e vencimento, pois não existe um ticker público único para cada emissão.</p>}
    </details>
  );
}
