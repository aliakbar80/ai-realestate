import type { MetadataRoute } from "next";
import { SITE_URL } from "@/constants/app";
import { routes } from "@/constants/routes";
import { AREAS } from "@/mocks/areas";
import { COURSES } from "@/mocks/courses";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    routes.home,
    routes.areas,
    routes.market,
    routes.courses,
    routes.plans,
    routes.support,
    ...AREAS.map((a) => routes.area(a.slug)),
    ...COURSES.map((c) => routes.course(c.slug)),
  ];
  return paths.map((path) => ({ url: new URL(path, SITE_URL).toString() }));
}
