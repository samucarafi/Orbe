import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { sendPushToUser } from "@/lib/notifications/send-push";


export async function POST() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  try {
    const result = await sendPushToUser(userId, {
      title: "ORBE",
      body: "As notificações push estão conectadas corretamente neste dispositivo.",
      url: "/settings",
    });
    if (!result.sent) {
      return NextResponse.json({ error: "Nenhum dispositivo registrado recebeu a notificação." }, { status: 409 });
    }
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha ao enviar notificação de teste.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
