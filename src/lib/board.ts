import "server-only";
import { sql } from "./db";
import type {
  Board,
  BotUpdate,
  CustomWidget,
  DayType,
  FlaggedEmail,
  ScheduleItem,
  Settings,
  Weather,
  WidgetItem,
} from "./types";
import { CORE_WIDGET_IDS } from "./format";
import {
  parseBotUpdate,
  parseId,
  parseSettingsPatch,
  parseSnapshot,
  parseWidget,
  type BotUpdateInput,
} from "./validate";

const WIDGET_CAP = 16;
const UPDATE_CAP = 40;

interface StateRow {
  timezone: string;
  weather: unknown;
  day_type: unknown;
  schedule: unknown;
  flagged_emails: unknown;
  is_sample: unknown;
  last_synced_at: unknown;
  commute: unknown;
  alerts: unknown;
}

interface UpdateRow {
  id: string;
  bot: string;
  summary: string;
  needs_attention: unknown;
  status_label: string | null;
  timestamp: unknown;
  expires_at: unknown;
  detail: string | null;
}

interface WidgetRow {
  id: string;
  type: string;
  title: string;
  subtitle: string | null;
  items: unknown;
}

interface SettingsRow {
  temp_unit: string;
  refresh_seconds: number;
  backdrop: string;
  widget_order: unknown;
  hidden_widgets: unknown;
  night_dim: unknown;
  night_dim_hour: unknown;
  night_dim_until: unknown;
}

const memory = globalThis as unknown as { morningLastBoard?: Board };

export async function getBoard(): Promise<Board> {
  try {
    const board = await readBoard();
    memory.morningLastBoard = board;
    return board;
  } catch (error) {
    console.error("readBoard failed", error instanceof Error ? error.message : "error");
    if (memory.morningLastBoard) return { ...memory.morningLastBoard, stale: true };
    throw error;
  }
}

async function readBoard(): Promise<Board> {
  await sql("delete from bot_updates where expires_at is not null and expires_at <= now()");
  const [state] = await sql<StateRow>("select * from board_state where id = 1");
  if (!state) throw new Error("board_state is missing");
  const updates = await sql<UpdateRow>(
    `select id, bot, summary, needs_attention, status_label, timestamp, expires_at, detail
     from bot_updates
     where expires_at is null or expires_at > now()
     order by timestamp desc, bot asc`,
  );
  const widgets = await sql<WidgetRow>(
    "select id, type, title, subtitle, items from custom_widgets order by title asc",
  );
  const [settings] = await sql<SettingsRow>("select * from settings where id = 1");
  if (!settings) throw new Error("settings are missing");

  const board: Board = {
    timezone: state.timezone || "America/New_York",
    weather: asWeather(state.weather),
    dayType: asDayType(state.day_type),
    schedule: asSchedule(state.schedule),
    flaggedEmails: sortEmails(asEmails(state.flagged_emails)),
    botUpdates: updates.map(asUpdate),
    customWidgets: widgets.map(asWidget).filter((widget): widget is CustomWidget => widget !== null),
    settings: asSettings(settings),
    lastSyncedAt: asIso(state.last_synced_at),
    isSample: asBool(state.is_sample),
    commute: asCommute(state.commute),
    alerts: asAlerts(state.alerts),
  };
  board.customWidgets = sortWidgets(board.customWidgets, board.settings.widgetOrder);
  return board;
}

export async function applySnapshot(input: unknown): Promise<{ ok: true; board: Board } | { ok: false; message: string }> {
  const parsed = parseSnapshot(input);
  if (!parsed.ok) return parsed;
  const snap = parsed.value;
  await sql(
    `update board_state
     set weather = $1::jsonb,
         day_type = $2::jsonb,
         schedule = $3::jsonb,
         flagged_emails = $4::jsonb,
         commute = $5::jsonb,
         alerts = $6::jsonb,
         is_sample = false,
         last_synced_at = now(),
         updated_at = now()
     where id = 1`,
    [
      JSON.stringify(snap.weather),
      JSON.stringify(snap.dayType),
      JSON.stringify(snap.schedule),
      JSON.stringify(snap.flaggedEmails),
      snap.commute ? JSON.stringify(snap.commute) : null,
      JSON.stringify(snap.alerts),
    ],
  );
  if (snap.customWidgets) {
    for (const widget of snap.customWidgets) {
      const saved = await upsertWidgetRecord(widget);
      if (!saved.ok) return saved;
    }
  }
  return { ok: true, board: await getBoard() };
}

export async function upsertUpdate(input: unknown): Promise<{ ok: true; board: Board } | { ok: false; message: string }> {
  const parsed = parseBotUpdate(input);
  if (!parsed.ok) return parsed;
  await writeUpdate(parsed.value);
  const extra = await sql<{ id: string }>(
    `select id from bot_updates
     order by needs_attention desc, created_at desc
     offset $1`,
    [UPDATE_CAP],
  );
  for (const row of extra) {
    await sql("delete from bot_updates where id = $1", [row.id]);
  }
  return { ok: true, board: await getBoard() };
}

export async function deleteUpdate(id: string): Promise<{ ok: true; board: Board } | { ok: false; status: number; message: string }> {
  const parsed = parseId(id, "id");
  if (!parsed.ok) return { ok: false, status: 400, message: parsed.message };
  const rows = await sql<{ id: string }>("delete from bot_updates where id = $1 returning id", [parsed.value]);
  if (rows.length === 0) return { ok: false, status: 404, message: "No update with that id." };
  return { ok: true, board: await getBoard() };
}

export async function upsertWidget(input: unknown): Promise<{ ok: true; board: Board } | { ok: false; message: string }> {
  const parsed = parseWidget(input);
  if (!parsed.ok) return parsed;
  const { enabled, ...widget } = parsed.value;
  const saved = await upsertWidgetRecord(widget);
  if (!saved.ok) return saved;
  if (enabled === false) {
    await sql(
      `update settings
       set hidden_widgets = (
         select coalesce(jsonb_agg(distinct value), '[]'::jsonb)
         from jsonb_array_elements_text(hidden_widgets || to_jsonb($1::text)) as value
       ),
       updated_at = now()
       where id = 1`,
      [widget.id],
    );
  } else if (enabled === true) {
    await sql(
      `update settings
       set hidden_widgets = (
         select coalesce(jsonb_agg(value), '[]'::jsonb)
         from jsonb_array_elements_text(hidden_widgets) as value
         where value <> $1
       ),
       updated_at = now()
       where id = 1`,
      [widget.id],
    );
  }
  return { ok: true, board: await getBoard() };
}

export async function deleteWidget(id: string): Promise<{ ok: true; board: Board } | { ok: false; status: number; message: string }> {
  const parsed = parseId(id, "id");
  if (!parsed.ok) return { ok: false, status: 400, message: parsed.message };
  const rows = await sql<{ id: string }>("delete from custom_widgets where id = $1 returning id", [parsed.value]);
  if (rows.length === 0) return { ok: false, status: 404, message: "No widget with that id." };
  await sql(
    `update settings
     set widget_order = (
       select coalesce(jsonb_agg(t.value order by t.ordinality), '[]'::jsonb)
       from jsonb_array_elements_text(widget_order) with ordinality as t(value, ordinality)
       where t.value <> $1
     ),
     hidden_widgets = (
       select coalesce(jsonb_agg(t.value order by t.ordinality), '[]'::jsonb)
       from jsonb_array_elements_text(hidden_widgets) with ordinality as t(value, ordinality)
       where t.value <> $1
     ),
     updated_at = now()
     where id = 1`,
    [parsed.value],
  );
  return { ok: true, board: await getBoard() };
}

export async function updateSettings(input: unknown): Promise<{ ok: true; board: Board } | { ok: false; message: string }> {
  const parsed = parseSettingsPatch(input);
  if (!parsed.ok) return parsed;
  const [current] = await sql<SettingsRow>("select * from settings where id = 1");
  if (!current) return { ok: false, message: "Settings are missing." };
  const settings = { ...asSettings(current), ...parsed.value };
  await sql(
    `update settings
     set temp_unit = $1,
         refresh_seconds = $2,
         backdrop = $3,
         widget_order = $4::jsonb,
         hidden_widgets = $5::jsonb,
         night_dim = $6,
         night_dim_hour = $7,
         night_dim_until = $8,
         updated_at = now()
     where id = 1`,
    [
      settings.tempUnit,
      settings.refreshSeconds,
      settings.backdrop,
      JSON.stringify(settings.widgetOrder),
      JSON.stringify(settings.hiddenWidgets),
      settings.nightDim,
      settings.nightDimHour,
      settings.nightDimUntil,
    ],
  );
  return { ok: true, board: await getBoard() };
}

async function writeUpdate(update: BotUpdateInput): Promise<void> {
  // One card per bot. A new post replaces every earlier card for that name, even when the id changed.
  await sql("delete from bot_updates where lower(bot) = lower($1) and id <> $2", [update.bot, update.id]);
  await sql(
    `insert into bot_updates (id, bot, summary, needs_attention, status_label, timestamp, expires_at, detail, position)
     values (
       $1, $2, $3, $4, $5, $6, $7, $8,
       (select coalesce(max(position), 0) + 1 from bot_updates)
     )
     on conflict (id) do update set
       bot = excluded.bot,
       summary = excluded.summary,
       needs_attention = excluded.needs_attention,
       status_label = excluded.status_label,
       timestamp = excluded.timestamp,
       expires_at = excluded.expires_at,
       detail = excluded.detail`,
    [
      update.id,
      update.bot,
      update.summary,
      update.needsAttention,
      update.statusLabel,
      update.timestamp,
      update.expiresAt,
      update.detail || null,
    ],
  );
}

async function upsertWidgetRecord(widget: CustomWidget): Promise<{ ok: true } | { ok: false; message: string }> {
  const existing = await sql<{ id: string }>("select id from custom_widgets where id = $1", [widget.id]);
  if (existing.length === 0) {
    const [{ count }] = await sql<{ count: number | string }>("select count(*)::int as count from custom_widgets");
    if (Number(count) >= WIDGET_CAP) return { ok: false, message: "Widget limit reached." };
  }
  await sql(
    `insert into custom_widgets (id, type, title, subtitle, items)
     values ($1, $2, $3, $4, $5::jsonb)
     on conflict (id) do update set
       type = excluded.type,
       title = excluded.title,
       subtitle = excluded.subtitle,
       items = excluded.items,
       updated_at = now()`,
    [widget.id, widget.type, widget.title, widget.subtitle, JSON.stringify(widget.items)],
  );
  await sql(
    `update settings
     set widget_order = widget_order || to_jsonb($1::text),
         updated_at = now()
     where id = 1
       and not exists (
         select 1 from jsonb_array_elements_text(widget_order) as value where value = $1
       )`,
    [widget.id],
  );
  return { ok: true };
}

function sortEmails(emails: FlaggedEmail[]): FlaggedEmail[] {
  return emails
    .map((email, index) => ({ email, index, at: email.receivedAt ? Date.parse(email.receivedAt) : Number.NaN }))
    .sort((a, b) => {
      const aOk = Number.isFinite(a.at);
      const bOk = Number.isFinite(b.at);
      if (aOk && bOk && a.at !== b.at) return b.at - a.at;
      if (aOk !== bOk) return aOk ? -1 : 1;
      return a.index - b.index;
    })
    .map((row) => row.email);
}

function sortWidgets(widgets: CustomWidget[], order: string[]): CustomWidget[] {
  const rank = new Map(order.map((id, index) => [id, index]));
  return [...widgets].sort((a, b) => (rank.get(a.id) ?? 1000) - (rank.get(b.id) ?? 1000) || a.title.localeCompare(b.title));
}

function asWeather(value: unknown): Weather {
  const row = asObject(value);
  const tempC = asNumber(row.tempC);
  return {
    location: asString(row.location),
    condition: asString(row.condition),
    icon: asString(row.icon),
    tempC: tempC ?? 0,
    highC: asNumber(row.highC),
    lowC: asNumber(row.lowC),
    hourly: asHourly(row.hourly),
    rainNote: asString(row.rainNote) || undefined,
  };
}

function hourOr(value: unknown, fallback: number): number {
  const hour = asNumber(value);
  if (hour === null || !Number.isInteger(hour) || hour < 0 || hour > 23) return fallback;
  return hour;
}

function asHourly(value: unknown): Weather["hourly"] {
  const slots = asArray(value).flatMap((entry) => {
    const row = asObject(entry);
    const time = asString(row.time);
    const tempC = asNumber(row.tempC);
    const precip = asNumber(row.precipChance);
    if (!time || tempC === null) return [];
    return [{ time, tempC, precipChance: precip === null ? 0 : precip }];
  });
  return slots.length ? slots : undefined;
}

function asCommute(value: unknown): Board["commute"] {
  const row = asObject(value);
  const destination = asString(row.destination);
  const minutes = asNumber(row.minutes);
  if (!destination && minutes === null) return null;
  return {
    destination,
    minutes: minutes ?? 0,
    updatedAt: asIso(row.updatedAt) ?? "",
  };
}

function asAlerts(value: unknown): Board["alerts"] {
  return asArray(value).flatMap((entry) => {
    const row = asObject(entry);
    const title = asString(row.title);
    if (!title) return [];
    const severity = row.severity === "watch" || row.severity === "urgent" ? row.severity : "info";
    return [{ title, detail: asString(row.detail), source: asString(row.source), severity }];
  });
}

function asDayType(value: unknown): DayType {
  const row = asObject(value);
  return { name: asString(row.name), mode: asString(row.mode) };
}

function asSchedule(value: unknown): ScheduleItem[] {
  return asArray(value).flatMap((entry) => {
    const row = asObject(entry);
    const time = asString(row.time);
    const title = asString(row.title);
    if (!time || !title) return [];
    const flag = row.flag === "optional" || row.flag === "hard-block" ? row.flag : null;
    const attendees = asArray(row.attendees).flatMap((name) => (typeof name === "string" && name.trim() ? [name.trim()] : []));
    return [{
      time,
      title,
      flag,
      endTime: asString(row.endTime) || undefined,
      location: asString(row.location) || undefined,
      calendar: asString(row.calendar) || undefined,
      organizer: asString(row.organizer) || undefined,
      attendees: attendees.length ? attendees : undefined,
      notes: asString(row.notes) || undefined,
    }];
  });
}

function asEmails(value: unknown): FlaggedEmail[] {
  return asArray(value).flatMap((entry) => {
    const row = asObject(entry);
    const sender = asString(row.sender);
    const subject = asString(row.subject);
    const source = row.source === "Gmail" || row.source === "Outlook" ? row.source : null;
    if (!sender || !subject || !source) return [];
    return [{
      sender,
      subject,
      source,
      preview: asString(row.preview) || undefined,
      receivedAt: asIso(row.receivedAt) ?? undefined,
    }];
  });
}

function asUpdate(row: UpdateRow): BotUpdate {
  return {
    id: row.id,
    bot: row.bot,
    summary: row.summary,
    needsAttention: asBool(row.needs_attention),
    statusLabel: row.status_label,
    timestamp: asIso(row.timestamp) ?? new Date(0).toISOString(),
    expiresAt: asIso(row.expires_at),
    detail: asString(row.detail) || undefined,
  };
}

function asWidget(row: WidgetRow): CustomWidget | null {
  if (row.type !== "list" && row.type !== "metrics" && row.type !== "text") return null;
  const items: WidgetItem[] = asArray(row.items).flatMap((entry) => {
    const item = asObject(entry);
    return [
      {
        label: asString(item.label),
        value: asString(item.value),
        detail: asString(item.detail),
        needsAttention: asBool(item.needsAttention),
      },
    ];
  });
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    subtitle: row.subtitle,
    items,
  };
}

function asSettings(row: SettingsRow): Settings {
  const tempUnit = row.temp_unit === "f" ? "f" : "c";
  const refreshSeconds = row.refresh_seconds === 60 || row.refresh_seconds === 900 ? row.refresh_seconds : 300;
  const known = new Set(["predawn", "slate", "dusk", "midnight", "mountains", "skyline"]);
  const backdrop = known.has(row.backdrop) ? (row.backdrop as Settings["backdrop"]) : "predawn";
  const nightDim = row.night_dim === undefined || row.night_dim === null ? true : asBool(row.night_dim);
  const nightDimHour = hourOr(row.night_dim_hour, 21);
  const nightDimUntil = hourOr(row.night_dim_until, 6);
  const widgetOrder = asArray(row.widget_order).flatMap((entry) => (typeof entry === "string" ? [entry] : []));
  for (const id of CORE_WIDGET_IDS) {
    if (!widgetOrder.includes(id)) widgetOrder.push(id);
  }
  const hiddenWidgets = asArray(row.hidden_widgets).flatMap((entry) => (typeof entry === "string" ? [entry] : []));
  return { tempUnit, refreshSeconds, backdrop, widgetOrder, hiddenWidgets, nightDim, nightDimHour, nightDimUntil };
}

function asObject(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    try {
      return asObject(JSON.parse(value));
    } catch {
      return {};
    }
  }
  if (typeof value === "object" && value !== null && !Array.isArray(value)) return value as Record<string, unknown>;
  return {};
}

function asArray(value: unknown): unknown[] {
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function asBool(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") return value === "t" || value === "true" || value === "1";
  return false;
}

function asIso(value: unknown): string | null {
  if (value == null) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (typeof value === "string" || typeof value === "number") {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  return null;
}
