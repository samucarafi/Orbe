"use client";

import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import { Orbit, LoaderCircle, Sun, Moon, Monitor } from "lucide-react";
import { useTheme, type ThemePreference } from "@/components/providers/theme-provider";
import { useRouter } from "next/navigation";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const { preference, setPreference } = useTheme();
  const isRegister = mode === "register";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (isRegister) {
        const response = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, email, password }),
        });
        const result = await response.json();
        if (!response.ok)
          throw new Error(result.message || "Não foi possível criar sua conta");
      }
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });
      if (!result || result.error)
        throw new Error(
          isRegister
            ? "Cadastro realizado, mas não foi possível entrar. Faça login."
            : "E-mail ou senha inválidos.",
        );
      router.replace("/");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Ocorreu um erro. Tente novamente.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--background)] px-4 py-10">
      <section className="w-full max-w-[420px] rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-7 shadow-sm sm:p-9">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--green)] text-white">
            <Orbit size={24} />
          </span>
          <h1 className="text-xl font-semibold tracking-[.12em]">ORBE</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            {isRegister
              ? "Crie sua conta e organize sua vida financeira."
              : "Entre para acompanhar sua vida financeira."}
          </p>
        </div>
        <div className="mb-6 rounded-2xl border border-[var(--border)] bg-[var(--background)] p-1.5">
          <p className="px-2 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-[.12em] text-[var(--muted)]">Aparência</p>
          <div className="grid grid-cols-3 gap-1">
            {([{ value: "light", label: "Claro", Icon: Sun }, { value: "dark", label: "Escuro", Icon: Moon }, { value: "system", label: "Sistema", Icon: Monitor }] as const).map(({ value, label, Icon }) => (
              <button key={value} type="button" onClick={() => setPreference(value as ThemePreference)} aria-pressed={preference === value} className={`flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-medium transition-colors ${preference === value ? "bg-[var(--green)] text-white shadow-sm" : "text-[var(--muted)] hover:bg-[var(--soft)]"}`}>
                <Icon size={14}/>{label}
              </button>
            ))}
          </div>
        </div>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {isRegister && (
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Nome
              <input
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                maxLength={120}
                className="h-11 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 font-normal outline-none focus:border-[var(--green)]"
              />
            </label>
          )}
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            E-mail
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              maxLength={254}
              className="h-11 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 font-normal outline-none focus:border-[var(--green)]"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Senha
            <input
              type="password"
              autoComplete={isRegister ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={isRegister ? 8 : 1}
              maxLength={128}
              className="h-11 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 font-normal outline-none focus:border-[var(--green)]"
            />
            <span className="text-xs font-normal text-[var(--muted)]">
              {isRegister
                ? "Mínimo de 8 caracteres."
                : "Informe sua senha cadastrada."}
            </span>
          </label>
          {error && (
            <p
              role="alert"
              className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-600"
            >
              {error}
            </p>
          )}
          <button
            disabled={loading}
            className="mt-2 flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--green)] font-semibold text-white disabled:opacity-60"
          >
            {loading && <LoaderCircle size={17} className="animate-spin" />}
            {isRegister ? "Criar conta" : "Entrar"}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-[var(--muted)]">
          {isRegister ? "Já possui uma conta? " : "Ainda não possui conta? "}
          <a
            className="font-semibold text-[var(--green)]"
            href={isRegister ? "/login" : "/register"}
          >
            {isRegister ? "Entrar" : "Criar cadastro"}
          </a>
        </p>
      </section>
    </main>
  );
}
