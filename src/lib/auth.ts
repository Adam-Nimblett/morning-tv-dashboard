import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

const WINDOW_MS = 5 * 60 * 1000;
const MAX_FAILURES = 40;
const MAX_TOKEN_LENGTH = 512;
const MAX_BUCKETS = 1024;
const MAX_IP_LENGTH = 64;

type FailureBucket = { stamps: number[]; touched: number };
type LimitStore = { buckets: Map<string, FailureBucket> };

function limits(): { read: LimitStore; write: LimitStore } {
  const g = globalThis as unknown as { __morningAuthLimits?: { read: LimitStore; write: LimitStore } };
  g.__morningAuthLimits ??= {
    read: { buckets: new Map() },
    write: { buckets: new Map() },
  };
  return g.__morningAuthLimits;
}

/**
 * The first hop of X-Forwarded-For is the client the edge saw. X-Real-IP is
 * the fallback. Anything else shares one local bucket so a missing header
 * cannot invent a new map entry.
 */
function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const firstHop = forwarded?.split(",")[0]?.trim() ?? "";
  const real = request.headers.get("x-real-ip")?.trim() ?? "";
  const candidate = (firstHop || real).slice(0, MAX_IP_LENGTH);
  if (!/^[0-9a-fA-F:.]+$/.test(candidate)) return "unknown";
  return candidate.toLowerCase();
}

function prune(store: LimitStore, now: number) {
  for (const [ip, bucket] of store.buckets) {
    bucket.stamps = bucket.stamps.filter((stamp) => now - stamp < WINDOW_MS);
    if (bucket.stamps.length === 0 || now - bucket.touched >= WINDOW_MS) store.buckets.delete(ip);
  }
}

function evictOldest(store: LimitStore) {
  let oldestIp = "";
  let oldest = Infinity;
  for (const [ip, bucket] of store.buckets) {
    if (bucket.touched < oldest) {
      oldest = bucket.touched;
      oldestIp = ip;
    }
  }
  if (oldestIp) store.buckets.delete(oldestIp);
}

function bucketFor(store: LimitStore, ip: string): FailureBucket {
  const now = Date.now();
  const existing = store.buckets.get(ip);
  if (existing) {
    existing.stamps = existing.stamps.filter((stamp) => now - stamp < WINDOW_MS);
    existing.touched = now;
    return existing;
  }
  if (store.buckets.size >= MAX_BUCKETS) {
    prune(store, now);
    if (store.buckets.size >= MAX_BUCKETS) evictOldest(store);
  }
  const created: FailureBucket = { stamps: [], touched: now };
  store.buckets.set(ip, created);
  return created;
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
  return bucket.stamps.length >= MAX_FAILURES;
}

function noteFailure(bucket: FailureBucket): boolean {
  const now = Date.now();
  bucket.stamps = bucket.stamps.filter((stamp) => now - stamp < WINDOW_MS);
  bucket.stamps.push(now);
  bucket.touched = now;
  return bucket.stamps.length >= MAX_FAILURES;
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

  const bucket = bucketFor(limits().write, clientIp(request));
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

  const bucket = bucketFor(limits().read, clientIp(request));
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
