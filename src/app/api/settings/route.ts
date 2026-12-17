import { authorizeWrite } from "@/lib/auth";
import { updateSettings } from "@/lib/board";
import { badRequest, json, readJson, serverError } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PUT(request: Request) {
  const denied = authorizeWrite(request);
  if (denied) return denied;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  try {
    const result = await updateSettings(body.value);
    if (!result.ok) return badRequest(result.message);
    return json(result.board);
  } catch (error) {
    console.error("settings failed", error instanceof Error ? error.message : "error");
    return serverError();
  }
}
