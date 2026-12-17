import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

const WINDOW_MS = 5 * 60 * 1000;
const MAX_FAILURES = 40;
const MAX_TOKEN_LENGTH = 512;

type FailureBucket = { stamps: number[] };

function writeBucket(): FailureBucket {
  const g = globalThis as unknown as { __morningAuthFails?: FailureBucket };
  g.__morningAuthFails ??= { stamps: [] };
  return g.__morningAuthFails;
}

function readBucket(): FailureBucket {
  const g = globalThis as unknown as { __morningReadFails?: FailureBucket };
  g.__morningReadFails ??= { stamps: [] };
  return g.__morningReadFails;
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

function sameSecret(value: string, expectedDigest: Buffer): boolean {
  return timingSafeEqual(digest(value), expectedDigest);
}

function pushCandidate(found: string[], value: string | null | undefined) {
  const trimmed = value?.trim() ?? "";
  if (!trimmed || trimmed.length > MAX_TOKEN_LENGTH) return;
  found.push(trimmed);
}

function bearer(request: Request): string | null {
  const authorization = request.headers.get("authorization");
  if (!authorization) return null;
  const match = /^Bearer\s+(\S.*)$/i.exec(authorization);
  return match?.[1] ?? null;
}

function writeCandidates(request: Request): string[] {
  const found: string[] = [];
  pushCandidate(found, bearer(request));
  pushCandidate(found, request.headers.get("x-api-key"));
  return found;
}

function readCandidates(request: Request): string[] {
  const found: string[] = [];
  pushCandidate(found, bearer(request));
  pushCandidate(found, request.headers.get("x-view-token"));
  pushCandidate(found, request.headers.get("x-api-key"));
  try {
    pushCandidate(found, new URL(request.url).searchParams.get("token"));
  } catch {
    // A malformed URL has no usable query token.
  }
  return found;
}

function limited(bucket: FailureBucket): boolean {
  const now = Date.now();
  const recent = bucket.stamps.filter((stamp) => now - stamp < WINDOW_MS);
  bucket.stamps = recent;
  return recent.length >= MAX_FAILURES;
}

function noteFailure(bucket: FailureBucket) {
  const now = Date.now();
  const recent = bucket.stamps.filter((stamp) => now - stamp < WINDOW_MS);
  recent.push(now);
  bucket.stamps = recent;
  return recent.length >= MAX_FAILURES;
}

function unauthorized(message: string): Response {
  return Response.json(
    { error: "unauthorized", message },
    { status: 401, headers: { "cache-control": "no-store" } },
  );
}

function rateLimited(): Response {
  return Response.json(
    { error: "rate_limited", message: "Too many failed attempts. Try again shortly." },
    { status: 429, headers: { "cache-control": "no-store" } },
  );
}

/**
 * Write routes stay closed until DASHBOARD_API_KEY is configured on the host.
 * The view token cannot authorize a write. Secrets are compared by hash so a
 * miss does not leak them through timing or logs.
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

  const bucket = writeBucket();
  if (limited(bucket)) return rateLimited();

  const provided = writeCandidates(request);
  const expectedDigest = digest(expected);
  const values = provided.length > 0 ? provided : [""];
  let allowed = false;
  for (const value of values) {
    allowed = sameSecret(value, expectedDigest) || allowed;
  }
  if (!allowed) {
    if (noteFailure(bucket)) return rateLimited();
    return unauthorized("Missing or invalid API key.");
  }
  return null;
}

/**
 * Reads stay closed until DASHBOARD_VIEW_TOKEN is configured. A request may
 * present that view token or DASHBOARD_API_KEY, so a bot can keep using one key.
 */
export function authorizeRead(request: Request): Response | null {
  const view = process.env.DASHBOARD_VIEW_TOKEN?.trim() ?? "";
  if (!view) {
    return Response.json(
      {
        error: "reads_locked",
        message: "DASHBOARD_VIEW_TOKEN is not configured. Read endpoints stay locked until that secret is set.",
      },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }

  const bucket = readBucket();
  if (limited(bucket)) return rateLimited();

  const apiKey = process.env.DASHBOARD_API_KEY?.trim() ?? "";
  const provided = readCandidates(request);
  const viewDigest = digest(view);
  const keyDigest = apiKey ? digest(apiKey) : null;
  const values = provided.length > 0 ? provided : [""];
  let allowed = false;
  for (const value of values) {
    const hashed = digest(value);
    const viewOk = timingSafeEqual(hashed, viewDigest);
    const keyOk = keyDigest ? timingSafeEqual(hashed, keyDigest) : false;
    allowed = allowed || viewOk || keyOk;
  }
  if (!allowed) {
    if (noteFailure(bucket)) return rateLimited();
    return unauthorized("Missing or invalid view token.");
  }
  return null;
}
