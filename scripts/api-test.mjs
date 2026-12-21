const base = process.env.BASE_URL ?? "http://127.0.0.1:3456";
const key = process.env.API_KEY ?? "";
const view = process.env.VIEW_TOKEN ?? "";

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

const PRIVATE = ["Tampa", "Steve McClure", "Haven Design", "Partly Cloudy", "TriNet", "Grronkão", "Studio Shoot"];

function assertPrivate(text, label) {
  for (const secret of PRIVATE) {
    assert(!text.includes(secret), `${label} leaks ${secret}`);
  }
}

function assertFrame(response, label) {
  const frame = response.headers.get("x-frame-options");
  const csp = response.headers.get("content-security-policy") ?? "";
  assert(frame === "DENY" || frame === "DENY, DENY", `${label} X-Frame-Options ${frame}`);
  assert(csp.includes("frame-ancestors 'none'"), `${label} frame-ancestors ${csp}`);
}

const health = await request("/api/health");
assert(health.status === 200, `health ${health.status}`);
assert(health.body?.ok === true, "health ok");
assert(health.body?.db === "ok" || health.body?.db === "down", `health db ${health.body?.db}`);

const home = await request("/");
assert(home.status === 200, `home ${home.status}`);
assert(home.text.includes("noindex, nofollow"), "home robots meta");
assert(home.text.includes("Locked — enter view token"), "home lock screen");
assertPrivate(home.text, "home");
assertFrame(home, "home");

const settingsPage = await request("/settings");
assert(settingsPage.status === 200, `settings page ${settingsPage.status}`);
assert(settingsPage.text.includes("Locked — enter view token"), "settings lock screen");
assertPrivate(settingsPage.text, "settings page");
assertFrame(settingsPage, "settings");

const marked = "bookmark-token-must-stay-out-of-html";
const bookmarked = await request(`/?token=${encodeURIComponent(marked)}`);
assert(bookmarked.status === 200, `bookmark page ${bookmarked.status}`);
assert(!bookmarked.text.includes(marked), "bookmark token echoed in html");
assertPrivate(bookmarked.text, "bookmark page");

const robots = await request("/robots.txt");
assert(robots.status === 200, `robots ${robots.status}`);
assert(/Disallow:\s*\//.test(robots.text), "robots disallows all");

let board;
if (!view) {
  board = await request("/api/board");
  assert(board.status === 503, `GET /api/board without a view token should be 503, got ${board.status}`);
  assert(board.body?.error === "reads_locked", "reads_locked code");
  assertPrivate(board.text, "locked board");
  if (key) {
    const withKey = await request("/api/board", { headers: { authorization: `Bearer ${key}` } });
    assert(withKey.status === 503, `API key cannot open reads while the view token is unset, got ${withKey.status}`);
    assertPrivate(withKey.text, "board with api key while locked");
  }
} else {
  const open = await request("/api/board");
  assert(open.status === 401, `unauthenticated GET /api/board should be 401, got ${open.status}`);
  assert(open.body?.error === "unauthorized", "unauthorized code");
  assertPrivate(open.text, "unauthenticated board");
  assertFrame(open, "board");

  const attacker = "203.0.113.10";
  const owner = "203.0.113.20";
  for (let attempt = 0; attempt < 39; attempt += 1) {
    const miss = await request("/api/board", {
      headers: { "x-forwarded-for": `198.51.100.${attempt}, ${attacker}` },
    });
    assert(miss.status === 401, `attacker attempt ${attempt} ${miss.status}`);
  }
  const lockedIp = await request("/api/board", { headers: { "x-forwarded-for": `198.51.100.250, ${attacker}` } });
  assert(lockedIp.status === 429, `attacker lockout ${lockedIp.status}`);
  const ownerMiss = await request("/api/board", { headers: { "x-forwarded-for": `198.51.100.1, ${owner}` } });
  assert(ownerMiss.status === 401, `other client still unauthorized ${ownerMiss.status}`);
  const ownerHit = await request("/api/board", {
    headers: { "x-forwarded-for": `198.51.100.1, ${owner}`, "x-view-token": view },
  });
  assert(ownerHit.status === 200, `other client still reads ${ownerHit.status}`);

  const wrong = await request(`/api/board?token=${encodeURIComponent(view)}`, {
    headers: { "x-forwarded-for": `198.51.100.1, ${owner}` },
  });
  assert(wrong.status === 401, `query token must not authorize a read, got ${wrong.status}`);
  assertPrivate(wrong.text, "query token");

  const headerToken = await request("/api/board", { headers: { "x-view-token": view } });
  assert(headerToken.status === 200, `x-view-token ${headerToken.status}`);
  const bearerToken = await request("/api/board", { headers: { authorization: `Bearer ${view}` } });
  assert(bearerToken.status === 401, `view bearer must not read, got ${bearerToken.status}`);

  board = await request("/api/board", { headers: { "x-view-token": view } });
  assert(board.status === 200, `GET /api/board with view token status ${board.status}`);
  if (key) {
    const byKey = await request("/api/board", { headers: { authorization: `Bearer ${key}` } });
    assert(byKey.status === 401, `api key must not read the board, got ${byKey.status}`);
    const byHeader = await request("/api/board", { headers: { "x-api-key": key } });
    assert(byHeader.status === 401, `x-api-key must not read the board, got ${byHeader.status}`);
    const verify = await request("/api/board/verify", { headers: { authorization: `Bearer ${key}` } });
    assert(verify.status === 200 && verify.body?.ok === true, `verify ${verify.status}`);
    assert(!JSON.stringify(verify.body).includes("Tampa"), "verify does not return the board");
    const verifyDenied = await request("/api/board/verify", { headers: { "x-view-token": view } });
    assert(verifyDenied.status === 401, `view token must not verify, got ${verifyDenied.status}`);
    const viewWrite = await request("/api/snapshot", {
      method: "POST",
      headers: authHeaders(view),
      body: JSON.stringify({ weather: { location: "Tampa", condition: "Clear", icon: "clear", tempC: 1, highC: 2, lowC: 0 } }),
    });
    assert(viewWrite.status === 401, `view token must not authorize writes, got ${viewWrite.status}`);
  }
}

if (view) {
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
assert(board.body?.botUpdates?.[0]?.bot === "Grronkão", "newest bot first");
assert(board.body?.botUpdates?.some((item) => item.bot === "Reed" && item.needsAttention === true), "reed still needs attention");
assert(board.body?.botUpdates?.some((item) => item.bot === "Grronkão"), "grronkao");
assert(Array.isArray(board.body?.customWidgets) && board.body.customWidgets.length === 0, "no custom widgets");
assert(board.body?.settings?.tempUnit === "c", "default celsius");
assert(board.body?.settings?.refreshSeconds === 300, "default refresh");
assert(board.body?.settings?.backdrop === "predawn", "default backdrop");
assert(
  JSON.stringify(board.body?.settings?.widgetOrder) === JSON.stringify(["today", "bots", "flagged"]),
  `widget order ${JSON.stringify(board.body?.settings?.widgetOrder)}`,
);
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
}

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
      flaggedEmails: [
        { sender: "Ada", source: "outlook", subject: "Older call sheet", receivedAt: "2026-12-18T08:00:00-05:00" },
        { sender: "Bea", source: "gmail", subject: "Newest note", receivedAt: "2026-12-18T11:30:00-05:00" },
      ],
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
  assert(snap.body?.flaggedEmails?.[0]?.sender === "Bea" && snap.body?.flaggedEmails?.[0]?.source === "Gmail", "newest email first");
  assert(snap.body?.flaggedEmails?.[1]?.source === "Outlook", "source normalized");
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
  const reeds = created.body?.botUpdates?.filter((item) => String(item.bot).toLowerCase() === "reed");
  assert(reeds?.length === 1 && reeds[0].id === "qa-bot", "one card per bot name");
  assert(!created.body?.botUpdates?.some((item) => item.id === "reed-seo"), "old reed id replaced");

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

  const longDetail = "Line of the full message. ".repeat(160).slice(0, 4000);
  const detailed = await request("/api/updates", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      id: "qa-reed-2",
      bot: "Reed",
      summary: "Newest Reed note",
      detail: longDetail,
      needsAttention: true,
      timestamp: "2026-12-17T14:31:00-05:00",
    }),
  });
  const reedCard = detailed.body?.botUpdates?.filter((item) => String(item.bot).toLowerCase() === "reed");
  assert(detailed.status === 200, `detail update ${detailed.status}`);
  assert(reedCard?.length === 1 && reedCard[0].id === "qa-reed-2", "new id replaces the previous Reed card");
  assert(reedCard?.[0]?.detail?.length === 4000, "detail stored up to 4000 chars");
  assert(!detailed.body?.botUpdates?.some((item) => item.id === "qa-bot"), "previous reed id removed");
  const tooLong = await request("/api/updates", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      id: "qa-reed-2",
      bot: "Reed",
      summary: "Too long",
      detail: longDetail + "x",
      timestamp: "2026-12-17T14:32:00-05:00",
    }),
  });
  assert(tooLong.status === 400, `detail over 4000 is ${tooLong.status}`);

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

  const removed = await request("/api/updates/qa-reed-2", { method: "DELETE", headers: authHeaders() });
  assert(removed.status === 200, `delete update ${removed.status}`);
  assert(!removed.body?.botUpdates?.some((item) => item.id === "qa-reed-2"), "update removed");
  const missing = await request("/api/updates/qa-reed-2", { method: "DELETE", headers: authHeaders() });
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
      widgetOrder: ["today", "bots", "flagged"],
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
console.log(view ? (key ? "api tests passed (reads and writes)" : "api tests passed (reads, locked writes)") : "api tests passed (locked reads)");
