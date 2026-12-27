import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PreviewView } from "@/features/courses/course-views";
import { findCourse, listCourses } from "@/server/repos/catalog";

export const dynamicParams = false;

export const generateStaticParams = async () => (await listCourses()).map(({ slug }) => ({ slug }));

export const metadata: Metadata = { title: "پیش‌نمایش درس", robots: { index: false } };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ lesson?: string }>;
}) {
  const course = await findCourse((await params).slug);
  if (!course) notFound();
  const index = Number((await searchParams).lesson ?? 0);
  return <PreviewView key={index} course={course} lessonIndex={index} />;
}
