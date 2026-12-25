import type { MetadataRoute } from "next";
import { siteURL } from "./site";
export default function sitemap(): MetadataRoute.Sitemap {
  return siteURL ? [{ url: new URL("/", siteURL).href }] : [];
}
