import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AreaDetailView } from "@/features/areas/area-views";
import { findArea, listAreas } from "@/server/repos/catalog";

type Props = { params: Promise<{ slug: string }> };

// The catalog is read from the database when the site is built; a slug that is
// not in it stays a real 404 instead of a blank page.
export const dynamicParams = false;

export const generateStaticParams = async () => (await listAreas()).map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = await findArea((await params).slug);
  return item ? { title: item.name, description: item.summary } : {};
}

export default async function Page({ params }: Props) {
  const item = await findArea((await params).slug);
  if (!item) notFound();
  return <AreaDetailView area={item} />;
}
