"use client";

import { BookOpen, CircleCheck, Lock, Pause, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { useAppRouter } from "@/components/layout/embedded";
import { Intro, Page } from "@/components/layout/page";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ListRow } from "@/components/ui/list-row";
import { Notice } from "@/components/ui/notice";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { routes } from "@/constants/routes";
import { useAsync } from "@/hooks/use-async";
import { useHydrated } from "@/hooks/use-hydrated";
import { duration, faNumber, toman } from "@/lib/format";
import { findCourse } from "@/mocks/courses";
import { commerceService, recommendationService } from "@/services";
import { useLibraryStore } from "@/stores/library-store";
import type { Course } from "@/types";

const loadCourses = () => recommendationService.getCourses();
const useOwned = (slug: string) => useLibraryStore((s) => s.orders.some((o) => o.courseSlug === slug && o.status === "paid"));

export function CatalogView() {
  const { state, retry } = useAsync(loadCourses);
  return (
    <Page title="آموزش‌ها" back={routes.home}>
      <Intro title="یادگیری پیش از خرید" description="کوتاه و کاربردی، مرتبط با سؤال‌هایت." />
      {state.status === "loading" && <Skeleton lines={2} />}
      {state.status === "error" && <ErrorState onRetry={retry} />}
      {state.status === "success" &&
        state.data.map((course) => (
          <ListRow key={course.slug} icon={BookOpen} title={course.title} subtitle={`${course.instructor} · ${toman(course.price)}`} href={routes.course(course.slug)} />
        ))}
      <ButtonLink href={routes.myCourses} variant="secondary" full>
        دوره‌های من
      </ButtonLink>
    </Page>
  );
}

export function CourseView({ course }: { course: Course }) {
  const router = useAppRouter();
  const owned = useOwned(course.slug);
  const buy = () => {
    useLibraryStore.getState().setCart(course.slug);
    router.push(routes.checkout);
  };
  return (
    <Page title="جزئیات دوره" back={routes.courses}>
      <Intro eyebrow={course.instructor} title={course.title} description={course.summary} />
      {owned && <Badge tone="teal">این دوره را داری</Badge>}
      <ul className="space-y-2">
        {course.lessons.map((lesson) => {
          const open = lesson.free || owned;
          return (
            <li key={lesson.title}>
              <ListRow
                icon={open ? Play : Lock}
                title={lesson.title}
                subtitle={`${faNumber(lesson.minutes)} دقیقه · ${lesson.description}`}
                href={open ? `${routes.coursePreview(course.slug)}?lesson=${course.lessons.indexOf(lesson)}` : undefined}
                trailing={!open && <span className="text-[11px] text-muted">پس از خرید</span>}
              />
            </li>
          );
        })}
      </ul>
      {!owned && (
        <>
          <p className="flex justify-between text-sm font-bold">
            <span>قیمت دوره</span>
            <span>{toman(course.price)}</span>
          </p>
          <Button full onClick={buy}>
            خرید دوره
          </Button>
          <ButtonLink href={routes.coursePreview(course.slug)} variant="secondary" full>
            دیدن نمونه رایگان
          </ButtonLink>
        </>
      )}
    </Page>
  );
}

export function PreviewView({ course, lessonIndex }: { course: Course; lessonIndex: number }) {
  const owned = useOwned(course.slug);
  const requested = course.lessons[lessonIndex];
  const lesson = requested && (requested.free || owned) ? requested : (course.lessons.find((l) => l.free) ?? course.lessons[0]!);
  const total = lesson.minutes * 60;
  const [playing, setPlaying] = useState(false);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setSeconds((s) => Math.min(total, s + 1)), 1000);
    return () => clearInterval(timer);
  }, [playing, total]);

  return (
    <Page title={lesson.free ? "نمونه رایگان" : "درس دوره"} back={routes.course(course.slug)}>
      <div data-theme="dark" className="orb-card grid aspect-video place-items-center rounded-card text-fg">
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? "توقف" : "پخش آزمایشی"}
          className="grid size-16 place-items-center rounded-full bg-primary text-white"
        >
          {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
        </button>
      </div>
      <label className="block">
        <span className="sr-only">موقعیت پخش</span>
        <input type="range" min={0} max={total} value={seconds} onChange={(e) => setSeconds(Number(e.target.value))} className="h-8 w-full accent-primary" />
      </label>
      <p className="flex justify-between text-xs text-muted">
        <span>{duration(seconds)}</span>
        <span>{duration(total)}</span>
      </p>
      <Intro title={lesson.title} description={lesson.description} />
      <Notice>ویدیوی واقعی در این نسخه وجود ندارد؛ پخش‌کننده فقط پیشرفت را شبیه‌سازی می‌کند.</Notice>
      {!owned && (
        <ButtonLink href={routes.course(course.slug)} full>
          مشاهده دوره کامل
        </ButtonLink>
      )}
    </Page>
  );
}

export function CheckoutView() {
  const router = useAppRouter();
  const hydrated = useHydrated();
  const slug = useLibraryStore((s) => s.cart);
  const course = slug ? findCourse(slug) : undefined;
  const [state, setState] = useState<"idle" | "paying" | "paid" | "error">("idle");

  const pay = async () => {
    if (!course) return;
    setState("paying");
    try {
      const order = await commerceService.pay(course);
      setState("paid");
      const library = useLibraryStore.getState();
      library.addOrder(order);
      library.notify({ id: order.id, title: "دوره فعال شد", body: course.title, href: routes.myCourses });
      router.replace(routes.checkoutSuccess);
    } catch {
      setState("error");
    }
  };

  return (
    <Page title="سبد خرید" back={routes.courses}>
      {!hydrated || state === "paid" ? (
        <Skeleton lines={2} />
      ) : !course ? (
        <EmptyState title="سبد خرید خالی است" action={<ButtonLink href={routes.courses}>دیدن دوره‌ها</ButtonLink>} />
      ) : (
        <>
          <Card className="space-y-2">
            <h2 className="font-extrabold">{course.title}</h2>
            <p className="text-[13px] text-muted">{course.instructor}</p>
            <p className="flex justify-between border-t border-line pt-2 text-sm font-bold">
              <span>مبلغ قابل پرداخت</span>
              <span>{toman(course.price)}</span>
            </p>
          </Card>
          <Notice secure>پرداخت آزمایشی است؛ هیچ مبلغی کسر نمی‌شود و اطلاعات کارت گرفته نمی‌شود.</Notice>
          {state === "error" && <ErrorState message="پرداخت ناموفق بود." onRetry={pay} />}
          <Button full onClick={pay} loading={state === "paying"}>
            پرداخت آزمایشی
          </Button>
          <Button
            variant="ghost"
            full
            disabled={state === "paying"}
            onClick={() => {
              useLibraryStore.getState().setCart(null);
              router.push(routes.courses);
            }}
          >
            حذف از سبد
          </Button>
        </>
      )}
    </Page>
  );
}

export function PaymentResultView() {
  const hydrated = useHydrated();
  const order = useLibraryStore((s) => s.orders[0]);
  return (
    <Page title="نتیجه پرداخت" back={routes.courses}>
      {!hydrated ? (
        <Skeleton lines={1} />
      ) : !order ? (
        <EmptyState title="پرداختی ثبت نشده است" action={<ButtonLink href={routes.courses}>دیدن دوره‌ها</ButtonLink>} />
      ) : (
        <div role="status" className="my-auto flex flex-col items-center gap-3 text-center">
          <CircleCheck size={56} className="text-teal" aria-hidden />
          <h2 className="text-xl font-extrabold">پرداخت آزمایشی موفق بود</h2>
          <p className="text-[13px] text-muted">
            {order.title} · {toman(order.amount)}
          </p>
          <ButtonLink href={routes.myCourses} full>
            رفتن به دوره‌های من
          </ButtonLink>
          <ButtonLink href={routes.orders} variant="ghost" full>
            دیدن سفارش‌ها
          </ButtonLink>
        </div>
      )}
    </Page>
  );
}

export function MyCoursesView() {
  const hydrated = useHydrated();
  const orders = useLibraryStore((s) => s.orders);
  const courses = [...new Set(orders.flatMap((o) => (o.courseSlug && o.status === "paid" ? [o.courseSlug] : [])))]
    .map(findCourse)
    .filter((c): c is Course => Boolean(c));
  return (
    <Page title="دوره‌های من" back={routes.courses}>
      {!hydrated ? (
        <Skeleton />
      ) : courses.length === 0 ? (
        <EmptyState icon={BookOpen} title="هنوز دوره‌ای نخریده‌ای" action={<ButtonLink href={routes.courses}>دیدن دوره‌ها</ButtonLink>} />
      ) : (
        courses.map((c) => <ListRow key={c.slug} icon={Play} title={c.title} subtitle={`${faNumber(c.lessons.length)} درس · ${c.instructor}`} href={routes.course(c.slug)} />)
      )}
    </Page>
  );
}
