import { NextResponse, type NextRequest } from "next/server";

// Chequeo optimista: sin cookie → login. La autorización real se hace en el servidor (session.ts).
export function proxy(req: NextRequest) {
  if (!req.cookies.get("cavla_session")) {
    const url = new URL("/login", req.nextUrl);
    url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/admin/:path*", "/socios/:path*"] };
