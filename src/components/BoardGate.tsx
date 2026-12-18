"use client";

import { useEffect, useState } from "react";
import type { Board } from "@/lib/types";
import { clearViewToken, fetchBoard, migrateStoredWidgetOrder, readStoredViewToken, rememberViewToken, scrubViewTokenFromUrl, takePendingViewToken } from "@/lib/view-session";
import { Dashboard } from "./Dashboard";
import { LockScreen } from "./LockScreen";
import { SettingsForm } from "./SettingsForm";

export function BoardGate({ view }: { view: "board" | "settings" }) {
  const [session, setSession] = useState<{ board: Board; token: string } | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    migrateStoredWidgetOrder();
    const url = new URL(window.location.href);
    const fromUrl = url.searchParams.get("token")?.trim() ?? "";
    const fromCookie = takePendingViewToken();
    const stored = readStoredViewToken();
    const candidate = fromUrl || fromCookie || stored;
    if (!candidate) return;
    let cancelled = false;
    void (async () => {
      const result = await fetchBoard(candidate);
      if (cancelled) return;
      if (!result.ok) {
        if (fromUrl) scrubViewTokenFromUrl();
        if (result.status === 401 && candidate === stored) clearViewToken();
        setNotice(noticeFor(result.status));
        return;
      }
      rememberViewToken(candidate);
      setNotice("");
      setSession({ board: result.board, token: candidate });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function submit(token: string) {
    const result = await fetchBoard(token);
    if (!result.ok) {
      setNotice(noticeFor(result.status));
      return;
    }
    rememberViewToken(token);
    setNotice("");
    setSession({ board: result.board, token });
  }

  function lock() {
    clearViewToken();
    setSession(null);
    setNotice("That token was refused.");
  }

  if (!session) return <LockScreen notice={notice} onSubmit={submit} />;
  if (view === "settings") return <SettingsForm initial={session.board} />;
  return <Dashboard initial={session.board} viewToken={session.token} onLock={lock} />;
}

function noticeFor(status: number): string {
  if (status === 401) return "That token was refused.";
  if (status === 503) return "Reads are locked until a view token is set on the host.";
  return "Couldn’t reach the board.";
}
