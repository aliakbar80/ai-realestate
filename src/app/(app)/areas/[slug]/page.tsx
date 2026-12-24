import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AreaDetailView } from "@/features/areas/area-views";
import { AREAS, findArea } from "@/mocks/areas";

type Props = { params: Promise<{ slug: string }> };

export const generateStaticParams = () => AREAS.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = findArea((await params).slug);
  return item ? { title: item.name, description: item.summary } : {};
}

export default async function Page({ params }: Props) {
  const item = findArea((await params).slug);
  if (!item) notFound();
  return <AreaDetailView area={item} />;
}
