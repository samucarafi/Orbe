import { Suspense } from "react";
import { ReportsPageContent } from "@/features/reports/reports-page";

function PageFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-sm text-[var(--muted)]">
      Preparando relatórios...
    </div>
  );
}

export default function ReportsPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <ReportsPageContent />
    </Suspense>
  );
}
