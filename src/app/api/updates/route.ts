import { authorizeWrite } from "@/lib/auth";
import { upsertUpdate } from "@/lib/board";
import { badRequest, json, readJson, serverError } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = authorizeWrite(request);
  if (denied) return denied;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  try {
    const result = await upsertUpdate(body.value);
    if (!result.ok) return badRequest(result.message);
    return json(result.board);
  } catch (error) {
    console.error("update failed", error instanceof Error ? error.message : "error");
    return serverError();
  }
}
