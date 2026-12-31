import React from "react";
import config from "@/lib/site-config.json";
import content from "@/content/pricing.json";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import PricingPlans from "./PricingPlans";
import { RichText, RichFaqBlock, type RichFaq, type RichSection } from "./rich";

type PricingContent = {
  h1: string;
  heroText: string;
  sections: RichSection[];
  faq?: RichFaq[];
};

const c = content as unknown as PricingContent;

function isFaqSection(s: RichSection): boolean {
  return s.id === "faq";
}

export default function PricingPage() {
  const t = uiStringsFor("en");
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

        <section className="cmc-section cmc-band">
          <div className="cmc-inner">
            <PricingPlans />
            <p className="pricing-compare-note">
              Prices in USD. Cancel anytime from the billing portal; the{" "}
              <a href="/refund/">refund policy</a> covers the rest.
            </p>
          </div>
        </section>

        <section className="cmc-section">
          <div className="cmc-inner">
            <h2>What each plan includes</h2>
            <div className="cmc-table-wrap">
              <table className="pricing-table">
                <caption>Tracker and Pro limits, side by side with the free checker</caption>
                <thead>
                  <tr>
                    <th scope="col">Plan</th>
                    <th scope="col">Free</th>
                    <th scope="col">Tracker</th>
                    <th scope="col">Pro</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Saved channels</th>
                    <td>None — check any channel as often as you like</td>
                    <td>10</td>
                    <td>50</td>
                  </tr>
                  <tr>
                    <th scope="row">Checks a month</th>
                    <td>No cap on manual checks</td>
                    <td>Daily per saved channel</td>
                    <td>Daily per saved channel</td>
                  </tr>
                  <tr>
                    <th scope="row">History kept</th>
                    <td>Current session only</td>
                    <td>365 days</td>
                    <td>1,095 days</td>
                  </tr>
                  <tr>
                    <th scope="row">Email alerts a month</th>
                    <td>None</td>
                    <td>10</td>
                    <td>100</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {c.sections.map((s) => {
          if (isFaqSection(s)) return null;
          if (s.id === "plans") return null;
          return (
            <section className="cmc-section" key={s.id} id={s.id}>
              <div className="cmc-inner">
                {s.title ? <h2>{s.title}</h2> : null}
                {s.body ? <RichText text={s.body} /> : null}
                {s.items?.length ? (
                  <ul className="cmc-items">
                    {s.items.map((it, i) => (
                      <li key={i}>
                        {it.title ? <h3>{it.title}</h3> : null}
                        {it.body ? <p>{it.body}</p> : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </section>
          );
        })}

        {c.faq?.length ? (
          <section className="cmc-section cmc-band" id="faq">
            <div className="cmc-inner">
              <h2>Pricing questions</h2>
              <RichFaqBlock faq={c.faq} />
            </div>
          </section>
        ) : null}
      </main>
      <SiteFooter config={config as never} route="/pricing/" />
    </>
  );
}
