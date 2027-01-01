import React from "react";

export type RichItem = { title?: string; body?: string };
export type RichTable = { columns?: string[]; rows?: { cells?: string[] }[] };
export type RichFaq = { q?: string; a?: string; question?: string; answer?: string };
export type RichSection = {
  id?: string;
  title?: string;
  body?: string;
  items?: RichItem[];
  steps?: RichItem[];
  table?: RichTable;
  faq?: RichFaq[];
  cta?: { label?: string; href?: string };
};

const LINK_RE = /\[([^\]]+)\]\(([^)\s]+)\)/g;

export function Inline({ text }: { text?: string }) {
  if (!text) return null;
  const out: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  const s = String(text);
  LINK_RE.lastIndex = 0;
  while ((m = LINK_RE.exec(s))) {
    if (m.index > last) out.push(<React.Fragment key={k++}>{s.slice(last, m.index)}</React.Fragment>);
    const href = m[2];
    const external = /^https?:\/\//i.test(href);
    out.push(
      <a key={k++} href={href} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
        {m[1]}
      </a>
    );
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push(<React.Fragment key={k++}>{s.slice(last)}</React.Fragment>);
  return <>{out}</>;
}

export function RichText({ text }: { text?: string }) {
  if (!text) return null;
  const paras = String(text).split(/\n{2,}/).filter((p) => p.trim().length > 0);
  return (
    <>
      {paras.map((p, i) => (
        <p key={i}>
          <Inline text={p} />
        </p>
      ))}
    </>
  );
}

export function RichTableBlock({ table }: { table?: RichTable }) {
  if (!table?.rows?.length || !table.columns?.length) return null;
  return (
    <div className="ss-scroll cmc-table-wrap">
      <table>
        <thead>
          <tr>
            {table.columns.map((c, i) => (
              <th key={i} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((r, ri) => (
            <tr key={ri}>
              {(r.cells ?? []).map((cell, ci) => (
                <td key={ci}>
                  <Inline text={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RichFaqBlock({ faq }: { faq?: RichFaq[] }) {
  if (!faq?.length) return null;
  return (
    <div className="cmc-faq">
      {faq.map((f, i) => {
        const q = f.q ?? f.question ?? "";
        const a = f.a ?? f.answer ?? "";
        if (!q) return null;
        return (
          <details key={i}>
            <summary>{q}</summary>
            <RichText text={a} />
          </details>
        );
      })}
    </div>
  );
}

export function SectionBlock({
  section,
  tone = "band",
  headingLevel = 2,
  faq,
  children,
}: {
  section: RichSection;
  tone?: "band" | "white" | "yellow";
  headingLevel?: 2 | 3;
  faq?: RichFaq[];
  children?: React.ReactNode;
}) {
  const cls =
    tone === "white"
      ? "cmc-section cmc-tone-white"
      : tone === "yellow"
        ? "cmc-section cmc-tone-yellow"
        : "cmc-section cmc-tone-band";
  const H = headingLevel === 3 ? "h3" : "h2";
  return (
    <section id={section.id} className={cls}>
      <div className="cmc-inner">
        {section.title && <H>{section.title}</H>}
        <div className="cmc-prose">
          <RichText text={section.body} />
        </div>
        {children}
        {section.items?.length ? (
          <ul className="cmc-items">
            {section.items.map((it, i) => (
              <li key={i}>
                {it.title && <h3>{it.title}</h3>}
                <RichText text={it.body} />
              </li>
            ))}
          </ul>
        ) : null}
        {section.steps?.length ? (
          <ol className="cmc-steps">
            {section.steps.map((it, i) => (
              <li key={i}>
                <div>
                  {it.title && <h3>{it.title}</h3>}
                  <RichText text={it.body} />
                </div>
              </li>
            ))}
          </ol>
        ) : null}
        {section.table ? <RichTableBlock table={section.table} /> : null}
        {section.faq ? <RichFaqBlock faq={section.faq} /> : null}
        {faq?.length ? <RichFaqBlock faq={faq} /> : null}
        {section.cta?.href ? (
          <p className="cmc-cta-row">
            <a className="ss-secondary" href={section.cta.href}>
              {section.cta.label}
            </a>
          </p>
        ) : null}
      </div>
    </section>
  );
}
