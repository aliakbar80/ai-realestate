import type { Metadata } from "next";
import { MyCoursesView } from "@/features/courses/course-views";

export const metadata: Metadata = {
  title: "دوره‌های من",
  description: "دوره‌های فعال",
  robots: { index: false },
};

export default function Page() {
  return <MyCoursesView />;
}
