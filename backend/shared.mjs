// Shared helpers for the site Worker's API modules.

export const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};

export function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...extra } });
}

export function htmlPage(title, bodyHtml, status = 200) {
  const safeTitle = String(title).replace(/[<>&]/g, "");
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${safeTitle}</title>` +
      `<style>body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:#F3C53B;color:#17181C;margin:0;display:grid;place-items:center;min-height:100vh;padding:24px}` +
      `main{max-width:34rem;background:#FBEFC4;border-radius:14px;padding:28px;line-height:1.5}h1{font-size:1.6rem;margin:0 0 12px}a{color:#0E6B45;font-weight:700}</style></head>` +
      `<body><main><h1>${safeTitle}</h1>${bodyHtml}<p><a href="/">Back to the checker</a></p></main></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );
}

export function wantsHtml(request) {
  const accept = (request.headers.get("Accept") || "").toLowerCase();
  const mode = (request.headers.get("Sec-Fetch-Mode") || "").toLowerCase();
  if (accept.includes("application/json")) return false;
  return accept.includes("text/html") || mode === "navigate";
}

export function envMode(env) {
  return env.SHIPSITE_ENVIRONMENT === "production" ? "live" : "test";
}

// The Worker picks its key by the environment it runs in, never by whichever
// key happens to be present: preview uses the test key, production the live one.
export function keyFor(env) {
  const live = env.SHIPSITE_ENVIRONMENT === "production";
  const raw = live ? env.PAYMENT_SECRET_KEY : env.PAYMENT_TEST_SECRET_KEY;
  if (typeof raw !== "string" || !raw.trim()) return null;
  const key = raw.trim();
  const mode = /^(sk|rk)_live_/.test(key) ? "live" : "test";
  if (live && mode !== "live") return null;
  if (!live && mode !== "test") return null;
  return { key, mode };
}

export const TIERS = {
  free: {
    id: "free",
    name: "Free",
    price_usd: 0,
    billing_period: null,
    limits: {
      channels: 1,
      history_days: 0,
      csv_exports_per_month: 0,
      alerts_per_month: 0,
      recalculations_per_month: 10,
    },
  },
  tracker: {
    id: "tracker",
    name: "Tracker",
    price_usd: 4.99,
    intro_usd: 1.99,
    billing_period: "month",
    limits: {
      channels: 10,
      history_days: 365,
      csv_exports_per_month: 0,
      alerts_per_month: 10,
      recalculations_per_month: 100,
    },
  },
  "tracker-annual": {
    id: "tracker-annual",
    name: "Tracker (annual)",
    price_usd: 39,
    billing_period: "year",
    limits: {
      channels: 10,
      history_days: 365,
      csv_exports_per_month: 0,
      alerts_per_month: 10,
      recalculations_per_month: 100,
    },
  },
  pro: {
    id: "pro",
    name: "Pro",
    price_usd: 12.99,
    billing_period: "month",
    limits: {
      channels: 50,
      history_days: 1095,
      csv_exports_per_month: 30,
      alerts_per_month: 100,
      recalculations_per_month: 500,
    },
  },
  "pro-annual": {
    id: "pro-annual",
    name: "Pro (annual)",
    price_usd: 129,
    billing_period: "year",
    limits: {
      channels: 50,
      history_days: 1095,
      csv_exports_per_month: 30,
      alerts_per_month: 100,
      recalculations_per_month: 500,
    },
  },
};

export const PAID_TIER_IDS = ["tracker", "tracker-annual", "pro", "pro-annual"];

export function baseTier(tierId) {
  return String(tierId || "free").replace(/-annual$/, "");
}

export function limitsFor(tierId) {
  const id = TIERS[tierId] ? tierId : baseTier(tierId);
  return { ...(TIERS[id] || TIERS.free).limits };
}

export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(text)));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function randomId(prefix) {
  return prefix + crypto.randomUUID().replace(/-/g, "");
}

export function readCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq < 0) continue;
    if (trimmed.slice(0, eq) === name) {
      try {
        return decodeURIComponent(trimmed.slice(eq + 1));
      } catch {
        return trimmed.slice(eq + 1);
      }
    }
  }
  return "";
}

export async function readSession(request, env) {
  if (!env.DB) return null;
  const token = readCookie(request, "shipsite_session");
  if (!token || !/^[A-Za-z0-9_-]{16,128}$/.test(token)) return null;
  try {
    const tokenHash = await sha256Hex(token);
    const row = await env.DB.prepare(
      "SELECT id, user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash=? LIMIT 1",
    )
      .bind(tokenHash)
      .first();
    if (!row) return null;
    let exp = typeof row.expires_at === "number" ? row.expires_at : Date.parse(String(row.expires_at || ""));
    if (typeof row.expires_at === "number" && exp < 1e12) exp *= 1000;
    if (!Number.isFinite(exp) || exp <= Date.now()) return null;
    return row;
  } catch {
    return null;
  }
}

export async function activePlanFor(env, session) {
  const fallback = { tier: "free", tierId: "free", expiresAt: null };
  if (!env.DB || !session) return fallback;
  try {
    const userId = "usr_" + session.user_sub;
    const row = await env.DB.prepare(
      "SELECT tier, tier_id, expires_at FROM plans WHERE user_id=? AND status='active' AND expires_at>? ORDER BY expires_at DESC LIMIT 1",
    )
      .bind(userId, Date.now())
      .first();
    if (row && TIERS[row.tier_id]) {
      return { tier: baseTier(row.tier_id), tierId: row.tier_id, expiresAt: row.expires_at };
    }
  } catch {
    /* fall through to free */
  }
  return fallback;
}

export function monthKey(date = new Date()) {
  return date.toISOString().slice(0, 7);
}

export async function readUsage(env, subject, kind) {
  if (!env.DB) return 0;
  try {
    const row = await env.DB.prepare("SELECT count FROM shipsite_usage WHERE subject=? AND kind=? AND period=?")
      .bind(subject, kind, monthKey())
      .first();
    return row?.count ?? 0;
  } catch {
    return 0;
  }
}

export async function bumpUsage(env, subject, kind) {
  if (!env.DB) return 0;
  await env.DB.prepare(
    "INSERT INTO shipsite_usage(subject,kind,period,count) VALUES(?,?,?,1) ON CONFLICT(subject,kind,period) DO UPDATE SET count=count+1",
  )
    .bind(subject, kind, monthKey())
    .run();
  return readUsage(env, subject, kind);
}

// Events only the Worker may write. Visitor pages never send these names and
// the events route refuses them; server rows carry an evs_ id (16 lower hex).
const SERVER_ONLY_EVENTS = new Set([
  "checkout_started",
  "checkout_completed",
  "checkout_expired",
  "checkout_error",
  "payment_failed",
  "purchase",
  "refund",
  "paid_task",
]);

export function isServerOnlyEventName(name) {
  return SERVER_ONLY_EVENTS.has(String(name || ""));
}

function serverEventId() {
  return "evs_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16).toLowerCase();
}

export async function recordEvent(env, name, path, props, sid) {
  if (!env || !env.DB) return false;
  try {
    const clean = {};
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null) continue;
      if (!sid && (k === "attempt_id" || k === "sid")) continue;
      clean[k] = v;
    }
    if (env.SHIPSITE_EVENT_VERSION && !clean.site_version_id) clean.site_version_id = env.SHIPSITE_EVENT_VERSION;
    const id = isServerOnlyEventName(name) ? serverEventId() : randomId("evt_");
    await env.DB.prepare("INSERT INTO shipsite_events(id,name,path,props,sid,created_at) VALUES(?,?,?,?,?,?)")
      .bind(id, String(name).slice(0, 64), String(path || "").slice(0, 300), JSON.stringify(clean), sid ? String(sid).slice(0, 128) : null, new Date().toISOString())
      .run();
    return true;
  } catch {
    /* event storage never breaks the request, but the writer reports failure */
    return false;
  }
}
