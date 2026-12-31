// Site API routes: channels, snapshots, history, CSV export, alerts, contact, events.
import {
  json,
  htmlPage,
  wantsHtml,
  readSession,
  activePlanFor,
  baseTier,
  limitsFor,
  readUsage,
  bumpUsage,
  recordEvent,
  randomId,
  SERVER_ONLY_EVENTS,
} from "./shared.mjs";
import { handlePayRequest } from "./pay.mjs";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function clientIp(request) {
  return request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() || "0.0.0.0";
}

const rateBuckets = new Map();
function rateLimited(request, key, limit, windowMs = 60000) {
  const id = key + ":" + clientIp(request);
  const now = Date.now();
  const entry = rateBuckets.get(id);
  if (!entry || now - entry.start > windowMs) {
    rateBuckets.set(id, { start: now, count: 1 });
    if (rateBuckets.size > 5000) rateBuckets.clear();
    return false;
  }
  entry.count += 1;
  return entry.count > limit;
}

async function readJson(request) {
  const type = request.headers.get("Content-Type") || "";
  if (!type.toLowerCase().includes("application/json")) return null;
  try {
    const body = await request.json();
    return body && typeof body === "object" ? body : null;
  } catch {
    return null;
  }
}

function numberField(body, key, { integer = false, max = 1e12 } = {}) {
  const raw = body[key];
  if (raw === undefined || raw === null || raw === "") return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > max) return null;
  return integer ? Math.round(value) : value;
}

function boolField(body, key) {
  const raw = body[key];
  if (raw === undefined || raw === null) return null;
  if (typeof raw === "boolean") return raw;
  if (raw === "true" || raw === 1 || raw === "1") return true;
  if (raw === "false" || raw === 0 || raw === "0") return false;
  return null;
}

function parseNumbers(body) {
  const subscribers = numberField(body, "subscribers", { integer: true, max: 1e10 });
  const watchHours = numberField(body, "watch_hours", { max: 1e12 });
  const shortsViews = numberField(body, "shorts_views", { integer: true, max: 1e13 });
  const publicUploads = numberField(body, "public_uploads_90d", { integer: true, max: 1e7 });
  if (subscribers === null) return { error: "subscribers" };
  if (watchHours === null) return { error: "watch_hours" };
  if (shortsViews === null) return { error: "shorts_views" };
  if (publicUploads === null) return { error: "public_uploads_90d" };
  return {
    subscribers,
    watch_hours: watchHours,
    shorts_views: shortsViews,
    public_uploads_90d: publicUploads,
  };
}

function shapeChannel(row) {
  return {
    id: row.id,
    label: row.label || "",
    subscribers: row.subscribers ?? 0,
    watch_hours: row.watch_hours ?? 0,
    shorts_views: row.shorts_views ?? 0,
    public_uploads_90d: row.public_uploads_90d ?? 0,
    updated_at: row.updated_at,
  };
}

function csvCell(value) {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function upgradeHint(planTier) {
  return planTier === "free"
    ? "The free plan saves 1 channel; Tracker saves 10 and Pro saves 50. Upgrade: /pricing/"
    : "This plan's limit is reached. Upgrade: /pricing/";
}

async function ownedChannel(env, subscriberId, channelId) {
  const row = await env.DB.prepare("SELECT * FROM channels WHERE id=? AND subscriber_id=? LIMIT 1")
    .bind(channelId, subscriberId)
    .first();
  return row || null;
}

function windowMonthsFor(tier) {
  if (tier === "pro") return 36;
  if (tier === "tracker") return 12;
  return 0;
}

async function handleChannels(request, env, seg) {
  if (!env.DB) return json({ error: "server_not_ready" }, 503);
  const session = await readSession(request, env);
  if (!session) return json({ error: "not_signed_in" }, 401);
  const subscriberId = session.user_sub;
  const plan = await activePlanFor(env, session);
  const tier = baseTier(plan.tierId);
  const limits = limitsFor(plan.tierId);

  // /api/channels
  if (seg.length === 1) {
    if (request.method === "GET") {
      const { results } = await env.DB.prepare(
        "SELECT * FROM channels WHERE subscriber_id=? ORDER BY updated_at DESC LIMIT 200",
      )
        .bind(subscriberId)
        .all();
      return json({ tier, channels: (results || []).map(shapeChannel) });
    }
    if (request.method === "POST") {
      if (rateLimited(request, "channels_create", 30)) return json({ error: "rate_limited" }, 429);
      const body = await readJson(request);
      if (!body) return json({ error: "invalid_input", field: "body" }, 400);
      const numbers = parseNumbers(body);
      if (numbers.error) return json({ error: "invalid_input", field: numbers.error }, 400);
      const label = typeof body.label === "string" ? body.label.trim() : "";
      if (!label || label.length > 120) return json({ error: "invalid_input", field: "label" }, 400);
      const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM channels WHERE subscriber_id=?")
        .bind(subscriberId)
        .first();
      const saved = Number(row?.n || 0);
      if (saved >= limits.channels) {
        return json({ error: "tier_limit", detail: upgradeHint(tier), limit: limits.channels, saved }, 402);
      }
      const id = randomId("ch_");
      const now = new Date().toISOString();
      await env.DB.prepare(
        "INSERT INTO channels(id, subscriber_id, label, subscribers, watch_hours, shorts_views, public_uploads_90d, updated_at) VALUES(?,?,?,?,?,?,?,?)",
      )
        .bind(id, subscriberId, label, numbers.subscribers, numbers.watch_hours, numbers.shorts_views, numbers.public_uploads_90d, now)
        .run();
      return json({ id, tier, saved_count: saved + 1 }, 200);
    }
    return json({ error: "method_not_allowed" }, 405);
  }

  const channelId = seg[1];
  const action = seg[2];

  if (seg.length === 3 && action === "snapshots") {
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    if (rateLimited(request, "snapshots_create", 60)) return json({ error: "rate_limited" }, 429);
    const body = await readJson(request);
    if (!body) return json({ error: "invalid_input", field: "body" }, 400);
    const channel = await ownedChannel(env, subscriberId, channelId);
    if (!channel) return json({ error: "channel_not_found" }, 404);
    const numbers = parseNumbers(body);
    if (numbers.error) return json({ error: "invalid_input", field: numbers.error }, 400);
    const fanPass = boolField(body, "fan_funding_pass");
    const adsPass = boolField(body, "ads_pass_2027");
    const gapSubs = numberField(body, "gap_subscribers", { integer: true, max: 1e10 });
    const gapHours = numberField(body, "gap_watch_hours", { max: 1e12 });
    const projected = typeof body.projected_date === "string" ? body.projected_date.slice(0, 32) : null;
    const notEvaluated = Array.isArray(body.not_evaluated)
      ? body.not_evaluated.map(String).join(",").slice(0, 200)
      : typeof body.not_evaluated === "string"
        ? body.not_evaluated.slice(0, 200)
        : null;
    const id = randomId("snap_");
    const takenAt = new Date().toISOString();
    await env.DB.prepare(
      "INSERT INTO snapshots(id, channel_id, subscriber_id, taken_at, subscribers, watch_hours, shorts_views, public_uploads_90d, fan_funding_pass, ads_pass_2027, gap_subscribers, gap_watch_hours, projected_date, not_evaluated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    )
      .bind(
        id,
        channelId,
        subscriberId,
        takenAt,
        numbers.subscribers,
        numbers.watch_hours,
        numbers.shorts_views,
        numbers.public_uploads_90d,
        fanPass === null ? null : fanPass ? 1 : 0,
        adsPass === null ? null : adsPass ? 1 : 0,
        gapSubs,
        gapHours,
        projected,
        notEvaluated,
      )
      .run();
    await env.DB.prepare(
      "UPDATE channels SET subscribers=?, watch_hours=?, shorts_views=?, public_uploads_90d=?, updated_at=? WHERE id=? AND subscriber_id=?",
    )
      .bind(numbers.subscribers, numbers.watch_hours, numbers.shorts_views, numbers.public_uploads_90d, takenAt, channelId, subscriberId)
      .run();
    return json({ snapshot_id: id, taken_at: takenAt }, 200);
  }

  if (seg.length === 3 && action === "history") {
    if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
    const channel = await ownedChannel(env, subscriberId, channelId);
    if (!channel) return json({ error: "channel_not_found" }, 404);
    const windowMonths = windowMonthsFor(tier);
    if (windowMonths === 0) {
      return json({ error: "tier_forbidden", detail: "History is kept for 12 months on Tracker and 36 months on Pro.", window_months: 0 }, 403);
    }
    const url = new URL(request.url);
    const sinceParam = url.searchParams.get("since");
    let since = new Date(Date.now() - windowMonths * 31 * 24 * 60 * 60 * 1000).toISOString();
    const floor = since;
    if (sinceParam) {
      const parsed = Date.parse(sinceParam);
      if (Number.isFinite(parsed)) {
        const requested = new Date(parsed).toISOString();
        since = requested > floor ? requested : floor;
      }
    }
    const { results } = await env.DB.prepare(
      "SELECT taken_at, subscribers, watch_hours, gap_subscribers FROM snapshots WHERE channel_id=? AND subscriber_id=? AND taken_at>=? ORDER BY taken_at ASC LIMIT 1000",
    )
      .bind(channelId, subscriberId, since)
      .all();
    return json({
      channel_id: channelId,
      window_months: windowMonths,
      snapshots: (results || []).map((r) => ({
        taken_at: r.taken_at,
        subscribers: r.subscribers,
        watch_hours: r.watch_hours,
        gap_subscribers: r.gap_subscribers ?? null,
      })),
    });
  }

  if (seg.length === 3 && action === "export.csv") {
    if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
    const channel = await ownedChannel(env, subscriberId, channelId);
    if (!channel) return json({ error: "channel_not_found" }, 404);
    if (tier !== "pro" && tier !== "tracker") {
      return json({ error: "tier_forbidden", detail: "CSV export is a Pro feature: 30 exports a month." }, 403);
    }
    if (tier !== "pro") {
      return json({ error: "tier_forbidden", detail: "CSV export is a Pro feature: 30 exports a month." }, 403);
    }
    const used = await readUsage(env, subscriberId, "csv_export");
    if (used >= limits.csv_exports_per_month) {
      return json({ error: "limit_reached", detail: "30 CSV exports a month on Pro.", limit: limits.csv_exports_per_month }, 429);
    }
    const since = new Date(Date.now() - 36 * 31 * 24 * 60 * 60 * 1000).toISOString();
    const { results } = await env.DB.prepare(
      "SELECT taken_at, subscribers, watch_hours, shorts_views, public_uploads_90d, gap_subscribers, gap_watch_hours, projected_date FROM snapshots WHERE channel_id=? AND subscriber_id=? AND taken_at>=? ORDER BY taken_at ASC LIMIT 5000",
    )
      .bind(channelId, subscriberId, since)
      .all();
    const header = ["taken_at", "subscribers", "watch_hours", "shorts_views", "public_uploads_90d", "gap_subscribers", "gap_watch_hours", "projected_date"];
    const lines = [header.join(",")];
    for (const r of results || []) {
      lines.push([r.taken_at, r.subscribers, r.watch_hours, r.shorts_views, r.public_uploads_90d, r.gap_subscribers, r.gap_watch_hours, r.projected_date].map(csvCell).join(","));
    }
    const after = await bumpUsage(env, subscriberId, "csv_export");
    const remaining = Math.max(0, limits.csv_exports_per_month - after);
    return json({
      channel_id: channelId,
      exported_at: new Date().toISOString(),
      csv: lines.join("\n"),
      exports_remaining: remaining,
    });
  }

  return json({ error: "not_found" }, 404);
}

async function handleAlerts(request, env) {
  if (!env.DB) return json({ error: "server_not_ready" }, 503);
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const session = await readSession(request, env);
  if (!session) return json({ error: "not_signed_in" }, 401);
  if (rateLimited(request, "alerts_create", 30)) return json({ error: "rate_limited" }, 429);
  const subscriberId = session.user_sub;
  const plan = await activePlanFor(env, session);
  const tier = baseTier(plan.tierId);
  const limits = limitsFor(plan.tierId);
  const body = await readJson(request);
  if (!body) return json({ error: "invalid_input", field: "body" }, 400);
  const channelId = typeof body.channel_id === "string" ? body.channel_id : "";
  const threshold = Number(body.threshold_pct);
  const target = typeof body.target === "string" ? body.target : "";
  if (!channelId) return json({ error: "invalid_input", field: "channel_id" }, 400);
  if (threshold !== 90 && threshold !== 100) return json({ error: "invalid_input", field: "threshold_pct" }, 400);
  if (target !== "fan_funding" && target !== "ads_2027") return json({ error: "invalid_input", field: "target" }, 400);
  if (limits.alerts_per_month <= 0) {
    return json({ error: "tier_limit", detail: "Email alerts start on Tracker: 10 a month (Pro: 100). Upgrade: /pricing/" }, 402);
  }
  const channel = await ownedChannel(env, subscriberId, channelId);
  if (!channel) return json({ error: "channel_not_found" }, 404);
  if (!env.RESEND_API_KEY) {
    return json({ error: "email_not_connected", detail: "Email delivery is not connected yet, so alerts cannot be switched on." }, 503);
  }
  const used = await readUsage(env, subscriberId, "alert");
  if (used >= limits.alerts_per_month) {
    return json({ error: "tier_limit", detail: upgradeHint(tier), limit: limits.alerts_per_month }, 402);
  }
  const id = randomId("alert_");
  const now = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO alerts(id, channel_id, subscriber_id, threshold_pct, target, status, created_at) VALUES(?,?,?,?,?,?,?)",
  )
    .bind(id, channelId, subscriberId, threshold, target, "active", now)
    .run();
  const after = await bumpUsage(env, subscriberId, "alert");
  return json({ alert_id: id, alerts_remaining_month: Math.max(0, limits.alerts_per_month - after) }, 201);
}

async function handleContact(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!env.DB) return json({ error: "server_not_ready" }, 503);
  if (rateLimited(request, "contact", 10)) return json({ error: "rate_limited" }, 429);
  let body = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  if (!body || typeof body !== "object") return json({ error: "invalid_input" }, 400);
  const email = typeof body.email === "string" ? body.email.trim().slice(0, 320) : "";
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 5000) : "";
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
  const path = typeof body.path === "string" ? body.path.slice(0, 300) : "/contact/";
  if (!EMAIL_RE.test(email)) return json({ error: "invalid_input", field: "email" }, 400);
  if (!message) return json({ error: "invalid_input", field: "message" }, 400);
  const id = randomId("msg_");
  await env.DB.prepare("INSERT INTO shipsite_contact_messages(id, path, payload, created_at) VALUES(?,?,?,?)")
    .bind(id, path, JSON.stringify({ name, email, message }), new Date().toISOString())
    .run();
  return json({ ok: true, id }, 200);
}

async function handleEvents(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  let body = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  if (!body || typeof body !== "object" || typeof body.name !== "string" || !body.name) {
    return json({ error: "invalid_input" }, 400);
  }
  // Server-only events are written by the Worker itself, never by a page.
  if (SERVER_ONLY_EVENTS.has(body.name)) {
    return json({ error: "server_only_event" }, 400);
  }
  if (!env.DB) return json({ ok: false, error: "storage_unavailable" }, 503);
  const sid = typeof body.sid === "string" ? body.sid : "";
  const props = body.props && typeof body.props === "object" ? body.props : {};
  const stored = await recordEvent(env, body.name, typeof body.path === "string" ? body.path : "/", props, sid);
  if (!stored) return json({ ok: false, error: "storage_unavailable" }, 503);
  return json({ ok: true }, 200);
}

export async function handleSiteApi(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (!path.startsWith("/api/")) return null;

  // A browser opening an API address gets a readable page, not raw JSON.
  if (request.method === "GET" && wantsHtml(request)) {
    return htmlPage(
      "Channel Monetization Checker",
      "<p>This address belongs to the site's own API and is used by its pages.</p><p>Open the checker to look up a channel instead.</p>",
      200,
    );
  }

  // The unified Google broker is mounted by the kit before this handler when
  // its secrets are bound. When it is not, a signed-out config answers plainly
  // (no sign-in button) instead of falling through to an asset miss.
  if (path === "/api/auth/config" && request.method === "GET") {
    return json({ sign_in_ready: false, unified_broker: false }, 200);
  }
  if (path === "/api/auth/me" && request.method === "GET") {
    return json({ signedIn: false }, 401);
  }
  if (path === "/api/_site/events") {
    try {
      return await handleEvents(request, env);
    } catch {
      return json({ ok: false, error: "server_error" }, 500);
    }
  }
  if (path === "/api/_site/contact") {
    try {
      return await handleContact(request, env);
    } catch {
      return json({ error: "server_error" }, 500);
    }
  }
  if (path.startsWith("/api/pay/")) {
    return handlePayRequest(request, env, ctx, url);
  }
  if (path === "/api/alerts") {
    return handleAlerts(request, env);
  }
  if (path === "/api/channels" || path.startsWith("/api/channels/")) {
    const seg = path.split("/").filter(Boolean); // ["api","channels",id?,action?]
    return handleChannels(request, env, seg.slice(1));
  }

  return null;
}
