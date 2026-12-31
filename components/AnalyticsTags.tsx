"use client";

import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

type PlausibleTag = { src?: string; domain?: string };
type AnalyticsTagsConfig = {
  ga4?: string;
  clarity?: string;
  cloudflare?: string;
  gtm?: string;
  plausible?: PlausibleTag;
};

type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  clarity?: unknown;
};

function readTags(): AnalyticsTagsConfig {
  const raw = (siteConfig as { analyticsTags?: AnalyticsTagsConfig }).analyticsTags;
  return raw && typeof raw === "object" ? raw : {};
}

function tagLoaded(key: string): boolean {
  return Boolean(document.querySelector(`script[data-shipsite-analytics="${key}"]`));
}

function appendTag(key: string, src: string, attributes: Record<string, string>, asyncLoad: boolean): void {
  if (tagLoaded(key)) return;
  const element = document.createElement("script");
  element.src = src;
  if (asyncLoad) element.async = true;
  else element.defer = true;
  element.setAttribute("data-shipsite-analytics", key);
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value);
  }
  document.head.appendChild(element);
}

/**
 * Loads the site's configured analytics tags on the production build only.
 * A preview never loads them; a platform without its key is simply skipped.
 */
export function AnalyticsTags(): null {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = readTags();
    const w = window as AnalyticsWindow;
    const dataLayer = (w.dataLayer = w.dataLayer || []);

    if (typeof tags.ga4 === "string" && tags.ga4 && !tagLoaded("ga4")) {
      const ga4 = tags.ga4;
      w.gtag = function () {
        dataLayer.push(arguments);
      };
      w.gtag("js", new Date());
      w.gtag("config", ga4);
      appendTag("ga4", `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4)}`, {}, true);
    }

    if (typeof tags.clarity === "string" && tags.clarity && !tagLoaded("clarity")) {
      const clarity = tags.clarity;
      if (!w.clarity) {
        const clarityQueue = function () {
          const fn = clarityQueue as { q?: unknown[] };
          fn.q = fn.q || [];
          fn.q.push(arguments);
        };
        w.clarity = clarityQueue;
      }
      appendTag("clarity", `https://www.clarity.ms/tag/${encodeURIComponent(clarity)}`, {}, true);
    }

    if (typeof tags.gtm === "string" && tags.gtm && !tagLoaded("gtm")) {
      const gtm = tags.gtm;
      dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      appendTag("gtm", `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtm)}`, {}, true);
    }

    if (typeof tags.cloudflare === "string" && tags.cloudflare && !tagLoaded("cloudflare")) {
      appendTag(
        "cloudflare",
        "https://static.cloudflareinsights.com/beacon.min.js",
        { "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }) },
        false,
      );
    }

    const plausible = tags.plausible;
    if (plausible && typeof plausible.src === "string" && plausible.src && !tagLoaded("plausible")) {
      let valid = false;
      try {
        valid = new URL(plausible.src).protocol === "https:";
      } catch {
        valid = false;
      }
      if (valid) {
        appendTag(
          "plausible",
          plausible.src,
          { "data-domain": typeof plausible.domain === "string" ? plausible.domain : "" },
          false,
        );
      }
    }
  }, []);

  return null;
}

export default AnalyticsTags;
