import type { MetadataRoute } from "next";
import { SITE_URL } from "@/constants/app";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: "/admin" }, sitemap: `${SITE_URL}/sitemap.xml` };
}
