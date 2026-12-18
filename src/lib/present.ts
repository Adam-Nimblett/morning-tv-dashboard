import type { Board, DayType, ScheduleItem, TempUnit, Weather } from "./types";
import { displayDegrees } from "./format";

const NIGHT_END_FALLBACK = 6;

export function showCommute(day: DayType): boolean {
  const name = day.name.toLowerCase();
  const mode = day.mode.toLowerCase();
  const havenOnsite = name.includes("haven") && mode.includes("onsite");
  const bmp = name.includes("bmp") || name.includes("bake more pies");
  const inOffice = mode.includes("office") || mode.includes("onsite");
  return havenOnsite || (bmp && inOffice);
}

export function commuteText(board: Pick<Board, "dayType" | "commute">): string {
  if (!board.commute || !showCommute(board.dayType)) return "";
  const destination = board.commute.destination.trim();
  const minutes = board.commute.minutes;
  if (!destination && minutes <= 0) return "";
  if (!destination) return `${minutes} min commute`;
  if (minutes <= 0) return destination;
  return `${minutes} min to ${destination}`;
}

export function hourlyLine(weather: Weather, unit: TempUnit): string {
  const slots = weather.hourly ?? [];
  return slots
    .slice(0, 6)
    .map((slot) => `${slot.time} ${displayDegrees(slot.tempC, unit)}°`)
    .join("   ");
}

export function rainCallout(weather: Weather): string {
  if (weather.rainNote?.trim()) return weather.rainNote.trim();
  let best = -1;
  let when = "";
  for (const slot of weather.hourly ?? []) {
    if (slot.precipChance > best) {
      best = slot.precipChance;
      when = slot.time;
    }
  }
  if (best < 30) return "";
  return when ? `Rain ${best}% at ${when}` : `Rain ${best}%`;
}

export function syncAgeMinutes(iso: string | null, now: Date): number | null {
  if (!iso) return null;
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return null;
  return Math.max(0, Math.round((now.getTime() - then) / 60000));
}

export function syncPhrase(board: Pick<Board, "lastSyncedAt" | "stale" | "isSample">, now: Date): { text: string; stale: boolean } {
  const age = syncAgeMinutes(board.lastSyncedAt, now);
  const stale = board.stale === true || (age !== null && age >= 90);
  if (age === null) return { text: board.stale ? "Stale · not synced" : "Not synced yet", stale };
  const ageText = age < 1 ? "just now" : age < 60 ? `${age}m ago` : `${Math.floor(age / 60)}h ago`;
  return { text: stale ? `Stale · synced ${ageText}` : `Synced ${ageText}`, stale };
}

export function isNightDim(now: Date, timeZone: string, enabled: boolean, startHour: number, endHour: number): boolean {
  if (!enabled) return false;
  const hour = zonedHour(now, timeZone);
  const start = clampHour(startHour, 21);
  const end = clampHour(endHour, NIGHT_END_FALLBACK);
  if (start === end) return false;
  if (start < end) return hour >= start && hour < end;
  return hour >= start || hour < end;
}

export function decorateSchedule(items: ScheduleItem[], now: Date, timeZone: string) {
  const nowMin = zonedMinutes(now, timeZone);
  const spans = items.map((item) => {
    const start = clockMinutes(item.time);
    const end = start === null ? null : endMinutes(item, start);
    const past = start !== null && end !== null && nowMin >= end;
    return { item, start, end, past };
  });
  const next = spans.findIndex((span) => !span.past && span.start !== null);
  return spans.map((span, index) => {
    let phase: "past" | "now" | "next" | "later" = "later";
    let countdown = "";
    if (span.past) phase = "past";
    else if (index === next && span.start !== null && span.end !== null) {
      if (nowMin >= span.start && nowMin < span.end) {
        phase = "now";
        countdown = "Now";
      } else {
        phase = "next";
        countdown = countdownText(span.start - nowMin);
      }
    }
    return { ...span, phase, countdown };
  });
}

function countdownText(delta: number): string {
  if (delta <= 0) return "Now";
  if (delta < 60) return `In ${delta} min`;
  const hours = Math.floor(delta / 60);
  const mins = delta - hours * 60;
  return mins === 0 ? `In ${hours}h` : `In ${hours}h ${mins}m`;
}

function endMinutes(item: ScheduleItem, start: number): number {
  const explicit = item.endTime ? clockMinutes(item.endTime) : null;
  if (explicit === null || explicit <= start) return start + 45;
  return explicit;
}

function clockMinutes(text: string): number | null {
  const match = /^(\d{1,2}):(\d{2})\s*(am|pm)?$/i.exec(text.trim());
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const suffix = match[3]?.toLowerCase();
  if (hour > 23 || minute > 59) return null;
  if (suffix === "pm" && hour < 12) hour += 12;
  else if (suffix === "am" && hour === 12) hour = 0;
  else if (!suffix && hour < 8) hour += 12;
  return hour * 60 + minute;
}

function zonedHour(now: Date, timeZone: string): number {
  return Math.floor(zonedMinutes(now, timeZone) / 60);
}

function zonedMinutes(now: Date, timeZone: string): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour: "numeric",
      minute: "numeric",
      hourCycle: "h23",
    }).formatToParts(now);
    const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
    const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "0");
    return hour * 60 + minute;
  } catch {
    return now.getHours() * 60 + now.getMinutes();
  }
}

function clampHour(value: number, fallback: number): number {
  if (!Number.isInteger(value) || value < 0 || value > 23) return fallback;
  return value;
}
