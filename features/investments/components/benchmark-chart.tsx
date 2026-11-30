"use client";
import { useEffect, useMemo, useState } from "react";

type Point = { date: string; value: number; flow?: number };
type Series = { id: string; label: string; unit: "daily-percent" | "annual-percent" | "monthly-percent" | "index" | "portfolio"; points: Point[] };
type ApiResponse = { macro?: unknown; ibov?: unknown; warnings?: string[] };
const colors: Record<string, string> = { cdi: "#16a34a", selic: "#0ea5e9", ipca: "#f59e0b", ibov: "#8b5cf6", orbe: "#e11d48" };
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null && !Array.isArray(value); }
function records(value: unknown): Record<string, unknown>[] { return Array.isArray(value) ? value.filter(isRecord) : []; }
function collectPoints(input: unknown): Point[] {
  return records(input).map((item) => {
    const rawDate = item.date ?? item.referenceDate ?? item.timestamp;
    const date = typeof rawDate === "number" ? new Date(rawDate * (rawDate < 10_000_000_000 ? 1000 : 1)).toISOString().slice(0, 10) : String(rawDate ?? "").slice(0, 10);
    return { date, value: Number(item.value ?? item.rate ?? item.close ?? item.adjustedClose ?? item.adjclose) };
  }).filter((item) => /^\d{4}-\d{2}-\d{2}$/.test(item.date) && Number.isFinite(item.value)).sort((a, b) => a.date.localeCompare(b.date));
}
function extractSeries(data: ApiResponse | null): Series[] {
  if (!data) return [];
  const output: Series[] = [];
  const macro = isRecord(data.macro) ? data.macro : {};
  for (const entry of records(macro.results)) {
    const metadata = isRecord(entry.series) ? entry.series : {};
    const slug = String(metadata.slug ?? "").toLowerCase();
    const observations = collectPoints(entry.observations ?? entry.data);
    if (!observations.length) continue;
    if (slug === "cdi") output.push({ id: "cdi", label: "CDI", unit: "daily-percent", points: observations });
    if (slug === "selic") output.push({ id: "selic", label: "Selic", unit: "annual-percent", points: observations });
    if (slug === "ipca12m" || slug === "ipca") output.push({ id: "ipca", label: slug === "ipca12m" ? "IPCA 12m" : "IPCA", unit: slug === "ipca12m" ? "annual-percent" : "monthly-percent", points: observations });
  }
  const ibov = isRecord(data.ibov) ? data.ibov : {};
  const quote = records(ibov.results)[0];
  const quoteData = quote && isRecord(quote.data) ? quote.data : quote ?? {};
  const ibovPoints = collectPoints(quoteData.historicalDataPrice ?? quoteData.historical ?? quoteData.prices);
  if (ibovPoints.length) output.push({ id: "ibov", label: "Ibovespa", unit: "index", points: ibovPoints });
  return output;
}
function monthKey(date: string) { return date.slice(0, 7); }
function monthLabel(key: string) { const [year, month] = key.split("-").map(Number); return new Date(year, month - 1, 1).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }).replace(" de ", "/"); }
function monthlyReturns(series: Series, months: string[]) {
  const grouped = new Map<string, Point[]>();
  for (const point of series.points) {
    const key = monthKey(point.date);
    grouped.set(key, [...(grouped.get(key) ?? []), point]);
  }

  let previousIndex: number | null = null;
  let accumulatedFactor = 1;
  let accumulatedYear = "";
  const output: { month: string; value: number; monthlyValue: number }[] = [];

  for (const month of months) {
    const points = grouped.get(month) ?? [];
    if (!points.length) continue;

    const year = month.slice(0, 4);
    // Rentabilidade acumulada é reiniciada em janeiro: dezembro mostra
    // o retorno composto de todos os meses daquele ano.
    if (year !== accumulatedYear) {
      accumulatedYear = year;
      accumulatedFactor = 1;
    }

    let monthlyFactor = 1;
    if (series.unit === "index" || series.unit === "portfolio") {
      const last = points[points.length - 1].value;
      if (series.unit === "portfolio") {
        const flow = points.reduce((sum, point) => sum + (point.flow ?? 0), 0);
        if (previousIndex !== null && previousIndex > 0) {
          monthlyFactor = Math.max(0.000001, (last - flow) / previousIndex);
        }
      } else if (previousIndex !== null && previousIndex > 0) {
        monthlyFactor = Math.max(0.000001, last / previousIndex);
      }
      previousIndex = last;
    } else if (series.unit === "daily-percent") {
      for (const point of points) monthlyFactor *= 1 + point.value / 100;
    } else if (series.unit === "annual-percent") {
      const divisor = points.length > 3 ? 252 : 12;
      for (const point of points) monthlyFactor *= Math.pow(1 + point.value / 100, 1 / divisor);
    } else {
      for (const point of points) monthlyFactor *= 1 + point.value / 100;
    }

    const monthlyValue = (monthlyFactor - 1) * 100;
    accumulatedFactor *= monthlyFactor;
    output.push({
      month,
      monthlyValue,
      value: (accumulatedFactor - 1) * 100,
    });
  }
  return output;
}
export function BenchmarkChart({ portfolioPoints = [] }: { portfolioPoints?: Point[] }) {
  const [data, setData] = useState<ApiResponse | null>(null);
  const [selected, setSelected] = useState<string[]>(["cdi", "ibov", "orbe"]);
  const [period, setPeriod] = useState("12m");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [hovered, setHovered] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    fetch("/api/investments/market?kind=benchmarks", { cache: "no-store" }).then(async (response) => {
      const json: unknown = await response.json(); const record = isRecord(json) ? json : {};
      if (!response.ok) throw new Error(typeof record.error === "string" ? record.error : "Não foi possível carregar os indicadores.");
      return record as ApiResponse;
    }).then((json) => { if (active) setData(json); }).catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Falha ao consultar indicadores."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const cutoff = useMemo(() => { const date = new Date(); date.setMonth(date.getMonth() - (period === "12m" ? 12 : period === "24m" ? 24 : 60)); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`; }, [period]);
  const prepared = useMemo(() => {
    const base = extractSeries(data).map((item) => ({ ...item, points: item.points.filter((point) => monthKey(point.date) >= cutoff) }));
    if (portfolioPoints.length > 1) base.push({ id: "orbe", label: "ORBE", unit: "portfolio", points: portfolioPoints.filter((point) => monthKey(point.date) >= cutoff) });
    const months = Array.from(new Set(base.flatMap((item) => item.points.map((point) => monthKey(point.date))))).sort();
    return { months, series: base.filter((item) => selected.includes(item.id)).map((item) => ({ ...item, monthly: monthlyReturns(item, months) })) };
  }, [data, portfolioPoints, selected, cutoff]);
  const values = prepared.series.flatMap((item) => item.monthly.map((point) => point.value));
  const min = values.length ? Math.min(0, ...values) - 1 : -2;
  const max = values.length ? Math.max(0, ...values) + 1 : 2;
  const width = 820, height = 300, left = 48, right = 14, top = 16, bottom = 42;
  const x = (index: number) => left + (prepared.months.length <= 1 ? 0 : index / (prepared.months.length - 1)) * (width - left - right);
  const y = (value: number) => height - bottom - ((value - min) / Math.max(0.01, max - min)) * (height - top - bottom);
  const lines = prepared.series.map((series) => {
    const lookup = new Map(series.monthly.map((point) => [point.month, {
      value: point.value,
      monthlyValue: point.monthlyValue,
    }]));
    const points = prepared.months.map((month, index) => {
      const values = lookup.get(month);
      return values ? { month, index, value: values.value, monthlyValue: values.monthlyValue } : null;
    }).filter((point): point is { month: string; index: number; value: number; monthlyValue: number } => point !== null);
    return { ...series, points, path: points.map((point, index) => `${index ? "L" : "M"}${x(point.index)},${y(point.value)}`).join(" ") };
  }).filter((series) => series.points.length > 0);
  const warnings = data?.warnings?.filter(Boolean) ?? [];
  const hasOrbe = portfolioPoints.length > 1;
  return <section className="min-w-0 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h2 className="font-semibold">Comparativo de rentabilidade</h2><p className="mt-1 max-w-2xl text-xs text-[var(--muted)]">Rentabilidade composta acumulada no ano. Passe o cursor ou toque no gráfico para ver o retorno do mês e o acumulado de cada indicador.</p></div><select value={period} onChange={(event) => setPeriod(event.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs"><option value="12m">12 meses</option><option value="24m">24 meses</option><option value="60m">5 anos</option></select></div>
    <div className="mt-4 flex flex-wrap gap-2">{[{id:"cdi",label:"CDI"},{id:"selic",label:"Selic"},{id:"ipca",label:"IPCA"},{id:"ibov",label:"Ibovespa"},{id:"orbe",label:"Minha carteira"}].map((item) => <button key={item.id} type="button" disabled={item.id === "orbe" && !hasOrbe} onClick={() => setSelected((current) => current.includes(item.id) ? current.filter((value) => value !== item.id) : [...current, item.id])} className={`rounded-full border px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-35 ${selected.includes(item.id) ? "border-[var(--green)] bg-[var(--green-soft)]" : "border-[var(--border)] text-[var(--muted)]"}`}>{item.label}</button>)}</div>
    {loading ? <p className="py-14 text-center text-sm text-[var(--muted)]">Carregando indicadores...</p> : error ? <p className="py-10 text-center text-sm text-amber-600">{error} Confira a configuração e a cobertura da brapi.</p> : !lines.length ? <div className="py-10 text-center"><p className="text-sm text-[var(--muted)]">Ainda não há séries suficientes para o período selecionado.</p>{warnings.length > 0 && <p className="mt-2 text-xs text-amber-600">{warnings.join(" · ")}</p>}</div> : <>
      <div className="mt-4 w-full overflow-x-auto"><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Gráfico de retorno mensal percentual por mês" className="h-auto w-full min-w-[580px] touch-pan-x" onPointerLeave={() => setHovered(null)} onPointerMove={(event) => { const rect = event.currentTarget.getBoundingClientRect(); const localX = (event.clientX - rect.left) / rect.width * width; const index = Math.round((localX - left) / Math.max(1, width - left - right) * Math.max(0, prepared.months.length - 1)); setHovered(Math.max(0, Math.min(prepared.months.length - 1, index))); }}>
        {[0, .25, .5, .75, 1].map((fraction) => { const value = max - fraction * (max - min); return <g key={fraction}><line x1={left} y1={y(value)} x2={width-right} y2={y(value)} stroke="currentColor" opacity=".12" strokeDasharray="4 5"/><text x={left-8} y={y(value)+4} textAnchor="end" fontSize="10" fill="currentColor" opacity=".65">{value.toFixed(1).replace(".",",")}%</text></g>; })}
        {prepared.months.map((month, index) => index % Math.max(1, Math.ceil(prepared.months.length / 8)) === 0 || index === prepared.months.length - 1 ? <text key={month} x={x(index)} y={height-12} textAnchor="middle" fontSize="10" fill="currentColor" opacity=".65">{monthLabel(month)}</text> : null)}
        {lines.map((line) => <g key={line.id}><path d={line.path} fill="none" stroke={colors[line.id]} strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round"/>{line.points.map((point) => <circle key={`${line.id}-${point.month}`} cx={x(point.index)} cy={y(point.value)} r={hovered === point.index ? 5 : 2.3} fill={colors[line.id]} stroke="var(--surface)" strokeWidth="1.5"/> )}</g>)}
        {hovered !== null && prepared.months[hovered] && <line x1={x(hovered)} x2={x(hovered)} y1={top} y2={height-bottom} stroke="currentColor" opacity=".3" strokeDasharray="3 4"/>}
        <rect x={left} y={top} width={width-left-right} height={height-top-bottom} fill="transparent"/>
      </svg></div>
      {hovered !== null && prepared.months[hovered] && <div className="mt-2 rounded-xl bg-[var(--surface-elevated,var(--surface))] p-3"><p className="mb-2 text-xs font-semibold">{monthLabel(prepared.months[hovered])}</p><div className="flex flex-wrap gap-x-4 gap-y-2">{lines.map((line) => { const point = line.points.find((item) => item.index === hovered); return point ? <span key={line.id} className="text-xs"><i className="mr-1 inline-block h-2 w-2 rounded-full" style={{background:colors[line.id]}}/>{line.label}: mês <b>{Number(point.monthlyValue ?? 0).toFixed(2).replace(".",",")}%</b> · acumulado no ano <b>{Number(point.value ?? 0).toFixed(2).replace(".",",")}%</b></span> : null; })}</div></div>}
      <div className="mt-3 flex flex-wrap gap-4">{lines.map((line) => { const latest = line.monthly.at(-1)?.value; return <div key={line.id} className="flex items-center gap-2 text-xs"><i className="h-2.5 w-2.5 rounded-full" style={{background:colors[line.id]}}/><span>{line.label}</span><b>{latest === undefined ? "—" : `${Number(latest).toFixed(2).replace(".",",")}%`}</b></div>; })}</div>
    </>}
    <p className="mt-4 text-[10px] leading-5 text-[var(--muted)]">CDI e Selic são convertidos para retorno mensal; IPCA usa a variação mensal (ou equivalente mensal da série anual); Ibovespa usa a variação mensal do índice. Os retornos mensais são compostos e reiniciam em janeiro para mostrar o acumulado de cada ano. A carteira ORBE só aparece após existirem snapshots suficientes e desconta os fluxos externos registrados desde que o histórico começou a ser coletado. Dados antigos indisponíveis não são inventados.</p>
  </section>;
}
