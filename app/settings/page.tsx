import { Suspense } from "react";
import { SettingsPageContent } from "@/features/settings/settings-page";

function PageFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-sm text-[var(--muted)]">
      Carregando configurações...
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <SettingsPageContent />
    </Suspense>
  );
}
