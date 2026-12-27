import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CourseView } from "@/features/courses/course-views";
import { findCourse, listCourses } from "@/server/repos/catalog";

type Props = { params: Promise<{ slug: string }> };

// The catalog is read from the database when the site is built; a slug that is
// not in it stays a real 404 instead of a blank page.
export const dynamicParams = false;

export const generateStaticParams = async () => (await listCourses()).map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = await findCourse((await params).slug);
  return item ? { title: item.title, description: item.summary } : {};
}

export default async function Page({ params }: Props) {
  const item = await findCourse((await params).slug);
  if (!item) notFound();
  return <CourseView course={item} />;
}
