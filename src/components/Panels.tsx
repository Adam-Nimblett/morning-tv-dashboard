import type { Board, BotUpdate, CustomWidget, FlaggedEmail, ScheduleItem, WidgetItem } from "@/lib/types";
import { countLabel, formatShortTime, needsLabel, visibleWidgetIds } from "@/lib/format";
import { decorateSchedule } from "@/lib/present";

export type BoardDetail = { kicker: string; title: string; lines: string[] };

export function WidgetDock({
  board,
  now,
  onOpen,
}: {
  board: Board;
  now: Date;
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
        if (id === "today") return <Today key={id} board={board} now={now} onOpen={onOpen} />;
        if (id === "flagged") return <Flagged key={id} board={board} timeZone={board.timezone} onOpen={onOpen} />;
        if (id === "bots") return <Bots key={id} board={board} onOpen={onOpen} />;
        const widget = widgets.get(id);
        return widget ? <CustomPanel key={id} widget={widget} /> : null;
      })}
    </main>
  );
}

function Today({ board, now, onOpen }: { board: Board; now: Date; onOpen: (detail: BoardDetail) => void }) {
  const rows = decorateSchedule(board.schedule, now, board.timezone);
  return (
    <section className="p" aria-label="Today">
      <div className="h">
        <b>Today</b>
        <i>{countLabel(board.schedule.length, "event", "events")}</i>
      </div>
      <div className="rows">
        {rows.length === 0 ? <div className="empty">Nothing scheduled</div> : null}
        {rows.map((row, index) => (
          <button
            className={rowClass(row.item.flag, row.phase)}
            key={`${row.item.time}-${row.item.title}-${index}`}
            type="button"
            onClick={() => onOpen(eventDetail(row.item, row.countdown))}
          >
            <div className="l1">
              <div className="t">{row.item.time}</div>
              <div className="n">
                {row.item.flag === "hard-block" ? <span className="dot" /> : null}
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
  const emails = board.flaggedEmails.slice(0, FLAGGED_LIMIT);
  const extra = board.flaggedEmails.length - emails.length;
  return (
    <section className="p" aria-label="Flagged">
      <div className="h">
        <b>Flagged</b>
        <i>{countLabel(board.flaggedEmails.length, "email", "emails")}</i>
      </div>
      <div className="rows">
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

function Bots({ board, onOpen }: { board: Board; onOpen: (detail: BoardDetail) => void }) {
  const needs = board.botUpdates.filter((update) => update.needsAttention).length;
  return (
    <section className="p" aria-label="Grok Bots">
      <div className="h">
        <b>Grok Bots</b>
        <i>{needsLabel(needs)}</i>
      </div>
      <div className="rows">
        {board.botUpdates.length === 0 ? <div className="empty">No updates</div> : null}
        {board.botUpdates.map((update) => (
          <button className="r" key={update.id} type="button" onClick={() => onOpen(botDetail(update, board.timezone))}>
            <div className="l1">
              <div className="n">
                {update.needsAttention ? <span className="dot" /> : null}
                {update.bot}
              </div>
              <div className="meta">
                {update.needsAttention && update.statusLabel ? (
                  <>
                    <span className="amber">{update.statusLabel}</span>
                    {" · "}
                  </>
                ) : null}
                {formatShortTime(update.timestamp, board.timezone)}
              </div>
            </div>
            <div className="sub">{update.summary}</div>
          </button>
        ))}
      </div>
    </section>
  );
}

function CustomPanel({ widget }: { widget: CustomWidget }) {
  const attention = widget.items.filter((item) => item.needsAttention).length;
  const meta = widget.subtitle || (attention > 0 ? needsLabel(attention) : null);
  return (
    <section className="p" aria-label={widget.title}>
      <div className="h">
        <b>{widget.title}</b>
        {meta ? <i>{meta}</i> : null}
      </div>
      {widget.type === "metrics" ? <Metrics items={widget.items} /> : null}
      {widget.type === "text" ? <TextItems items={widget.items} /> : null}
      {widget.type === "list" ? <ListItems items={widget.items} /> : null}
    </section>
  );
}

function rowClass(flag: ScheduleItem["flag"], phase: string): string {
  const names = ["r", "row-btn"];
  if (flag === "optional" || phase === "past") names.push("muted");
  if (phase === "next" || phase === "now") names.push("is-next");
  if (phase === "past") names.push("is-past");
  return names.join(" ");
}

function eventDetail(item: ScheduleItem, countdown: string): BoardDetail {
  const when = item.endTime ? `${item.time} – ${item.endTime}` : item.time;
  return {
    kicker: "Today",
    title: item.title,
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

function botDetail(update: BotUpdate, timeZone: string): BoardDetail {
  return {
    kicker: "Grok Bots",
    title: update.bot,
    lines: [
      update.statusLabel ?? "",
      formatShortTime(update.timestamp, timeZone),
      update.summary,
      update.detail ?? "",
    ].filter((line) => line.trim().length > 0),
  };
}

function ListItems({ items }: { items: WidgetItem[] }) {
  if (items.length === 0) return <div className="empty">Nothing here</div>;
  return (
    <div className="rows">
      {items.map((item, index) => (
        <div className="r" key={`${item.label}-${index}`}>
          <div className="l1">
            <div className="n">
              {item.needsAttention ? <span className="dot" /> : null}
              {item.label}
            </div>
            {item.value ? <div className="meta">{item.value}</div> : null}
          </div>
          {item.detail ? <div className="sub">{item.detail}</div> : null}
        </div>
      ))}
    </div>
  );
}

function Metrics({ items }: { items: WidgetItem[] }) {
  if (items.length === 0) return <div className="empty">Nothing here</div>;
  return (
    <div className="metrics">
      {items.map((item, index) => (
        <div className="metric" key={`${item.label}-${index}`}>
          <div className="ml">
            {item.needsAttention ? <span className="dot" /> : null}
            {item.label}
          </div>
          <div className="mv">{item.value}</div>
          {item.detail ? <div className="md">{item.detail}</div> : null}
        </div>
      ))}
    </div>
  );
}

function TextItems({ items }: { items: WidgetItem[] }) {
  if (items.length === 0) return <div className="empty">Nothing here</div>;
  return (
    <div className="rows">
      {items.map((item, index) => (
        <div className="text-block" key={`${item.label}-${index}`}>
          {item.label ? (
            <div className="n">
              {item.needsAttention ? <span className="dot" /> : null}
              {item.label}
            </div>
          ) : null}
          {item.value ? <div className="sub">{item.value}</div> : null}
          {item.detail ? <div className="sub">{item.detail}</div> : null}
        </div>
      ))}
    </div>
  );
}
