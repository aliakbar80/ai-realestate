import { createId } from "@/lib/id";
import type { AuthService, CommerceService, RecommendationService, SupportService, UserProfileService } from "../types";
import { api, apiQuiet } from "./client";
import type { Area, Course, MarketRate, Order } from "@/types";

export const apiUserProfileService: UserProfileService = {
  async save(profile) {
    const { profile: saved } = await api<{ profile: typeof profile }>("/api/me/profile", { method: "PUT", body: profile });
    return saved;
  },
};

/** Content comes from the database through the API, not from a bundled list. */
export const apiRecommendationService: RecommendationService = {
  async getAreas() {
    return (await api<{ areas: Area[] }>("/api/areas")).areas;
  },
  async getArea(slug) {
    try {
      return (await api<{ area: Area }>(`/api/areas/${encodeURIComponent(slug)}`)).area;
    } catch {
      return null;
    }
  },
  async getMarketRates() {
    return (await api<{ rates: MarketRate[] }>("/api/market")).rates;
  },
  async getCourses() {
    return (await api<{ courses: Course[] }>("/api/courses")).courses;
  },
};

/** Paying writes the order on the server before the result screen shows it. */
export const apiCommerceService: CommerceService = {
  async pay(course) {
    const order: Order = {
      id: createId("ord"),
      title: `دورهٔ ${course.title}`,
      amount: course.price,
      status: "paid",
      createdAt: new Date().toISOString(),
      courseSlug: course.slug,
    };
    const result = await api<{ order: Order }>("/api/orders", { method: "POST", body: order });
    apiQuiet("/api/cart", { method: "PUT", body: { slug: null } });
    return result.order;
  },
};

export const apiSupportService: SupportService = {
  async requestConsult(input) {
    const consult = { ...input, id: createId("cns"), status: "pending" as const, createdAt: new Date().toISOString() };
    return (await api<{ consult: typeof consult }>("/api/consults", { method: "POST", body: consult })).consult;
  },
  async createTicket(input) {
    const ticket = { ...input, id: createId("tkt"), createdAt: new Date().toISOString() };
    return (await api<{ ticket: typeof ticket }>("/api/tickets", { method: "POST", body: ticket })).ticket;
  },
};

export type { AuthService };
