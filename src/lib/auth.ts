import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

const WINDOW_MS = 5 * 60 * 1000;
const MAX_FAILURES = 40;

type FailureBucket = { stamps: number[] };

function bucket(): FailureBucket {
  const g = globalThis as unknown as { __morningAuthFails?: FailureBucket };
  g.__morningAuthFails ??= { stamps: [] };
  return g.__morningAuthFails;
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

function candidates(request: Request): string[] {
  const found: string[] = [];
  const authorization = request.headers.get("authorization");
  if (authorization) {
    const match = /^Bearer\s+(\S.*)$/i.exec(authorization);
    if (match?.[1]) found.push(match[1].trim());
  }
  const header = request.headers.get("x-api-key");
  if (header?.trim()) found.push(header.trim());
  return found;
}

/**
 * Write routes stay closed until DASHBOARD_API_KEY is configured on the host.
 * The key is compared by hash so a miss does not leak the secret through timing or logs.
 */
export function authorizeWrite(request: Request): Response | null {
  const expected = process.env.DASHBOARD_API_KEY?.trim() ?? "";
  if (!expected) {
    return Response.json(
      {
        error: "writes_locked",
        message: "DASHBOARD_API_KEY is not configured. Write endpoints stay locked until that secret is set.",
      },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }

  const now = Date.now();
  const recent = bucket().stamps.filter((stamp) => now - stamp < WINDOW_MS);
  bucket().stamps = recent;
  if (recent.length >= MAX_FAILURES) {
    return Response.json(
      { error: "rate_limited", message: "Too many failed attempts. Try again shortly." },
      { status: 429, headers: { "cache-control": "no-store" } },
    );
  }

  const provided = candidates(request);
  const expectedDigest = digest(expected);
  const checks = (provided.length > 0 ? provided : [""]).map((value) =>
    timingSafeEqual(digest(value), expectedDigest),
  );
  if (!checks.some(Boolean)) {
    recent.push(now);
    bucket().stamps = recent;
    return Response.json(
      { error: "unauthorized", message: "Missing or invalid API key." },
      { status: 401, headers: { "cache-control": "no-store" } },
    );
  }
  return null;
}
