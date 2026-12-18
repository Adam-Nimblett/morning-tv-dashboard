import { sql } from "@/lib/db";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Process liveness. Storage trouble is reported in the body and does not hang the request. */
export async function GET() {
  const started = Date.now();
  let db: "ok" | "down" = "down";
  try {
    await sql("select 1 as ok");
    db = "ok";
  } catch (error) {
    console.error("health db check failed", error instanceof Error ? error.message : "error");
  }
  return json({ ok: true, db, ms: Date.now() - started });
}
