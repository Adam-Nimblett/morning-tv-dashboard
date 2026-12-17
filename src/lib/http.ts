import "server-only";

export function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

export async function readJson(
  request: Request,
): Promise<{ ok: true; value: unknown } | { ok: false; response: Response }> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > 65_536) {
    return { ok: false, response: json({ error: "too_large", message: "Request body is too large." }, 413) };
  }
  let text: string;
  try {
    text = await request.text();
  } catch {
    return { ok: false, response: json({ error: "invalid_json", message: "Body could not be read." }, 400) };
  }
  if (text.length > 65_536) {
    return { ok: false, response: json({ error: "too_large", message: "Request body is too large." }, 413) };
  }
  if (!text.trim()) {
    return { ok: false, response: json({ error: "invalid_json", message: "Expected a JSON body." }, 400) };
  }
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, response: json({ error: "invalid_json", message: "Body is not valid JSON." }, 400) };
  }
}

export function badRequest(message: string): Response {
  return json({ error: "invalid_request", message }, 400);
}

export function serverError(): Response {
  return json({ error: "server_error", message: "The board could not be updated." }, 500);
}
