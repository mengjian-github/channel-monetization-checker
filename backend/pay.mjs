// Payments: Stripe checkout, return, webhook, portal, plan and status.
import {
  json,
  htmlPage,
  wantsHtml,
  envMode,
  keyFor,
  TIERS,
  PAID_TIER_IDS,
  baseTier,
  limitsFor,
  sha256Hex,
  readSession,
  activePlanFor,
  readUsage,
  recordEvent,
  randomId,
} from "./shared.mjs";

const STRIPE_API = "https://api.stripe.com/v1";

function formEncode(obj, prefix = "") {
  const parts = [];
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined || value === null) continue;
    const name = prefix ? `${prefix}[${key}]` : key;
    if (typeof value === "object" && !Array.isArray(value)) {
      parts.push(formEncode(value, name));
    } else if (Array.isArray(value)) {
      value.forEach((item, i) => {
        if (item !== null && typeof item === "object") parts.push(formEncode(item, `${name}[${i}]`));
        else parts.push(`${encodeURIComponent(`${name}[${i}]`)}=${encodeURIComponent(String(item))}`);
      });
    } else {
      parts.push(`${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`);
    }
  }
  return parts.filter(Boolean).join("&");
}

async function stripe(key, method, path, params) {
  const options = { method, headers: { Authorization: `Bearer ${key}` } };
  if (params !== undefined) {
    if (method === "GET") {
      const qs = formEncode(params);
      if (qs) path += (path.includes("?") ? "&" : "?") + qs;
    } else {
      options.headers["Content-Type"] = "application/x-www-form-urlencoded";
      options.body = formEncode(params);
    }
  }
  const response = await fetch(STRIPE_API + path, options);
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return { ok: response.ok, status: response.status, data };
}

const priceCache = new Map();

async function resolvePrice(env, key, tierId) {
  const varName = "PAYMENT_PRICE_" + tierId.toUpperCase().replace(/-/g, "_");
  if (env[varName]) return env[varName];
  const cacheKey = `${env.SHIPSITE_PROJECT_ID}:${tierId}:${envMode(env)}`;
  if (priceCache.has(cacheKey)) return priceCache.get(cacheKey);
  const productList = await stripe(key, "GET", "/products", { active: "true", limit: 100 });
  if (!productList.ok || !Array.isArray(productList.data?.data)) return null;
  const product = productList.data.data.find(
    (p) => p?.metadata?.shipsite_project_id === env.SHIPSITE_PROJECT_ID && p?.metadata?.shipsite_tier_id === tierId,
  );
  if (!product) return null;
  const priceList = await stripe(key, "GET", "/prices", { active: "true", product: product.id, limit: 100 });
  if (!priceList.ok || !Array.isArray(priceList.data?.data)) return null;
  const tier = TIERS[tierId];
  const price =
    priceList.data.data.find((p) => p?.recurring?.interval === tier.billing_period && p?.unit_amount === Math.round(tier.price_usd * 100)) ||
    priceList.data.data.find((p) => p?.recurring?.interval === tier.billing_period);
  const id = price?.id || null;
  if (id) priceCache.set(cacheKey, id);
  return id;
}

export async function handlePayStatus(env) {
  const k = keyFor(env);
  const project = env.SHIPSITE_PROJECT_ID || null;
  if (!k) {
    return json({ keysBound: false, mode: "setup", ready: false, project, products: {} });
  }
  const products = {};
  for (const tierId of PAID_TIER_IDS) {
    try {
      products[tierId] = await resolvePrice(env, k.key, tierId);
    } catch {
      products[tierId] = null;
    }
  }
  return json({ keysBound: true, mode: k.mode, ready: true, project, products });
}

export async function handlePayPlan(request, env) {
  const session = await readSession(request, env);
  if (session && env.DB) await adoptGuestOrders(env, session);
  const plan = await activePlanFor(env, session);
  const limits = limitsFor(plan.tierId);
  const userId = session ? "usr_" + session.user_sub : "anon";
  const channelCount = session && env.DB
    ? (await env.DB.prepare("SELECT COUNT(*) AS n FROM channels WHERE user_id=?").bind(userId).first().catch(() => null))?.n ?? 0
    : 0;
  const used = {
    channels: channelCount,
    csv_exports_per_month: session ? await readUsage(env, userId, "csv_exports") : 0,
    alerts_per_month: session ? await readUsage(env, userId, "alerts") : 0,
  };
  const plans = Object.values(TIERS).map((t) => ({
    id: t.id,
    name: t.name,
    price_usd: t.price_usd,
    intro_usd: t.intro_usd ?? null,
    billing_period: t.billing_period,
    limits: { ...t.limits },
  }));
  return json({
    plan: plan.tierId,
    paid: plan.tierId !== "free",
    signedIn: Boolean(session),
    subscription: plan.tierId !== "free",
    expires_at: plan.expiresAt ? new Date(plan.expiresAt).toISOString() : null,
    limits,
    used,
    plans,
  });
}

async function adoptGuestOrders(env, session) {
  try {
    const email = (session.user_email || "").toLowerCase();
    if (!email) return;
    const { results } = await env.DB.prepare(
      "SELECT * FROM orders WHERE lower(user_email)=? AND status='paid' AND (user_sub IS NULL OR user_sub='')",
    )
      .bind(email)
      .all();
    for (const order of results || []) {
      const nowIso = new Date().toISOString();
      await env.DB.prepare("UPDATE orders SET user_sub=?, user_id=?, updated_at=? WHERE id=?")
        .bind(session.user_sub, "usr_" + session.user_sub, nowIso, order.id)
        .run();
      const periodEnd = order.current_period_end || defaultPeriodEnd(order.billing_period);
      await env.DB.prepare(
        "INSERT OR IGNORE INTO plans(id,user_id,client_ref,tier,tier_id,order_id,expires_at,source,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'stripe_verified','active',?,?)",
      )
        .bind(
          randomId("pln_"),
          "usr_" + session.user_sub,
          session.user_sub,
          baseTier(order.tier_id),
          order.tier_id,
          order.id,
          periodEnd,
          nowIso,
          nowIso,
        )
        .run();
    }
  } catch {
    /* optional */
  }
}

function defaultPeriodEnd(period) {
  const d = new Date();
  if (period === "year") d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return d.getTime();
}

function periodEndFrom(obj, period) {
  if (!obj) return defaultPeriodEnd(period);
  let end = obj.current_period_end;
  if (!end && Array.isArray(obj.items?.data) && obj.items.data[0]) {
    end = obj.items.data[0].current_period_end;
  }
  if (typeof end === "number" && Number.isFinite(end) && end > 0) {
    return end < 1e12 ? end * 1000 : end;
  }
  return defaultPeriodEnd(period);
}

function isCrawler(request) {
  const ua = request.headers.get("User-Agent") || "";
  if (!ua) return false;
  if (/HeadlessChrome/i.test(ua)) return false;
  return /(Googlebot|bingbot|GPTBot|ClaudeBot|OAI-SearchBot|CCBot|Applebot|DuckDuckBot|YandexBot)/i.test(ua) ||
    /(?:^|[^a-z])(bot|crawler|spider)(?:[^a-z]|$)/i.test(ua);
}

function htmlOrJson(request, status, error, title, html) {
  if (wantsHtml(request)) return htmlPage(title, html, status);
  return json({ error }, status);
}

async function handleCheckout(request, env, ctx, url, session) {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  if (isCrawler(request)) {
    return json({ error: "crawler_blocked", message: "Checkout is for human buyers on the pricing page." }, 403);
  }
  const planId = url.searchParams.get("plan") || "";
  if (!PAID_TIER_IDS.includes(planId)) {
    return htmlOrJson(request, 400, "unknown_plan", "Unknown plan", "<p>That plan is not for sale on this site.</p>");
  }
  const k = keyFor(env);
  if (!k) {
    return htmlOrJson(
      request,
      503,
      "payment_not_configured",
      "Checkout is not connected yet",
      "<p>Payments are not connected on this site yet. The free checker works without an account.</p>",
    );
  }
  if (!session) {
    const target = url.pathname + url.search;
    const start = "/api/auth/google/start?next=" + encodeURIComponent(target);
    if (wantsHtml(request)) {
      return new Response(null, { status: 302, headers: { Location: start, "Cache-Control": "no-store" } });
    }
    return json({ error: "not_signed_in", signIn: start }, 401);
  }
  const tier = TIERS[planId];
  const priceId = await resolvePrice(env, k.key, planId);
  if (!priceId) {
    return htmlOrJson(
      request,
      503,
      "price_not_configured",
      "Checkout is not ready yet",
      "<p>This plan's price is not set up on the payment platform yet. Please try again later.</p>",
    );
  }
  const now = new Date().toISOString();
  const orderId = randomId("ord_");
  const userId = "usr_" + session.user_sub;
  try {
    await env.DB.prepare(
      "INSERT INTO orders(id,project_id,provider,mode,tier,tier_id,billing_period,amount_usd,currency,status,user_sub,user_id,user_email,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    )
      .bind(
        orderId,
        env.SHIPSITE_PROJECT_ID || "",
        "stripe",
        k.mode,
        baseTier(planId),
        planId,
        tier.billing_period,
        tier.price_usd,
        "usd",
        "pending",
        session.user_sub,
        userId,
        session.user_email || null,
        now,
        now,
      )
      .run();
  } catch (error) {
    console.warn("checkout_order_failed", String((error && error.message) || error).slice(0, 160));
    return json({ error: "order_failed" }, 500);
  }
  const origin = url.origin;
  const params = {
    mode: "subscription",
    success_url: `${origin}/api/pay/return?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/pricing/?checkout=canceled`,
    client_reference_id: orderId,
    customer_email: session.user_email || undefined,
    line_items: [{ price: priceId, quantity: 1 }],
    metadata: {
      order_id: orderId,
      project_id: env.SHIPSITE_PROJECT_ID || "",
      tier_id: planId,
      user_sub: session.user_sub,
    },
    subscription_data: {
      metadata: {
        order_id: orderId,
        project_id: env.SHIPSITE_PROJECT_ID || "",
        tier_id: planId,
        user_sub: session.user_sub,
      },
    },
  };
  if (planId === "tracker" && tier.intro_usd && env.PAYMENT_COUPON_TRACKER_INTRO) {
    try {
      const prior = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM orders WHERE user_sub=? AND status='paid'",
      )
        .bind(session.user_sub)
        .first();
      if ((prior?.n ?? 0) === 0) params.discounts = [{ coupon: env.PAYMENT_COUPON_TRACKER_INTRO }];
    } catch {
      /* no intro if eligibility cannot be checked */
    }
  }
  const created = await stripe(k.key, "POST", "/checkout/sessions", params);
  if (!created.ok || !created.data?.url) {
    console.warn("checkout_create_failed", String(created.data?.error?.message || created.status).slice(0, 200));
    return htmlOrJson(
      request,
      502,
      "checkout_unavailable",
      "Checkout is temporarily unavailable",
      "<p>We could not open the payment page. Nothing was charged. Please try again in a moment.</p>",
    );
  }
  await env.DB.prepare("UPDATE orders SET stripe_session_id=?, updated_at=? WHERE id=?")
    .bind(created.data.id, new Date().toISOString(), orderId)
    .run();
  await recordEvent(
    env,
    "checkout_started",
    url.pathname,
    {
      plan: planId,
      tier_id: planId,
      amount_usd: tier.price_usd,
      order_id: await orderDigest(orderId),
      provider: "stripe",
      mode: k.mode,
      project_id: env.SHIPSITE_PROJECT_ID || undefined,
    },
    "",
  );
  return new Response(null, { status: 302, headers: { Location: created.data.url, "Cache-Control": "no-store" } });
}

async function orderDigest(orderId) {
  return (await sha256Hex(String(orderId))).slice(0, 16);
}

async function grantOrder(env, order, details = {}) {
  if (!order || order.status === "refunded") return false;
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const periodEnd = details.currentPeriodEnd || order.current_period_end || defaultPeriodEnd(order.billing_period);
  const userId = order.user_id || (order.user_sub ? "usr_" + order.user_sub : null);
  await env.DB.prepare(
    "UPDATE orders SET status='paid', paid_at=COALESCE(paid_at,?), updated_at=?, amount_paid_usd=COALESCE(?,amount_paid_usd), " +
      "payment_intent_id=COALESCE(?,payment_intent_id), subscription_id=COALESCE(?,subscription_id), " +
      "customer_id=COALESCE(?,customer_id), invoice_id=COALESCE(?,invoice_id), current_period_end=?, " +
      "user_email=COALESCE(user_email,?) WHERE id=?",
  )
    .bind(
      nowIso,
      nowIso,
      details.amountUsd ?? null,
      details.paymentIntentId ?? null,
      details.subscriptionId ?? null,
      details.customerId ?? null,
      details.invoiceId ?? null,
      periodEnd,
      details.email ?? null,
      order.id,
    )
    .run();
  const existing = await env.DB.prepare("SELECT id, expires_at FROM plans WHERE order_id=?").bind(order.id).first();
  if (!existing) {
    await env.DB.prepare(
      "INSERT OR IGNORE INTO plans(id,user_id,client_ref,tier,tier_id,order_id,expires_at,source,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'stripe_verified','active',?,?)",
    )
      .bind(
        randomId("pln_"),
        userId,
        order.user_sub || null,
        baseTier(order.tier_id),
        order.tier_id,
        order.id,
        periodEnd,
        nowIso,
        nowIso,
      )
      .run();
  } else if (periodEnd > (existing.expires_at || 0)) {
    await env.DB.prepare("UPDATE plans SET expires_at=?, status='active', updated_at=? WHERE id=?")
      .bind(periodEnd, nowIso, existing.id)
      .run();
  }
  return true;
}

async function handleReturn(request, env, ctx, url) {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const origin = url.origin;
  const sessionId = url.searchParams.get("session_id") || "";
  const k = keyFor(env);
  if (!sessionId || !env.DB) return Response.redirect(`${origin}/pricing/?checkout=invalid`, 303);
  const order = await env.DB.prepare("SELECT * FROM orders WHERE stripe_session_id=?").bind(sessionId).first().catch(() => null);
  if (!order) return Response.redirect(`${origin}/pricing/?checkout=unknown`, 303);
  if (order.status === "paid") return Response.redirect(`${origin}/pricing/?checkout=success&plan=${encodeURIComponent(order.tier_id)}`, 303);
  if (!k || order.mode !== k.mode) return Response.redirect(`${origin}/pricing/?checkout=pending`, 303);
  const fetched = await stripe(k.key, "GET", `/checkout/sessions/${encodeURIComponent(sessionId)}`, {});
  if (!fetched.ok || !fetched.data) return Response.redirect(`${origin}/pricing/?checkout=pending`, 303);
  const session = fetched.data;
  const refMatches = session.client_reference_id === order.id && (!session.metadata?.order_id || session.metadata.order_id === order.id);
  const projectOk = !session.metadata?.project_id || session.metadata.project_id === order.project_id;
  const tierOk = !session.metadata?.tier_id || session.metadata.tier_id === order.tier_id;
  const settled = session.payment_status === "paid" || session.payment_status === "no_payment_required" || session.status === "complete";
  if (!refMatches || !projectOk || !tierOk || !settled) {
    return Response.redirect(`${origin}/pricing/?checkout=pending`, 303);
  }
  const amountPaid = typeof session.amount_total === "number" ? session.amount_total / 100 : null;
  if (amountPaid === null || amountPaid <= 0 || (session.currency || "").toLowerCase() !== "usd") {
    return Response.redirect(`${origin}/pricing/?checkout=pending`, 303);
  }
  let sub = null;
  if (typeof session.subscription === "string") {
    const subRes = await stripe(k.key, "GET", `/subscriptions/${encodeURIComponent(session.subscription)}`, {});
    if (subRes.ok) sub = subRes.data;
  }
  await grantOrder(env, order, {
    amountUsd: amountPaid,
    paymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : null,
    subscriptionId: typeof session.subscription === "string" ? session.subscription : null,
    customerId: typeof session.customer === "string" ? session.customer : null,
    invoiceId: typeof session.invoice === "string" ? session.invoice : null,
    currentPeriodEnd: sub ? periodEndFrom(sub, order.billing_period) : null,
    email: session.customer_details?.email || session.customer_email || null,
  });
  await recordEvent(
    env,
    "purchase",
    "/api/pay/return",
    {
      tier_id: order.tier_id,
      amount_usd: amountPaid,
      currency: "usd",
      provider: "stripe",
      mode: k.mode,
      order_id: await orderDigest(order.id),
      source: "return",
      project_id: env.SHIPSITE_PROJECT_ID || undefined,
    },
    "",
  );
  return Response.redirect(`${origin}/pricing/?checkout=success&plan=${encodeURIComponent(order.tier_id)}`, 303);
}

async function hmacHex(secret, payload) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function verifyStripeSignature(header, body, secret) {
  const entries = String(header || "")
    .split(",")
    .map((s) => s.trim().split("="));
  let timestamp = null;
  const signatures = [];
  for (const [key, value] of entries) {
    if (key === "t") timestamp = value;
    else if (key === "v1") signatures.push(value);
  }
  if (!timestamp || !signatures.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const expected = await hmacHex(secret, `${timestamp}.${body}`);
  for (const sig of signatures) {
    if (sig.length !== expected.length) continue;
    let diff = 0;
    for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
    if (diff === 0) return true;
  }
  return false;
}

async function alreadyHandled(env, eventId, kind, mode) {
  try {
    const result = await env.DB.prepare(
      "INSERT OR IGNORE INTO shipsite_webhook_events(provider,event_id,kind,mode,received_at) VALUES('stripe',?,?,?,?)",
    )
      .bind(eventId, kind, mode, new Date().toISOString())
      .run();
    return (result.meta?.changes ?? 0) === 0;
  } catch {
    return false;
  }
}

async function findOrderForSession(env, session) {
  const orderId = session?.metadata?.order_id || session?.client_reference_id || "";
  let order = orderId ? await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(orderId).first() : null;
  if (!order && session?.id) {
    order = await env.DB.prepare("SELECT * FROM orders WHERE stripe_session_id=?").bind(session.id).first();
  }
  return order || null;
}

async function handleWebhook(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const mode = envMode(env);
  const secretRaw = mode === "live" ? env.PAYMENT_WEBHOOK_SECRET : env.PAYMENT_TEST_WEBHOOK_SECRET || env.PAYMENT_WEBHOOK_SECRET;
  const secret = typeof secretRaw === "string" ? secretRaw.trim() : "";
  const body = await request.text();
  const signature = (request.headers.get("Stripe-Signature") || "").trim();
  if (!signature || !secret) {
    return json({ error: "invalid_signature" }, 400);
  }
  if (!(await verifyStripeSignature(signature, body, secret))) {
    return json({ error: "invalid_signature" }, 400);
  }
  let event;
  try {
    event = JSON.parse(body);
  } catch {
    return json({ error: "invalid_payload" }, 400);
  }
  const eventId = typeof event?.id === "string" ? event.id : "";
  const kind = typeof event?.type === "string" ? event.type : "";
  if (!eventId || !kind) return json({ ok: true });
  if (await alreadyHandled(env, eventId, kind, mode)) return json({ ok: true, duplicate: true });
  const object = event.data?.object || {};
  const k = keyFor(env);

  try {
    if (kind === "checkout.session.completed" || kind === "checkout.session.async_payment_succeeded") {
      const order = await findOrderForSession(env, object);
      if (!order) return json({ ok: true, ignored: "unknown_order" });
      if (order.mode !== mode) return json({ ok: true, ignored: "mode_mismatch" });
      if (env.SHIPSITE_PROJECT_ID && order.project_id && order.project_id !== env.SHIPSITE_PROJECT_ID) {
        return json({ ok: true, ignored: "project_mismatch" });
      }
      if (object.metadata?.tier_id && object.metadata.tier_id !== order.tier_id) {
        return json({ ok: true, ignored: "tier_mismatch" });
      }
      const paid = object.payment_status === "paid" || object.payment_status === "no_payment_required";
      if (!paid) return json({ ok: true, pending: true });
      const amountPaid = typeof object.amount_total === "number" ? object.amount_total / 100 : null;
      if (amountPaid === null || amountPaid <= 0 || (object.currency || "").toLowerCase() !== "usd") {
        return json({ ok: true, ignored: "amount_mismatch" });
      }
      let sub = null;
      if (typeof object.subscription === "string" && k) {
        const subRes = await stripe(k.key, "GET", `/subscriptions/${encodeURIComponent(object.subscription)}`, {});
        if (subRes.ok) sub = subRes.data;
      }
      await grantOrder(env, order, {
        amountUsd: amountPaid,
        paymentIntentId: typeof object.payment_intent === "string" ? object.payment_intent : null,
        subscriptionId: typeof object.subscription === "string" ? object.subscription : null,
        customerId: typeof object.customer === "string" ? object.customer : null,
        invoiceId: typeof object.invoice === "string" ? object.invoice : null,
        currentPeriodEnd: sub ? periodEndFrom(sub, order.billing_period) : null,
        email: object.customer_details?.email || object.customer_email || null,
      });
      await recordEvent(
        env,
        "purchase",
        "/api/pay/webhook",
        {
          tier_id: order.tier_id,
          amount_usd: amountPaid,
          currency: "usd",
          provider: "stripe",
          mode,
          order_id: await orderDigest(order.id),
          source: "webhook",
          project_id: env.SHIPSITE_PROJECT_ID || undefined,
        },
        "",
      );
      return json({ ok: true });
    }

    if (kind === "invoice.paid") {
      const subId = typeof object.subscription === "string" ? object.subscription : object.subscription?.id;
      const order = subId ? await env.DB.prepare("SELECT * FROM orders WHERE subscription_id=?").bind(subId).first() : null;
      if (!order || order.mode !== mode || order.status !== "paid") return json({ ok: true, ignored: "no_order" });
      const periodEnd = periodEndFrom(object, order.billing_period);
      await env.DB.prepare("UPDATE orders SET current_period_end=?, invoice_id=COALESCE(?,invoice_id), updated_at=? WHERE id=?")
        .bind(periodEnd, typeof object.id === "string" ? object.id : null, new Date().toISOString(), order.id)
        .run();
      await env.DB.prepare("UPDATE plans SET expires_at=MAX(expires_at,?), status='active', updated_at=? WHERE order_id=?")
        .bind(periodEnd, new Date().toISOString(), order.id)
        .run();
      return json({ ok: true });
    }

    if (kind === "customer.subscription.updated" || kind === "customer.subscription.deleted") {
      const subId = typeof object.id === "string" ? object.id : "";
      const order = subId ? await env.DB.prepare("SELECT * FROM orders WHERE subscription_id=?").bind(subId).first() : null;
      if (!order || order.mode !== mode) return json({ ok: true, ignored: "no_order" });
      const periodEnd = periodEndFrom(object, order.billing_period);
      const canceled = kind === "customer.subscription.deleted" || object.status === "canceled" || object.cancel_at_period_end === true;
      const now = Date.now();
      await env.DB.prepare("UPDATE orders SET current_period_end=?, updated_at=? WHERE id=?")
        .bind(periodEnd, new Date().toISOString(), order.id)
        .run();
      if (kind === "customer.subscription.deleted" || (canceled && periodEnd <= now)) {
        await env.DB.prepare("UPDATE plans SET expires_at=MIN(expires_at,?), status=CASE WHEN ?<=? THEN 'canceled' ELSE status END, updated_at=? WHERE order_id=?")
          .bind(kind === "customer.subscription.deleted" ? Math.min(periodEnd, now) : periodEnd, periodEnd, now, new Date().toISOString(), order.id)
          .run();
      } else if (periodEnd > now) {
        await env.DB.prepare("UPDATE plans SET expires_at=MAX(expires_at,?), status='active', updated_at=? WHERE order_id=?")
          .bind(periodEnd, new Date().toISOString(), order.id)
          .run();
      }
      return json({ ok: true });
    }

    if (kind === "charge.refunded" || kind === "refund.created" || kind === "refund.updated") {
      const paymentIntent = kind === "charge.refunded" ? object.payment_intent : object.payment_intent;
      const orderId = object.metadata?.order_id || "";
      let order = orderId ? await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(orderId).first() : null;
      if (!order && paymentIntent) {
        order = await env.DB.prepare("SELECT * FROM orders WHERE payment_intent_id=?").bind(paymentIntent).first();
      }
      if (!order) return json({ ok: true, ignored: "no_order" });
      if (order.mode !== mode) return json({ ok: true, ignored: "mode_mismatch" });
      const refundId = kind === "charge.refunded" ? eventId : object.id || eventId;
      if (await alreadyHandled(env, `refund:${refundId}`, kind, mode)) return json({ ok: true, duplicate: true });
      const refundedUsd =
        kind === "charge.refunded"
          ? (typeof object.amount_refunded === "number" ? object.amount_refunded / 100 : order.amount_paid_usd || order.amount_usd)
          : typeof object.amount === "number"
            ? object.amount / 100
            : order.amount_paid_usd || order.amount_usd;
      const nowIso = new Date().toISOString();
      await env.DB.prepare("UPDATE orders SET status='refunded', refunded_at=?, updated_at=? WHERE id=?").bind(nowIso, nowIso, order.id).run();
      await env.DB.prepare("UPDATE plans SET status='refunded', expires_at=0, updated_at=? WHERE order_id=?").bind(nowIso, order.id).run();
      await recordEvent(
        env,
        "refund",
        "/api/pay/webhook",
        {
          tier_id: order.tier_id,
          amount_usd: refundedUsd,
          currency: "usd",
          provider: "stripe",
          mode,
          order_id: await orderDigest(order.id),
          project_id: env.SHIPSITE_PROJECT_ID || undefined,
        },
        "",
      );
      return json({ ok: true });
    }

    return json({ ok: true, ignored: "unhandled_event" });
  } catch (error) {
    console.warn("webhook_error", String((error && error.message) || error).slice(0, 200));
    return json({ error: "webhook_processing_failed" }, 500);
  }
}

async function handlePortal(request, env, url) {
  if (request.method !== "GET" && request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const session = await readSession(request, env);
  const k = keyFor(env);
  if (!k) {
    return htmlOrJson(request, 503, "payment_not_configured", "Billing portal is not connected", "<p>Billing management is not connected yet.</p>");
  }
  if (!session) {
    const start = "/api/auth/google/start?next=" + encodeURIComponent(url.pathname);
    if (wantsHtml(request)) return new Response(null, { status: 302, headers: { Location: start, "Cache-Control": "no-store" } });
    return json({ error: "not_signed_in", signIn: start }, 401);
  }
  const row = await env.DB.prepare(
    "SELECT customer_id FROM orders WHERE user_sub=? AND customer_id IS NOT NULL AND customer_id<>'' ORDER BY updated_at DESC LIMIT 1",
  )
    .bind(session.user_sub)
    .first()
    .catch(() => null);
  if (!row?.customer_id) {
    return htmlOrJson(
      request,
      404,
      "no_subscription",
      "No subscription to manage",
      "<p>This account has no paid subscription on record. If you paid with another email, sign in with that email or contact us.</p>",
    );
  }
  const created = await stripe(k.key, "POST", "/billing_portal/sessions", {
    customer: row.customer_id,
    return_url: `${url.origin}/pricing/`,
  });
  if (!created.ok || !created.data?.url) {
    return htmlOrJson(request, 502, "portal_unavailable", "Billing portal unavailable", "<p>The billing portal could not be opened. Please try again in a moment.</p>");
  }
  return new Response(null, { status: 303, headers: { Location: created.data.url, "Cache-Control": "no-store" } });
}

export async function handlePayRequest(request, env, ctx, url) {
  const resolvedUrl = url instanceof URL ? url : new URL(request.url);
  const pathname = resolvedUrl.pathname.replace(/\/+$/, "") || "/";
  try {
    const session = await readSession(request, env);
    if (pathname === "/api/pay/status" && request.method === "GET") return await handlePayStatus(env);
    if (pathname === "/api/pay/plan" && request.method === "GET") return await handlePayPlan(request, env);
    if (pathname === "/api/pay/checkout") return await handleCheckout(request, env, ctx, resolvedUrl, session);
    if (pathname === "/api/pay/return" && request.method === "GET") return await handleReturn(request, env, ctx, resolvedUrl);
    if (pathname === "/api/pay/webhook") return await handleWebhook(request, env);
    if (pathname === "/api/pay/portal") return await handlePortal(request, env, resolvedUrl);
    if (pathname === "/api/pay/config" && request.method === "GET") {
      const k = keyFor(env);
      return json({ ready: Boolean(k), mode: k ? k.mode : "setup", plans: PAID_TIER_IDS });
    }
    return wantsHtml(request)
      ? htmlPage("Not found", "<p>That address does not exist on this site.</p>", 404)
      : json({ error: "not_found" }, 404);
  } catch (error) {
    console.warn("pay_api_error", String((error && error.message) || error).slice(0, 200));
    return json({ error: "server_error" }, 500);
  }
}
