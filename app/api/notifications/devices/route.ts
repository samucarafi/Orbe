import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongodb";
import NotificationDevice from "@/models/NotificationDevice";


async function authenticatedUserId() {
  const session = await auth();
  const userId = session?.user?.id;
  return userId && Types.ObjectId.isValid(userId) ? userId : null;
}

export async function POST(request: Request) {
  const userId = await authenticatedUserId();
  if (!userId) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Corpo inválido." }, { status: 400 }); }

  if (!body || typeof body !== "object") return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const data = body as Record<string, unknown>;
  const token = typeof data.token === "string" ? data.token.trim() : "";
  const platform = data.platform;
  if (token.length < 20 || token.length > 4096 || (platform !== "web" && platform !== "android")) {
    return NextResponse.json({ error: "Token ou plataforma inválidos." }, { status: 400 });
  }

  await connectMongo();
  await NotificationDevice.findOneAndUpdate(
    { token },
    { $set: {
      userId: new Types.ObjectId(userId),
      token,
      platform,
      userAgent: typeof data.userAgent === "string" ? data.userAgent.slice(0, 500) : undefined,
      lastSeenAt: new Date(),
    } },
    { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true },
  );
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const userId = await authenticatedUserId();
  if (!userId) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Corpo inválido." }, { status: 400 }); }
  const token = body && typeof body === "object" && "token" in body && typeof body.token === "string"
    ? body.token.trim() : "";
  if (!token || token.length > 4096) return NextResponse.json({ error: "Token inválido." }, { status: 400 });
  await connectMongo();
  await NotificationDevice.deleteOne({ userId, token });
  return NextResponse.json({ ok: true });
}
