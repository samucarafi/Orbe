import { Suspense } from "react";
import { CardsPageContent } from "@/features/cards/cards-page";

function PageFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-sm text-[var(--muted)]">
      Carregando cartões...
    </div>
  );
}

export default function CardsPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <CardsPageContent />
    </Suspense>
  );
}
