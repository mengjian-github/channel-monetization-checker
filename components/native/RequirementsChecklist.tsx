"use client";

import React, { useState } from "react";
import siteConfig from "@/lib/site-config.json";
import pageContent from "@/content/youtube-monetization-requirements.json";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { SectionBlock, RichFaqBlock, Inline, type RichFaq, type RichSection } from "./rich";
import { uiStringsFor } from "@/lib/ui-strings";

type GuideCta = { label?: string; href?: string };

type GuideContent = {
  h1: string;
  heroText: string;
  ctas?: (GuideCta | string)[];
  sections: RichSection[];
  faq?: RichFaq[];
};

type RequirementKey = "subs" | "uploads" | "hours" | "shorts";
type DoorId = "fan" | "ad-now" | "ad-2027";
type Raw = Record<RequirementKey, string>;
type Parsed = Record<RequirementKey, number | null | "invalid">;

type Door = {
  id: DoorId;
  title: string;
  shortTitle: string;
  subs: number;
  uploads: number | null;
  hours: number;
  shorts: number;
};

type Requirement = {
  key: RequirementKey;
  label: string;
  window: string;
  hint: string;
  thresholds: Record<DoorId, number | null>;
};

const EMPTY: Raw = { subs: "", uploads: "", hours: "", shorts: "" };
const EXAMPLE: Raw = { subs: "860", uploads: "2", hours: "2400", shorts: "800000" };

const fmt = (n: number) => new Intl.NumberFormat("en-US").format(Math.round(n));
const fmtCompact = (n: number) => {
  if (n >= 1_000_000) {
    const m = n / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  return fmt(n);
};

function parseNum(v: string): number | null | "invalid" {
  const t = String(v ?? "").replace(/[,\s_]/g, "");
  if (t === "") return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) return "invalid";
  return n;
}

const DOORS: Door[] = [
  {
    id: "fan",
    title: "Fan funding, now",
    shortTitle: "Fan funding now",
    subs: 500,
    uploads: 3,
    hours: 3000,
    shorts: 3_000_000,
  },
  {
    id: "ad-now",
    title: "Ad revenue, now",
    shortTitle: "Ad revenue now",
    subs: 1000,
    uploads: null,
    hours: 4000,
    shorts: 10_000_000,
  },
  {
    id: "ad-2027",
    title: "Ad revenue, from 1 February 2027",
    shortTitle: "Ad revenue from 1 Feb 2027",
    subs: 1000,
    uploads: null,
    hours: 8000,
    shorts: 20_000_000,
  },
];

const REQUIREMENTS: Requirement[] = [
  {
    key: "subs",
    label: "Subscribers",
    window: "No window",
    hint: "Public subscriber count",
    thresholds: { fan: 500, "ad-now": 1000, "ad-2027": 1000 },
  },
  {
    key: "uploads",
    label: "Public uploads",
    window: "90 days",
    hint: "Public videos and Shorts published",
    thresholds: { fan: 3, "ad-now": null, "ad-2027": null },
  },
  {
    key: "hours",
    label: "Public watch hours",
    window: "365 days",
    hint: "Long-form public watch time",
    thresholds: { fan: 3000, "ad-now": 4000, "ad-2027": 8000 },
  },
  {
    key: "shorts",
    label: "Public Shorts views",
    window: "90 days",
    hint: "Views on public Shorts",
    thresholds: { fan: 3_000_000, "ad-now": 10_000_000, "ad-2027": 20_000_000 },
  },
];

const FIELD_NAMES: Record<RequirementKey, string> = {
  subs: "subscribers",
  uploads: "public uploads",
  hours: "watch hours",
  shorts: "Shorts views",
};

function formatThreshold(key: RequirementKey, value: number): string {
  return key === "shorts" ? fmtCompact(value) : fmt(value);
}

function requirementStatus(
  key: RequirementKey,
  value: number | null | "invalid",
  threshold: number | null,
): { met: boolean | null; text: string } {
  if (threshold == null) return { met: null, text: "Not required at this level" };
  if (value == null || value === "invalid") return { met: null, text: "Enter a figure" };
  if (value >= threshold) return { met: true, text: "Met" };
  const gap = threshold - value;
  if (key === "subs") return { met: false, text: `Gap: ${fmt(gap)} more subscribers` };
  if (key === "uploads") return { met: false, text: `Gap: ${fmt(gap)} more public uploads` };
  if (key === "hours") return { met: false, text: `Gap: ${fmt(gap)} more watch hours` };
  return { met: false, text: `Gap: ${fmtCompact(gap)} more Shorts views` };
}

function scoreDoor(door: Door, n: Parsed): { verdict: "pass" | "fail" | "unknown"; gap: string } {
  const needs: RequirementKey[] = ["subs"];
  if (door.uploads != null) needs.push("uploads");
  needs.push("hours", "shorts");
  const unknownNeeded = needs.filter((k) => n[k] == null || n[k] === "invalid");

  if (unknownNeeded.length > 0) {
    const names = unknownNeeded.map((k) => FIELD_NAMES[k]);
    return {
      verdict: "unknown",
      gap: `Unknown — enter ${names.join(", ")} to score this door.`,
    };
  }

  const s = n.subs as number;
  const h = n.hours as number;
  const sh = n.shorts as number;
  const u = door.uploads != null ? (n.uploads as number) : null;
  const subsOk = s >= door.subs;
  const uploadsOk = u == null ? true : u >= (door.uploads as number);
  const hoursOk = h >= door.hours;
  const shortsOk = sh >= door.shorts;
  const pass = subsOk && uploadsOk && (hoursOk || shortsOk);

  const parts: string[] = [];
  if (!subsOk) parts.push(`${fmt(door.subs - s)} more subscribers`);
  if (u != null && !uploadsOk) parts.push(`${(door.uploads as number) - u} more public uploads`);
  if (!hoursOk && !shortsOk) {
    parts.push(`${fmt(door.hours - h)} more watch hours or ${fmtCompact(door.shorts - sh)} more Shorts views`);
  }

  return {
    verdict: pass ? "pass" : "fail",
    gap: pass ? "Every requirement for this door is met." : `Gap: ${parts.join(", ")}.`,
  };
}

export function RequirementsChecklist() {
  const [raw, setRaw] = useState<Raw>(EXAMPLE);
  const [announcement, setAnnouncement] = useState(
    "The worked example is loaded. Replace any figure with your own.",
  );

  const parsed: Parsed = {
    subs: parseNum(raw.subs),
    uploads: parseNum(raw.uploads),
    hours: parseNum(raw.hours),
    shorts: parseNum(raw.shorts),
  };
  const allValid = REQUIREMENTS.every((r) => typeof parsed[r.key] === "number");

  function setField(key: RequirementKey, value: string) {
    setRaw((prev) => ({ ...prev, [key]: value }));
    setAnnouncement("Figures updated. Compare each row with the three doors below.");
  }

  function loadExample() {
    setRaw(EXAMPLE);
    setAnnouncement(
      "Worked example loaded: 860 subscribers, 2 uploads, 2,400 watch hours, 800,000 Shorts views.",
    );
  }

  function clearFields() {
    setRaw(EMPTY);
    setAnnouncement("Enter all four figures from YouTube Studio → Earn.");
  }

  return (
    <div
      className="ss-tool ypp-tool"
      data-state={allValid ? "ready" : "idle"}
      data-tool-output
      style={{ maxWidth: "100%", overflowWrap: "anywhere" }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "12px",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: "12px",
        }}
      >
        <p style={{ margin: 0, fontWeight: 600 }}>
          Edit the four figures below. Each card compares that row with fan funding now, ad revenue now and ad revenue from 1 February 2027.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          <button type="button" className="ss-secondary" onClick={loadExample}>
            Load worked example
          </button>
          <button type="button" className="ss-secondary" onClick={clearFields}>
            Clear
          </button>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))",
          gap: "12px",
        }}
      >
        {REQUIREMENTS.map((req) => (
          <div
            key={req.key}
            style={{
              border: "2px solid var(--line, #17181C)",
              borderRadius: "var(--radius-sm, 9px)",
              padding: "12px",
              minWidth: 0,
              background: "var(--surface, #FFFFFF)",
            }}
          >
            <label className="ss-field-label" htmlFor={`rc-${req.key}`}>
              {req.label} <span style={{ fontWeight: 500 }}>({req.window})</span>
            </label>
            <div className="ss-field-control" style={{ marginTop: "6px" }}>
              <input
                id={`rc-${req.key}`}
                name={req.key}
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                placeholder="0"
                value={raw[req.key]}
                onChange={(e) => setField(req.key, e.target.value)}
                style={{ width: "100%", boxSizing: "border-box" }}
              />
            </div>
            <p style={{ margin: "6px 0 8px", fontSize: "14px" }}>{req.hint}</p>
            <div style={{ display: "grid", gap: "6px" }}>
              {DOORS.map((door) => {
                const threshold = req.thresholds[door.id];
                const status = requirementStatus(req.key, parsed[req.key], threshold);
                return (
                  <div
                    key={door.id}
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: "4px 8px",
                      alignItems: "baseline",
                      justifyContent: "space-between",
                      fontSize: "14px",
                      minWidth: 0,
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>{door.shortTitle}</span>
                    <span>
                      {threshold == null
                        ? "Not required"
                        : `Needs ${formatThreshold(req.key, threshold)}`}
                    </span>
                    <span style={{ color: status.met === true ? "#0E6B45" : undefined }}>
                      {status.text}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div style={{ marginTop: "16px" }}>
        <h3 style={{ margin: "0 0 8px" }}>Your result against each door</h3>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))",
            gap: "12px",
          }}
        >
          {DOORS.map((door) => {
            const result = scoreDoor(door, parsed);
            return (
              <div
                key={door.id}
                className="ypp-door"
                style={{ padding: "12px", minWidth: 0 }}
              >
                <div
                  className="ypp-door-head"
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "8px",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <h3 style={{ margin: 0 }}>{door.title}</h3>
                  <span
                    className="ypp-verdict"
                    data-v={result.verdict}
                    style={{ fontSize: "24px" }}
                  >
                    {result.verdict === "pass"
                      ? "Pass"
                      : result.verdict === "fail"
                        ? "Fail"
                        : "Unknown"}
                  </span>
                </div>
                <p className="ypp-gap" style={{ margin: "8px 0 0" }}>
                  {result.gap}
                </p>
              </div>
            );
          })}
        </div>
        <p style={{ margin: "12px 0 0" }}>
          <a className="ss-secondary" href="/">
            Open the home checker with your four figures
          </a>
        </p>
      </div>

      <p className="ypp-status" role="status" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}

const PATH = "/youtube-monetization-requirements/";
const c = pageContent as unknown as GuideContent;

export default function RequirementsChecklistPage() {
  const t = uiStringsFor("en");
  const cfg = siteConfig as unknown as Record<string, unknown>;
  const ctas: GuideCta[] = (c.ctas ?? [])
    .map((x) => (typeof x === "string" ? { label: x, href: "/" } : x))
    .filter((x) => Boolean(x.href));

  return (
    <>
      <a className="ss-skip" href="#main">
        {t.skipToContent}
      </a>
      <SiteHeader config={cfg as never} route={PATH} />
      <main id="main">
        <section className="pg-hero">
          <div className="cmc-inner">
            <h1>{c.h1}</h1>
            <p className="pg-lede">
              <Inline text={c.heroText} />
            </p>
          </div>
        </section>

        <section className="cmc-section cmc-tone-band" id="requirements-checklist">
          <div className="cmc-inner">
            <h2>Editable requirements checklist</h2>
            <RequirementsChecklist />
          </div>
        </section>

        {c.sections.map((s, i) => (
          <SectionBlock key={s.id ?? i} section={s} tone={i % 2 === 0 ? "white" : "band"} />
        ))}

        {c.faq?.length ? (
          <section className="cmc-section cmc-band" id="faq">
            <div className="cmc-inner">
              <h2>Questions</h2>
              <RichFaqBlock faq={c.faq} />
            </div>
          </section>
        ) : null}

        <section className="cmc-closing">
          <div className="cmc-closing-inner">
            <div className="cmc-closing-actions">
              {(ctas.length ? ctas : [{ label: t.backToTool, href: "/" }]).map((cta, i) => (
                <a key={i} className={i === 0 ? "ss-primary" : "ss-secondary"} href={cta.href}>
                  {cta.label}
                </a>
              ))}
              <a className="ss-secondary" href="/pricing/">
                See the paid tracker
              </a>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter config={cfg as never} route={PATH} />
    </>
  );
}
