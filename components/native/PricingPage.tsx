import React from "react";
import config from "@/lib/site-config.json";
import content from "@/content/pricing.json";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import PricingPlans from "./PricingPlans";
import { SectionBlock, RichText, RichFaqBlock, type RichFaq, type RichSection } from "./rich";

type PricingTable = {
  caption?: string;
  columns: string[];
  rows: string[][];
};

type PricingContent = {
  h1: string;
  heroText: string;
  sections: RichSection[];
  faq?: RichFaq[];
  faqTable?: PricingTable;
};

const updatedRaw =
  (config as { routes?: { path?: string; lastModified?: string }[] }).routes?.find((r) => r.path === "/pricing/")
    ?.lastModified ?? "";
const updatedDate = updatedRaw ? new Date(updatedRaw) : null;
const updatedLabel =
  updatedDate && !Number.isNaN(updatedDate.getTime())
    ? updatedDate.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })
    : null;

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
            {updatedLabel ? (
              <p className="pg-updated">
                Last updated: <time dateTime={updatedRaw}>{updatedLabel}</time>
              </p>
            ) : null}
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
              <div className={c.faqTable ? "pricing-faq-grid" : undefined}>
                <RichFaqBlock faq={c.faq} />
                {c.faqTable ? (
                  <aside className="pricing-faq-aside">
                    <h3>Plans at a glance</h3>
                    <div className="cmc-table-wrap">
                      <table>
                        <thead>
                          <tr>
                            {c.faqTable.columns.map((col: string, k: number) => (
                              <th key={k} scope="col">
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {c.faqTable.rows.map((row: string[], k: number) => (
                            <tr key={k}>
                              {row.map((cell: string, j: number) =>
                                j === 0 ? (
                                  <th key={j} scope="row">
                                    {cell}
                                  </th>
                                ) : (
                                  <td key={j}>{cell}</td>
                                ),
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </aside>
                ) : null}
              </div>
            </div>
          </section>
        ) : null}

        <section className="cmc-closing">
          <div className="cmc-closing-inner">
            <div className="cmc-closing-actions">
              <a className="ss-primary" href="/#check">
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
