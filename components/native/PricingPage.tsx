import React from "react";
import config from "@/lib/site-config.json";
import content from "@/content/pricing.json";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import PricingPlans from "./PricingPlans";
import { SectionBlock, RichText, RichFaqBlock, RichTableBlock, type RichFaq, type RichTable, type RichSection } from "./rich";

type PricingContent = {
  h1: string;
  heroText: string;
  sections: RichSection[];
  faq?: RichFaq[];
  faqTable?: RichTable;
};

const c = content as unknown as PricingContent;

export default function PricingPage() {
  const t = uiStringsFor("en");
  let bandIndex = 0;
  return (
    <>
      <a className="ss-skip" href="#main">
        {t.skipToContent}
      </a>
      <SiteHeader config={config as never} route="/pricing/" />
      <main id="main">
        <section className="pg-hero pg-hero-pricing">
          <div className="cmc-inner">
            <h1>{c.h1}</h1>
            <p className="pg-lede">{c.heroText}</p>
          </div>
        </section>

        {c.sections.map((s, i) => {
          if (s.id === "plans") {
            return (
              <section className="cmc-section cmc-band" key={s.id ?? i} id={s.id ?? "plans"}>
                <div className="cmc-inner">
                  {s.title ? <h2>{s.title}</h2> : null}
                  {s.body ? <p className="cmc-lede">{s.body}</p> : null}
                  <PricingPlans />
                  {s.items?.length ? (
                    <ul className="cmc-items pricing-tier-notes">
                      {s.items.map((it, k) => (
                        <li key={k}>
                          {it.title ? <h3>{it.title}</h3> : null}
                          {it.body ? <p>{it.body}</p> : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <p className="pricing-compare-note">
                    Prices in USD. Cancel anytime from the billing portal; the{" "}
                    <a href="/refund/">refund policy</a> covers the rest.
                  </p>
                </div>
              </section>
            );
          }
          const tone = bandIndex % 2 === 0 ? "white" : "band";
          bandIndex += 1;
          return <SectionBlock key={s.id ?? i} section={s} tone={tone} />;
        })}

        {c.faq?.length ? (
          <section className="cmc-section cmc-band" id="faq">
            <div className="cmc-inner">
              <h2>Pricing questions</h2>
              {c.faqTable ? <RichTableBlock table={c.faqTable} /> : null}
              <RichFaqBlock faq={c.faq} />
            </div>
          </section>
        ) : null}

        <section className="cmc-closing">
          <div className="cmc-closing-inner">
            <div className="cmc-closing-actions">
              <a className="ss-secondary" href="/#check">
                {t.backToTool}
              </a>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter config={config as never} route="/pricing/" />
    </>
  );
}

export type { RichText };
