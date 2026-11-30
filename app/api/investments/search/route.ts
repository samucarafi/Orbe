import { NextRequest, NextResponse } from "next/server";

type BrapiItem = { stock?: string; name?: string; close?: number; logo?: string };
type QuoteListResponse = { stocks?: BrapiItem[] };
type TreasuryItem = { symbol?: string; bondType?: string; buyPrice?: number; indexer?: string; maturityDate?: string };
type TreasuryResponse = { results?: TreasuryItem[] };
type CryptoAvailable = { coins?: string[] };
type CryptoQuote = { coins?: { coin?: string; coinName?: string; regularMarketPrice?: number }[] };

export async function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 60);
  const kind = request.nextUrl.searchParams.get("type") ?? "stock";
  if (query.length < 2 || !["stock", "fund", "reit", "crypto", "treasury"].includes(kind)) {
    return NextResponse.json({ results: [] });
  }
  const headers: HeadersInit = {};
  if (process.env.BRAPI_API_KEY) headers.Authorization = `Bearer ${process.env.BRAPI_API_KEY}`;
  try {
    if (kind === "crypto") {
      const availableUrl = new URL("https://brapi.dev/api/v2/crypto/available");
      availableUrl.searchParams.set("search", query);
      const availableResponse = await fetch(availableUrl, { headers, cache: "no-store", signal: AbortSignal.timeout(9000) });
      if (!availableResponse.ok) return NextResponse.json({ results: [], message: "A busca de criptoativos depende do plano contratado na brapi." });
      const available = await availableResponse.json() as CryptoAvailable;
      const coins = (available.coins ?? []).slice(0, 8);
      if (!coins.length) return NextResponse.json({ results: [] });
      const quoteUrl = new URL("https://brapi.dev/api/v2/crypto");
      quoteUrl.searchParams.set("coin", coins.join(","));
      quoteUrl.searchParams.set("currency", "BRL");
      const quoteResponse = await fetch(quoteUrl, { headers, cache: "no-store", signal: AbortSignal.timeout(9000) });
      const quote = quoteResponse.ok ? await quoteResponse.json() as CryptoQuote : { coins: [] };
      const prices = new Map((quote.coins ?? []).map((item) => [item.coin ?? "", item]));
      return NextResponse.json({ results: coins.map((ticker) => {
        const item = prices.get(ticker);
        return { ticker, name: item?.coinName ?? ticker, price: typeof item?.regularMarketPrice === "number" ? item.regularMarketPrice : null, logo: null };
      }) });
    }
    if (kind === "treasury") {
      const url = new URL("https://brapi.dev/api/v2/treasury/list");
      url.searchParams.set("search", query);
      url.searchParams.set("limit", "12");
      const response = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(9000) });
      if (!response.ok) return NextResponse.json({ results: [], message: "A busca completa do Tesouro Direto exige o plano Pro da brapi." });
      const data = await response.json() as TreasuryResponse;
      return NextResponse.json({ results: (data.results ?? []).map((item) => ({
        ticker: String(item.symbol ?? ""), name: `${item.bondType ?? "Tesouro"} · venc. ${item.maturityDate ?? ""}`,
        price: typeof item.buyPrice === "number" ? item.buyPrice : null, logo: null,
      })).filter((item) => item.ticker).slice(0, 12) });
    }
    const params = new URLSearchParams({ search: query, limit: "12", sortBy: "name", sortOrder: "asc" });
    if (kind === "stock") { params.set("type", "stock"); params.set("subType", "stock"); }
    if (kind === "fund") { params.set("type", "fund"); params.set("subType", "etf"); }
    if (kind === "reit") { params.set("type", "fund"); params.set("subType", "fii"); }
    const response = await fetch(`https://brapi.dev/api/quote/list?${params.toString()}`, {
      headers, cache: "no-store", signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) {
      return NextResponse.json({ results: [], message: response.status === 403 ? "Seu plano brapi não permite esta consulta." : "Não foi possível consultar os ativos agora." });
    }
    const data = await response.json() as QuoteListResponse;
    const results = (data.stocks ?? []).slice(0, 12).map((item) => ({
      ticker: String(item.stock ?? "").toUpperCase(),
      name: String(item.name ?? item.stock ?? ""),
      price: typeof item.close === "number" && Number.isFinite(item.close) ? item.close : null,
      logo: typeof item.logo === "string" ? item.logo : null,
    })).filter((item) => item.ticker);
    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ results: [], message: "Busca temporariamente indisponível. Você pode cadastrar manualmente." });
  }
}
