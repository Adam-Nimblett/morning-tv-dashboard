import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * A leftover ?token= bookmark is not a credential. Strip it before render so
 * the secret is not copied into HTML. The browser still sees the original URL
 * until client script saves it and replaces the history entry.
 */
function frameSafe(response: NextResponse) {
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Content-Security-Policy", "frame-ancestors 'none'");
  return response;
}

export function middleware(request: NextRequest) {
  const page = request.nextUrl.pathname === "/" || request.nextUrl.pathname === "/settings";
  if (page && request.nextUrl.searchParams.has("token")) {
    const url = request.nextUrl.clone();
    url.searchParams.delete("token");
    return frameSafe(NextResponse.rewrite(url));
  }
  return frameSafe(NextResponse.next());
}

export const config = {
  matcher: ["/", "/settings", "/api/:path*"],
};
