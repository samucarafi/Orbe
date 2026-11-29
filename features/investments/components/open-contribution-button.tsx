"use client";
import { Plus } from "lucide-react";
export function OpenContributionButton() {
  return <button type="button" onClick={() => window.dispatchEvent(new Event("orbe:open-contribution"))} className="inline-flex items-center gap-2 rounded-xl bg-[var(--green)] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90"><Plus size={16}/> Novo aporte</button>;
}
