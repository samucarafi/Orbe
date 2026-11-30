import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongodb";
import InvestmentAsset from "@/models/InvestmentAsset";
import InvestmentOperation from "@/models/InvestmentOperation";
import MarketApiCache from "@/models/MarketApiCache";
const BASE = "https://brapi.dev/api";
function apiHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  const key = process.env.BRAPI_API_KEY;
  if (key) headers.Authorization = `Bearer ${key}`;
  return headers;
}
function currentMarketSlot(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  const day = `${value("year")}-${value("month")}-${value("day")}`;
  const hour = Number(value("hour"));
  return `${day}:${hour < 14 ? "morning" : "afternoon"}`;
}

async function brapi(path: string, cacheGroup: "market" | "search" = "market"): Promise<unknown> {
  await connectMongo();
  const cacheKey = path;
  const slot = cacheGroup === "search" ? "search-30d-v1" : currentMarketSlot();
  const cached = await MarketApiCache.findOne({ cacheKey, slot, expiresAt: { $gt: new Date() } }).lean();
  if (cached) return cached.payload;

  const response = await fetch(`${BASE}${path}`, { headers: apiHeaders(), cache: "no-store" });
  const data: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const record = isRecord(data) ? data : {};
    const message = typeof record.message === "string" ? record.message : `A brapi respondeu HTTP ${response.status}.`;
    throw new Error(message);
  }
  const ttlMs = cacheGroup === "search" ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  await MarketApiCache.updateOne(
    { cacheKey, slot },
    { $set: { payload: data, expiresAt: new Date(Date.now() + ttlMs) } },
    { upsert: true },
  );
  return data;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function recordArray(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  const params = request.nextUrl.searchParams;
  const kind = params.get("kind") ?? "";
  try {
    if (kind === "search") {
      const query = (params.get("q") ?? "").trim().slice(0, 60);
      const type = params.get("type") ?? "listed";
      if (query.length < 2) return NextResponse.json({ results: [] });
      if (type === "crypto") {
        const data = await brapi(`/v2/crypto/available`, "search");
        const coins = isRecord(data) && Array.isArray(data.coins) ? data.coins.filter((coin): coin is string => typeof coin === "string") : [];
        return NextResponse.json({ results: coins.filter((coin) => coin.toLowerCase().includes(query.toLowerCase())).slice(0, 20).map((symbol) => ({ symbol, name: symbol, assetType: "crypto" })) });
      }
      if (type === "treasury") {
        const data = await brapi(`/v2/treasury/list?limit=50&search=${encodeURIComponent(query)}`, "search");
        return NextResponse.json({ results: isRecord(data) ? recordArray(data.results) : [] });
      }
      const data = await brapi(`/v2/tickers?search=${encodeURIComponent(query)}&limit=20`, "search");
      return NextResponse.json({ results: isRecord(data) ? recordArray(data.results) : [] });
    }
    if (kind === "quote") {
      const symbol = (params.get("symbol") ?? "").trim().toUpperCase().slice(0, 24);
      const type = params.get("type") ?? "listed";
      if (!symbol) return NextResponse.json({ error: "Informe o ticker." }, { status: 400 });
      const data = type === "crypto"
        ? await brapi(`/v2/crypto?coin=${encodeURIComponent(symbol)}&currency=BRL`)
        : type === "treasury"
          ? await brapi(`/v2/treasury/indicators?symbols=${encodeURIComponent(symbol)}`)
          : await brapi(`/v2/stocks/quote?symbols=${encodeURIComponent(symbol)}`);
      return NextResponse.json(data);
    }
    if (kind === "refresh-asset") {
      const assetId = params.get("assetId") ?? "";
      await connectMongo();
      const asset = await InvestmentAsset.findOne({ _id: assetId, userId: session.user.id, active: true }).lean();
      if (!asset) return NextResponse.json({ error: "Ativo não encontrado." }, { status: 404 });
      let unitPrice: number | null = null;
      let source = "";
      if (asset.type === "fixed_income" && asset.treasurySymbol) {
        const data = await brapi(`/v2/treasury/indicators?symbols=${encodeURIComponent(asset.treasurySymbol)}`);
        const item = isRecord(data) ? recordArray(data.results)[0] : undefined;
        unitPrice = Number(item?.sellPrice ?? item?.basePrice ?? item?.buyPrice);
        source = "Preço indicativo Tesouro Direto";
      } else if (asset.type === "fixed_income" && asset.fixedIncomeIndex && (asset.fixedIncomeRate ?? 0) > 0 && !asset.treasurySymbol) {
        const operations = await InvestmentOperation.find({ userId: session.user.id, assetId: asset._id, kind: "allocation" }).sort({ date: 1 }).lean();
        if (!operations.length) return NextResponse.json({ error: "Registre ao menos uma aplicação com data para calcular o rendimento." }, { status: 422 });
        const firstDate = new Date(operations[0].date).toISOString().slice(0, 10);
        const seriesName = asset.fixedIncomeIndex === "cdi" ? "cdi" : asset.fixedIncomeIndex === "selic" ? "selic" : asset.fixedIncomeIndex === "ipca" ? "ipca" : asset.fixedIncomeIndex === "igpm" ? "igpm" : "";
        const macro = seriesName ? await brapi(`/v2/macro?symbols=${seriesName}&startDate=${firstDate}&limit=1500&sortOrder=asc`) : null;
        const macroRecord = isRecord(macro) ? macro : {};
        const macroRows = recordArray(macroRecord.results);
        const firstSeries = macroRows[0];
        const rows = firstSeries ? recordArray(firstSeries.observations ?? firstSeries.data) : [];
        if (seriesName && !rows.length) return NextResponse.json({ error: `A série ${seriesName.toUpperCase()} não está disponível no plano atual da brapi.` }, { status: 422 });
        const rate = (asset.fixedIncomeRate ?? 100) / 100;
        let total = 0;
        for (const operation of operations) {
          const purchaseDate = new Date(operation.date).getTime();
          let lot = operation.amountCents;
          if (asset.fixedIncomeIndex === "prefixado") {
            const years = Math.max(0, (Date.now() - purchaseDate) / (1000 * 60 * 60 * 24 * 365.2425));
            lot *= Math.pow(1 + rate, years);
          } else {
            for (const observation of rows) {
              const date = new Date(String(observation.date ?? observation.referenceDate ?? "")).getTime();
              const observed = Number(observation.value ?? observation.rate);
              if (!Number.isFinite(date) || date <= purchaseDate || !Number.isFinite(observed)) continue;
              if (asset.fixedIncomeIndex === "cdi") lot *= 1 + (observed / 100) * rate;
              else if (asset.fixedIncomeIndex === "selic") lot *= Math.pow(1 + observed / 100, rate / 252);
              else lot *= (1 + observed / 100) * Math.pow(1 + rate, 1 / 12);
            }
          }
          total += lot;
        }
        const redemptions = await InvestmentOperation.find({ userId: session.user.id, assetId: asset._id, kind: "redemption" }).countDocuments();
        if (redemptions) return NextResponse.json({ error: "Há resgates registrados. Atualize o valor líquido manualmente até registrar os resgates por lote." }, { status: 422 });
        const marketValueCents = Math.round(total);
        await InvestmentAsset.updateOne({ _id: asset._id, userId: session.user.id }, { $set: { marketValueCents, lastQuoteAt: new Date() } });
        return NextResponse.json({ marketValueCents, source: asset.fixedIncomeIndex === "cdi" ? `${asset.fixedIncomeRate}% do CDI` : asset.fixedIncomeIndex === "ipca" ? `IPCA + ${asset.fixedIncomeRate}% a.a.` : `${asset.fixedIncomeRate}% a.a.`, updatedAt: new Date().toISOString() });
      } else if (asset.type === "crypto" && asset.ticker) {
        const data = await brapi(`/v2/crypto?coin=${encodeURIComponent(asset.ticker)}&currency=BRL`);
        const cryptoRecord = isRecord(data) ? data : {};
        const coin = recordArray(cryptoRecord.coins)[0];
        unitPrice = Number(coin?.regularMarketPrice);
        source = "Cotação brapi";
      } else if (asset.ticker) {
        const data = await brapi(`/v2/stocks/quote?symbols=${encodeURIComponent(asset.ticker)}`);
        const quoteRecord = isRecord(data) ? data : {};
        const quote = recordArray(quoteRecord.results)[0];
        const quoteData = quote && isRecord(quote.data) ? quote.data : {};
        unitPrice = Number(quoteData.regularMarketPrice ?? quote?.regularMarketPrice);
        source = "Cotação brapi";
      }
      if (!Number.isFinite(unitPrice) || (unitPrice ?? 0) <= 0) return NextResponse.json({ error: "Não há cotação disponível para este ativo. Verifique ticker e cobertura do seu plano." }, { status: 422 });
      const quantity = asset.quantity ?? 0;
      if (quantity <= 0) return NextResponse.json({ error: "Informe a quantidade comprada para calcular o valor de mercado automaticamente." }, { status: 422 });
      const marketValueCents = Math.round(unitPrice! * quantity * 100);
      await InvestmentAsset.updateOne({ _id: asset._id, userId: session.user.id }, { $set: { referencePriceCents: Math.round(unitPrice! * 100), marketValueCents, lastQuoteAt: new Date() } });
      return NextResponse.json({ marketValueCents, unitPrice, source, updatedAt: new Date().toISOString() });
    }
    if (kind === "benchmarks") {
      const fiveYearsAgo = new Date();
      fiveYearsAgo.setFullYear(fiveYearsAgo.getFullYear() - 5);
      const startDate = fiveYearsAgo.toISOString().slice(0, 10);
      const [macro, ibov] = await Promise.allSettled([
        brapi(`/v2/macro?symbols=cdi,selic,ipca&startDate=${startDate}&limit=2000&sortOrder=asc`),
        brapi(`/v2/stocks/historical?symbols=%5EBVSP&range=5y&interval=1mo`),
      ]);
      const macroValue = macro.status === "fulfilled" ? macro.value : null;
      const macroRecord = isRecord(macroValue) ? macroValue : {};
      const apiErrors = Array.isArray(macroRecord.errors) ? macroRecord.errors.map((entry) => isRecord(entry) && typeof entry.message === "string" ? entry.message : "Uma série macroeconômica não foi disponibilizada.") : [];
      return NextResponse.json({
        macro: macroValue,
        ibov: ibov.status === "fulfilled" ? ibov.value : null,
        warnings: [
          ...apiErrors,
          ...(macro.status === "rejected" ? [macro.reason instanceof Error ? macro.reason.message : "Falha ao consultar séries macroeconômicas."] : []),
          ...(ibov.status === "rejected" ? [ibov.reason instanceof Error ? ibov.reason.message : "Falha ao consultar o Ibovespa."] : []),
        ],
      });
    }
    return NextResponse.json({ error: "Consulta inválida." }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Falha ao consultar a brapi." }, { status: 502 });
  }
}
