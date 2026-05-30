import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const protectedPrefixes = ["/topics", "/review"];

function authMeUrl(request: NextRequest): string {
  const publicBase = (process.env.NEXT_PUBLIC_API_BASE ?? "").replace(
    /\/$/,
    ""
  );
  if (publicBase) {
    return `${publicBase}/api/auth/me`;
  }
  const internalBase = (process.env.INTERNAL_API_BASE ?? "").replace(/\/$/, "");
  if (internalBase) {
    return `${internalBase}/api/auth/me`;
  }
  return new URL("/api/auth/me", request.url).toString();
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isProtected = protectedPrefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  if (!isProtected) {
    return NextResponse.next();
  }

  const publicBase = (process.env.NEXT_PUBLIC_API_BASE ?? "").replace(/\/$/, "");
  if (publicBase) {
    // Cross-origin API: session cookie lives on the API host; client guards handle auth.
    return NextResponse.next();
  }

  const meUrl = authMeUrl(request);
  const cookie = request.headers.get("cookie") ?? "";
  const res = await fetch(meUrl, {
    headers: cookie ? { cookie } : undefined,
    cache: "no-store",
  });

  if (!res.ok) {
    const signIn = request.nextUrl.clone();
    signIn.pathname = "/sign-in";
    signIn.searchParams.set("next", pathname);
    return NextResponse.redirect(signIn);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/topics/:path*", "/review"],
};
