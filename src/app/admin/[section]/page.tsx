import type { Metadata } from "next";
import { AdminPage } from "@/features/admin/admin-page";
import { SECTIONS } from "@/features/admin/sections";

export const dynamicParams = false;

export const generateStaticParams = () => SECTIONS.filter((s) => s.slug).map((s) => ({ section: s.slug }));

type Props = { params: Promise<{ section: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { section } = await params;
  return { title: `مدیریت · ${SECTIONS.find((s) => s.slug === section)?.nav ?? ""}` };
}

export default async function Page({ params }: Props) {
  const { section } = await params;
  return <AdminPage key={section} slug={section} />;
}
