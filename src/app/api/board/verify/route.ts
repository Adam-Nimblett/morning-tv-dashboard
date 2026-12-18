import { authorizeWrite } from "@/lib/auth";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Confirms DASHBOARD_API_KEY without returning the board.
 * The refresh routine should call this instead of GET /api/board.
 */
export async function GET(request: Request) {
  const denied = authorizeWrite(request);
  if (denied) return denied;
  return json({ ok: true });
}
