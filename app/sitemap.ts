import type { MetadataRoute } from "next";
import { existsSync } from "node:fs";
import path from "node:path";
import { absoluteSiteUrl, localePublicPath, normalizeRoutePath, siteConfig } from "../lib/site-config";

export const dynamic = "force-static";

// Guide pages whose route contract is authored outside lib/site-config.json.
// A URL is only added while its content JSON exists, and never twice: a path
// already listed by the route table keeps its own entry.
const CONTENT_ONLY_ROUTES: { path: string; contentKey: string }[] = [
  { path: "/youtube-monetization-requirements/", contentKey: "youtube-monetization-requirements" },
];

function contentOnlyEntries(): MetadataRoute.Sitemap {
  return CONTENT_ONLY_ROUTES.filter((route) =>
    existsSync(path.join(process.cwd(), "content", `${route.contentKey}.json`)),
  ).map((route) => ({
    url: absoluteSiteUrl(route.path),
    changeFrequency: "monthly" as const,
    priority: 0.7,
  }));
}

export default function sitemap(): MetadataRoute.Sitemap {
  const primary: MetadataRoute.Sitemap = siteConfig.routes.filter((route) => route.index !== false).map((route) => ({
    url: absoluteSiteUrl(route.path === "/" ? "/" : route.path),
    // The page's own last content change (written when its words are), never the build time.
    ...(route.lastModified ? { lastModified: route.lastModified } : {}),
    changeFrequency: route.path === "/" ? "weekly" : "monthly",
    priority: route.path === "/" ? 1 : 0.7,
  }));
  // Locale pages ship in the same sitemap under their public /{code}/ paths;
  // a site without locales contributes nothing here.
  const locales: MetadataRoute.Sitemap = (siteConfig.locales ?? []).flatMap((locale) =>
    locale.routes.filter((route) => route.index !== false).map((route) => ({
      url: absoluteSiteUrl(localePublicPath(locale.code, route.path)),
      ...(route.lastModified ? { lastModified: route.lastModified } : {}),
      changeFrequency: normalizeRoutePath(route.path) === "/" ? "weekly" as const : "monthly" as const,
      priority: normalizeRoutePath(route.path) === "/" ? 0.8 : 0.6,
    })));
  const listed = new Set(primary.map((entry) => entry.url));
  const extra = contentOnlyEntries().filter((entry) => !listed.has(entry.url));
  return [...primary, ...extra, ...locales];
}
