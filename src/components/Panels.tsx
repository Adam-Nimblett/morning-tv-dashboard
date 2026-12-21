import { useLayoutEffect, useRef } from "react";
import type { Board, BotUpdate, CustomWidget, FlaggedEmail, ScheduleItem, WidgetItem } from "@/lib/types";
import { countLabel, formatEventLines, formatEventSpan, formatSent, formatShortTime, needsLabel, visibleWidgetIds } from "@/lib/format";
import { decorateSchedule } from "@/lib/present";
import { botSeenKey, eventSeenKey, widgetSeenKey } from "@/lib/seen";

export type BoardDetail = { kicker: string; title: string; lines: string[]; body?: string; seenKey?: string };

export function WidgetDock({
  board,
  now,
  seenKeys,
  onOpen,
}: {
  board: Board;
  now: Date;
  seenKeys: Set<string>;
  onOpen: (detail: BoardDetail) => void;
}) {
  const ids = visibleWidgetIds(board);
  const widgets = new Map(board.customWidgets.map((widget) => [widget.id, widget]));
  const count = Math.min(Math.max(ids.length, 1), 9);
  const crowded = ids.length >= 4;
  return (
    <main className={`dock c${ids.length === 0 ? 1 : count}${crowded ? " crowded" : ""}`}>
      {ids.length === 0 ? (
        <section className="p">
          <div className="h"><b>Board</b></div>
          <div className="empty">All widgets are hidden</div>
        </section>
      ) : null}
      {ids.map((id) => {
        if (id === "today") return <Today key={id} board={board} now={now} seenKeys={seenKeys} onOpen={onOpen} />;
        if (id === "flagged") return <Flagged key={id} board={board} timeZone={board.timezone} onOpen={onOpen} />;
        if (id === "bots") return <Bots key={id} board={board} now={now} seenKeys={seenKeys} onOpen={onOpen} />;
        const widget = widgets.get(id);
        return widget ? <CustomPanel key={id} widget={widget} seenKeys={seenKeys} onOpen={onOpen} /> : null;
      })}
    </main>
  );
}

function Today({
  board,
  now,
  seenKeys,
  onOpen,
}: {
  board: Board;
  now: Date;
  seenKeys: Set<string>;
  onOpen: (detail: BoardDetail) => void;
}) {
  const decorated = decorateSchedule(board.schedule, now, board.timezone);
  const rows = [...decorated.filter((row) => !row.past), ...decorated.filter((row) => row.past)];
  const listRef = useRef<HTMLDivElement>(null);
  const nextTitle = rows.find((row) => !row.past)?.item.title ?? "";
  const anchorKey = `${board.lastSyncedAt ?? ""}|${nextTitle}|${rows.length}`;
  useLayoutEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [anchorKey]);
  return (
    <section className="p" aria-label="Today">
      <div className="h">
        <b>Today</b>
        <i>{countLabel(board.schedule.length, "event", "events")}</i>
      </div>
      <div className="rows" ref={listRef}>
        {rows.length === 0 ? <div className="empty">Nothing scheduled</div> : null}
        {rows.map((row, index) => (
          <button
            className={rowClass(row.item.flag, row.phase)}
            key={`${row.item.time}-${row.item.title}-${index}`}
            type="button"
            onClick={() => onOpen(eventDetail(row.item, row.countdown))}
          >
            <div className="l1">
              <div className="t">{formatEventLines(row.item.time, row.item.endTime)}</div>
              <div className="n">
                {row.item.flag === "hard-block" && !seenKeys.has(eventSeenKey(row.item)) ? <span className="dot" /> : null}
                {row.item.title}
              </div>
            </div>
            {row.countdown ? <div className="sub indent countdown">{row.countdown}</div> : null}
            {row.item.flag === "optional" ? <div className="sub indent">Optional</div> : null}
            {row.item.flag === "hard-block" ? <div className="sub indent amber">Hard block</div> : null}
          </button>
        ))}
      </div>
    </section>
  );
}

const FLAGGED_LIMIT = 5;

function Flagged({
  board,
  timeZone,
  onOpen,
}: {
  board: Board;
  timeZone: string;
  onOpen: (detail: BoardDetail) => void;
}) {
  const emails = newestEmails(board.flaggedEmails).slice(0, FLAGGED_LIMIT);
  const extra = board.flaggedEmails.length - emails.length;
  const listRef = useRef<HTMLDivElement>(null);
  const stamp = emails.map((email) => `${email.receivedAt ?? ""}|${email.sender}|${email.subject}`).join("\n");
  useLayoutEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [stamp, board.lastSyncedAt]);
  return (
    <section className="p" aria-label="Flagged">
      <div className="h">
        <b>Flagged</b>
        <i>{countLabel(board.flaggedEmails.length, "email", "emails")}</i>
      </div>
      <div className="rows" ref={listRef}>
        {emails.length === 0 ? <div className="empty">No flagged mail</div> : null}
        {emails.map((email, index) => (
          <button className="r" key={`${email.sender}-${index}`} type="button" onClick={() => onOpen(emailDetail(email, timeZone))}>
            <div className="l1">
              <div className="n who">{email.sender}</div>
              <div className="meta">{email.source}</div>
            </div>
            <div className="sub subject">{email.subject}</div>
          </button>
        ))}
        {extra > 0 ? <div className="more">+{extra} more</div> : null}
      </div>
    </section>
  );
}

function Bots({
  board,
  now,
  seenKeys,
  onOpen,
}: {
  board: Board;
  now: Date;
  seenKeys: Set<string>;
  onOpen: (detail: BoardDetail) => void;
}) {
  const updates = newestBots(board.botUpdates);
  const needs = updates.filter((update) => update.needsAttention && !seenKeys.has(botSeenKey(update))).length;
  const listRef = useRef<HTMLDivElement>(null);
  const stamp = updates.map((update) => `${update.id}|${update.timestamp}|${update.summary}|${update.detail ?? ""}`).join("\n");
  useLayoutEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [stamp, board.lastSyncedAt]);
  return (
    <section className="p" aria-label="Grok Bots">
      <div className="h">
        <b>Grok Bots</b>
        <i>{needsLabel(needs)}</i>
      </div>
      <div className="rows" ref={listRef}>
        {updates.length === 0 ? <div className="empty">No updates</div> : null}
        {updates.map((update) => {
          const key = botSeenKey(update);
          const unread = update.needsAttention && !seenKeys.has(key);
          return (
            <button className="r" key={update.id} type="button" onClick={() => onOpen(botDetail(update, board.timezone, now))}>
              <div className="l1">
                <div className="n">
                  {unread ? <span className="dot" /> : null}
                  {update.bot}
                </div>
                <div className="meta">
                  {update.needsAttention && update.statusLabel ? (
                    <span className="status-quiet">{update.statusLabel} · </span>
                  ) : null}
                  {formatSent(update.timestamp, board.timezone, now)}
                </div>
              </div>
              <div className="sub">{update.summary}</div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function CustomPanel({
  widget,
  seenKeys,
  onOpen,
}: {
  widget: CustomWidget;
  seenKeys: Set<string>;
  onOpen: (detail: BoardDetail) => void;
}) {
  const attention = widget.items.filter((item) => item.needsAttention && !seenKeys.has(widgetSeenKey(widget.id, item))).length;
  const meta = widget.subtitle || (attention > 0 ? needsLabel(attention) : null);
  return (
    <section className="p" aria-label={widget.title}>
      <div className="h">
        <b>{widget.title}</b>
        {meta ? <i>{meta}</i> : null}
      </div>
      {widget.type === "metrics" ? <Metrics widget={widget} seenKeys={seenKeys} onOpen={onOpen} /> : null}
      {widget.type === "text" ? <TextItems widget={widget} seenKeys={seenKeys} onOpen={onOpen} /> : null}
      {widget.type === "list" ? <ListItems widget={widget} seenKeys={seenKeys} onOpen={onOpen} /> : null}
    </section>
  );
}

function newestEmails(emails: FlaggedEmail[]): FlaggedEmail[] {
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

function newestBots(updates: BotUpdate[]): BotUpdate[] {
  return [...updates].sort((a, b) => {
    const delta = Date.parse(b.timestamp) - Date.parse(a.timestamp);
    if (Number.isFinite(delta) && delta !== 0) return delta;
    return a.bot.localeCompare(b.bot);
  });
}

function rowClass(flag: ScheduleItem["flag"], phase: string): string {
  const names = ["r", "row-btn"];
  if (flag === "optional" || phase === "past") names.push("muted");
  if (phase === "next" || phase === "now") names.push("is-next");
  if (phase === "past") names.push("is-past");
  return names.join(" ");
}

function eventDetail(item: ScheduleItem, countdown: string): BoardDetail {
  const when = formatEventSpan(item.time, item.endTime);
  return {
    kicker: "Today",
    title: item.title,
    seenKey: eventSeenKey(item),
    lines: [
      when,
      countdown,
      item.location ?? "",
      item.calendar ?? "",
      item.organizer ? `Organizer ${item.organizer}` : "",
      item.attendees?.join(", ") ?? "",
      item.notes ?? "",
      item.flag === "hard-block" ? "Hard block" : item.flag === "optional" ? "Optional" : "",
    ].filter((line) => line.trim().length > 0),
  };
}

function emailDetail(email: FlaggedEmail, timeZone: string): BoardDetail {
  return {
    kicker: "Flagged",
    title: email.subject,
    lines: [
      email.sender,
      email.source,
      email.receivedAt ? formatShortTime(email.receivedAt, timeZone) : "",
      email.preview ?? "",
    ].filter((line) => line.trim().length > 0),
  };
}

function botDetail(update: BotUpdate, timeZone: string, now: Date): BoardDetail {
  const sent = formatSent(update.timestamp, timeZone, now);
  return {
    kicker: "Grok Bots",
    title: update.bot,
    seenKey: botSeenKey(update),
    lines: [sent, update.statusLabel ?? ""].filter((line) => line.trim().length > 0),
    body: update.detail?.trim() ? update.detail : update.summary,
  };
}

function widgetDetail(widget: CustomWidget, item: WidgetItem): BoardDetail {
  return {
    kicker: widget.title,
    title: item.label || widget.title,
    seenKey: widgetSeenKey(widget.id, item),
    lines: [item.value, item.detail].filter((line) => line.trim().length > 0),
  };
}

function ListItems({
  widget,
  seenKeys,
  onOpen,
}: {
  widget: CustomWidget;
  seenKeys: Set<string>;
  onOpen: (detail: BoardDetail) => void;
}) {
  const items = widget.items;
  if (items.length === 0) return <div className="empty">Nothing here</div>;
  return (
    <div className="rows">
      {items.map((item, index) => (
        <button className="r" key={`${item.label}-${index}`} type="button" onClick={() => onOpen(widgetDetail(widget, item))}>
          <div className="l1">
            <div className="n">
              {item.needsAttention && !seenKeys.has(widgetSeenKey(widget.id, item)) ? <span className="dot" /> : null}
              {item.label}
            </div>
            {item.value ? <div className="meta">{item.value}</div> : null}
          </div>
          {item.detail ? <div className="sub">{item.detail}</div> : null}
        </button>
      ))}
    </div>
  );
}

function Metrics({
  widget,
  seenKeys,
  onOpen,
}: {
  widget: CustomWidget;
  seenKeys: Set<string>;
  onOpen: (detail: BoardDetail) => void;
}) {
  const items = widget.items;
  if (items.length === 0) return <div className="empty">Nothing here</div>;
  return (
    <div className="metrics">
      {items.map((item, index) => (
        <button className="metric metric-btn" key={`${item.label}-${index}`} type="button" onClick={() => onOpen(widgetDetail(widget, item))}>
          <div className="ml">
            {item.needsAttention && !seenKeys.has(widgetSeenKey(widget.id, item)) ? <span className="dot" /> : null}
            {item.label}
          </div>
          <div className="mv">{item.value}</div>
          {item.detail ? <div className="md">{item.detail}</div> : null}
        </button>
      ))}
    </div>
  );
}

function TextItems({
  widget,
  seenKeys,
  onOpen,
}: {
  widget: CustomWidget;
  seenKeys: Set<string>;
  onOpen: (detail: BoardDetail) => void;
}) {
  const items = widget.items;
  if (items.length === 0) return <div className="empty">Nothing here</div>;
  return (
    <div className="rows">
      {items.map((item, index) => (
        <button className="text-block text-btn-row" key={`${item.label}-${index}`} type="button" onClick={() => onOpen(widgetDetail(widget, item))}>
          {item.label ? (
            <div className="n">
              {item.needsAttention && !seenKeys.has(widgetSeenKey(widget.id, item)) ? <span className="dot" /> : null}
              {item.label}
            </div>
          ) : null}
          {item.value ? <div className="sub">{item.value}</div> : null}
          {item.detail ? <div className="sub">{item.detail}</div> : null}
        </button>
      ))}
    </div>
  );
}
