import type { Board } from "./types";

export const VIEW_TOKEN_KEY = "morningBoard.viewToken";

const STORED_ORDER_SWAPS: Record<string, string[]> = {
  "today,flagged,bots": ["today", "bots", "flagged"],
  "schedule,emails,bots": ["schedule", "bots", "emails"],
};

/** Rewrite a saved widget order only when it is still the old default. */
export function migrateStoredWidgetOrder(): void {
  try {
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (!key || key === VIEW_TOKEN_KEY) continue;
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        continue;
      }
      if (!Array.isArray(parsed) || parsed.some((item) => typeof item !== "string")) continue;
      const next = STORED_ORDER_SWAPS[parsed.join(",")];
      if (!next) continue;
      window.localStorage.setItem(key, JSON.stringify(next));
    }
  } catch {
    // Storage can be blocked. The server order still applies.
  }
}

const PENDING_VIEW = "mb_pending_view";

/** Read the one-request handoff from a bookmark redirect, then delete the cookie. */
export function takePendingViewToken(): string {
  try {
    const parts = document.cookie.split("; ");
    let value = "";
    for (const part of parts) {
      if (part.startsWith(`${PENDING_VIEW}=`)) value = decodeURIComponent(part.slice(PENDING_VIEW.length + 1));
    }
    if (!value) return "";
    document.cookie = `${PENDING_VIEW}=; Path=/; Max-Age=0; SameSite=Lax`;
    return value.trim();
  } catch {
    return "";
  }
}

export function readStoredViewToken(): string {
  try {
    return window.localStorage.getItem(VIEW_TOKEN_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function clearViewToken(): void {
  try {
    window.localStorage.removeItem(VIEW_TOKEN_KEY);
  } catch {
    // Storage can be blocked; the in-memory session is cleared by the caller.
  }
}

export function scrubViewTokenFromUrl(): void {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("token")) return;
  url.searchParams.delete("token");
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

export function rememberViewToken(token: string): void {
  try {
    window.localStorage.setItem(VIEW_TOKEN_KEY, token);
  } catch {
    scrubViewTokenFromUrl();
    return;
  }
  scrubViewTokenFromUrl();
}

export async function fetchBoard(
  token: string,
): Promise<{ ok: true; board: Board } | { ok: false; status: number }> {
  try {
    if (!/^[\t\x20-\x7e]+$/.test(token)) return { ok: false, status: 401 };
    const response = await fetch("/api/board", {
      cache: "no-store",
      headers: { "x-view-token": token },
    });
    if (!response.ok) return { ok: false, status: response.status };
    return { ok: true, board: (await response.json()) as Board };
  } catch {
    return { ok: false, status: 0 };
  }
}
