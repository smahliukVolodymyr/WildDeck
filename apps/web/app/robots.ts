import type { MetadataRoute } from "next";
import { siteURL } from "./site";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api" },
    sitemap: siteURL ? new URL("/sitemap.xml", siteURL).href : undefined,
  };
}
