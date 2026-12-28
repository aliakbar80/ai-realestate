"use client";

import { BookOpen, CircleCheck, Copy, Lock, Play } from "lucide-react";
import { useState } from "react";
import { useAppRouter } from "@/components/layout/embedded";
import { Intro, Page } from "@/components/layout/page";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ListRow } from "@/components/ui/list-row";
import { Notice } from "@/components/ui/notice";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { routes } from "@/constants/routes";
import { useAsync } from "@/hooks/use-async";
import { useHydrated } from "@/hooks/use-hydrated";
import { copyText } from "@/lib/clipboard";
import { faNumber, toman } from "@/lib/format";
import { catalogCourse } from "@/stores/catalog-store";
import { commerceService, recommendationService } from "@/services";
import { useLibraryStore } from "@/stores/library-store";
import { useUiStore } from "@/stores/ui-store";
import type { Course } from "@/types";
import { SPOTPLAYER } from "./spotplayer";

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
  const lesson = requested && (requested.free || owned) ? requested : course.lessons.find((l) => l.free);
  // A paid lesson stays closed until the course is bought.
  if (!lesson) {
    return (
      <Page title="درس دوره" back={routes.course(course.slug)}>
        <Card className="space-y-2 text-center">
          <Lock size={28} className="mx-auto text-muted" aria-hidden />
          <h2 className="font-extrabold">این درس پس از خرید باز می‌شود</h2>
          <p className="text-[13px] leading-6 text-muted">{requested?.title ?? "درس‌های این دوره برای خریداران است."}</p>
        </Card>
        <ButtonLink href={routes.course(course.slug)} full>
          خرید دوره
        </ButtonLink>
      </Page>
    );
  }
  return (
    <Page title={lesson.free ? "نمونه رایگان" : "درس دوره"} back={routes.course(course.slug)}>
      <Intro eyebrow={course.title} title={lesson.title} description={`${faNumber(lesson.minutes)} دقیقه · ${lesson.description}`} />
      <SpotplayerCard license={course.spotLicense} url={course.spotUrl} />
      {!owned && (
        <ButtonLink href={routes.course(course.slug)} full>
          خرید دوره برای دیدن همهٔ درس‌ها
        </ButtonLink>
      )}
    </Page>
  );
}

/** No player in the site: the lesson is watched in Spotplayer with this license. */
function SpotplayerCard({ license, url }: { license: string; url?: string }) {
  const showToast = useUiStore((s) => s.showToast);
  const copy = async () => showToast((await copyText(license)) ? "کلید کپی شد" : "کپی انجام نشد");
  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-2">
        <Play size={18} className="text-primary" aria-hidden />
        <h2 className="font-extrabold">تماشا در اسپات‌پلیر</h2>
      </div>
      <p className="text-[13px] leading-6">ویدیوهای دوره فقط داخل اپلیکیشن اسپات‌پلیر پخش می‌شوند. کلید زیر را در برنامه وارد کن تا درس‌ها باز شود.</p>
      <div className="rounded-control border border-line bg-surface-2 p-3">
        <span className="text-[11px] text-muted">کلید اسپات‌پلیر</span>
        <p data-testid="spot-license" dir="ltr" className="mt-1 font-mono text-[13px] break-all">
          {license}
        </p>
        <Button variant="secondary" full onClick={copy} className="mt-2 min-h-10 text-[13px]">
          <Copy size={15} aria-hidden /> کپی کلید
        </Button>
      </div>
      <ol className="list-inside list-decimal space-y-1 text-[13px] leading-6 text-muted">
        <li>اسپات‌پلیر را نصب یا نسخهٔ وب را باز کن.</li>
        <li>کلید بالا را بچسبان و تأیید کن.</li>
        <li>دوره را انتخاب کن و درس را ببین.</li>
      </ol>
      <a href={url ?? SPOTPLAYER.web} target="_blank" rel="noreferrer" className={buttonClass("primary", true)}>
        باز کردن اسپات‌پلیر
      </a>
      <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-[11px] text-primary-text">
        <a href={SPOTPLAYER.windows} target="_blank" rel="noreferrer">ویندوز</a>
        <a href={SPOTPLAYER.mac} target="_blank" rel="noreferrer">مک</a>
        <a href={SPOTPLAYER.android} target="_blank" rel="noreferrer">اندروید</a>
        <a href={SPOTPLAYER.web} target="_blank" rel="noreferrer">نسخهٔ وب</a>
      </div>
      <p className="text-[11px] leading-6 text-muted">کلید به حساب خودت تعلق دارد؛ آن را در اختیار دیگران نگذار.</p>
    </Card>
  );
}

export function CheckoutView() {
  const router = useAppRouter();
  const hydrated = useHydrated();
  const slug = useLibraryStore((s) => s.cart);
  const course = slug ? catalogCourse(slug) : undefined;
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
    .map(catalogCourse)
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
