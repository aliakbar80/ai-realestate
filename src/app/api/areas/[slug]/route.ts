import { endpoint, json } from "@/server/http";
import { findArea } from "@/server/repos/catalog";

export const dynamic = "force-dynamic";

export const GET = endpoint(async (_request: Request, { params }: { params: Promise<{ slug: string }> }) => {
  const { slug } = await params;
  const area = await findArea(slug);
  return area ? json({ area }) : json({ error: "این محله پیدا نشد." }, { status: 404 });
});
