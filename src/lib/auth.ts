import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

const WINDOW_MS = 5 * 60 * 1000;
const MAX_FAILURES = 40;
const MAX_TOKEN_LENGTH = 512;
const MAX_BUCKETS = 1024;
const MAX_IP_LENGTH = 64;

type FailureBucket = { stamps: number[]; touched: number };
type LimitStore = { buckets: Map<string, FailureBucket> };

const GLOBAL_MAX_FAILURES = 200;

type Limits = {
  read: LimitStore;
  write: LimitStore;
  readGlobal: FailureBucket;
  writeGlobal: FailureBucket;
};

function limits(): Limits {
  const g = globalThis as unknown as { __morningAuthLimits?: Limits };
  g.__morningAuthLimits ??= {
    read: { buckets: new Map() },
    write: { buckets: new Map() },
    readGlobal: { stamps: [], touched: 0 },
    writeGlobal: { stamps: [], touched: 0 },
  };
  return g.__morningAuthLimits;
}

/**
 * Only the right-most X-Forwarded-For hop is the address the platform's proxy
 * appended. Earlier hops are whatever the visitor sent, so they are ignored.
 * A missing or unusable hop shares one local bucket and still counts toward
 * the global backstop.
 */
function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (!forwarded) return "unknown";
  const hops = forwarded.split(",");
  const last = hops[hops.length - 1]?.trim() ?? "";
  const candidate = last.slice(0, MAX_IP_LENGTH);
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

function viewToken(request: Request): { value: string; usable: boolean } {
  const raw = request.headers.get("x-view-token")?.trim() ?? "";
  const usable = raw.length > 0 && raw.length <= MAX_TOKEN_LENGTH;
  return { value: usable ? raw : " ", usable };
}

function limited(bucket: FailureBucket, max: number): boolean {
  const now = Date.now();
  bucket.stamps = bucket.stamps.filter((stamp) => now - stamp < WINDOW_MS);
  return bucket.stamps.length >= max;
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

  const store = limits();
  const bucket = bucketFor(store.write, clientIp(request));
  if (limited(store.writeGlobal, GLOBAL_MAX_FAILURES) || limited(bucket, MAX_FAILURES)) return rateLimited();

  const provided = writeCandidates(request);
  const expectedDigest = digest(expected);
  const values = provided.length > 0 ? provided : [""];
  let allowed = false;
  for (const value of values) {
    allowed = sameSecret(value, expectedDigest) || allowed;
  }
  if (!allowed) {
    const globalHit = noteFailure(store.writeGlobal);
    const ipHit = noteFailure(bucket);
    if (globalHit && store.writeGlobal.stamps.length >= GLOBAL_MAX_FAILURES) return rateLimited();
    if (ipHit) return rateLimited();
    return unauthorized("Missing or invalid API key.");
  }
  return null;
}

/**
 * Reads stay closed until DASHBOARD_VIEW_TOKEN is configured. The only
 * accepted credential is that view token in X-View-Token. The write key and
 * query-string tokens are not credentials for a read.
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

  const store = limits();
  const bucket = bucketFor(store.read, clientIp(request));
  if (limited(store.readGlobal, GLOBAL_MAX_FAILURES) || limited(bucket, MAX_FAILURES)) return rateLimited();

  const provided = viewToken(request);
  const allowed = sameSecret(provided.value, digest(view)) && provided.usable;
  if (!allowed) {
    noteFailure(store.readGlobal);
    if (noteFailure(bucket) || store.readGlobal.stamps.length >= GLOBAL_MAX_FAILURES) return rateLimited();
    return unauthorized("Missing or invalid view token.");
  }
  return null;
}
