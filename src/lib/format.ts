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

export function formatShortTime(iso: string, timeZone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = partsOf(date, timeZone, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  const hm = `${part(parts, "hour")}:${part(parts, "minute")}`;
  const period = part(parts, "dayPeriod").toUpperCase();
  return period === "PM" ? `${hm} PM` : hm;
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
