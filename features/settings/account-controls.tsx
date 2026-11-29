"use client";
import { useEffect, useState, useTransition } from "react";
import { BellRing, LockKeyhole, Trash2 } from "lucide-react";
import { changePasswordAction, deleteAccountAction } from "./actions";

function ActionForm({ action, children, button, danger = false }: { action: (data: FormData) => Promise<void>; children: React.ReactNode; button: string; danger?: boolean }) {
 const [pending, start] = useTransition(); const [message, setMessage] = useState("");
 return <form action={(data) => { setMessage(""); start(async () => { try { await action(data); setMessage("Operação concluída."); } catch (e) { setMessage(e instanceof Error ? e.message : "Não foi possível concluir."); } }); }} className="space-y-3">
  {children}
  {message && <p role="status" className="text-xs text-[var(--muted)]">{message}</p>}
  <button disabled={pending} className={`rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 ${danger ? "bg-rose-600" : "bg-[var(--green)]"}`}>{pending ? "Aguarde..." : button}</button>
 </form>;
}
const field = "mt-1.5 w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-2.5 text-sm";
export function AccountControls() {
 const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
 const [enabled, setEnabled] = useState(false);
 // O efeito sincroniza apenas o Service Worker; não atualiza estado React.
 // A permissão e a preferência são atualizadas nas interações do usuário.
 useEffect(() => {
  if ("serviceWorker" in navigator) {
   void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }
 }, []);
 async function enableNotifications() {
  if (!("Notification" in window)) { setPermission("unsupported"); return; }
  setPermission(Notification.permission);
  const result = await Notification.requestPermission(); setPermission(result);
  if (result === "granted") { setEnabled(true); localStorage.setItem("orbe-browser-notifications", "on"); if ("serviceWorker" in navigator) { const registration = await navigator.serviceWorker.ready; await registration.showNotification("ORBE", { body: "Notificações do navegador ativadas neste dispositivo.", icon: "/favicon.ico", badge: "/favicon.ico" }); } else { new Notification("ORBE", { body: "Notificações do navegador ativadas neste dispositivo." }); } }
 }
 function disableNotifications() { setEnabled(false); localStorage.removeItem("orbe-browser-notifications"); }
 // Recupera a preferência salva quando o usuário interage com o controle.
 function toggleNotifications() {
  if (!enabled && typeof window !== "undefined" && localStorage.getItem("orbe-browser-notifications") === "on") {
   setEnabled(true);
   if ("Notification" in window) setPermission(Notification.permission);
   return;
  }
  if (enabled) disableNotifications(); else void enableNotifications();
 }
 return <div className="space-y-5">
  <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
   <div className="mb-4 flex items-center gap-3"><LockKeyhole size={19} className="text-[var(--green)]"/><div><h2 className="font-semibold">Alterar senha</h2><p className="text-xs text-[var(--muted)]">Confirme sua senha atual para definir uma nova.</p></div></div>
   <ActionForm action={changePasswordAction} button="Atualizar senha">
    <label className="block text-xs font-medium">Senha atual<input className={field} name="currentPassword" type="password" autoComplete="current-password" required/></label>
    <label className="block text-xs font-medium">Nova senha<input className={field} name="newPassword" type="password" minLength={8} maxLength={128} autoComplete="new-password" required/></label>
    <label className="block text-xs font-medium">Confirmar nova senha<input className={field} name="confirmPassword" type="password" minLength={8} maxLength={128} autoComplete="new-password" required/></label>
   </ActionForm>
  </section>
  <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
   <div className="mb-3 flex items-center gap-3"><BellRing size={19} className="text-[var(--green)]"/><div><h2 className="font-semibold">Notificações neste dispositivo</h2><p className="text-xs text-[var(--muted)]">Permite que o navegador mostre avisos enquanto o ORBE estiver aberto ou ativo.</p></div></div>
   {permission === "unsupported" ? <p className="text-xs text-[var(--muted)]">Este navegador não oferece notificações.</p> : <div className="flex flex-wrap items-center gap-3"><button type="button" onClick={toggleNotifications} className="rounded-xl border border-[var(--border)] px-4 py-2.5 text-xs font-semibold">{enabled ? "Desativar neste dispositivo" : "Ativar notificações"}</button><span className="text-xs text-[var(--muted)]">Permissão: {permission === "granted" ? "concedida" : permission === "denied" ? "bloqueada no navegador" : "ainda não solicitada"}</span></div>}
   <p className="mt-3 text-[11px] leading-5 text-[var(--muted)]">A preferência é salva neste navegador. O envio remoto em segundo plano e a sincronização entre dispositivos dependem da próxima etapa de infraestrutura push (chaves VAPID e serviço de envio); ainda não estão ativos.</p>
  </section>
  <section className="rounded-2xl border border-rose-500/30 bg-[var(--surface)] p-5">
   <div className="mb-3 flex items-center gap-3"><Trash2 size={19} className="text-rose-600"/><div><h2 className="font-semibold text-rose-600">Excluir conta e dados</h2><p className="text-xs text-[var(--muted)]">A ação é permanente e remove os dados financeiros vinculados a esta conta.</p></div></div>
   <ActionForm action={deleteAccountAction} button="Excluir permanentemente" danger>
    <label className="block text-xs font-medium">Senha atual<input className={field} name="password" type="password" autoComplete="current-password" required/></label>
    <label className="block text-xs font-medium">Digite EXCLUIR MINHA CONTA<input className={field} name="confirmation" required placeholder="EXCLUIR MINHA CONTA"/></label>
   </ActionForm>
  </section>
 </div>;
}
