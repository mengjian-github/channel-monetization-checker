// Site API routes: channels, snapshots, history, CSV export, alerts, contact, events.
import {
  json,
  htmlPage,
  wantsHtml,
  readSession,
  activePlanFor,
  limitsFor,
  readUsage,
  bumpUsage,
  recordEvent,
  randomId,
  sha256Hex,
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

function parseNumbers(body) {
  const subscribers = numberField(body, "subscribers", { integer: true, max: 1e9 });
  const uploads = numberField(body, "uploads_90d", { integer: true, max: 1e7 });
  const watchHours = numberField(body, "watch_hours_12m", { max: 1e10 });
  const shortsViews = numberField(body, "shorts_views_90d", { integer: true, max: 1e11 });
  const growth = numberField(body, "weekly_sub_growth", { max: 1e7 }) ?? 0;
  if (subscribers === null) return { error: "subscribers" };
  if (uploads === null) return { error: "uploads_90d" };
  if (watchHours === null) return { error: "watch_hours_12m" };
  if (shortsViews === null) return { error: "shorts_views_90d" };
  return { subscribers, uploads_90d: uploads, watch_hours_12m: watchHours, shorts_views_90d: shortsViews, weekly_sub_growth: growth };
}

function shapeSnapshot(row) {
  return {
    id: row.id,
    channel_id: row.channel_id,
    subscribers: row.subscribers,
    uploads_90d: row.uploads_90d,
    watch_hours_12m: row.watch_hours_12m,
    shorts_views_90d: row.shorts_views_90d,
    weekly_sub_growth: row.weekly_sub_growth,
    created_at: row.created_at,
  };
}

function shapeChannel(row, latest) {
  return {
    id: row.id,
    handle: row.handle || null,
    name: row.name || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    latest: latest ? shapeSnapshot(latest) : null,
  };
}

function csvCell(value) {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

async function handleChannels(request, env, seg, url) {
  const session = await readSession(request, env);
  if (!session) {
    return json({ error: "not_signed_in" }, 401);
  }
  const userId = "usr_" + session.user_sub;
  const plan = await activePlanFor(env, session);
  const limits = limitsFor(plan.tierId);

  if (seg.length === 1) {
    if (request.method === "GET") {
      const { results } = await env.DB.prepare("SELECT * FROM channels WHERE user_id=? ORDER BY updated_at DESC LIMIT 100")
        .bind(userId)
        .all();
      const channels = [];
      for (const row of results || []) {
        const latest = await env.DB.prepare(
          "SELECT * FROM channel_snapshots WHERE channel_id=? ORDER BY created_at DESC LIMIT 1",
        )
          .bind(row.id)
          .first();
        channels.push(shapeChannel(row, latest));
      }
      return json({ channels, plan: plan.tierId, limits });
    }
    if (request.method === "POST") {
      if (rateLimited(request, "channels_write", 40)) return json({ error: "rate_limited" }, 429);
      const body = await readJson(request);
      if (!body) return json({ error: "invalid_json" }, 400);
      const nums = parseNumbers(body);
      if (nums.error) return json({ error: "invalid_input", field: nums.error }, 400);
      const countRow = await env.DB.prepare("SELECT COUNT(*) AS n FROM channels WHERE user_id=?").bind(userId).first();
      const count = countRow?.n ?? 0;
      if (count >= limits.channels) {
        return json(
          { error: "limit_reached", feature: "channels", limit: { free: limits.channels, unit: "saved channels" } },
          402,
        );
      }
      const now = new Date().toISOString();
      const id = randomId("ch_");
      const handle = typeof body.handle === "string" ? body.handle.trim().replace(/^.*@/, "@").slice(0, 80) : null;
      const name = typeof body.name === "string" ? body.name.trim().slice(0, 160) : null;
      await env.DB.prepare("INSERT INTO channels(id,user_id,handle,name,created_at,updated_at) VALUES(?,?,?,?,?,?)")
        .bind(id, userId, handle || null, name || null, now, now)
        .run();
      await env.DB.prepare(
        "INSERT INTO channel_snapshots(id,channel_id,subscribers,uploads_90d,watch_hours_12m,shorts_views_90d,weekly_sub_growth,created_at) VALUES(?,?,?,?,?,?,?,?)",
      )
        .bind(randomId("snap_"), id, nums.subscribers, nums.uploads_90d, nums.watch_hours_12m, nums.shorts_views_90d, nums.weekly_sub_growth, now)
        .run();
      const row = await env.DB.prepare("SELECT * FROM channels WHERE id=?").bind(id).first();
      const latest = await env.DB.prepare("SELECT * FROM channel_snapshots WHERE channel_id=? ORDER BY created_at DESC LIMIT 1")
        .bind(id)
        .first();
      return json({ channel: shapeChannel(row, latest) }, 201);
    }
    return json({ error: "method_not_allowed" }, 405);
  }

  const id = seg[1];
  const channel = await env.DB.prepare("SELECT * FROM channels WHERE id=? AND user_id=?").bind(id, userId).first();
  if (!channel) return json({ error: "channel_not_found" }, 404);

  if (seg.length === 2) {
    if (request.method === "GET") {
      const latest = await env.DB.prepare("SELECT * FROM channel_snapshots WHERE channel_id=? ORDER BY created_at DESC LIMIT 1")
        .bind(id)
        .first();
      return json({ channel: shapeChannel(channel, latest), limits });
    }
    if (request.method === "DELETE") {
      await env.DB.prepare("DELETE FROM channel_snapshots WHERE channel_id=?").bind(id).run();
      await env.DB.prepare("DELETE FROM channel_alerts WHERE channel_id=?").bind(id).run();
      await env.DB.prepare("DELETE FROM channels WHERE id=?").bind(id).run();
      return json({ ok: true });
    }
    return json({ error: "method_not_allowed" }, 405);
  }

  if (seg[2] === "snapshots" && request.method === "POST") {
    if (rateLimited(request, "snapshots_write", 60)) return json({ error: "rate_limited" }, 429);
    const body = await readJson(request);
    if (!body) return json({ error: "invalid_json" }, 400);
    const nums = parseNumbers(body);
    if (nums.error) return json({ error: "invalid_input", field: nums.error }, 400);
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);
    const usedRow = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM channel_snapshots s JOIN channels c ON c.id=s.channel_id WHERE c.user_id=? AND s.created_at>=?",
    )
      .bind(userId, monthStart.toISOString())
      .first();
    const used = usedRow?.n ?? 0;
    if (used >= limits.recalculations_per_month) {
      return json(
        {
          error: "limit_reached",
          feature: "recalculations",
          limit: { free: limits.recalculations_per_month, unit: "recalculations per month" },
        },
        402,
      );
    }
    const now = new Date().toISOString();
    const snapId = randomId("snap_");
    await env.DB.prepare(
      "INSERT INTO channel_snapshots(id,channel_id,subscribers,uploads_90d,watch_hours_12m,shorts_views_90d,weekly_sub_growth,created_at) VALUES(?,?,?,?,?,?,?,?)",
    )
      .bind(snapId, id, nums.subscribers, nums.uploads_90d, nums.watch_hours_12m, nums.shorts_views_90d, nums.weekly_sub_growth, now)
      .run();
    await env.DB.prepare("UPDATE channels SET updated_at=? WHERE id=?").bind(now, id).run();
    const snap = await env.DB.prepare("SELECT * FROM channel_snapshots WHERE id=?").bind(snapId).first();
    return json({ snapshot: shapeSnapshot(snap) }, 201);
  }

  if (seg[2] === "history" && request.method === "GET") {
    const cutoff = new Date(Date.now() - limits.history_days * 86400000).toISOString();
    const { results } = await env.DB.prepare(
      "SELECT * FROM channel_snapshots WHERE channel_id=? AND created_at>=? ORDER BY created_at DESC LIMIT 200",
    )
      .bind(id, cutoff)
      .all();
    const snapshots = (results || []).map(shapeSnapshot);
    return json({ channel: shapeChannel(channel, snapshots[0] || null), snapshots, limits });
  }

  if (seg[2] === "export.csv" && request.method === "GET") {
    if (limits.csv_exports_per_month <= 0) {
      return json(
        {
          error: "plan_required",
          feature: "csv_export",
          limit: { free: 0, paid: limitsFor("pro").csv_exports_per_month, unit: "CSV exports per month" },
        },
        402,
      );
    }
    const used = await readUsage(env, userId, "csv_exports");
    if (used >= limits.csv_exports_per_month) {
      return json(
        {
          error: "limit_reached",
          feature: "csv_export",
          limit: { free: limitsFor("free").csv_exports_per_month, paid: limits.csv_exports_per_month, used, unit: "CSV exports per month" },
        },
        402,
      );
    }
    await bumpUsage(env, userId, "csv_exports");
    const cutoff = new Date(Date.now() - limits.history_days * 86400000).toISOString();
    const { results } = await env.DB.prepare(
      "SELECT * FROM channel_snapshots WHERE channel_id=? AND created_at>=? ORDER BY created_at ASC LIMIT 1000",
    )
      .bind(id, cutoff)
      .all();
    const lines = ["id,created_at,subscribers,uploads_90d,watch_hours_12m,shorts_views_90d,weekly_sub_growth"];
    for (const row of results || []) {
      lines.push(
        [row.id, row.created_at, row.subscribers, row.uploads_90d, row.watch_hours_12m, row.shorts_views_90d, row.weekly_sub_growth]
          .map(csvCell)
          .join(","),
      );
    }
    const base = (channel.handle || channel.name || channel.id).replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "channel";
    return new Response(lines.join("\r\n") + "\r\n", {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${base}-history.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return json({ error: "not_found" }, 404);
}

async function handleAlerts(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const session = await readSession(request, env);
  if (!session) return json({ error: "not_signed_in" }, 401);
  if (rateLimited(request, "alerts_write", 20)) return json({ error: "rate_limited" }, 429);
  const body = await readJson(request);
  if (!body) return json({ error: "invalid_json" }, 400);
  const plan = await activePlanFor(env, session);
  const limits = limitsFor(plan.tierId);
  const userId = "usr_" + session.user_sub;
  if (limits.alerts_per_month <= 0) {
    return json(
      {
        error: "plan_required",
        feature: "alerts",
        limit: { free: 0, paid: limitsFor("tracker").alerts_per_month, unit: "alerts per month" },
      },
      402,
    );
  }
  const used = await readUsage(env, userId, "alerts");
  if (used >= limits.alerts_per_month) {
    return json({ error: "limit_reached", feature: "alerts", limit: { used, paid: limits.alerts_per_month, unit: "alerts per month" } }, 402);
  }
  const channelId = typeof body.channel_id === "string" ? body.channel_id : "";
  const channel = channelId
    ? await env.DB.prepare("SELECT id FROM channels WHERE id=? AND user_id=?").bind(channelId, userId).first()
    : null;
  if (!channel) return json({ error: "channel_not_found" }, 404);
  const metric = typeof body.metric === "string" ? body.metric.slice(0, 40) : "subscribers";
  const threshold = Number(body.threshold);
  if (!Number.isFinite(threshold) || threshold < 0) return json({ error: "invalid_input", field: "threshold" }, 400);
  const email = typeof body.email === "string" && EMAIL_RE.test(body.email.trim()) ? body.email.trim().slice(0, 200) : null;
  const id = randomId("al_");
  await env.DB.prepare("INSERT INTO channel_alerts(id,user_id,channel_id,metric,threshold,email,created_at) VALUES(?,?,?,?,?,?,?)")
    .bind(id, userId, channelId, metric, threshold, email, new Date().toISOString())
    .run();
  await bumpUsage(env, userId, "alerts");
  return json({ alert: { id, channel_id: channelId, metric, threshold, email, created_at: new Date().toISOString() } }, 201);
}

async function handleContact(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (rateLimited(request, "contact", 8)) return json({ error: "rate_limited" }, 429);
  let body = null;
  const type = request.headers.get("Content-Type") || "";
  if (type.includes("application/json")) {
    body = await readJson(request);
  } else {
    try {
      const form = await request.formData();
      body = {
        name: form.get("name"),
        email: form.get("email"),
        message: form.get("message"),
        path: form.get("path"),
      };
    } catch {
      body = null;
    }
  }
  if (!body) return json({ error: "invalid_request" }, 400);
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : null;
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return json({ error: "invalid_email", field: "email", message: "Enter a valid email address." }, 400);
  }
  if (message.length < 2 || message.length > 5000) {
    return json({ error: "invalid_message", field: "message", message: "Write a message between 2 and 5000 characters." }, 400);
  }
  const id = randomId("msg_");
  const now = new Date().toISOString();
  await env.DB.prepare("INSERT INTO shipsite_contact_messages(id,name,email,message,path,created_at) VALUES(?,?,?,?,?,?)")
    .bind(id, name || null, email, message, typeof body.path === "string" ? body.path.slice(0, 300) : null, now)
    .run();
  return json({ ok: true, stored: true, id, message: "Thanks — your message was received." }, 201);
}

const EVENT_NAMES = /^[a-z][a-z0-9_]{1,47}$/;

async function handleEvents(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (rateLimited(request, "events", 120)) return json({ error: "rate_limited" }, 429);
  const body = await readJson(request);
  if (!body || typeof body.name !== "string" || !EVENT_NAMES.test(body.name)) {
    return json({ error: "invalid_event" }, 400);
  }
  const props = body.props && typeof body.props === "object" && !Array.isArray(body.props) ? body.props : {};
  const sid = typeof body.sid === "string" && body.sid ? body.sid : "";
  await recordEvent(env, body.name, typeof body.path === "string" ? body.path : "", props, sid);
  return json({ ok: true }, 202);
}

export async function handleSiteApi(request, env, ctx) {
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  const pathname = url.pathname.replace(/\/+$/, "") || "/";
  if (!pathname.startsWith("/api/")) return null;
  const seg = pathname.slice(1).split("/");
  if (seg[0] === "pay") return handlePayRequest(request, env, ctx, url);
  if (!env.DB && !["_site"].includes(seg[1])) {
    return json({ error: "database_not_configured" }, 503);
  }
  try {
    if (seg[0] === "_site") {
      if (seg[1] === "contact" && seg.length === 2) return await handleContact(request, env);
      if (seg[1] === "events" && seg.length === 2) return await handleEvents(request, env);
      return json({ error: "not_found" }, 404);
    }
    if (seg[0] === "channels") {
      if (!env.DB) return json({ error: "database_not_configured" }, 503);
      return await handleChannels(request, env, seg, url);
    }
    if (seg[0] === "alerts" && seg.length === 1) {
      if (!env.DB) return json({ error: "database_not_configured" }, 503);
      return await handleAlerts(request, env);
    }
    if (seg[0] === "health") return json({ ok: true, project: env.SHIPSITE_PROJECT_ID || null });
    return wantsHtml(request) ? htmlPage("Not found", "<p>That address does not exist on this site.</p>", 404) : json({ error: "not_found" }, 404);
  } catch (error) {
    console.warn("site_api_error", String((error && error.message) || error).slice(0, 200));
    return json({ error: "server_error" }, 500);
  }
}
