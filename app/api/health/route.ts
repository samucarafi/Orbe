import { NextResponse } from "next/server";
import { connectMongo } from "@/lib/mongodb";


export async function GET() {
  try {
    await connectMongo();
    return NextResponse.json({ status: "ok", database: "connected" });
  } catch {
    return NextResponse.json(
      { status: "error", database: "disconnected" },
      { status: 503 },
    );
  }
}
