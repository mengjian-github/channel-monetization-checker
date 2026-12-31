import React from "react";
import config from "@/lib/site-config.json";
import home from "@/content/home.json";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { SectionBlock, type RichSection } from "./rich";
import { YppTool } from "./YppTool";
import { uiStringsFor } from "@/lib/ui-strings";

const TONES: Record<string, "white" | "band" | "yellow"> = {
  answer: "white",
  tool: "band",
  "cannot-read": "yellow",
  "two-thresholds": "band",
  "worked-examples": "white",
  faq: "band",
};

export default function HomePage() {
  const c = home as unknown as {
    h1?: string;
    heroText?: string;
    ctas?: { label: string; href: string; primary?: boolean }[];
    sections?: RichSection[];
  };
  const cfg = config as unknown as Record<string, unknown>;
  const t = uiStringsFor("en");
  const sections = c.sections ?? [];
  const ctas = c.ctas ?? [];
  const check = ctas.find((x) => x.primary) ?? { label: t.backToTool, href: "#check" };
  const secondary = ctas.find((x) => !x.primary);
  return (
    <>
      <a className="ss-skip" href="#main">
        {t.skipToContent}
      </a>
      <SiteHeader config={cfg} route="/" />
      <main id="main">
        <section className="home-hero" aria-labelledby="home-h1">
          <div className="home-hero-inner">
            <h1 id="home-h1">{c.h1 ?? "YouTube Monetization Checker"}</h1>
            <YppTool />
          </div>
        </section>

        {sections.map((s, i) => (
          <SectionBlock key={s.id ?? i} section={s} tone={TONES[s.id ?? ""] ?? (i % 2 === 0 ? "white" : "band")} />
        ))}

        <section className="cmc-closing">
          <div className="cmc-closing-inner">
            <p>The bar doubles on 1 February 2027. Check where your channel stands today.</p>
            <div className="cmc-closing-actions">
              <a className="ss-primary" href="#check">
                {check.label}
              </a>
            </div>
          </div>
        </section>
        {secondary ? (
          <section className="cmc-section ss-section">
            <div className="cmc-inner">
              <p className="cmc-cta-row">
                <a className="ss-secondary" href={secondary.href}>
                  {secondary.label}
                </a>
              </p>
            </div>
          </section>
        ) : null}
      </main>
      <SiteFooter config={cfg} />
    </>
  );
}
