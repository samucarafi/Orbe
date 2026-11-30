"use client";
import { useMemo, useState } from "react";
import { saveInvestmentAllocationTargetsAction } from "@/features/investments/actions";

type Row = { scope: "type" | "asset"; key: string; groupKey?: string; label: string; actual: number; targetPercent: number };
export function AllocationTargets({ rows }: { rows: Row[] }) {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(rows.map((row) => [`${row.scope}:${row.key}`, row.targetPercent ? String(row.targetPercent) : ""])));
  const configured = useMemo(() => rows.some((row) => row.targetPercent > 0), [rows]);
  const targets = rows.map((row) => ({ scope: row.scope, key: row.key, ...(row.groupKey ? { groupKey: row.groupKey } : {}), targetPercent: Number(values[`${row.scope}:${row.key}`] || 0) })).filter((row) => row.targetPercent > 0);
  const typeTotal = targets.filter((row) => row.scope === "type").reduce((sum, row) => sum + row.targetPercent, 0);
  const assetGroups = targets.filter((row) => row.scope === "asset").reduce<Record<string, number>>((groups, row) => { const group = row.groupKey ?? ""; groups[group] = (groups[group] ?? 0) + row.targetPercent; return groups; }, {});
  const assetOver = Object.values(assetGroups).some((sum) => sum > 100.01);
  const assetMax = Math.max(0, ...Object.values(assetGroups));
  return <details className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
    <summary className="cursor-pointer text-sm font-semibold">Metas de alocação <span className="ml-1 text-xs font-normal text-[var(--muted)]">(opcional)</span></summary>
    <p className="mt-2 text-xs text-[var(--muted)]">Defina quanto deseja manter em cada classe e, se quiser, distribua a meta de cada classe entre os ativos. Os comparativos só aparecem depois que você configurar percentuais.</p>
    <form action={saveInvestmentAllocationTargetsAction} className="mt-4 space-y-4">
      <div><h3 className="mb-2 text-xs font-semibold">Por tipo de investimento</h3><div className="grid gap-2 sm:grid-cols-2">{rows.filter((row) => row.scope === "type").map((row) => <label key={row.key} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] p-3 text-xs"><span className="min-w-0">{row.label}<small className="block text-[10px] text-[var(--muted)]">Atual: {row.actual.toFixed(1).replace(".",",")}%</small></span><span className="flex items-center gap-1"><input value={values[`type:${row.key}`] ?? ""} onChange={(event) => setValues((current) => ({ ...current, [`type:${row.key}`]: event.target.value }))} inputMode="decimal" placeholder="—" className="w-16 rounded-lg border border-[var(--border)] bg-transparent px-2 py-1.5 text-right"/><span>%</span></span></label>)}</div><p className={`mt-1 text-[10px] ${typeTotal > 100.01 ? "text-rose-500" : "text-[var(--muted)]"}`}>Total das metas por tipo: {typeTotal.toFixed(1).replace(".",",")}%</p></div>
      <div><h3 className="mb-2 text-xs font-semibold">Por ativo dentro de cada tipo</h3><div className="grid gap-2 sm:grid-cols-2">{rows.filter((row) => row.scope === "asset").map((row) => <label key={row.key} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] p-3 text-xs"><span className="min-w-0 truncate">{row.label}<small className="block text-[10px] text-[var(--muted)]">Atual: {row.actual.toFixed(1).replace(".",",")}% da carteira</small></span><span className="flex items-center gap-1"><input value={values[`asset:${row.key}`] ?? ""} onChange={(event) => setValues((current) => ({ ...current, [`asset:${row.key}`]: event.target.value }))} inputMode="decimal" placeholder="—" className="w-16 rounded-lg border border-[var(--border)] bg-transparent px-2 py-1.5 text-right"/><span>%</span></span></label>)}</div><p className={`mt-1 text-[10px] ${assetOver ? "text-rose-500" : "text-[var(--muted)]"}`}>Maior soma de metas dentro de uma classe: {assetMax.toFixed(1).replace(".",",")}%</p></div>
      <input type="hidden" name="targets" value={JSON.stringify(targets)}/>
      <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-[10px] text-[var(--muted)]">{configured ? "Metas salvas podem ser ajustadas a qualquer momento." : "Nenhuma meta configurada ainda."}</span><button disabled={typeTotal > 100.01 || assetOver} className="rounded-xl bg-[var(--green)] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-40">Salvar metas</button></div>
    </form>
  </details>;
}
