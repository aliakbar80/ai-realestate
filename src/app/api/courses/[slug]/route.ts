import { endpoint, json } from "@/server/http";
import { findCourse } from "@/server/repos/catalog";

export const dynamic = "force-dynamic";

export const GET = endpoint(async (_request: Request, { params }: { params: Promise<{ slug: string }> }) => {
  const { slug } = await params;
  const course = await findCourse(slug);
  return course ? json({ course }) : json({ error: "این دوره پیدا نشد." }, { status: 404 });
});
