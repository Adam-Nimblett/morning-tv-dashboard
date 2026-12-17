import { authorizeRead } from "@/lib/auth";
import { getBoard } from "@/lib/board";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = authorizeRead(request);
  if (denied) return denied;
  try {
    return json(await getBoard());
  } catch (error) {
    console.error("getBoard failed", error instanceof Error ? error.message : "error");
    return json({ error: "server_error", message: "The board could not be loaded." }, 500);
  }
}
