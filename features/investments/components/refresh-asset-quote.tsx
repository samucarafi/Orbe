"use client";
import { useState } from "react";
import { RefreshCw } from "lucide-react";
export function RefreshAssetQuote({ assetId }: { assetId: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function refresh() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/investments/market?kind=refresh-asset&assetId=${encodeURIComponent(assetId)}`, { method: "GET", cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Não foi possível atualizar a cotação.");
      setMessage("Cotação atualizada.");
      window.location.reload();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Falha ao atualizar."); }
    finally { setBusy(false); }
  }
  return <div className="mt-3"><button type="button" onClick={refresh} disabled={busy} className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-medium disabled:opacity-50"><RefreshCw size={13} className={busy ? "animate-spin" : ""}/>{busy ? "Atualizando..." : "Atualizar cotação / marcação a mercado"}</button>{message && <p className="mt-2 text-[11px] text-[var(--muted)]">{message}</p>}</div>;
}
