import type {
  BackdropId,
  CustomWidget,
  DayType,
  FlaggedEmail,
  MailSource,
  ScheduleItem,
  Settings,
  TempUnit,
  Weather,
  WidgetItem,
  WidgetType,
} from "./types";
import { CORE_WIDGET_IDS } from "./format";

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const WIDGET_TYPES = new Set<WidgetType>(["list", "metrics", "text"]);
const BACKDROPS = new Set<BackdropId>(["predawn", "slate", "dusk", "midnight"]);
const REFRESH = new Set([60, 300, 900]);

export interface BotUpdateInput {
  id: string;
  bot: string;
  summary: string;
  needsAttention: boolean;
  statusLabel: string | null;
  timestamp: string;
  expiresAt: string | null;
}

export interface SnapshotInput {
  weather: Weather;
  dayType: DayType;
  schedule: ScheduleItem[];
  flaggedEmails: FlaggedEmail[];
  customWidgets: CustomWidget[] | null;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseSnapshot(value: unknown): { ok: true; value: SnapshotInput } | { ok: false; message: string } {
  if (!isRecord(value)) return fail("Expected a JSON object.");
  const weather = parseWeather(value.weather);
  if (!weather.ok) return weather;
  const dayType = parseDayType(value.dayType);
  if (!dayType.ok) return dayType;
  const schedule = parseSchedule(value.schedule);
  if (!schedule.ok) return schedule;
  const emails = parseEmails(value.flaggedEmails);
  if (!emails.ok) return emails;
  let customWidgets: CustomWidget[] | null = null;
  if (value.customWidgets !== undefined) {
    const widgets = parseWidgetList(value.customWidgets);
    if (!widgets.ok) return widgets;
    customWidgets = widgets.value;
  }
  return {
    ok: true,
    value: {
      weather: weather.value,
      dayType: dayType.value,
      schedule: schedule.value,
      flaggedEmails: emails.value,
      customWidgets,
    },
  };
}

export function parseBotUpdate(value: unknown): { ok: true; value: BotUpdateInput } | { ok: false; message: string } {
  if (!isRecord(value)) return fail("Expected a JSON object.");
  const id = parseId(value.id, "id");
  if (!id.ok) return id;
  const bot = parseText(value.bot, "bot", 40, true);
  if (!bot.ok) return bot;
  const summary = parseText(value.summary, "summary", 280, true);
  if (!summary.ok) return summary;
  const needsAttention = value.needsAttention === undefined ? false : parseBool(value.needsAttention, "needsAttention");
  if (typeof needsAttention !== "boolean") return needsAttention;
  let statusLabel: string | null = null;
  if (value.statusLabel !== undefined && value.statusLabel !== null) {
    const label = parseText(value.statusLabel, "statusLabel", 24, false);
    if (!label.ok) return label;
    statusLabel = label.value || null;
  }
  const timestamp = value.timestamp === undefined ? new Date().toISOString() : parseTimestamp(value.timestamp, "timestamp");
  if (typeof timestamp !== "string") return timestamp;
  let expiresAt: string | null = null;
  if (value.expiresAt !== undefined && value.expiresAt !== null) {
    const exp = parseTimestamp(value.expiresAt, "expiresAt");
    if (typeof exp !== "string") return exp;
    expiresAt = exp;
  }
  return {
    ok: true,
    value: { id: id.value, bot: bot.value, summary: summary.value, needsAttention, statusLabel, timestamp, expiresAt },
  };
}

export function parseWidget(value: unknown): { ok: true; value: CustomWidget & { enabled?: boolean } } | { ok: false; message: string } {
  if (!isRecord(value)) return fail("Expected a JSON object.");
  const id = parseId(value.id, "id");
  if (!id.ok) return id;
  if ((CORE_WIDGET_IDS as readonly string[]).includes(id.value)) {
    return fail("That id is reserved for a core widget.");
  }
  if (typeof value.type !== "string" || !WIDGET_TYPES.has(value.type as WidgetType)) {
    return fail("type must be list, metrics, or text.");
  }
  const title = parseText(value.title, "title", 40, true);
  if (!title.ok) return title;
  let subtitle: string | null = null;
  if (value.subtitle !== undefined && value.subtitle !== null) {
    const parsed = parseText(value.subtitle, "subtitle", 60, false);
    if (!parsed.ok) return parsed;
    subtitle = parsed.value || null;
  }
  const items = parseItems(value.items);
  if (!items.ok) return items;
  let enabled: boolean | undefined;
  if (value.enabled !== undefined) {
    const flag = parseBool(value.enabled, "enabled");
    if (typeof flag !== "boolean") return flag;
    enabled = flag;
  }
  return {
    ok: true,
    value: {
      id: id.value,
      type: value.type as WidgetType,
      title: title.value,
      subtitle,
      items: items.value,
      enabled,
    },
  };
}

export function parseSettingsPatch(
  value: unknown,
): { ok: true; value: Partial<Settings> } | { ok: false; message: string } {
  if (!isRecord(value)) return fail("Expected a JSON object.");
  const patch: Partial<Settings> = {};
  if (value.tempUnit !== undefined) {
    const unit = String(value.tempUnit).trim().toLowerCase();
    if (unit !== "c" && unit !== "f") return fail("tempUnit must be c or f.");
    patch.tempUnit = unit as TempUnit;
  }
  if (value.refreshSeconds !== undefined) {
    const seconds = Number(value.refreshSeconds);
    if (!REFRESH.has(seconds)) return fail("refreshSeconds must be 60, 300, or 900.");
    patch.refreshSeconds = seconds as Settings["refreshSeconds"];
  }
  if (value.backdrop !== undefined) {
    const backdrop = String(value.backdrop).trim();
    if (!BACKDROPS.has(backdrop as BackdropId)) {
      return fail("backdrop must be predawn, slate, dusk, or midnight.");
    }
    patch.backdrop = backdrop as BackdropId;
  }
  if (value.widgetOrder !== undefined) {
    const order = parseIdList(value.widgetOrder, "widgetOrder");
    if (!order.ok) return order;
    const next = [...order.value];
    for (const id of CORE_WIDGET_IDS) {
      if (!next.includes(id)) next.push(id);
    }
    patch.widgetOrder = next;
  }
  if (value.hiddenWidgets !== undefined) {
    const hidden = parseIdList(value.hiddenWidgets, "hiddenWidgets");
    if (!hidden.ok) return hidden;
    patch.hiddenWidgets = hidden.value;
  }
  if (Object.keys(patch).length === 0) return fail("No settings were provided.");
  return { ok: true, value: patch };
}

export function parseId(value: unknown, field: string): { ok: true; value: string } | { ok: false; message: string } {
  if (typeof value !== "string" || !ID_RE.test(value)) {
    return fail(`${field} must be 1–64 letters, numbers, dashes, or underscores.`);
  }
  return { ok: true, value };
}

function parseWeather(value: unknown): { ok: true; value: Weather } | { ok: false; message: string } {
  if (!isRecord(value)) return fail("weather is required.");
  if (typeof value.tempC !== "number" || !Number.isFinite(value.tempC) || value.tempC < -80 || value.tempC > 70) {
    return fail("weather.tempC (Celsius) is required.");
  }
  const high = optionalTemp(value.highC, "weather.highC");
  if (typeof high !== "number" && high !== null) return high;
  const low = optionalTemp(value.lowC, "weather.lowC");
  if (typeof low !== "number" && low !== null) return low;
  const condition = optionalShort(value.condition, "weather.condition", 40);
  if (typeof condition !== "string") return condition;
  const location = optionalShort(value.location, "weather.location", 40);
  if (typeof location !== "string") return location;
  const icon = optionalShort(value.icon, "weather.icon", 40);
  if (typeof icon !== "string") return icon;
  return {
    ok: true,
    value: { tempC: value.tempC, highC: high, lowC: low, condition, location, icon },
  };
}

function parseDayType(value: unknown): { ok: true; value: DayType } | { ok: false; message: string } {
  if (typeof value === "string") {
    const text = value.trim().slice(0, 80);
    const [name, ...rest] = text.split(" · ");
    return { ok: true, value: { name: (name ?? "").trim(), mode: rest.join(" · ").trim() } };
  }
  if (!isRecord(value)) return fail("dayType is required.");
  const name = parseText(value.name, "dayType.name", 40, true);
  if (!name.ok) return name;
  const mode = value.mode === undefined || value.mode === null ? "" : parseText(value.mode, "dayType.mode", 40, false);
  if (typeof mode !== "string" && !mode.ok) return mode;
  return { ok: true, value: { name: name.value, mode: typeof mode === "string" ? mode : mode.value } };
}

function parseSchedule(value: unknown): { ok: true; value: ScheduleItem[] } | { ok: false; message: string } {
  if (!Array.isArray(value)) return fail("schedule must be an array.");
  if (value.length > 16) return fail("schedule accepts at most 16 events.");
  const items: ScheduleItem[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) return fail("Each schedule entry must be an object.");
    const time = parseText(entry.time, "schedule.time", 16, true);
    if (!time.ok) return time;
    const title = parseText(entry.title, "schedule.title", 120, true);
    if (!title.ok) return title;
    let flag: ScheduleItem["flag"] = null;
    if (entry.flag !== undefined && entry.flag !== null && entry.flag !== "") {
      const raw = String(entry.flag).trim().toLowerCase().replace(/_/g, "-");
      if (raw === "optional") flag = "optional";
      else if (raw === "hard-block" || raw === "hardblock") flag = "hard-block";
      else return fail("schedule.flag must be optional, hard-block, or null.");
    }
    items.push({ time: time.value, title: title.value, flag });
  }
  return { ok: true, value: items };
}

function parseEmails(value: unknown): { ok: true; value: FlaggedEmail[] } | { ok: false; message: string } {
  if (!Array.isArray(value)) return fail("flaggedEmails must be an array.");
  if (value.length > 16) return fail("flaggedEmails accepts at most 16 messages.");
  const items: FlaggedEmail[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) return fail("Each flagged email must be an object.");
    const sender = parseText(entry.sender, "sender", 80, true);
    if (!sender.ok) return sender;
    const subject = parseText(entry.subject, "subject", 180, true);
    if (!subject.ok) return subject;
    const source = normalizeSource(entry.source);
    if (!source) return fail("source must be Outlook or Gmail.");
    items.push({ sender: sender.value, source, subject: subject.value });
  }
  return { ok: true, value: items };
}

function parseWidgetList(value: unknown): { ok: true; value: CustomWidget[] } | { ok: false; message: string } {
  if (!Array.isArray(value)) return fail("customWidgets must be an array.");
  if (value.length > 16) return fail("customWidgets accepts at most 16 widgets.");
  const widgets: CustomWidget[] = [];
  for (const entry of value) {
    const widget = parseWidget(entry);
    if (!widget.ok) return widget;
    const { enabled: _enabled, ...rest } = widget.value;
    widgets.push(rest);
  }
  return { ok: true, value: widgets };
}

function parseItems(value: unknown): { ok: true; value: WidgetItem[] } | { ok: false; message: string } {
  const source = value === undefined ? [] : value;
  if (!Array.isArray(source)) return fail("items must be an array.");
  if (source.length > 12) return fail("A widget accepts at most 12 items.");
  const items: WidgetItem[] = [];
  for (const entry of source) {
    if (!isRecord(entry)) return fail("Each widget item must be an object.");
    const label = parseText(entry.label ?? "", "items.label", 60, false);
    if (!label.ok) return label;
    const itemValue = parseText(entry.value ?? "", "items.value", 40, false);
    if (!itemValue.ok) return itemValue;
    const detail = parseText(entry.detail ?? "", "items.detail", 180, false);
    if (!detail.ok) return detail;
    const needsAttention = entry.needsAttention === undefined ? false : parseBool(entry.needsAttention, "items.needsAttention");
    if (typeof needsAttention !== "boolean") return needsAttention;
    items.push({ label: label.value, value: itemValue.value, detail: detail.value, needsAttention });
  }
  return { ok: true, value: items };
}

function parseIdList(
  value: unknown,
  field: string,
): { ok: true; value: string[] } | { ok: false; message: string } {
  if (!Array.isArray(value)) return fail(`${field} must be an array of ids.`);
  if (value.length > 32) return fail(`${field} accepts at most 32 ids.`);
  const out: string[] = [];
  for (const entry of value) {
    const id = parseId(entry, field);
    if (!id.ok) return id;
    if (!out.includes(id.value)) out.push(id.value);
  }
  return { ok: true, value: out };
}

function parseText(
  value: unknown,
  field: string,
  max: number,
  required: boolean,
): { ok: true; value: string } | { ok: false; message: string } {
  if (typeof value !== "string") return fail(`${field} must be a string.`);
  const text = value.trim();
  if (required && text.length === 0) return fail(`${field} is required.`);
  if (text.length > max) return fail(`${field} must be ${max} characters or fewer.`);
  return { ok: true, value: text };
}

function parseBool(value: unknown, field: string): boolean | { ok: false; message: string } {
  if (typeof value !== "boolean") return fail(`${field} must be true or false.`);
  return value;
}

function parseTimestamp(value: unknown, field: string): string | { ok: false; message: string } {
  if (typeof value !== "string") return fail(`${field} must be an ISO timestamp.`);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fail(`${field} must be an ISO timestamp.`);
  return date.toISOString();
}

function optionalTemp(value: unknown, field: string): number | null | { ok: false; message: string } {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < -80 || value > 70) {
    return fail(`${field} must be a Celsius number.`);
  }
  return value;
}

function optionalShort(value: unknown, field: string, max: number): string | { ok: false; message: string } {
  if (value === undefined || value === null) return "";
  const parsed = parseText(value, field, max, false);
  if (!parsed.ok) return parsed;
  return parsed.value;
}

function normalizeSource(value: unknown): MailSource | null {
  if (typeof value !== "string") return null;
  const text = value.trim().toLowerCase();
  if (text === "outlook") return "Outlook";
  if (text === "gmail") return "Gmail";
  return null;
}

function fail(message: string): { ok: false; message: string } {
  return { ok: false, message };
}
