import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

const { auth } = NextAuth(authConfig);

export default auth((request) => {
  if (!request.auth) {
    const loginUrl = new URL("/login", request.nextUrl);

    loginUrl.searchParams.set("callbackUrl", request.nextUrl.pathname);

    return Response.redirect(loginUrl);
  }
});

export const config = {
  matcher: ["/((?!api|login|register|_next/static|_next/image|favicon.ico).*)"],
};
