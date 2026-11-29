import { AppShell } from "@/components/layout/app-shell";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { connectMongo } from "@/lib/mongodb";
import User from "@/models/User";
import { updateProfileAction } from "./actions";
import { Settings, ShieldCheck, Palette, Bell } from "lucide-react";
import { AccountControls } from "./account-controls";

export async function SettingsPageContent() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  await connectMongo();
  const user = await User.findById(session.user.id)
    .select("name email plan createdAt")
    .lean();
  if (!user) redirect("/login");
  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-7">
        <header>
          <p className="text-xs font-semibold uppercase tracking-[.16em] text-[var(--green)]">
            Preferências da conta
          </p>
          <h1 className="mt-2 text-3xl font-semibold">Configurações</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Gerencie seus dados e personalize a experiência no ORBE.
          </p>
        </header>
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--green-soft)] text-[var(--green)]">
              <Settings size={20} />
            </span>
            <div>
              <h2 className="font-semibold">Perfil</h2>
              <p className="text-xs text-[var(--muted)]">
                Informações básicas da sua conta.
              </p>
            </div>
          </div>
          <form action={updateProfileAction} className="mt-5 space-y-4">
            <label className="block text-xs font-medium">
              Nome
              <input
                name="name"
                required
                minLength={2}
                maxLength={120}
                defaultValue={user.name}
                className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-2.5 text-sm"
              />
            </label>
            <label className="block text-xs font-medium">
              E-mail
              <input
                value={user.email}
                readOnly
                className="mt-1.5 w-full cursor-not-allowed rounded-xl border border-[var(--border)] bg-[var(--soft)] px-3 py-2.5 text-sm text-[var(--muted)]"
              />
            </label>
            <button className="rounded-xl bg-[var(--green)] px-4 py-2.5 text-sm font-semibold text-white">
              Salvar perfil
            </button>
          </form>
        </section>
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center gap-3">
            <Palette size={19} className="text-[var(--green)]" />
            <div>
              <h2 className="font-semibold">Aparência</h2>
              <p className="text-xs text-[var(--muted)]">
                Altere entre tema claro e escuro pelo botão no cabeçalho, disponível também em telas pequenas.
              </p>
            </div>
          </div>
        </section>
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center gap-3">
            <Bell size={19} className="text-[var(--green)]" />
            <div>
              <h2 className="font-semibold">Notificações</h2>
              <p className="text-xs text-[var(--muted)]">
                O sino reúne lembretes de lançamentos. Configure notificações push para navegador e Android na seção abaixo.
              </p>
            </div>
          </div>
        </section>
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center gap-3">
            <ShieldCheck size={19} className="text-[var(--green)]" />
            <div>
              <h2 className="font-semibold">Segurança e plano</h2>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Conta criada em{" "}
                {new Date(user.createdAt).toLocaleDateString("pt-BR")} · Plano{" "}
                {user.plan === "plus" ? "ORBE Plus" : "gratuito"}.
              </p>
            </div>
          </div>
          <p className="mt-3 text-xs leading-5 text-[var(--muted)]">
            Sua sessão é protegida pelo sistema de autenticação do ORBE. Altere sua senha ou exclua sua conta nas opções abaixo.
          </p>
        </section>
        <AccountControls />
      </div>
    </AppShell>
  );
}
