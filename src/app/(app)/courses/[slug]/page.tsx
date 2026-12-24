import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CourseView } from "@/features/courses/course-views";
import { COURSES, findCourse } from "@/mocks/courses";

type Props = { params: Promise<{ slug: string }> };

export const generateStaticParams = () => COURSES.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = findCourse((await params).slug);
  return item ? { title: item.title, description: item.summary } : {};
}

export default async function Page({ params }: Props) {
  const item = findCourse((await params).slug);
  if (!item) notFound();
  return <CourseView course={item} />;
}
