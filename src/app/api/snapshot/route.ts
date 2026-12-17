import { authorizeWrite } from "@/lib/auth";
import { applySnapshot } from "@/lib/board";
import { badRequest, json, readJson, serverError } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = authorizeWrite(request);
  if (denied) return denied;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  try {
    const result = await applySnapshot(body.value);
    if (!result.ok) return badRequest(result.message);
    return json(result.board);
  } catch (error) {
    console.error("snapshot failed", error instanceof Error ? error.message : "error");
    return serverError();
  }
}
