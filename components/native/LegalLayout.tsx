import React from "react";
import config from "@/lib/site-config.json";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { SectionBlock, Inline, type RichSection } from "./rich";
import { uiStringsFor } from "@/lib/ui-strings";

export type LegalContent = {
  h1: string;
  heroText: string;
  sections: RichSection[];
};

export default function LegalLayout({
  route,
  c,
  variant,
}: {
  route: string;
  c: LegalContent;
  variant: "privacy" | "terms" | "cookies" | "refund";
}) {
  const cfg = config as unknown as Record<string, unknown>;
  const t = uiStringsFor("en");
  const toc = c.sections.filter((s) => s.id && s.title);
  return (
    <>
      <a className="ss-skip" href="#main">
        {t.skipToContent}
      </a>
      <SiteHeader config={cfg as never} route={route} />
      <main id="main">
        <section className={`pg-hero pg-hero-${variant}`}>
          <div className="cmc-inner pg-hero-narrow">
            <h1>{c.h1}</h1>
            <p className="pg-lede">
              <Inline text={c.heroText} />
            </p>
            {toc.length > 2 ? (
              <nav className="pg-toc" aria-label={c.h1}>
                <ul>
                  {toc.map((s) => (
                    <li key={s.id}>
                      <a href={`#${s.id}`}>{s.title}</a>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
          </div>
        </section>
        <article>
          {c.sections.map((s, i) => (
            <SectionBlock key={s.id ?? i} section={s} tone={i % 2 === 0 ? "white" : "band"} />
          ))}
        </article>
        <section className="pg-legal-end">
          <div className="cmc-inner pg-hero-narrow">
            <a className="pg-btn pg-btn-primary" href="/">
              Check a channel
            </a>
            <a className="pg-text-link" href="/contact/">
              Contact the site
            </a>
          </div>
        </section>
      </main>
      <SiteFooter config={cfg as never} />
    </>
  );
}
