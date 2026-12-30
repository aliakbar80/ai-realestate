import { delay } from "@/lib/delay";
import { toEnglishDigits } from "@/lib/format";
import { createId } from "@/lib/id";
import { AREAS, findArea } from "@/mocks/areas";
import { COURSES } from "@/mocks/courses";
import { MARKET_RATES } from "@/mocks/market";
import type {
  AuthService,
  CommerceService,
  RecommendationService,
  SupportService,
  UserProfileService,
} from "../types";

const LATENCY = 400;

export const mockUserProfileService: UserProfileService = {
  async save(profile) {
    await delay(LATENCY);
    return profile;
  },
};

/** Demo OTP: any 5-digit code is accepted except 00000. */
export const mockAuthService: AuthService = {
  async requestCode() {
    await delay(LATENCY);
    return { demoCode: "12345" };
  },
  async verifyCode(phone, code) {
    await delay(LATENCY);
    const normalized = toEnglishDigits(code);
    if (!/^\d{5}$/.test(normalized) || normalized === "00000") throw new Error("کد واردشده درست نیست.");
    return { name: "نازنین", phone };
  },
  async telegram() {
    await delay(LATENCY);
    return { name: "نازنین", phone: "@demo_user" };
  },
  async bale() {
    await delay(LATENCY);
    return { name: "کاربر بله", phone: "" };
  },
  async signOut() {
    await delay(LATENCY);
  },
};

export const mockRecommendationService: RecommendationService = {
  async getAreas() {
    await delay(LATENCY);
    return AREAS;
  },
  async getArea(slug) {
    await delay(LATENCY);
    return findArea(slug) ?? null;
  },
  async getMarketRates() {
    await delay(LATENCY);
    return MARKET_RATES;
  },
  async getCourses() {
    await delay(LATENCY);
    return COURSES;
  },
};

export const mockCommerceService: CommerceService = {
  async pay(course) {
    await delay(1400);
    return {
      id: createId("ord"),
      title: `دورهٔ ${course.title}`,
      amount: course.price,
      status: "paid",
      createdAt: new Date().toISOString(),
      courseSlug: course.slug,
    };
  },
};

export const mockSupportService: SupportService = {
  async requestConsult(input) {
    await delay(LATENCY);
    return { ...input, id: createId("cns"), status: "pending", createdAt: new Date().toISOString() };
  },
  async createTicket(input) {
    await delay(LATENCY);
    return { ...input, id: createId("tkt"), createdAt: new Date().toISOString() };
  },
};
