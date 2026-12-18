import type {
  AlertItem,
  AlertSeverity,
  BackdropId,
  Commute,
  CustomWidget,
  DayType,
  FlaggedEmail,
  HourlySlot,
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
const BACKDROPS = new Set<BackdropId>(["predawn", "slate", "dusk", "midnight", "mountains", "skyline"]);
const SEVERITIES = new Set<AlertSeverity>(["info", "watch", "urgent"]);
const REFRESH = new Set([60, 300, 900]);

export interface BotUpdateInput {
  id: string;
  bot: string;
  summary: string;
  needsAttention: boolean;
  statusLabel: string | null;
  timestamp: string;
  expiresAt: string | null;
  detail: string;
}

export interface SnapshotInput {
  weather: Weather;
  dayType: DayType;
  schedule: ScheduleItem[];
  flaggedEmails: FlaggedEmail[];
  customWidgets: CustomWidget[] | null;
  commute: Commute | null;
  alerts: AlertItem[];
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
  const commute = parseCommute(value.commute);
  if (!commute.ok) return commute;
  const alerts = parseAlerts(value.alerts);
  if (!alerts.ok) return alerts;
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
      commute: commute.value,
      alerts: alerts.value,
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
  const detailText = value.detail === undefined || value.detail === null ? "" : parseText(value.detail, "detail", 2000, false);
  if (typeof detailText !== "string" && !detailText.ok) return detailText;
  const detail = typeof detailText === "string" ? detailText : detailText.value;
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
    value: { id: id.value, bot: bot.value, summary: summary.value, needsAttention, statusLabel, timestamp, expiresAt, detail },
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
      return fail("backdrop must be predawn, slate, dusk, midnight, mountains, or skyline.");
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
  if (value.nightDim !== undefined) {
    const nightDim = parseBool(value.nightDim, "nightDim");
    if (typeof nightDim !== "boolean") return nightDim;
    patch.nightDim = nightDim;
  }
  if (value.nightDimHour !== undefined) {
    const hour = Number(value.nightDimHour);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) return fail("nightDimHour must be 0–23.");
    patch.nightDimHour = hour;
  }
  if (value.nightDimUntil !== undefined) {
    const hour = Number(value.nightDimUntil);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) return fail("nightDimUntil must be 0–23.");
    patch.nightDimUntil = hour;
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
  const rainNote = optionalShort(value.rainNote, "weather.rainNote", 80);
  if (typeof rainNote !== "string") return rainNote;
  const hourly = parseHourly(value.hourly);
  if (!hourly.ok) return hourly;
  return {
    ok: true,
    value: { tempC: value.tempC, highC: high, lowC: low, condition, location, icon, rainNote, hourly: hourly.value },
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
    const endTime = optionalShort(entry.endTime, "schedule.endTime", 16);
    if (typeof endTime !== "string") return endTime;
    const location = optionalShort(entry.location, "schedule.location", 120);
    if (typeof location !== "string") return location;
    const calendar = optionalShort(entry.calendar, "schedule.calendar", 80);
    if (typeof calendar !== "string") return calendar;
    const organizer = optionalShort(entry.organizer, "schedule.organizer", 80);
    if (typeof organizer !== "string") return organizer;
    const notes = optionalShort(entry.notes, "schedule.notes", 2000);
    if (typeof notes !== "string") return notes;
    const attendees = parseNameList(entry.attendees, "schedule.attendees");
    if (!attendees.ok) return attendees;
    items.push({
      time: time.value,
      title: title.value,
      flag,
      endTime: endTime || undefined,
      location: location || undefined,
      calendar: calendar || undefined,
      organizer: organizer || undefined,
      attendees: attendees.value.length ? attendees.value : undefined,
      notes: notes || undefined,
    });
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
    const preview = optionalShort(entry.preview, "preview", 2000);
    if (typeof preview !== "string") return preview;
    let receivedAt: string | undefined;
    if (entry.receivedAt !== undefined && entry.receivedAt !== null && entry.receivedAt !== "") {
      const received = parseTimestamp(entry.receivedAt, "receivedAt");
      if (typeof received !== "string") return received;
      receivedAt = received;
    }
    items.push({
      sender: sender.value,
      source,
      subject: subject.value,
      preview: preview || undefined,
      receivedAt,
    });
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

function parseHourly(value: unknown): { ok: true; value: HourlySlot[] } | { ok: false; message: string } {
  if (value === undefined || value === null) return { ok: true, value: [] };
  if (!Array.isArray(value)) return fail("weather.hourly must be an array.");
  if (value.length > 24) return fail("weather.hourly accepts at most 24 hours.");
  const slots: HourlySlot[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) return fail("Each hourly slot must be an object.");
    const time = parseText(entry.time, "weather.hourly.time", 16, true);
    if (!time.ok) return time;
    if (typeof entry.tempC !== "number" || !Number.isFinite(entry.tempC)) return fail("weather.hourly.tempC is required.");
    const chance = entry.precipChance === undefined ? 0 : Number(entry.precipChance);
    if (!Number.isFinite(chance) || chance < 0 || chance > 100) return fail("weather.hourly.precipChance must be 0–100.");
    slots.push({ time: time.value, tempC: entry.tempC, precipChance: chance });
  }
  return { ok: true, value: slots };
}

function parseCommute(value: unknown): { ok: true; value: Commute | null } | { ok: false; message: string } {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (!isRecord(value)) return fail("commute must be an object.");
  const destination = optionalShort(value.destination, "commute.destination", 80);
  if (typeof destination !== "string") return destination;
  const minutes = value.minutes === undefined ? 0 : Number(value.minutes);
  if (!Number.isFinite(minutes) || minutes < 0 || minutes > 24 * 60) return fail("commute.minutes must be a number of minutes.");
  let updatedAt = "";
  if (value.updatedAt !== undefined && value.updatedAt !== null && value.updatedAt !== "") {
    const stamp = parseTimestamp(value.updatedAt, "commute.updatedAt");
    if (typeof stamp !== "string") return stamp;
    updatedAt = stamp;
  }
  return { ok: true, value: { destination, minutes, updatedAt } };
}

function parseAlerts(value: unknown): { ok: true; value: AlertItem[] } | { ok: false; message: string } {
  if (value === undefined || value === null) return { ok: true, value: [] };
  if (!Array.isArray(value)) return fail("alerts must be an array.");
  if (value.length > 8) return fail("alerts accepts at most 8 items.");
  const alerts: AlertItem[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) return fail("Each alert must be an object.");
    const title = parseText(entry.title, "alerts.title", 120, true);
    if (!title.ok) return title;
    const detail = optionalShort(entry.detail, "alerts.detail", 400);
    if (typeof detail !== "string") return detail;
    const source = optionalShort(entry.source, "alerts.source", 80);
    if (typeof source !== "string") return source;
    const severityText = entry.severity === undefined || entry.severity === null ? "info" : String(entry.severity).trim().toLowerCase();
    if (!SEVERITIES.has(severityText as AlertSeverity)) return fail("alerts.severity must be info, watch, or urgent.");
    alerts.push({ title: title.value, detail, source, severity: severityText as AlertSeverity });
  }
  return { ok: true, value: alerts };
}

function parseNameList(value: unknown, field: string): { ok: true; value: string[] } | { ok: false; message: string } {
  if (value === undefined || value === null) return { ok: true, value: [] };
  if (!Array.isArray(value)) return fail(`${field} must be an array of names.`);
  if (value.length > 16) return fail(`${field} accepts at most 16 names.`);
  const names: string[] = [];
  for (const entry of value) {
    const name = parseText(entry, field, 80, false);
    if (!name.ok) return name;
    if (name.value) names.push(name.value);
  }
  return { ok: true, value: names };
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
