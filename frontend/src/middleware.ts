import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SESSION_COOKIE = "ims_session";
const PUBLIC_PATHS = ["/login"];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = request.cookies.has(SESSION_COOKIE);
  const isPublicPath = PUBLIC_PATHS.some((path) => pathname.startsWith(path));

  if (!hasSession && !isPublicPath) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Deliberately no redirect-away-from-login when hasSession is true: this
  // cookie only proves an express-session exists, not that it belongs to an
  // authenticated user (an anonymous CSRF-token fetch creates one too). The
  // dashboard layout already redirects to /login itself once useAuth()
  // resolves an invalid session — bouncing here on cookie presence alone
  // caused an infinite redirect loop for any visitor who loaded the login
  // page without completing a real login.
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|gif|webp|ico)$).*)"],
};
