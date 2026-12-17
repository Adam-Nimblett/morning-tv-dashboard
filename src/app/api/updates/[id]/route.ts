import { authorizeWrite } from "@/lib/auth";
import { deleteUpdate } from "@/lib/board";
import { json, serverError } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = authorizeWrite(request);
  if (denied) return denied;
  const { id } = await context.params;
  try {
    const result = await deleteUpdate(id);
    if (!result.ok) return json({ error: result.status === 404 ? "not_found" : "invalid_request", message: result.message }, result.status);
    return json(result.board);
  } catch (error) {
    console.error("delete update failed", error instanceof Error ? error.message : "error");
    return serverError();
  }
}
