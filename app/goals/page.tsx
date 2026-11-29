import { Suspense } from "react";
import { GoalsPageContent } from "@/features/goals/goals-page";

function PageFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-sm text-[var(--muted)]">
      Carregando metas...
    </div>
  );
}

export default function GoalsPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <GoalsPageContent />
    </Suspense>
  );
}
