# Morning Board

A bedroom morning dashboard for a 16:9 TV, with the same JSON board for a phone, a laptop, and a future Roku channel.

Weather is stored in Celsius. The screen can show °C or °F. Until a live snapshot arrives, the board is sample data for a Tampa morning.

## Local

```bash
npm install
npm run dev
```

Open `/` for the board and `/settings` for temperature, widgets, refresh, and backdrop. Settings are stored on the server. The API key stays in the browser that saves them (`localStorage`); the TV view never asks for it.

Reads stay closed until `DASHBOARD_VIEW_TOKEN` is set. `GET /api/board` accepts that view token, and also accepts `DASHBOARD_API_KEY`, so a bot can keep using one key. When the view token is unset, `GET /api/board` returns `503`. Write routes read `DASHBOARD_API_KEY`. When that variable is unset, writes return `503`. The view token cannot authorize a write.

```bash
DASHBOARD_VIEW_TOKEN=local-view-token DASHBOARD_API_KEY=local-dev-key npm run dev
VIEW_TOKEN=local-view-token API_KEY=local-dev-key npm run test:api
```

`npm run test:api` changes the local board. Delete `.pglite` and restart to restore the sample morning.

Locally the board is stored in `.pglite`. The published app uses its hosted Postgres database, so the phone and the TV share one board across restarts.

## API

`GET /api/board` needs `DASHBOARD_VIEW_TOKEN` via `?token=`, `X-View-Token`, or `Authorization: Bearer`, or `DASHBOARD_API_KEY` via `Authorization: Bearer` or `X-Api-Key`. Every other route needs `Authorization: Bearer <DASHBOARD_API_KEY>` or `X-Api-Key: <DASHBOARD_API_KEY>`. A missing view token is `401`. An unconfigured view token is `503` with `reads_locked`. The TV saves a working `?token=` value in `localStorage` and reuses it on `/` and `/settings`.

| Method | Path | Role |
| --- | --- | --- |
| GET | `/api/board` | Full board. Expired bot updates are omitted. |
| POST | `/api/snapshot` | Replace weather, day type, schedule, and flagged mail. Sets `isSample` to false and `lastSyncedAt` to now. Optional `customWidgets` are upserted. |
| POST | `/api/updates` | Upsert one bot update by `id`. |
| DELETE | `/api/updates/:id` | Dismiss a bot update. |
| POST | `/api/widgets` | Upsert a custom widget (`list`, `metrics`, or `text`). |
| DELETE | `/api/widgets/:id` | Remove a custom widget. |
| PUT | `/api/settings` | `tempUnit` (`c` or `f`), `refreshSeconds` (`60`, `300`, `900`), `backdrop`, `widgetOrder`, `hiddenWidgets`. |

Successful writes return the same board object as `GET /api/board`.

Temperatures are Celsius numbers: `tempC`, `highC`, `lowC`.

```json
{
  "weather": { "location": "Tampa", "condition": "Partly Cloudy", "icon": "partly-cloudy", "tempC": 22, "highC": 26, "lowC": 17 },
  "dayType": { "name": "Haven Design", "mode": "Onsite" },
  "schedule": [{ "time": "2:00", "title": "Studio Shoot Prep", "flag": "hard-block" }],
  "flaggedEmails": [{ "sender": "Ada", "source": "Gmail", "subject": "Assets" }]
}
```

```json
{
  "id": "reed-seo",
  "bot": "Reed",
  "summary": "Two posts are ready.",
  "needsAttention": true,
  "statusLabel": "Needs OK",
  "timestamp": "2026-12-17T07:45:00-05:00",
  "expiresAt": "2026-12-18T00:00:00-05:00"
}
```

```json
{
  "id": "packages",
  "type": "list",
  "title": "Packages",
  "subtitle": "1 arriving",
  "items": [{ "label": "UPS", "value": "Today", "detail": "Front desk", "needsAttention": true }]
}
```

On the board, Enter, Space, or R refreshes immediately. Otherwise the screen polls at `settings.refreshSeconds` (five minutes by default). The clock is the live America/New_York time.

Clients, including a future BrightScript channel, should render `customWidgets` that are not listed in `settings.hiddenWidgets`, in `settings.widgetOrder`.
