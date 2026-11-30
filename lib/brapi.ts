import "server-only";

export type BrapiQuote = {
  symbol: string;
  price: number;
  changePercent: number | null;
  currency: string;
  updatedAt: string | null;
};

type BrapiResponse = {
  results?: Array<{
    symbol?: string;
    regularMarketPrice?: number;
    regularMarketChangePercent?: number;
    currency?: string;
    regularMarketTime?: string;
  }>;
};

/** Consulta cotações no servidor; a chave nunca é enviada ao navegador. */
export async function getBrapiQuote(symbol: string): Promise<BrapiQuote | null> {
  const token = process.env.BRAPI_API_KEY;
  const normalized = symbol.trim().toUpperCase();
  if (!token || !/^[A-Z0-9.^-]{3,16}$/.test(normalized)) return null;

  try {
    const response = await fetch(
      `https://brapi.dev/api/quote/${encodeURIComponent(normalized)}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        next: { revalidate: 300 },
        signal: AbortSignal.timeout(7000),
      },
    );
    if (!response.ok) return null;
    const payload = (await response.json()) as BrapiResponse;
    const quote = payload.results?.[0];
    if (!quote || quote.symbol?.toUpperCase() !== normalized ||
        typeof quote.regularMarketPrice !== "number" ||
        !Number.isFinite(quote.regularMarketPrice)) return null;

    return {
      symbol: normalized,
      price: quote.regularMarketPrice,
      changePercent: typeof quote.regularMarketChangePercent === "number"
        ? quote.regularMarketChangePercent : null,
      currency: quote.currency ?? "BRL",
      updatedAt: quote.regularMarketTime ?? null,
    };
  } catch {
    return null;
  }
}
