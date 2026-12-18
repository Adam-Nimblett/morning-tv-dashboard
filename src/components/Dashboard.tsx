"use client";

import { useCallback, useEffect, useState } from "react";
import type { Board } from "@/lib/types";
import { displayDegrees, formatClock, formatDate, refreshLabel, weatherDetail } from "@/lib/format";
import { commuteText, hourlyLine, isNightDim, rainCallout, syncPhrase } from "@/lib/present";
import { fetchBoard } from "@/lib/view-session";
import { loadSeen, markSeen } from "@/lib/seen";
import { WidgetDock, type BoardDetail } from "./Panels";
import { Backdrop } from "./Backdrop";
import { WeatherIcon } from "./WeatherIcon";
import "./dashboard.css";

export function Dashboard({
  initial,
  viewToken,
  onLock,
}: {
  initial: Board;
  viewToken: string;
  onLock: () => void;
}) {
  const [board, setBoard] = useState(initial);
  const [now, setNow] = useState(() => new Date());
  const [mode, setMode] = useState<"stage" | "stack">("stage");
  const [scale, setScale] = useState(1);
  const [ready, setReady] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [detail, setDetail] = useState<BoardDetail | null>(null);
  const [seen, setSeen] = useState<string[]>([]);

  useEffect(() => {
    setSeen(loadSeen());
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const result = await fetchBoard(viewToken);
      if (!result.ok) {
        if (result.status === 401 || result.status === 503) onLock();
        else setOffline(true);
        return;
      }
      setBoard(result.board);
      setOffline(false);
    } catch {
      setOffline(true);
    } finally {
      setRefreshing(false);
    }
  }, [onLock, viewToken]);

  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => void refresh(), board.settings.refreshSeconds * 1000);
    return () => window.clearInterval(id);
  }, [board.settings.refreshSeconds, refresh]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) {
        return;
      }
      if (event.key === "Enter" || event.key === " " || event.key === "r" || event.key === "R") {
        event.preventDefault();
        void refresh();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [refresh]);

  useEffect(() => {
    const fit = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const next = Math.min(width / 1920, height / 1080);
      if (width < 1100 || height < 680 || next < 0.58) {
        setMode("stack");
        setScale(1);
      } else {
        setMode("stage");
        setScale(next);
      }
      setReady(true);
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  const seenKeys = new Set(seen);
  const openDetail = (next: BoardDetail) => {
    if (next.seenKey) setSeen(markSeen(next.seenKey));
    setDetail(next);
  };

  const timeZone = board.timezone || "America/New_York";
  const clock = formatClock(now, timeZone);
  const degrees = displayDegrees(board.weather.tempC, board.settings.tempUnit);
  const unit = board.settings.tempUnit === "f" ? "F" : "C";
  const freshness = syncPhrase(board, now);
  const sync = offline ? `Couldn't refresh · ${freshness.text}` : refreshing ? "Refreshing" : freshness.text;
  const commute = commuteText(board);
  const hours = hourlyLine(board.weather, board.settings.tempUnit);
  const rain = rainCallout(board.weather);
  const night = isNightDim(now, timeZone, board.settings.nightDim, board.settings.nightDimHour, board.settings.nightDimUntil);

  return (
    <div className={mode === "stack" ? "viewport is-stack" : "viewport"} style={{ visibility: ready ? "visible" : "hidden" }}>
      <div className="sizer" style={mode === "stage" ? { width: 1920 * scale, height: 1080 * scale } : undefined}>
      <div className="stage" style={mode === "stage" ? { transform: `scale(${scale})` } : undefined}>
        <Backdrop id={board.settings.backdrop} />
        <header className="top">
          <div>
            <div className="clock" suppressHydrationWarning aria-label={`${clock.hm} ${clock.period}`}>
              {clock.hm}
              <span suppressHydrationWarning>{clock.period}</span>
            </div>
            <div className="date" suppressHydrationWarning>{formatDate(now, timeZone)}</div>
            {board.dayType.name || commute ? (
              <div className="day">
                {board.dayType.name ? <b>{board.dayType.name}</b> : null}
                {board.dayType.mode ? ` · ${board.dayType.mode}` : ""}
                {commute ? <span className="commute"> · {commute}</span> : null}
              </div>
            ) : null}
          </div>
          <div className="wxr">
            <div className="wx">
              <WeatherIcon weather={board.weather} />
              <div className="temp" aria-label={`${degrees} degrees ${unit === "C" ? "Celsius" : "Fahrenheit"}`}>
                {degrees}°<span>{unit}</span>
              </div>
            </div>
            <div className="wxs">{weatherDetail(board.weather, board.settings.tempUnit)}{rain ? ` · ${rain}` : ""}</div>
            {hours ? <div className="hourly">{hours}</div> : null}
          </div>
        </header>
        {board.alerts.length > 0 ? (
          <div className="alerts" role="status">
            {board.alerts.map((alert) => (
              <p key={`${alert.source}-${alert.title}`}>
                <b>{alert.title}</b>
                {alert.detail ? ` ${alert.detail}` : ""}
                {alert.source ? <span> · {alert.source}</span> : null}
              </p>
            ))}
          </div>
        ) : null}
        <WidgetDock board={board} now={now} seenKeys={seenKeys} onOpen={openDetail} />
        {night ? <div className="night-veil" /> : null}
        {detail ? (
          <div className="detail" role="dialog" aria-modal="true" aria-label={detail.title}>
            <button className="detail-backdrop" type="button" aria-label="Close detail" onClick={() => setDetail(null)} />
            <div className="detail-card">
              <p className="detail-kicker">{detail.kicker}</p>
              <h2>{detail.title}</h2>
              {detail.lines.map((line, index) => <p key={`${index}-${line.slice(0, 40)}`}>{line}</p>)}
              {detail.body ? <p className="detail-body">{detail.body}</p> : null}
              <button className="text-btn" type="button" onClick={() => setDetail(null)}>Close</button>
            </div>
          </div>
        ) : null}
        <footer className="foot">
          <div className={freshness.stale ? "stale" : undefined}>
            {sync} · Auto-refresh {refreshLabel(board.settings.refreshSeconds)}
          </div>
          <div className="foot-right">
            {board.isSample ? <span>Sample data</span> : null}
            <a className="gear" href="/settings" aria-label="Settings">
              <Gear />
            </a>
          </div>
        </footer>
      </div>
      </div>
    </div>
  );
}

function Gear() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}
