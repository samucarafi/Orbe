"use client";

import { useState, useTransition } from "react";
import { LockKeyhole, Trash2 } from "lucide-react";
import { changePasswordAction, deleteAccountAction } from "./actions";
import { PushNotificationsControl } from "@/components/providers/push-notifications-control";

function ActionForm({ action, children, button, danger = false }: { action: (data: FormData) => Promise<void>; children: React.ReactNode; button: string; danger?: boolean }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  return (
    <form action={(data) => {
      setMessage("");
      start(async () => {
        try { await action(data); setMessage("Operação concluída."); }
        catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível concluir."); }
      });
    }} className="space-y-3">
      {children}
      {message && <p role="status" className="text-xs text-[var(--muted)]">{message}</p>}
      <button disabled={pending} className={`rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 ${danger ? "bg-rose-600" : "bg-[var(--green)]"}`}>
        {pending ? "Aguarde..." : button}
      </button>
    </form>
  );
}

const field = "mt-1.5 w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-2.5 text-sm";

export function AccountControls() {
  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="mb-4 flex items-center gap-3">
          <LockKeyhole size={19} className="text-[var(--green)]"/>
          <div><h2 className="font-semibold">Alterar senha</h2><p className="text-xs text-[var(--muted)]">Confirme sua senha atual para definir uma nova.</p></div>
        </div>
        <ActionForm action={changePasswordAction} button="Atualizar senha">
          <label className="block text-xs font-medium">Senha atual<input className={field} name="currentPassword" type="password" autoComplete="current-password" required/></label>
          <label className="block text-xs font-medium">Nova senha<input className={field} name="newPassword" type="password" minLength={8} maxLength={128} autoComplete="new-password" required/></label>
          <label className="block text-xs font-medium">Confirmar nova senha<input className={field} name="confirmPassword" type="password" minLength={8} maxLength={128} autoComplete="new-password" required/></label>
        </ActionForm>
      </section>

      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="mb-3 flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--green-soft)] text-[var(--green)]"><LockKeyhole size={18}/></div>
          <div><h2 className="font-semibold">Notificações push</h2><p className="text-xs text-[var(--muted)]">Registre este navegador ou dispositivo Android no Firebase Cloud Messaging.</p></div>
        </div>
        <PushNotificationsControl />
      </section>

      <section className="rounded-2xl border border-rose-500/30 bg-[var(--surface)] p-5">
        <div className="mb-3 flex items-center gap-3">
          <Trash2 size={19} className="text-rose-600"/>
          <div><h2 className="font-semibold text-rose-600">Excluir conta e dados</h2><p className="text-xs text-[var(--muted)]">A ação é permanente e remove os dados financeiros vinculados a esta conta.</p></div>
        </div>
        <ActionForm action={deleteAccountAction} button="Excluir permanentemente" danger>
          <label className="block text-xs font-medium">Senha atual<input className={field} name="password" type="password" autoComplete="current-password" required/></label>
          <label className="block text-xs font-medium">Digite EXCLUIR MINHA CONTA<input className={field} name="confirmation" required placeholder="EXCLUIR MINHA CONTA"/></label>
        </ActionForm>
      </section>
    </div>
  );
}
