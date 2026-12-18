import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * A leftover ?token= bookmark is not a credential. Redirect to the clean
 * address so the secret is not copied into HTML, and pass it once in a
 * short-lived cookie the page stores, then deletes.
 */
function frameSafe(response: NextResponse) {
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Content-Security-Policy", "frame-ancestors 'none'");
  return response;
}

export function middleware(request: NextRequest) {
  const page = request.nextUrl.pathname === "/" || request.nextUrl.pathname === "/settings";
  if (page && request.nextUrl.searchParams.has("token")) {
    const token = request.nextUrl.searchParams.get("token") ?? "";
    const url = request.nextUrl.clone();
    url.searchParams.delete("token");
    // A rewrite still leaves the query in Next's flight payload, so the secret
    // shows up in the HTML. Redirect to the clean address and hand the token
    // to the page in a short-lived cookie the browser script stores, then drops.
    if (/^[\w.~-]{1,512}$/.test(token)) {
      const response = NextResponse.redirect(url);
      response.cookies.set("mb_pending_view", token, {
        path: "/",
        maxAge: 120,
        sameSite: "lax",
        httpOnly: false,
        secure: request.nextUrl.protocol === "https:",
      });
      return frameSafe(response);
    }
    return frameSafe(NextResponse.rewrite(url));
  }
  return frameSafe(NextResponse.next());
}

export const config = {
  matcher: ["/", "/settings", "/api/:path*"],
};
