import type { DefaultSession } from "next-auth";
import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface User {
    plan?: "free" | "plus";
  }

  interface Session {
    user: {
      id: string;
      plan: "free" | "plus";
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    plan?: "free" | "plus";
  }
}
