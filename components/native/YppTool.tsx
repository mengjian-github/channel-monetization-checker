"use client";

import React, { useEffect, useState } from "react";

const fmt = (n: number) => new Intl.NumberFormat("en-US").format(Math.round(n));
const fmtCompact = (n: number) => {
  if (n >= 1_000_000) {
    const m = n / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  return fmt(n);
};
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

type Raw = { subs: string; uploads: string; hours: string; shorts: string; growth: string };
const EMPTY: Raw = { subs: "", uploads: "", hours: "", shorts: "", growth: "" };
const STORE_KEY = "cmc:saved-channel";
const REQUIRED: (keyof Raw)[] = ["subs", "uploads", "hours", "shorts"];
const FIELD_NAMES: Record<string, string> = {
  subs: "subscribers",
  uploads: "public uploads",
  hours: "watch hours",
  shorts: "Shorts views",
};

function parseNum(v: string): number | null | "invalid" {
  const t = String(v ?? "").replace(/[,\s_]/g, "");
  if (t === "") return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) return "invalid";
  return n;
}

type Door = {
  id: string;
  title: string;
  rule: string;
  subs: number;
  uploads: number | null;
  hours: number;
  shorts: number;
  maxHours: number;
  maxShorts: number;
  metricLabel: string;
};

const DOORS: Door[] = [
  {
    id: "fan",
    title: "Fan funding, now",
    rule: "500 subscribers · 3 public uploads in 90 days · 3,000 public watch hours or 3M Shorts views in 90 days",
    subs: 500,
    uploads: 3,
    hours: 3000,
    shorts: 3_000_000,
    maxHours: 3000,
    maxShorts: 3_000_000,
    metricLabel: "3,000 hours / 3M Shorts",
  },
  {
    id: "ad-now",
    title: "Ad revenue, now",
    rule: "1,000 subscribers · 4,000 public watch hours or 10M Shorts views in 365 days",
    subs: 1000,
    uploads: null,
    hours: 4000,
    shorts: 10_000_000,
    maxHours: 8000,
    maxShorts: 20_000_000,
    metricLabel: "same scale as 2027 (0–8,000 hours / 0–20M Shorts)",
  },
  {
    id: "ad-2027",
    title: "Ad revenue, from 1 February 2027",
    rule: "1,000 subscribers · 8,000 public watch hours or 20M Shorts views in 365 days",
    subs: 1000,
    uploads: null,
    hours: 8000,
    shorts: 20_000_000,
    maxHours: 8000,
    maxShorts: 20_000_000,
    metricLabel: "0–8,000 hours / 0–20M Shorts",
  },
];

type DoorResult = {
  id: string;
  title: string;
  rule: string;
  verdict: "pass" | "fail" | "unknown";
  gap: string;
  bar: { pct: number; tickPct: number; maxLabel: string; valueLabel: string; aria: string } | null;
};

type Result = { doors: DoorResult[]; prediction: string | null };

function scoreDoor(door: Door, n: Record<keyof Raw, number | null | "invalid">, missingRequired: string[]): DoorResult {
  const subs = n.subs;
  const uploads = n.uploads;
  const hours = n.hours;
  const shorts = n.shorts;
  const needs: string[] = ["subs"];
  if (door.uploads != null) needs.push("uploads");
  needs.push("hours", "shorts");
  const unknownNeeded = needs.filter((k) => n[k as keyof Raw] == null || n[k as keyof Raw] === "invalid");

  // bar (hours preferred when present, otherwise Shorts)
  let bar: DoorResult["bar"] = null;
  const useHours = typeof hours === "number" && (hours > 0 || shorts == null || typeof shorts !== "number");
  const value = useHours ? (typeof hours === "number" ? hours : null) : typeof shorts === "number" ? shorts : null;
  if (value != null) {
    const max = useHours ? door.maxHours : door.maxShorts;
    const pct = Math.max(0, Math.min(100, (value / max) * 100));
    const tickPct = Math.max(0, Math.min(100, ((useHours ? door.hours : door.shorts) / max) * 100));
    const maxText = useHours ? (door.maxHours >= 3000 ? `${fmt(door.maxHours)} hours` : `${fmt(door.maxHours)} hours`) : `${fmtCompact(door.maxShorts)} Shorts views`;
    const valueText = useHours ? `${fmt(value)} watch hours` : `${fmtCompact(value)} Shorts views`;
    bar = {
      pct,
      tickPct,
      maxLabel: maxText,
      valueLabel: valueText,
      aria: `${door.title}: ${valueText} of ${maxText}`,
    };
  }

  if (unknownNeeded.length > 0) {
    const names = unknownNeeded.map((k) => FIELD_NAMES[k] ?? k);
    return {
      id: door.id,
      title: door.title,
      rule: door.rule,
      verdict: "unknown",
      gap: `Unknown — enter ${names.join(", ")} to score this door.`,
      bar,
    };
  }

  const s = subs as number;
  const h = hours as number;
  const sh = shorts as number;
  const u = door.uploads != null ? (uploads as number) : null;
  const subsOk = s >= door.subs;
  const uploadsOk = u == null ? true : u >= (door.uploads as number);
  const hoursOk = h >= door.hours;
  const shortsOk = sh >= door.shorts;
  const pass = subsOk && uploadsOk && (hoursOk || shortsOk);

  const parts: string[] = [];
  if (!subsOk) parts.push(`${fmt(door.subs - s)} more subscribers`);
  if (u != null && !uploadsOk) parts.push(`${(door.uploads as number) - u} more public uploads`);
  if (!hoursOk && !shortsOk) {
    parts.push(
      `${fmt(door.hours - h)} more watch hours or ${fmtCompact(door.shorts - sh)} more Shorts views`,
    );
  }
  const gap = pass
    ? "Every requirement for this door is met."
    : `Gap: ${parts.join(", ")}.`;

  return {
    id: door.id,
    title: door.title,
    rule: door.rule,
    verdict: pass ? "pass" : "fail",
    gap,
    bar,
  };
}

function compute(raw: Raw): { result: Result | null; missing: string[] } {
  const n: Record<keyof Raw, number | null | "invalid"> = {
    subs: parseNum(raw.subs),
    uploads: parseNum(raw.uploads),
    hours: parseNum(raw.hours),
    shorts: parseNum(raw.shorts),
    growth: parseNum(raw.growth),
  };
  const missing = REQUIRED.filter((k) => n[k] == null || n[k] === "invalid");
  if (missing.length > 0) return { result: null, missing };
  const doors = DOORS.map((d) => scoreDoor(d, n, missing));
  let prediction: string | null = null;
  const subs = n.subs as number;
  const growth = typeof n.growth === "number" ? n.growth : null;
  if (growth != null && growth > 0) {
    if (subs >= 1000) {
      prediction = "At your subscriber count, the 1,000-subscriber requirement is already met.";
    } else {
      const weeks = (1000 - subs) / growth;
      if (weeks > 520) {
        prediction = `At +${fmt(growth)} subscribers a week, 1,000 subscribers is more than ten years away.`;
      } else {
        const d = new Date(Date.now() + weeks * 7 * 86400000);
        prediction = `At +${fmt(growth)} subscribers a week, you would pass 1,000 subscribers around ${MONTHS[d.getMonth()]} ${d.getFullYear()}. Arithmetic at today's pace, not a promise.`;
      }
    }
  }
  return { result: { doors, prediction }, missing };
}

export function YppTool() {
  const [raw, setRaw] = useState<Raw>(EMPTY);
  const [state, setState] = useState<"idle" | "ready" | "working" | "success" | "error">("idle");
  const [result, setResult] = useState<Result | null>(null);
  const [message, setMessage] = useState("Enter the four numbers from YouTube Studio → Earn to check all three doors.");
  const [saved, setSaved] = useState<Raw | null>(null);
  const [savedNote, setSavedNote] = useState("");

  useEffect(() => {
    try {
      const s = localStorage.getItem(STORE_KEY);
      if (s) {
        const parsed = JSON.parse(s) as Raw;
        if (parsed && typeof parsed.subs === "string") setSaved(parsed);
      }
    } catch {
      /* storage unavailable */
    }
  }, []);

  const missingNow = REQUIRED.filter((k) => {
    const v = parseNum(raw[k]);
    return v == null || v === "invalid";
  });
  const ready = missingNow.length === 0;

  function setField(key: keyof Raw, value: string) {
    const next = { ...raw, [key]: value };
    setRaw(next);
    setSavedNote("");
    if (state === "success") {
      const { result: r, missing } = compute(next);
      if (r) {
        setResult(r);
        setMessage("Three doors checked against your four figures. No login, no limit, stored nowhere.");
      } else {
        setResult(null);
        setState("error");
        setMessage(`Still needed: ${missing.map((k) => FIELD_NAMES[k]).join(", ")}.`);
      }
    } else if (state === "error" && missingNow.length === 0) {
      setState("idle");
      setMessage("Ready when you are. Press Check my channel.");
    }
  }

  function run(values: Raw) {
    const { result: r, missing } = compute(values);
    if (!r) {
      setState("error");
      setResult(null);
      setMessage(`Still needed: ${missing.map((k) => FIELD_NAMES[k]).join(", ")}.`);
      const firstId = `ypp-${missing[0]}`;
      const el = typeof document !== "undefined" ? document.getElementById(firstId) : null;
      if (el instanceof HTMLInputElement) el.focus();
      return;
    }
    setState("working");
    setMessage("Checking your numbers against today's thresholds and the 1 February 2027 thresholds…");
    window.setTimeout(() => {
      setResult(r);
      setState("success");
      setMessage("Three doors checked against your four figures. No login, no limit, stored nowhere.");
    }, 120);
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (state === "working") return;
    if (!ready) {
      run(raw);
      return;
    }
    if (result) {
      const { result: r } = compute(raw);
      if (r) {
        setResult(r);
        setState("success");
        return;
      }
    }
    run(raw);
  }

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(raw));
      setSaved(raw);
      setSavedNote("Saved on this device.");
    } catch {
      setSavedNote("This browser would not store it.");
    }
  }

  function load() {
    if (!saved) return;
    setRaw(saved);
    setSavedNote("Loaded the saved channel.");
    const { result: r } = compute(saved);
    if (r) {
      setResult(r);
      setState("success");
      setMessage("Three doors checked against your four figures. No login, no limit, stored nowhere.");
    }
  }

  const buttonLabel =
    state === "working"
      ? "Checking…"
      : !ready
        ? `Enter ${missingNow.map((k) => FIELD_NAMES[k]).join(", ")}`
        : "Check my channel";

  return (
    <div
      id="check"
      className="ss-tool ypp-tool"
      data-capability="subscriber-date-weeks"
      data-operation="check"
      data-state={state}
    >
      <form onSubmit={onSubmit} noValidate aria-label="YouTube Partner Program self-check">
        <div className="ypp-form">
          <div className="ypp-field ss-field-control">
            <label className="ss-field-label" htmlFor="ypp-subs">
              Subscribers
            </label>
            <input
              id="ypp-subs"
              name="subscribers"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              placeholder="0"
              value={raw.subs}
              onChange={(e) => setField("subs", e.target.value)}
            />
            <span className="ypp-hint">Public subscriber count</span>
          </div>
          <div className="ypp-field ss-field-control">
            <label className="ss-field-label" htmlFor="ypp-uploads">
              Public uploads (90 days)
            </label>
            <input
              id="ypp-uploads"
              name="uploads"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              placeholder="0"
              value={raw.uploads}
              onChange={(e) => setField("uploads", e.target.value)}
            />
            <span className="ypp-hint">Videos and Shorts published</span>
          </div>
          <div className="ypp-field ss-field-control">
            <label className="ss-field-label" htmlFor="ypp-hours">
              Watch hours (365 days)
            </label>
            <input
              id="ypp-hours"
              name="watchHours"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              placeholder="0"
              value={raw.hours}
              onChange={(e) => setField("hours", e.target.value)}
            />
            <span className="ypp-hint">Public watch hours</span>
          </div>
          <div className="ypp-field ss-field-control">
            <label className="ss-field-label" htmlFor="ypp-shorts">
              Shorts views (90 days)
            </label>
            <input
              id="ypp-shorts"
              name="shortsViews"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              placeholder="0"
              value={raw.shorts}
              onChange={(e) => setField("shorts", e.target.value)}
            />
            <span className="ypp-hint">Public Shorts views</span>
          </div>
          <div className="ypp-field ypp-field-wide ss-field-control">
            <label className="ss-field-label" htmlFor="ypp-growth">
              Subscribers gained per week (optional — only adds a date)
            </label>
            <input
              id="ypp-growth"
              name="growthPerWeek"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              placeholder="e.g. 25"
              value={raw.growth}
              onChange={(e) => setField("growth", e.target.value)}
            />
            <span className="ypp-hint">Used for the date estimate, nothing else</span>
          </div>
        </div>
        <div className="ypp-actions">
          <button
            type="submit"
            className="ss-primary"
            data-jtbd-action="check"
            aria-disabled={!ready || state === "working" ? "true" : undefined}
            aria-busy={state === "working" ? "true" : undefined}
          >
            {buttonLabel}
          </button>
          {saved ? (
            <button type="button" className="ss-secondary" onClick={load}>
              Load saved channel
            </button>
          ) : null}
          <span className="ypp-actions-note">Free, no login, no check limit.</span>
        </div>
      </form>

      <p className="ypp-status" role="status" aria-live="polite">
        {message}
      </p>

      {result && state === "success" ? (
        <div className="ypp-result" data-state={state} data-tool-output>
          <div className="ypp-doors">
            {result.doors.map((d) => (
              <div className="ypp-door" key={d.id}>
                <div className="ypp-door-head">
                  <h3>{d.title}</h3>
                  <span className="ypp-verdict" data-v={d.verdict}>
                    {d.verdict === "pass" ? "Pass" : d.verdict === "fail" ? "Fail" : "Unknown"}
                  </span>
                </div>
                <p className="ypp-threshold">{d.rule}</p>
                <p className="ypp-gap">{d.gap}</p>
                {d.bar ? (
                  <div>
                    <div className="ypp-bar" role="img" aria-label={d.bar.aria}>
                      <span className="ypp-bar-fill" style={{ width: `${d.bar.pct}%` }} />
                      <span className="ypp-bar-tick" style={{ left: `${d.bar.tickPct}%` }} />
                    </div>
                    <div className="ypp-bar-scale" aria-hidden="true">
                      <span>0</span>
                      <span>{d.bar.valueLabel}</span>
                      <span>{d.bar.maxLabel}</span>
                    </div>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
          {result.prediction ? <p className="ypp-date">{result.prediction}</p> : null}
          <div className="ypp-result-actions">
            <button type="button" className="ss-secondary" onClick={save}>
              Save this channel on this device
            </button>
            <a className="ss-secondary" href="/pricing/">
              See what the paid tracker adds
            </a>
            {savedNote ? <span className="ypp-saved-note">{savedNote}</span> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
