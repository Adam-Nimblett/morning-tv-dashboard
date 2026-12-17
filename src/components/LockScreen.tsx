"use client";

import { useState } from "react";
import "./lock.css";

export function LockScreen({
  notice,
  onSubmit,
}: {
  notice: string;
  onSubmit: (token: string) => Promise<void> | void;
}) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <main className="lock-root">
      <form
        className="lock-card"
        method="post"
        action="/"
        onSubmit={(event) => {
          event.preventDefault();
          const token = value.trim();
          if (!token || busy) return;
          setBusy(true);
          void Promise.resolve(onSubmit(token)).finally(() => setBusy(false));
        }}
      >
        <h1>Locked — enter view token or open your private bookmark URL</h1>
        <input
          type="password"
          name="view-token"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-label="View token"
          placeholder="View token"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <button type="submit" disabled={busy || value.trim().length === 0}>
          Unlock
        </button>
        {notice ? (
          <p className="lock-notice" role="status">
            {notice}
          </p>
        ) : null}
      </form>
    </main>
  );
}
