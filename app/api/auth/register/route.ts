import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectMongo } from "@/lib/mongodb";
import User from "@/models/User";
import { registerSchema } from "@/validations/auth";


export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ message: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
    }

    await connectMongo();
    const email = parsed.data.email;
    const existingUser = await User.findOne({ email }).lean();
    if (existingUser) {
      return NextResponse.json({ message: "Este e-mail já está cadastrado" }, { status: 409 });
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    await User.create({ name: parsed.data.name, email, passwordHash });

    return NextResponse.json({ message: "Cadastro realizado com sucesso" }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.name === "MongoServerError" && "code" in error && error.code === 11000) {
      return NextResponse.json({ message: "Este e-mail já está cadastrado" }, { status: 409 });
    }
    return NextResponse.json({ message: "Não foi possível concluir o cadastro" }, { status: 500 });
  }
}
