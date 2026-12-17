import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Keep a bookmark token in the browser address bar for the client to read,
 * but render the document without that query so the secret is not copied
 * into the HTML or the RSC payload.
 */
export function middleware(request: NextRequest) {
  if (!request.nextUrl.searchParams.has("token")) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.searchParams.delete("token");
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: ["/", "/settings"],
};
