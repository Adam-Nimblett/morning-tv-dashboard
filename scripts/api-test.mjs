const base = process.env.BASE_URL ?? "http://127.0.0.1:3456";
const key = process.env.API_KEY ?? "";

const failures = [];

function assert(condition, message) {
  if (!condition) failures.push(message);
}

async function request(path, options = {}) {
  const response = await fetch(`${base}${path}`, options);
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: response.status, body, headers: response.headers, text };
}

function authHeaders(token = key) {
  return {
    "content-type": "application/json",
    authorization: `Bearer ${token}`,
  };
}

const board = await request("/api/board");
assert(board.status === 200, `GET /api/board status ${board.status}`);
assert(board.headers.get("cache-control") === "no-store", "board is not cache-control no-store");
assert(board.body?.timezone === "America/New_York", "timezone");
assert(board.body?.weather?.tempC === 22, `tempC ${board.body?.weather?.tempC}`);
assert(board.body?.weather?.highC === 26 && board.body?.weather?.lowC === 17, "high/low C");
assert(board.body?.weather?.location === "Tampa", "location");
assert(board.body?.dayType?.name === "Haven Design" && board.body?.dayType?.mode === "Onsite", "day type");
assert(board.body?.schedule?.length === 4, "schedule length");
assert(board.body?.schedule?.[2]?.flag === "hard-block", "hard block");
assert(board.body?.flaggedEmails?.length === 3, "email length");
assert(board.body?.flaggedEmails?.[1]?.source === "Gmail", "gmail source");
assert(board.body?.botUpdates?.length === 4, "bot length");
assert(board.body?.botUpdates?.[0]?.bot === "Reed" && board.body?.botUpdates?.[0]?.needsAttention === true, "reed first");
assert(board.body?.botUpdates?.some((item) => item.bot === "Grronkão"), "grronkao");
assert(Array.isArray(board.body?.customWidgets) && board.body.customWidgets.length === 0, "no custom widgets");
assert(board.body?.settings?.tempUnit === "c", "default celsius");
assert(board.body?.settings?.refreshSeconds === 300, "default refresh");
assert(board.body?.settings?.backdrop === "predawn", "default backdrop");
assert(board.body?.isSample === true, "sample flag");
assert(typeof board.body?.lastSyncedAt === "string", "lastSyncedAt");
const synced = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hour: "numeric",
  minute: "2-digit",
  hour12: false,
}).format(new Date(board.body.lastSyncedAt));
assert(synced === "07:55" || synced === "7:55", `synced clock ${synced}`);
assert(!board.text.includes("DASHBOARD_API_KEY"), "board does not leak the secret name value");

const locked = await request("/api/snapshot", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ weather: { tempC: 1 } }),
});

if (!key) {
  assert(locked.status === 503, `writes without a configured key should be 503, got ${locked.status}`);
  assert(locked.body?.error === "writes_locked", "writes_locked code");
} else {
  assert(locked.status === 401, `missing key should be 401 when configured, got ${locked.status}`);
  const wrong = await request("/api/snapshot", {
    method: "POST",
    headers: authHeaders("not-the-key"),
    body: JSON.stringify({ weather: { tempC: 1 } }),
  });
  assert(wrong.status === 401, `bad bearer ${wrong.status}`);
  const headerKey = await request("/api/settings", {
    method: "PUT",
    headers: { "content-type": "application/json", "x-api-key": key },
    body: JSON.stringify({ tempUnit: "f", refreshSeconds: 60, backdrop: "dusk" }),
  });
  assert(headerKey.status === 200, `x-api-key settings ${headerKey.status} ${JSON.stringify(headerKey.body)?.slice(0, 180)}`);
  assert(headerKey.body?.settings?.tempUnit === "f", "temp unit f");
  assert(headerKey.body?.settings?.refreshSeconds === 60, "refresh 60");
  assert(headerKey.body?.settings?.backdrop === "dusk", "backdrop dusk");
  assert(!JSON.stringify(headerKey.body).includes(key), "response does not echo the api key");

  const bad = await request("/api/snapshot", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ weather: { tempF: 70 } }),
  });
  assert(bad.status === 400, `missing tempC ${bad.status}`);

  const snap = await request("/api/snapshot", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      weather: { location: "Tampa", condition: "Clear", icon: "clear", tempC: 19, highC: 24, lowC: 16 },
      dayType: "Studio Day · Remote",
      schedule: [{ time: "8:30", title: "Standup", flag: null }],
      flaggedEmails: [{ sender: "Ada", source: "outlook", subject: "Call sheet" }],
      customWidgets: [
        {
          id: "tide",
          type: "metrics",
          title: "Tide",
          subtitle: "Bay",
          items: [{ label: "High", value: "11:40", detail: "0.6 m", needsAttention: false }],
        },
      ],
    }),
  });
  assert(snap.status === 200, `snapshot ${snap.status} ${snap.body?.message ?? ""}`);
  assert(snap.body?.isSample === false, "sample cleared");
  assert(snap.body?.weather?.tempC === 19, "snapshot temp");
  assert(snap.body?.dayType?.name === "Studio Day" && snap.body?.dayType?.mode === "Remote", "day type string");
  assert(snap.body?.flaggedEmails?.[0]?.source === "Outlook", "source normalized");
  assert(snap.body?.customWidgets?.[0]?.id === "tide", "widget from snapshot");
  assert(snap.body?.settings?.widgetOrder?.includes("tide"), "widget appended to order");

  const created = await request("/api/updates", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      id: "qa-bot",
      bot: "Reed",
      summary: "Holding for a check",
      needsAttention: true,
      statusLabel: "Needs OK",
      timestamp: "2026-12-17T08:05:00-05:00",
    }),
  });
  assert(created.status === 200, `create update ${created.status}`);
  assert(created.body?.botUpdates?.some((item) => item.id === "qa-bot"), "update present");

  const changed = await request("/api/updates", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      id: "qa-bot",
      bot: "Reed",
      summary: "Revised check",
      needsAttention: false,
      timestamp: "2026-12-17T08:06:00-05:00",
    }),
  });
  const revised = changed.body?.botUpdates?.find((item) => item.id === "qa-bot");
  assert(revised?.summary === "Revised check" && revised?.needsAttention === false, "update upserted");

  const expired = await request("/api/updates", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      id: "qa-expired",
      bot: "Davi",
      summary: "Already gone",
      needsAttention: false,
      timestamp: "2026-12-17T05:00:00-05:00",
      expiresAt: "2020-01-01T00:00:00Z",
    }),
  });
  assert(expired.status === 200, `expired post ${expired.status}`);
  assert(!expired.body?.botUpdates?.some((item) => item.id === "qa-expired"), "expired update filtered");

  const removed = await request("/api/updates/qa-bot", { method: "DELETE", headers: authHeaders() });
  assert(removed.status === 200, `delete update ${removed.status}`);
  assert(!removed.body?.botUpdates?.some((item) => item.id === "qa-bot"), "update removed");
  const missing = await request("/api/updates/qa-bot", { method: "DELETE", headers: authHeaders() });
  assert(missing.status === 404, `second delete ${missing.status}`);

  const widget = await request("/api/widgets", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      id: "packages",
      type: "list",
      title: "Packages",
      subtitle: "1 arriving",
      enabled: false,
      items: [{ label: "UPS", value: "Today", detail: "Front desk", needsAttention: true }],
    }),
  });
  assert(widget.status === 200, `widget ${widget.status} ${widget.body?.message ?? ""}`);
  assert(widget.body?.customWidgets?.some((item) => item.id === "packages"), "package widget stored");
  assert(widget.body?.settings?.hiddenWidgets?.includes("packages"), "widget hidden when enabled false");

  const badWidget = await request("/api/widgets", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ id: "nope", type: "chart", title: "Nope", items: [] }),
  });
  assert(badWidget.status === 400, `bad widget type ${badWidget.status}`);

  const injection = await request("/api/updates/1%3Bdrop", { method: "DELETE", headers: authHeaders() });
  assert(injection.status === 400, `bad id ${injection.status}`);

  const deletedWidget = await request("/api/widgets/packages", { method: "DELETE", headers: authHeaders() });
  assert(deletedWidget.status === 200, `delete widget ${deletedWidget.status}`);
  assert(!deletedWidget.body?.customWidgets?.some((item) => item.id === "packages"), "widget gone");
  assert(!deletedWidget.body?.settings?.hiddenWidgets?.includes("packages"), "hidden id cleared");

  const restored = await request("/api/settings", {
    method: "PUT",
    headers: authHeaders(),
    body: JSON.stringify({
      tempUnit: "c",
      refreshSeconds: 300,
      backdrop: "predawn",
      widgetOrder: ["today", "flagged", "bots"],
      hiddenWidgets: [],
    }),
  });
  assert(restored.status === 200 && restored.body?.settings?.tempUnit === "c", "settings restored");

  const huge = "x".repeat(70_000);
  const tooBig = await request("/api/settings", {
    method: "PUT",
    headers: authHeaders(),
    body: huge,
  });
  assert(tooBig.status === 413 || tooBig.status === 400, `large body ${tooBig.status}`);
}

if (failures.length) {
  console.error(failures.map((item) => `- ${item}`).join("\n"));
  process.exit(1);
}
console.log(key ? "api tests passed (writes)" : "api tests passed (locked writes)");
