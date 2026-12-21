import type { Board, TempUnit, Weather } from "./types";

export const CORE_WIDGET_IDS = ["today", "bots", "flagged"] as const;

export const BACKDROPS = [
  { id: "predawn", label: "Ocean sunset" },
  { id: "midnight", label: "Minimal dark" },
  { id: "mountains", label: "Moody mountains" },
  { id: "skyline", label: "Night skyline" },
  { id: "dusk", label: "Warm dusk" },
  { id: "slate", label: "Deep slate" },
] as const;

export function displayDegrees(celsius: number, unit: TempUnit): number {
  if (!Number.isFinite(celsius)) return 0;
  if (unit === "f") return Math.round((celsius * 9) / 5 + 32);
  return Math.round(celsius);
}

export function formatClock(date: Date, timeZone: string): { hm: string; period: string } {
  const parts = partsOf(date, timeZone, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return {
    hm: `${part(parts, "hour")}:${part(parts, "minute")}`,
    period: part(parts, "dayPeriod").toUpperCase(),
  };
}

export function formatDate(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(date);
}

export function formatSync(iso: string, timeZone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = partsOf(date, timeZone, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return `${part(parts, "hour")}:${part(parts, "minute")} ${part(parts, "dayPeriod").toUpperCase()}`;
}

export function isAllDay(time: string): boolean {
  const clean = time.trim().toLowerCase().replace(/[\s_-]+/g, "");
  return clean === "allday";
}

/** Clock time with AM/PM. Bare hours before 8 are afternoon, matching the board's schedule parser. */
export function formatEventClock(time: string): string {
  if (isAllDay(time)) return "All Day";
  const parsed = parseEventClock(time);
  if (!parsed) return time.trim();
  const hour12 = parsed.hour % 12 === 0 ? 12 : parsed.hour % 12;
  const minute = String(parsed.minute).padStart(2, "0");
  return `${hour12}:${minute} ${parsed.hour >= 12 ? "PM" : "AM"}`;
}

export function formatEventLines(time: string, endTime?: string): string {
  if (isAllDay(time)) return "All Day";
  const start = formatEventClock(time);
  if (!endTime?.trim() || isAllDay(endTime)) return start;
  return `${start}\n${formatEventClock(endTime)}`;
}

export function formatEventSpan(time: string, endTime?: string): string {
  if (isAllDay(time)) return "All Day";
  const start = formatEventClock(time);
  if (!endTime?.trim() || isAllDay(endTime)) return start;
  return `${start} – ${formatEventClock(endTime)}`;
}

function parseEventClock(time: string): { hour: number; minute: number } | null {
  const match = /^(\d{1,2}):(\d{2})\s*(am|pm)?$/i.exec(time.trim());
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const suffix = match[3]?.toLowerCase();
  if (hour > 23 || minute > 59) return null;
  if (suffix === "pm" && hour < 12) hour += 12;
  else if (suffix === "am" && hour === 12) hour = 0;
  else if (!suffix && hour < 8) hour += 12;
  if (hour > 23) return null;
  return { hour, minute };
}

export function formatShortTime(iso: string, timeZone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return clockPhrase(date, timeZone);
}

/** When the bot sent the message: "sent 2:31 PM", "Yesterday 6:24 PM", or "Dec 16, 6:24 PM". */
export function formatSent(iso: string, timeZone: string, now: Date): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const time = clockPhrase(date, timeZone);
  const day = calendarDay(date, timeZone);
  const today = calendarDay(now, timeZone);
  if (day === today) return `sent ${time}`;
  if (day === previousCalendarDay(now, timeZone)) return `Yesterday ${time}`;
  const dateLabel = new Intl.DateTimeFormat("en-US", {
    timeZone: safeZone(timeZone),
    month: "short",
    day: "numeric",
  }).format(date);
  return `${dateLabel}, ${time}`;
}

function clockPhrase(date: Date, timeZone: string): string {
  const parts = partsOf(date, timeZone, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return `${part(parts, "hour")}:${part(parts, "minute")} ${part(parts, "dayPeriod").toUpperCase()}`;
}

function calendarDay(date: Date, timeZone: string): string {
  const parts = partsOf(date, timeZone, { year: "numeric", month: "2-digit", day: "2-digit" });
  return `${part(parts, "year")}-${part(parts, "month")}-${part(parts, "day")}`;
}

function previousCalendarDay(now: Date, timeZone: string): string {
  const today = calendarDay(now, timeZone);
  let probe = new Date(now.getTime() - 20 * 60 * 60 * 1000);
  for (let step = 0; step < 12; step += 1) {
    const day = calendarDay(probe, timeZone);
    if (day !== today) return day;
    probe = new Date(probe.getTime() - 60 * 60 * 1000);
  }
  return calendarDay(new Date(now.getTime() - 24 * 60 * 60 * 1000), timeZone);
}

function safeZone(timeZone: string): string {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date());
    return timeZone;
  } catch {
    return "America/New_York";
  }
}

export function refreshLabel(seconds: number): string {
  if (seconds === 60) return "1m";
  if (seconds === 900) return "15m";
  return "5m";
}

export function weatherDetail(weather: Weather, unit: TempUnit): string {
  const bits: string[] = [];
  if (weather.condition) bits.push(weather.condition);
  const hl: string[] = [];
  if (weather.highC != null) hl.push(`H ${displayDegrees(weather.highC, unit)}°`);
  if (weather.lowC != null) hl.push(`L ${displayDegrees(weather.lowC, unit)}°`);
  if (hl.length) bits.push(hl.join(" · "));
  if (weather.location) bits.push(weather.location);
  return bits.join(" · ");
}

export function needsLabel(count: number): string {
  if (count === 0) return "All clear";
  if (count === 1) return "1 needs you";
  return `${count} need you`;
}

export function countLabel(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function orderedWidgetIds(board: Pick<Board, "settings" | "customWidgets">): string[] {
  const known = new Set<string>([...CORE_WIDGET_IDS, ...board.customWidgets.map((widget) => widget.id)]);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const id of board.settings.widgetOrder) {
    if (known.has(id) && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  for (const id of known) {
    if (!seen.has(id)) out.push(id);
  }
  return out;
}

export function visibleWidgetIds(board: Pick<Board, "settings" | "customWidgets">): string[] {
  const hidden = new Set(board.settings.hiddenWidgets);
  return orderedWidgetIds(board).filter((id) => !hidden.has(id));
}

export type WeatherKind = "partly" | "clear" | "cloudy" | "rain" | "storm" | "snow" | "fog" | "night";

export function weatherKind(weather: Weather): WeatherKind {
  const blob = `${weather.icon} ${weather.condition}`.toLowerCase();
  if (/thunder|storm|lightning/.test(blob)) return "storm";
  if (/snow|flurr|sleet|ice/.test(blob)) return "snow";
  if (/rain|drizzle|shower/.test(blob)) return "rain";
  if (/fog|mist|haze/.test(blob)) return "fog";
  if (/partly|sun-cloud|scattered/.test(blob)) return "partly";
  if (/night|moon/.test(blob)) return "night";
  if (/cloud|overcast/.test(blob)) return "cloudy";
  if (/clear|sun|fair/.test(blob)) return "clear";
  return "partly";
}

function partsOf(
  date: Date,
  timeZone: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormatPart[] {
  try {
    return new Intl.DateTimeFormat("en-US", { ...options, timeZone }).formatToParts(date);
  } catch {
    return new Intl.DateTimeFormat("en-US", { ...options, timeZone: "America/New_York" }).formatToParts(date);
  }
}

function part(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
  return parts.find((item) => item.type === type)?.value ?? "";
}
