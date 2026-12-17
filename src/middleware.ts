import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Keep a bookmark token in the browser address bar for the client to read,
 * but render the document without that query so the secret is not copied
 * into the HTML or the RSC payload.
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
