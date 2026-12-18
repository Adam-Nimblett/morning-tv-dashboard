const STORAGE = "morningBoard.seen";
const MAX = 200;

export function loadSeen(): string[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE) ?? "[]") as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string");
  } catch {
    return [];
  }
}

export function markSeen(key: string): string[] {
  const next = [key, ...loadSeen().filter((item) => item !== key)].slice(0, MAX);
  try {
    window.localStorage.setItem(STORAGE, JSON.stringify(next));
  } catch {
    // The dot still clears for this visit from the returned list.
  }
  return next;
}

export function eventSeenKey(item: { time: string; title: string; endTime?: string; flag?: string | null; notes?: string }): string {
  return `event:${item.time}|${item.title}|${item.endTime ?? ""}|${item.flag ?? ""}|${item.notes ?? ""}`;
}

export function botSeenKey(item: { bot: string; timestamp: string }): string {
  return `bot:${item.bot.trim().toLowerCase()}|${item.timestamp}`;
}

export function alertSeenKey(item: { title: string; detail: string; source: string }): string {
  return `alert:${item.title}|${item.detail}|${item.source}`;
}

export function widgetSeenKey(widgetId: string, item: { label: string; value: string; detail: string }): string {
  return `widget:${widgetId}|${item.label}|${item.value}|${item.detail}`;
}
