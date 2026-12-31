import React from "react";
import config from "@/lib/site-config.json";
import content from "@/content/contact.json";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { SectionBlock, Inline, type RichSection } from "./rich";
import ContactForm from "./ContactForm";
import { uiStringsFor } from "@/lib/ui-strings";

const c = content as unknown as {
  h1: string;
  heroText: string;
  sections: RichSection[];
};

export default function ContactPage() {
  const t = uiStringsFor("en");
  const cfg = config as unknown as Record<string, unknown>;
  return (
    <>
      <a className="ss-skip" href="#main">
        {t.skipToContent}
      </a>
      <SiteHeader config={cfg as never} route="/contact/" />
      <main id="main">
        <section className="pg-hero">
          <div className="cmc-inner pg-hero-grid">
            <div className="pg-hero-copy">
              <h1>{c.h1}</h1>
              <p className="pg-lede">
                <Inline text={c.heroText} />
              </p>
            </div>
            <div className="pg-contact-panel">
              <ContactForm
                strings={{
                  contactEmailLabel: t.contactEmailLabel,
                  contactEmailPlaceholder: t.contactEmailPlaceholder,
                  contactMessageLabel: t.contactMessageLabel,
                  contactMessagePlaceholder: t.contactMessagePlaceholder,
                  contactSubmit: t.contactSubmit,
                  contactSending: t.contactSending,
                  contactSuccess: t.contactSuccess,
                  contactError: t.contactError,
                  contactNeedBoth: t.contactNeedBoth,
                }}
              />
            </div>
          </div>
        </section>
        <article>
          {c.sections.map((s, i) => (
            <SectionBlock key={s.id ?? i} section={s} tone={i % 2 === 0 ? "white" : "band"} />
          ))}
        </article>
      </main>
      <SiteFooter config={cfg as never} />
    </>
  );
}
