import { create } from "zustand";
import { AREAS } from "@/mocks/areas";
import { COURSES } from "@/mocks/courses";
import { MARKET_RATES } from "@/mocks/market";
import { PLANS } from "@/mocks/plans";
import type { Area, Course, MarketRate, Plan } from "@/types";

interface CatalogState {
  areas: Area[];
  courses: Course[];
  market: MarketRate[];
  plans: Plan[];
  /** The last list came from the server, not from the bundled sample. */
  fromServer: boolean;
  applyServer: (patch: { areas: Area[]; courses: Course[]; market: MarketRate[]; plans: Plan[] }) => void;
}

/**
 * Areas, courses, rates and plans are content served by the API. The bundled
 * copies only fill the screen before the first answer arrives.
 */
export const useCatalogStore = create<CatalogState>()((set) => ({
  areas: AREAS,
  courses: COURSES,
  market: MARKET_RATES,
  plans: PLANS,
  fromServer: false,
  applyServer: (patch) =>
    set({
      areas: patch.areas.length ? patch.areas : AREAS,
      courses: patch.courses.length ? patch.courses : COURSES,
      market: patch.market.length ? patch.market : MARKET_RATES,
      plans: patch.plans.length ? patch.plans : PLANS,
      fromServer: true,
    }),
}));

export const useAreas = () => useCatalogStore((s) => s.areas);
export const useCourses = () => useCatalogStore((s) => s.courses);
export const usePlans = () => useCatalogStore((s) => s.plans);

export const catalogArea = (slug: string) => useCatalogStore.getState().areas.find((area) => area.slug === slug);
export const catalogCourse = (slug: string) => useCatalogStore.getState().courses.find((course) => course.slug === slug);
