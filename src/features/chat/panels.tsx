import type { ReactNode } from "react";
import { routes } from "@/constants/routes";
import { OrdersView, PlansView, ReportsView } from "@/features/account/library-views";
import { ConsultStatusView, ConsultView } from "@/features/account/support-views";
import { AreaDetailView, AreasView, CompareView, SavedView, ScenarioView } from "@/features/areas/area-views";
import { MarketView } from "@/features/areas/market-view";
import { CatalogView, CheckoutView, CourseView, MyCoursesView, PaymentResultView, PreviewView } from "@/features/courses/course-views";
import { AssetsView, IntakeView, PowerView } from "@/features/finance/finance-views";
import { findArea } from "@/mocks/areas";
import { findCourse } from "@/mocks/courses";

export interface Panel {
  title: string;
  render: () => ReactNode;
}

const STATIC: Record<string, Panel> = {
  [routes.areas]: { title: "پیشنهاد مناطق", render: () => <AreasView /> },
  [routes.compare]: { title: "مقایسه محله‌ها", render: () => <CompareView /> },
  [routes.scenario]: { title: "سناریوها", render: () => <ScenarioView /> },
  [routes.market]: { title: "بازار طلا و ارز", render: () => <MarketView /> },
  [routes.saved]: { title: "مناطق ذخیره‌شده", render: () => <SavedView /> },
  [routes.intake]: { title: "شناخت مالی", render: () => <IntakeView /> },
  [routes.power]: { title: "قدرت خرید", render: () => <PowerView /> },
  [routes.assets]: { title: "پروفایل مالی", render: () => <AssetsView /> },
  [routes.courses]: { title: "آموزش‌ها", render: () => <CatalogView /> },
  [routes.checkout]: { title: "سبد خرید", render: () => <CheckoutView /> },
  [routes.checkoutSuccess]: { title: "نتیجه پرداخت", render: () => <PaymentResultView /> },
  [routes.myCourses]: { title: "دوره‌های من", render: () => <MyCoursesView /> },
  [routes.orders]: { title: "سفارش‌ها", render: () => <OrdersView /> },
  [routes.consult]: { title: "درخواست مشاوره", render: () => <ConsultView /> },
  [routes.consultStatus]: { title: "پیگیری مشاوره", render: () => <ConsultStatusView /> },
  [routes.reports]: { title: "گزارش‌ها", render: () => <ReportsView /> },
  [routes.plans]: { title: "اشتراک و اعتبار", render: () => <PlansView /> },
};

/** Maps an in-app link to the screen that can be shown inside the conversation. */
export function resolvePanel(href: string): Panel | null {
  const url = new URL(href, "http://app.local");
  if (url.origin !== "http://app.local") return null;
  const fixed = STATIC[url.pathname];
  if (fixed) return fixed;

  const [section, slug = "", sub] = url.pathname.split("/").filter(Boolean);
  if (section === "areas" && !sub) {
    const area = findArea(slug);
    return area ? { title: area.name, render: () => <AreaDetailView area={area} /> } : null;
  }
  if (section === "courses") {
    const course = findCourse(slug);
    if (!course) return null;
    if (!sub) return { title: course.title, render: () => <CourseView course={course} /> };
    const lesson = Number(url.searchParams.get("lesson") ?? 0);
    return sub === "preview" ? { title: "پیش‌نمایش درس", render: () => <PreviewView key={lesson} course={course} lessonIndex={lesson} /> } : null;
  }
  return null;
}
