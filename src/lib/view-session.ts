import type { Board } from "./types";

export const VIEW_TOKEN_KEY = "morningBoard.viewToken";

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

export function rememberViewToken(token: string): void {
  try {
    window.localStorage.setItem(VIEW_TOKEN_KEY, token);
  } catch {
    return;
  }
  const url = new URL(window.location.href);
  if (!url.searchParams.has("token")) return;
  url.searchParams.delete("token");
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

export async function fetchBoard(
  token: string,
): Promise<{ ok: true; board: Board } | { ok: false; status: number }> {
  try {
    const headerSafe = /^[\t\x20-\x7e]+$/.test(token);
    const response = headerSafe
      ? await fetch("/api/board", {
          cache: "no-store",
          headers: { "x-view-token": token },
        })
      : await fetch(`/api/board?token=${encodeURIComponent(token)}`, { cache: "no-store" });
    if (!response.ok) return { ok: false, status: response.status };
    return { ok: true, board: (await response.json()) as Board };
  } catch {
    return { ok: false, status: 0 };
  }
}
