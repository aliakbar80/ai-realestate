import { endpoint, json } from "@/server/http";
import { listCourses } from "@/server/repos/catalog";

export const dynamic = "force-dynamic";

export const GET = endpoint(() => json({ courses: listCourses() }));
