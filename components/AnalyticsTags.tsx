"use client";

import { useEffect } from "react";
import { siteConfig } from "../lib/site-config";

type AnalyticsTags = {
  ga4?: string;
  clarity?: string;
  gtm?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string };
};

type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
};

function appendScript(id: string, src: string, attrs?: Record<string, string>) {
  if (document.getElementById(id)) return;
  const el = document.createElement("script");
  el.id = id;
  el.src = src;
  el.async = true;
  if (attrs) {
    for (const key of Object.keys(attrs)) el.setAttribute(key, attrs[key]);
  }
  document.head.appendChild(el);
}

export function AnalyticsTags() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = (siteConfig as unknown as { analyticsTags?: AnalyticsTags }).analyticsTags;
    if (!tags) return;
    const win = window as AnalyticsWindow;

    if (typeof tags.ga4 === "string" && tags.ga4) {
      win.dataLayer = win.dataLayer || [];
      if (!win.gtag) {
        win.gtag = function gtag() {
          win.dataLayer!.push(arguments);
        };
      }
      win.gtag("js", new Date());
      win.gtag("config", tags.ga4);
      appendScript("shipsite-ga4", `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`);
    }

    if (typeof tags.gtm === "string" && tags.gtm) {
      win.dataLayer = win.dataLayer || [];
      win.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      appendScript("shipsite-gtm", `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`);
    }

    if (typeof tags.clarity === "string" && tags.clarity) {
      if (!win.clarity) {
        win.clarity = function clarity() {
          const self = win.clarity!;
          self.q = self.q || [];
          self.q.push(arguments);
        };
      }
      appendScript("shipsite-clarity", `https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
    }

    if (typeof tags.cloudflare === "string" && tags.cloudflare) {
      appendScript("shipsite-cloudflare", "https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    const plausible = tags.plausible;
    if (plausible && typeof plausible.src === "string") {
      let valid = false;
      try {
        valid = new URL(plausible.src).protocol === "https:";
      } catch {
        valid = false;
      }
      if (valid) {
        const attrs: Record<string, string> = {};
        if (typeof plausible.domain === "string" && plausible.domain) attrs["data-domain"] = plausible.domain;
        appendScript("shipsite-plausible", plausible.src, attrs);
      }
    }
  }, []);

  return null;
}

export default AnalyticsTags;
