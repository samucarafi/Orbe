"use client";
import { useEffect, useRef, useState } from "react";
import { linkMarketAssetAction } from "@/features/investments/actions";
type Result = { symbol?: string; name?: string; shortName?: string; longName?: string; assetType?: string; subType?: string; bondType?: string; maturityDate?: string };
export function MarketAssetSearch({ assetId, assetType }: { assetId: string; assetType: string }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef(0);
  const type = assetType === "crypto" ? "crypto" : assetType === "fixed_income" ? "treasury" : "listed";
  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) return;
    const id = ++requestId.current;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setBusy(true); setError("");
      try {
        const response = await fetch(`/api/investments/market?kind=search&type=${type}&q=${encodeURIComponent(term)}`, { signal: controller.signal });
        const data: unknown = await response.json();
        const record = typeof data === "object" && data !== null ? data as Record<string, unknown> : {};
        if (!response.ok) throw new Error(typeof record.error === "string" ? record.error : "Falha na busca.");
        if (id === requestId.current) setResults(Array.isArray(record.results) ? record.results as Result[] : []);
      } catch (reason) {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : "Não foi possível pesquisar o ativo."); setResults([]);
      } finally { if (id === requestId.current) setBusy(false); }
    }, 400);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, type]);
  return <details className="mt-3 border-t border-[var(--border)] pt-3"><summary className="cursor-pointer text-xs font-medium text-[var(--green)]">Localizar / vincular ativo na brapi</summary><div className="mt-3"><input value={query} onChange={(event) => { setQuery(event.target.value); setResults([]); setBusy(false); setError(""); }} placeholder="Digite nome ou ticker para ver sugestões" autoComplete="off" className="w-full min-w-0 rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-xs"/></div>{busy && <p className="mt-2 text-xs text-[var(--muted)]">Buscando...</p>}{error && <p className="mt-2 text-xs text-rose-500">{error}</p>}<div className="mt-2 max-h-56 space-y-1 overflow-y-auto">{results.map((item, index) => { const symbol = String(item.symbol ?? item.bondType ?? ""); const name = String(item.shortName ?? item.longName ?? item.name ?? item.bondType ?? symbol); return <form action={linkMarketAssetAction} key={`${symbol}-${index}`} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-2"><input type="hidden" name="assetId" value={assetId}/><input type="hidden" name="ticker" value={symbol}/><input type="hidden" name="marketName" value={name}/><input type="hidden" name="treasurySymbol" value={type === "treasury" ? symbol : ""}/><span className="min-w-0"><b className="block text-xs">{symbol || name}</b><small className="block truncate text-[10px] text-[var(--muted)]">{name}</small></span><button className="shrink-0 rounded-md border border-[var(--border)] px-2.5 py-1.5 text-[10px] font-semibold">Vincular</button></form>; })}</div>{!busy && query.trim().length >= 2 && results.length === 0 && !error && <p className="text-xs text-[var(--muted)]">Nenhum ativo encontrado.</p>}</details>;
}
