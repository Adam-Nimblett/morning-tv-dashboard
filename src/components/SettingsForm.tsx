"use client";

import { useEffect, useState } from "react";
import type { BackdropId, Board, Settings } from "@/lib/types";
import { BACKDROPS, orderedWidgetIds, refreshLabel } from "@/lib/format";
import { Backdrop } from "./Backdrop";
import "./settings.css";

const KEY_NAME = "morningBoard.apiKey";

const CORE_META: Record<string, { title: string; kind: string }> = {
  today: { title: "Today", kind: "Schedule" },
  flagged: { title: "Flagged", kind: "Mail" },
  bots: { title: "Grok Bots", kind: "Bots" },
};

export function SettingsForm({ initial }: { initial: Board }) {
  const [board, setBoard] = useState(initial);
  const [settings, setSettings] = useState<Settings>(initial.settings);
  const [keyInput, setKeyInput] = useState("");
  const [hasKey, setHasKey] = useState(false);
  const [status, setStatus] = useState("");
  const [statusBad, setStatusBad] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setHasKey(Boolean(window.localStorage.getItem(KEY_NAME)));
  }, []);

  const rows = orderedWidgetIds({ settings, customWidgets: board.customWidgets }).map((id) => {
    const custom = board.customWidgets.find((widget) => widget.id === id);
    const core = CORE_META[id];
    return {
      id,
      title: custom?.title ?? core?.title ?? id,
      kind: custom ? custom.type : core?.kind ?? "Widget",
      hidden: settings.hiddenWidgets.includes(id),
    };
  });

  async function save(next: Settings, key = window.localStorage.getItem(KEY_NAME) ?? "") {
    if (!key) {
      setStatusBad(true);
      setStatus("Enter the API key to save this for the TV.");
      return false;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/settings", {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${key}`,
        },
        body: JSON.stringify(next),
      });
      const payload = (await response.json()) as Board & { error?: string; message?: string };
      if (!response.ok) {
        setStatusBad(true);
        setStatus(messageFor(response.status, payload.message, payload.error));
        return false;
      }
      setBoard(payload);
      setSettings(payload.settings);
      setStatusBad(false);
      setStatus("Saved. The TV picks this up on its next refresh.");
      return true;
    } catch {
      setStatusBad(true);
      setStatus("Couldn’t reach the board.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function update(patch: Partial<Settings>) {
    const next = { ...settings, ...patch };
    setSettings(next);
    void save(next);
  }

  async function saveKey() {
    const key = keyInput.trim();
    if (!key) return;
    const ok = await save(settings, key);
    if (!ok) return;
    window.localStorage.setItem(KEY_NAME, key);
    setHasKey(true);
    setKeyInput("");
    setStatusBad(false);
    setStatus("Key saved on this device.");
  }

  function forgetKey() {
    window.localStorage.removeItem(KEY_NAME);
    setHasKey(false);
    setStatusBad(false);
    setStatus("Key removed from this device.");
  }

  function move(index: number, direction: -1 | 1) {
    const order = rows.map((row) => row.id);
    const target = index + direction;
    if (target < 0 || target >= order.length) return;
    const [item] = order.splice(index, 1);
    if (!item) return;
    order.splice(target, 0, item);
    update({ widgetOrder: order });
  }

  function toggle(id: string) {
    const hidden = new Set(settings.hiddenWidgets);
    if (hidden.has(id)) hidden.delete(id);
    else hidden.add(id);
    update({ hiddenWidgets: [...hidden] });
  }

  return (
    <div className="settings-root">
      <Backdrop id={settings.backdrop} />
      <div className="sheet-wrap">
        <a className="back" href="/">← Board</a>
        <form
          className="sheet"
          onSubmit={(event) => {
            event.preventDefault();
            void saveKey();
          }}
        >
          <h1>Settings</h1>
          <p className="lede">Saved on the board, so a change here shows up on the TV at the next refresh. This browser keeps the view token. The API key is only used to save.</p>

          <section className="block">
            <h2>API key on this device</h2>
            {hasKey ? (
              <button className="text-btn" type="button" onClick={forgetKey}>Forget saved key</button>
            ) : (
              <div className="key-row">
                <input
                  className="key-input"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  aria-label="API key"
                  placeholder="Paste DASHBOARD_API_KEY"
                  value={keyInput}
                  onChange={(event) => setKeyInput(event.target.value)}
                />
                <button className="text-btn" type="submit" disabled={busy || keyInput.trim().length === 0}>Save key</button>
              </div>
            )}
            <p className={statusBad ? "status bad" : "status"} role="status">{status}</p>
          </section>

          <section className="block">
            <h2>Temperature</h2>
            <div className="seg" role="group" aria-label="Temperature unit">
              {(["c", "f"] as const).map((unit) => (
                <button
                  key={unit}
                  type="button"
                  aria-pressed={settings.tempUnit === unit}
                  onClick={() => update({ tempUnit: unit })}
                >
                  °{unit.toUpperCase()}
                </button>
              ))}
            </div>
          </section>

          <section className="block">
            <h2>Night dim</h2>
            <div className="seg" role="group" aria-label="Night dim">
              <button type="button" aria-pressed={settings.nightDim} onClick={() => update({ nightDim: true })}>On</button>
              <button type="button" aria-pressed={!settings.nightDim} onClick={() => update({ nightDim: false })}>Off</button>
            </div>
            <p className="hint">Dims the board after {settings.nightDimHour}:00 until {settings.nightDimUntil}:00. Default is 9 PM to 6 AM.</p>
            <div className="seg" role="group" aria-label="Night dim start">
              {([[20, "8 PM"], [21, "9 PM"], [22, "10 PM"], [23, "11 PM"]] as const).map(([hour, label]) => (
                <button key={hour} type="button" aria-pressed={settings.nightDimHour === hour} onClick={() => update({ nightDimHour: hour })}>
                  {label}
                </button>
              ))}
            </div>
          </section>

          <section className="block">
            <h2>Auto-refresh</h2>
            <div className="seg" role="group" aria-label="Auto-refresh">
              {([60, 300, 900] as const).map((seconds) => (
                <button
                  key={seconds}
                  type="button"
                  aria-pressed={settings.refreshSeconds === seconds}
                  onClick={() => update({ refreshSeconds: seconds })}
                >
                  {refreshLabel(seconds)}
                </button>
              ))}
            </div>
            <p className="hint">On the board, Enter, Space, or R refreshes immediately.</p>
          </section>

          <section className="block">
            <h2>Backdrop</h2>
            <div className="backdrops">
              {BACKDROPS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className="backdrop-row"
                  aria-pressed={settings.backdrop === option.id}
                  onClick={() => update({ backdrop: option.id as BackdropId })}
                >
                  <span className={`swatch ${option.id}`} />
                  <span>{option.label}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="block">
            <h2>Widgets</h2>
            {rows.map((row, index) => (
              <div className={row.hidden ? "widget-row off" : "widget-row"} key={row.id}>
                <div>
                  <div className="widget-name">{row.title}</div>
                  <span className="widget-kind">{row.kind}</span>
                </div>
                <button className="text-btn" type="button" aria-pressed={!row.hidden} onClick={() => toggle(row.id)}>
                  {row.hidden ? "Show" : "Hide"}
                </button>
                <div>
                  <button className="icon-btn" type="button" aria-label={`Move ${row.title} up`} disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
                  <button className="icon-btn" type="button" aria-label={`Move ${row.title} down`} disabled={index === rows.length - 1} onClick={() => move(index, 1)}>↓</button>
                </div>
              </div>
            ))}
          </section>

          <section className="block">
            <h2>API</h2>
            <pre className="endpoints">{`GET    /api/board
POST   /api/snapshot
POST   /api/updates
DELETE /api/updates/:id
POST   /api/widgets
DELETE /api/widgets/:id
PUT    /api/settings`}</pre>
            <p className="hint">
              <code>GET /api/board</code> needs <code>DASHBOARD_VIEW_TOKEN</code> (<code>?token=</code>, <code>X-View-Token</code>, or <code>Authorization: Bearer</code>) or <code>DASHBOARD_API_KEY</code>.
              Writes send <code>Authorization: Bearer</code> or <code>X-Api-Key</code> using <code>DASHBOARD_API_KEY</code>. The view token cannot change the board.
              Weather is stored in Celsius. Clients should honor <code>settings.widgetOrder</code> and <code>settings.hiddenWidgets</code>.
              A snapshot replaces the day, sets <code>isSample</code> to false, and may upsert <code>customWidgets</code>.
              Widget types are <code>list</code>, <code>metrics</code>, and <code>text</code>.
            </p>
          </section>
        </form>
      </div>
    </div>
  );
}

function messageFor(status: number, message?: string, error?: string): string {
  if (status === 503 || error === "writes_locked") {
    return "Writes are locked until DASHBOARD_API_KEY is set on the host. Copy it from the Secrets card, then save it here.";
  }
  if (status === 401) return "That key was refused.";
  if (status === 429) return "Too many tries. Wait a moment.";
  return message || "Could not save.";
}
