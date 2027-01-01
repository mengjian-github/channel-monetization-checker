import React from "react";
import config from "@/lib/site-config.json";
import content from "@/content/youtube-monetization-tracker.json";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { SectionBlock, RichFaqBlock, Inline, type RichFaq, type RichSection } from "./rich";
import { TrackerTool } from "./TrackerTool";
import { WeeklyLog } from "./WeeklyLog";
import { uiStringsFor } from "@/lib/ui-strings";

type PageCta = { label?: string; href?: string; primary?: boolean };

type TrackerPageContent = {
  h1: string;
  heroText: string;
  ctas?: (PageCta | string)[];
  sections: RichSection[];
  faq?: RichFaq[];
};

const c = content as unknown as TrackerPageContent;
const PATH = "/youtube-monetization-tracker/";

export default function YoutubeTrackerPage() {
  const t = uiStringsFor("en");
  const cfg = config as unknown as Record<string, unknown>;
  const ctas: PageCta[] = (c.ctas ?? [])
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

        {c.sections.map((s, i) => (
          <SectionBlock key={s.id ?? i} section={s} tone={i % 2 === 0 ? "white" : "band"}>
            {s.id === "tracker" ? <TrackerTool /> : null}
            {s.id === "weekly-log" ? <WeeklyLog /> : null}
          </SectionBlock>
        ))}

        {c.faq?.length ? (
          <section className="cmc-section cmc-tone-band" id="faq">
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
