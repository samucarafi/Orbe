import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AppShell } from "@/components/layout/app-shell";
import { Dashboard } from "@/features/dashboard/dashboard";


function HomeFallback() {
  return (
    <div className="min-h-screen bg-[var(--bg)] p-6 text-[var(--muted)]">
      Carregando ORBE...
    </div>
  );
}


async function AuthenticatedHome() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  return (
    <AppShell>
      <Dashboard />
    </AppShell>
  );
}


export default function Home() {
  return (
    <Suspense fallback={<HomeFallback />}>
      <AuthenticatedHome />
    </Suspense>
  );
}
