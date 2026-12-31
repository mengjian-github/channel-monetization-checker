"use client";

import React, { useState } from "react";
import { usePathname } from "next/navigation";
import { AccountArea } from "@/components/AccountArea";

export type ChromeLink = { label: string; href: string };
export type ChromeConfig = {
  brandName?: string;
  brandLogo?: string;
  nav?: ChromeLink[];
  footerGroups?: { title: string; links: ChromeLink[] }[];
  footerNote?: string;
  routes?: { path?: string; lastModified?: string }[];
};

const PLAN_NAMES: Record<string, string> = {
  free: "Free",
  tracker: "Tracker",
  "tracker-annual": "Tracker",
  pro: "Pro",
  "pro-annual": "Pro",
};

function planName(id: string): string {
  return PLAN_NAMES[id] ?? (id ? id.charAt(0).toUpperCase() + id.slice(1) : "Free");
}

function normalize(href: string): string {
  if (!href) return "/";
  const h = href.split("#")[0].split("?")[0];
  return h.endsWith("/") || h === "/" ? h : h + "/";
}

function isCurrent(href: string, route: string): boolean {
  return normalize(href) === normalize(route);
}

export function SiteHeader({
  config,
  route,
  currentPath,
}: {
  config: ChromeConfig;
  route?: string;
  currentPath?: string;
}) {
  const pathname = usePathname();
  const active = currentPath ?? route ?? pathname ?? "/";
  const [open, setOpen] = useState(false);
  const brand = config.brandName ?? "Channel Monetization Checker";
  const nav = config.nav ?? [];
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <a className="site-brand" href="/">
          {config.brandLogo ? <img src={config.brandLogo} alt="" width={38} height={38} /> : null}
          <span className="site-brand-name">{brand}</span>
        </a>
        <nav className="site-nav" aria-label="Site">
          {nav.map((l) => (
            <a key={l.href} href={l.href} aria-current={isCurrent(l.href, active) ? "page" : undefined}>
              {l.label}
            </a>
          ))}
        </nav>
        <div className="site-header-end">
          <span className="site-header-desktop-account">
            <AccountArea planName={planName} pricingHref="/pricing/" />
          </span>
          <button
            className="site-burger"
            type="button"
            aria-expanded={open}
            aria-controls="site-drawer"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path
                d={open ? "M5 5l14 14M19 5L5 19" : "M3 7h18M3 12h18M3 17h18"}
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                fill="none"
              />
            </svg>
          </button>
        </div>
      </div>
      <div className="site-drawer" id="site-drawer" data-open={open ? "true" : "false"}>
        <nav aria-label="Site menu">
          {nav.map((l) => (
            <a
              key={l.href}
              href={l.href}
              aria-current={isCurrent(l.href, active) ? "page" : undefined}
              onClick={() => setOpen(false)}
            >
              {l.label}
            </a>
          ))}
          {nav.some((l) => normalize(l.href) === "/contact/") ? null : (
            <a href="/contact/" aria-current={isCurrent("/contact/", active) ? "page" : undefined} onClick={() => setOpen(false)}>
              Contact
            </a>
          )}
        </nav>
        <div className="site-drawer-account">
          <AccountArea layout="list" planName={planName} pricingHref="/pricing/" />
        </div>
      </div>
    </header>
  );
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function formatUpdated(iso: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const month = MONTHS[Number(m[2]) - 1];
  const day = Number(m[3]);
  if (!month || !day) return null;
  return `${month} ${day}, ${m[1]}`;
}

export function SiteFooter({ config, currentPath, route }: { config: ChromeConfig; currentPath?: string; route?: string }) {
  const pathname = usePathname();
  const brand = config.brandName ?? "Channel Monetization Checker";
  const groups = config.footerGroups ?? [];
  const rawPath = (currentPath ?? route ?? pathname ?? "/").split("#")[0].split("?")[0];
  const here = rawPath === "/" || !rawPath.endsWith("/") ? (rawPath === "/" ? "/" : rawPath + "/") : rawPath;
  const lm = (config.routes ?? []).find((r) => r.path === here)?.lastModified;
  const updated = lm ? formatUpdated(lm) : null;
  return (
    <footer className="ss-footer">
      <div className="site-footer-inner">
        <div className="site-footer-top">
          <a className="site-footer-brand" href="/">
            {config.brandLogo ? <img src={config.brandLogo} alt="" width={34} height={34} /> : null}
            <span>{brand}</span>
          </a>
          <div className="site-footer-groups">
            {groups.map((g) => (
              <div className="site-footer-group" key={g.title}>
                <h2>{g.title}</h2>
                <ul>
                  {(g.links ?? []).map((l) => (
                    <li key={l.href}>
                      <a href={l.href}>{l.label}</a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        {updated && lm ? (
          <p className="site-footer-updated">
            Last updated <time dateTime={lm}>{updated}</time>
          </p>
        ) : null}
        {config.footerNote ? <p className="site-footer-note">{config.footerNote}</p> : null}
        <p className="site-footer-legal">
          <a href="https://shipsite.ai" target="_blank" rel="noopener noreferrer">
            Built with ShipSite
          </a>
        </p>
      </div>
    </footer>
  );
}
