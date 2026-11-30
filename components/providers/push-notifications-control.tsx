"use client";

import { useEffect, useState, useTransition } from "react";
import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { getToken, onMessage } from "firebase/messaging";
import { BellRing, CheckCircle2, Smartphone } from "lucide-react";
import { getWebMessaging } from "@/lib/firebase/client";

type PushPlatform = "web" | "android";

async function saveToken(token: string, platform: PushPlatform) {
  const response = await fetch("/api/notifications/devices", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, platform, userAgent: navigator.userAgent }),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || "Não foi possível registrar este dispositivo.");
  }
}

export function PushNotificationsControl({ variant = "settings" }: { variant?: "settings" | "banner" }) {
  const [status, setStatus] = useState("Notificações push ainda não ativadas neste dispositivo.");
  const [active, setActive] = useState(false);
  const [permissionState, setPermissionState] = useState<"prompt" | "granted" | "denied" | "unsupported" | "checking">("checking");
  const [pending, startTransition] = useTransition();
  const native = typeof window !== "undefined" && Capacitor.isNativePlatform();

  useEffect(() => {
    let mounted = true;
    const check = async () => {
      try {
        let next: "prompt" | "granted" | "denied" | "unsupported";
        if (Capacitor.isNativePlatform()) {
          const result = await PushNotifications.checkPermissions();
          next = result.receive === "granted" ? "granted" : result.receive === "prompt" || result.receive === "prompt-with-rationale" ? "prompt" : "denied";
        } else if (!("Notification" in window) || !("serviceWorker" in navigator)) {
          next = "unsupported";
        } else {
          next = Notification.permission === "granted" ? "granted" : Notification.permission === "denied" ? "denied" : "prompt";
        }
        if (mounted) {
          setPermissionState(next);
          if (next !== "granted") setActive(false);
        }
        // Reassocia o token silenciosamente quando a permissão já foi concedida.
        if (next === "granted" && !Capacitor.isNativePlatform()) {
          const messaging = await getWebMessaging();
          const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
          if (messaging && vapidKey) {
            const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
            const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration: registration });
            if (token) {
              await saveToken(token, "web");
              if (mounted) setActive(true);
            }
          }
        }
      } catch {
        if (mounted) setPermissionState("unsupported");
      }
    };
    void check();
    const onFocus = () => { void check(); };
    const onVisible = () => { if (document.visibilityState === "visible") void check(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      mounted = false;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let mounted = true;
    const handles: Array<{ remove: () => Promise<void> }> = [];
    const keepHandle = async (promise: Promise<{ remove: () => Promise<void> }>) => {
      const handle = await promise;
      if (mounted) handles.push(handle);
      else await handle.remove();
    };
    void (async () => {
      await keepHandle(PushNotifications.addListener("registration", async ({ value }) => {
        try {
          await saveToken(value, "android");
          if (mounted) { setActive(true); setStatus("Este Android está registrado para receber notificações."); }
        } catch (error) {
          if (mounted) setStatus(error instanceof Error ? error.message : "Falha ao salvar o dispositivo.");
        }
      }));
      await keepHandle(PushNotifications.addListener("registrationError", (error) => {
        if (mounted) setStatus(`Falha no registro push: ${String(error.error || "erro desconhecido")}`);
      }));
      await keepHandle(PushNotifications.addListener("pushNotificationReceived", (notification) => {
        if (mounted) setStatus(`Notificação recebida: ${notification.title || "ORBE"}`);
      }));
      await keepHandle(PushNotifications.addListener("pushNotificationActionPerformed", (event) => {
        const url = event.notification.data?.url;
        if (typeof url === "string" && url.startsWith("/")) window.location.assign(url);
      }));
      const permission = await PushNotifications.checkPermissions();
      if (permission.receive === "granted") await PushNotifications.register();
    })().catch((error) => {
      if (mounted) setStatus(error instanceof Error ? error.message : "Não foi possível iniciar o serviço push.");
    });
    return () => {
      mounted = false;
      handles.forEach((handle) => { void handle.remove(); });
    };
  }, []);

  useEffect(() => {
    let activeListener = true;
    let unsubscribe: (() => void) | undefined;
    if (!Capacitor.isNativePlatform()) {
      void getWebMessaging().then((messaging) => {
        if (!messaging || !activeListener) return;
        unsubscribe = onMessage(messaging, (payload) => {
          const title = payload.notification?.title || "ORBE";
          const body = payload.notification?.body || "Você tem uma nova atualização financeira.";
          if ("Notification" in window && Notification.permission === "granted") {
            void navigator.serviceWorker.ready.then((registration) =>
              registration.showNotification(title, { body, icon: "/favicon.ico", data: { url: payload.data?.url || "/" } }),
            );
          }
          if (activeListener) setStatus(`Notificação recebida: ${title}`);
        });
      }).catch(() => undefined);
    }
    return () => { activeListener = false; unsubscribe?.(); };
  }, []);

  async function sendTest() {
    startTransition(async () => {
      try {
        const response = await fetch("/api/notifications/test", { method: "POST" });
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.error || "Não foi possível enviar o teste.");
        setStatus(`Notificação de teste enviada. Entregues: ${data.sent}; falhas: ${data.failed}.`);
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Falha ao enviar notificação de teste.");
      }
    });
  }

  async function enable() {
    startTransition(async () => {
      try {
        if (Capacitor.isNativePlatform()) {
          let permission = await PushNotifications.checkPermissions();
          if (permission.receive !== "granted") permission = await PushNotifications.requestPermissions();
          if (permission.receive !== "granted") throw new Error("Permissão de notificações não concedida no Android.");
          setPermissionState("granted");
          await PushNotifications.register();
          setStatus("Solicitação enviada ao Firebase. Aguardando o token do Android...");
          return;
        }

        if (!("Notification" in window) || !("serviceWorker" in navigator)) {
          throw new Error("Este navegador não oferece suporte a notificações push.");
        }
        const permission = await Notification.requestPermission();
        if (permission !== "granted") throw new Error("Permissão de notificações não concedida.");
        const messaging = await getWebMessaging();
        if (!messaging) throw new Error("Firebase Web não está configurado ou este navegador não é compatível.");
        const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
        if (!vapidKey) throw new Error("Configure NEXT_PUBLIC_FIREBASE_VAPID_KEY no ambiente.");
        const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
        const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration: registration });
        if (!token) throw new Error("O Firebase não retornou um token para este navegador.");
        await saveToken(token, "web");
        setActive(true);
        setPermissionState("granted");
        setStatus("Este navegador está registrado para receber notificações push.");
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Não foi possível ativar as notificações.");
        try {
          if (Capacitor.isNativePlatform()) {
            const result = await PushNotifications.checkPermissions();
            setPermissionState(result.receive === "granted" ? "granted" : result.receive === "prompt" || result.receive === "prompt-with-rationale" ? "prompt" : "denied");
          } else if ("Notification" in window) {
            setPermissionState(Notification.permission === "granted" ? "granted" : Notification.permission === "denied" ? "denied" : "prompt");
          }
        } catch { setPermissionState("unsupported"); }
      }
    });
  }

  if (variant === "banner" && (permissionState === "checking" || permissionState === "granted")) return null;

  return (
    <section className={variant === "banner" ? "mb-5 rounded-2xl border border-[var(--green)]/25 bg-[var(--surface)] p-4 shadow-[var(--shadow)] sm:p-5" : "space-y-3"}>
      {variant === "banner" && <div className="mb-3 flex items-start gap-3"><span className="rounded-xl bg-[var(--green-soft)] p-2.5 text-[var(--green)]"><BellRing size={19}/></span><div className="min-w-0 flex-1"><h2 className="text-sm font-semibold">Não perca seus compromissos financeiros</h2><p className="mt-1 text-xs leading-5 text-[var(--muted)]">Receba lembretes de contas a vencer, receitas, metas e movimentações importantes.</p><p className="mt-2 text-xs font-semibold text-amber-600">{permissionState === "denied" ? "Notificações desativadas neste dispositivo" : permissionState === "unsupported" ? "Notificações indisponíveis neste dispositivo" : "Notificações ainda não ativadas"}</p><p className="mt-1 text-xs leading-5 text-[var(--muted)]">{permissionState === "denied" ? "A permissão foi bloqueada. Ative as notificações nas configurações do Android ou do navegador e volte ao ORBE." : permissionState === "unsupported" ? "Este ambiente não oferece suporte ao recebimento de notificações push." : "Você ainda não autorizou o ORBE a enviar notificações neste dispositivo."}</p></div></div>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={enable} disabled={pending || permissionState === "denied" || permissionState === "unsupported"} className="inline-flex items-center gap-2 rounded-xl bg-[var(--green)] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">
          {native ? <Smartphone size={15}/> : <BellRing size={15}/>}
          {pending ? "Ativando..." : active ? "Dispositivo registrado" : permissionState === "denied" ? "Ative nas configurações" : "Ativar notificações"}
        </button>
        {active && <span className="inline-flex items-center gap-1 text-xs text-emerald-600"><CheckCircle2 size={14}/> Dispositivo registrado</span>}
        {active && <button type="button" onClick={sendTest} disabled={pending} className="rounded-xl border border-[var(--border)] px-3 py-2.5 text-xs font-semibold disabled:opacity-50">Enviar teste</button>}
      </div>
      {variant === "settings" && <><p role="status" className="text-xs leading-5 text-[var(--muted)]">{status}</p><p className="text-[11px] leading-5 text-[var(--muted)]">{native ? "No Android, a permissão é solicitada pelo sistema. O token FCM é vinculado à sua conta autenticada." : "No navegador, é necessário HTTPS (ou localhost), permissão concedida e configuração Firebase Web com chave VAPID."}</p></>}
      {variant === "banner" && permissionState === "denied" && <p className="mt-2 text-[11px] leading-5 text-[var(--muted)]">No Android: Configurações → Aplicativos → ORBE → Notificações → Permitir notificações.</p>}
    </section>
  );
}
