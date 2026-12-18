# Morning Board

A bedroom morning dashboard for a 16:9 TV, with the same JSON board for a phone, a laptop, and a future Roku channel.

Weather is stored in Celsius. The screen can show °C or °F. Until a live snapshot arrives, the board is sample data for a Tampa morning.

## Local

```bash
npm install
npm run dev
```

Open `/` for the board and `/settings` for temperature, widgets, refresh, and backdrop. Settings are stored on the server. The API key stays in the browser that saves them (`localStorage`); the TV view never asks for it.

Reads stay closed until `DASHBOARD_VIEW_TOKEN` is set. `GET /api/board` accepts only that view token in the `X-View-Token` header. When the view token is unset, `GET /api/board` returns `503`. Write routes, and `GET /api/board/verify`, read `DASHBOARD_API_KEY` from `Authorization: Bearer`. When that variable is unset, those routes return `503`. The view token cannot authorize a write, and the write key cannot read the board.

```bash
DASHBOARD_VIEW_TOKEN=local-view-token DASHBOARD_API_KEY=local-dev-key npm run dev
VIEW_TOKEN=local-view-token API_KEY=local-dev-key npm run test:api
```

`npm run test:api` changes the local board. Delete `.pglite` and restart to restore the sample morning.

Locally the board is stored in `.pglite`. The published app uses its hosted Postgres database, so the phone and the TV share one board across restarts.

## API

`GET /api/board` needs `X-View-Token: <DASHBOARD_VIEW_TOKEN>`. A missing or wrong view token is `401`. An unconfigured view token is `503` with `reads_locked`. Do not put the token in the URL. If a browser still opens `/?token=...`, the page stores it in `localStorage` and removes it from the address bar. Every write, and `GET /api/board/verify`, needs `Authorization: Bearer <DASHBOARD_API_KEY>`. `GET /api/board/verify` returns `{ "ok": true }` and does not include the board.

| Method | Path | Role |
| --- | --- | --- |
| GET | `/api/board` | Full board. Expired bot updates are omitted. Requires `X-View-Token`. |
| GET | `/api/board/verify` | `{ "ok": true }` when `Authorization: Bearer <DASHBOARD_API_KEY>` is valid. Does not return the board. |
| POST | `/api/snapshot` | Replace weather, day type, schedule, and flagged mail. Sets `isSample` to false and `lastSyncedAt` to now. Optional `customWidgets` are upserted. |
| POST | `/api/updates` | Upsert the latest message for one bot. `bot` is the card key: a new post replaces every existing card for that bot, including cards stored under a different `id`. |
| DELETE | `/api/updates/:id` | Dismiss a bot update. |
| POST | `/api/widgets` | Upsert a custom widget (`list`, `metrics`, or `text`). |
| DELETE | `/api/widgets/:id` | Remove a custom widget. |
| PUT | `/api/settings` | `tempUnit` (`c` or `f`), `refreshSeconds` (`60`, `300`, `900`), `backdrop` (`predawn`, `midnight`, `mountains`, `skyline`, `dusk`, `slate`), `nightDim`, `nightDimHour` (`0`–`23`, default `21`), `nightDimUntil` (`0`–`23`, default `6`), `widgetOrder`, `hiddenWidgets`. |

Successful writes return the same board object as `GET /api/board`.

Temperatures are Celsius numbers: `tempC`, `highC`, `lowC`.

```json
{
  "weather": {
    "location": "Tampa",
    "condition": "Partly Cloudy",
    "icon": "partly-cloudy",
    "tempC": 22,
    "highC": 26,
    "lowC": 17,
    "rainNote": "Rain 40% at 2p",
    "hourly": [{ "time": "9a", "tempC": 21, "precipChance": 10 }]
  },
  "dayType": { "name": "Haven Design", "mode": "Onsite" },
  "commute": { "destination": "Haven", "minutes": 28, "updatedAt": "2026-12-18T07:40:00-05:00" },
  "alerts": [{ "title": "Greenway inventory logger failed", "detail": "Friday run did not finish", "source": "Dino", "severity": "urgent" }],
  "schedule": [{
    "time": "2:00",
    "endTime": "3:30",
    "title": "Studio Shoot Prep",
    "flag": "hard-block",
    "location": "Studio B",
    "calendar": "Work",
    "organizer": "Ada",
    "attendees": ["Ada", "Noah"],
    "notes": "Call sheet is in the thread."
  }],
  "flaggedEmails": [{
    "sender": "Ada",
    "source": "Gmail",
    "subject": "Assets",
    "receivedAt": "2026-12-18T07:12:00-05:00",
    "preview": "Revised homepage files are attached."
  }]
}
```

Optional snapshot fields the refresh routine may send. Omit a field when you have nothing to say; empty `alerts` hides the strip, and `commute` is shown only on Haven onsite days or BMP in-office days.

| Field | Type | Meaning |
| --- | --- | --- |
| `weather.hourly` | `{ time, tempC, precipChance }[]` | Compact hourly line. `tempC` is Celsius. `precipChance` is 0–100. |
| `weather.rainNote` | string | Rain callout. If omitted, the board uses the highest `precipChance` at or above 30. |
| `schedule[].endTime` | string | Clock time such as `3:30`. |
| `schedule[].location` | string | Where the event is. |
| `schedule[].calendar` | string | Calendar name. |
| `schedule[].organizer` | string | Organizer name. |
| `schedule[].attendees` | string[] | People on the event. |
| `schedule[].notes` | string | Body preview. |
| `flaggedEmails[].receivedAt` | ISO timestamp | When the message arrived. |
| `flaggedEmails[].preview` | string | Snippet. |
| `commute` | `{ destination, minutes, updatedAt }` or null | Drive time. Hidden unless the day is Haven onsite or BMP in-office. |
| `alerts` | `{ title, detail, source, severity }[]` | Urgent strip. `severity` is `info`, `watch`, or `urgent`. Hidden when empty or omitted. |

Bot updates are not part of the snapshot. Each bot name is one card, showing that bot's latest message. `timestamp` is when the bot sent the message (`sent 2:31 PM`, or `Yesterday 6:24 PM` when it was the previous day), not when the board received the post. The card shows about two lines of `summary`. Opening the card shows `detail`, the full message, up to 4000 characters. Omit `expiresAt` to keep the card; a card is removed only when `expiresAt` is set and has passed, or when a newer post for the same bot replaces it.

The yellow dot on a bot card, a hard-block event, or a custom-widget row clears when that item is opened (click or tap on the web, OK on Roku). Seen state stays on the device (`localStorage` in the browser, the channel registry on Roku) and survives refresh and the hourly snapshot. The dot comes back when that item's content changes: for a bot, when `timestamp` changes.

```json
{
  "id": "reed-seo",
  "bot": "Reed",
  "summary": "Two posts are ready.",
  "detail": "Full message from Reed, up to 4000 characters.",
  "needsAttention": true,
  "statusLabel": "Needs OK",
  "timestamp": "2026-12-17T14:31:00-05:00"
}
```

`id` is stored. A later post for the same `bot` with a new `id` deletes the old card. Set `expiresAt` only when the card should disappear at that time.

```json
{
  "id": "packages",
  "type": "list",
  "title": "Packages",
  "subtitle": "1 arriving",
  "items": [{ "label": "UPS", "value": "Today", "detail": "Front desk", "needsAttention": true }]
}
```

On the board, Enter, Space, or R refreshes immediately. Otherwise the screen polls at `settings.refreshSeconds` (five minutes by default). The clock is the live America/New_York time. A snapshot older than 90 minutes is marked stale. Night dim starts at `settings.nightDimHour` (21 by default) and lifts at `settings.nightDimUntil` (6 by default) when `settings.nightDim` is true.

Clients, including a future BrightScript channel, should render `customWidgets` that are not listed in `settings.hiddenWidgets`, in `settings.widgetOrder`.
