import { z } from "zod";
import type { Conversation } from "@/types";

/** Money crosses the wire as a number of Toman; nothing may be negative. */
const toman = z.number().int().min(0).max(1_000_000_000_000);

const label = (max: number) => z.string().trim().min(1).max(max);

export const profileSchema = z.object({
  goal: z.enum(["long-term", "living", "rental", "preserve"]),
  city: z.string().trim().min(2).max(60),
  district: z.string().trim().max(60),
  propertyType: z.enum(["apartment", "villa", "land", "commercial"]),
  areaMin: z.number().int().min(10).max(10_000),
  areaMax: z.number().int().min(10).max(10_000),
  cash: toman,
  gold: toman,
  currency: toman,
  convertible: toman,
  reserve: toman,
  transactionCost: toman,
  loan: z.enum(["none", "loan"]),
  loanAmount: toman,
  constraints: z.string().max(400),
});

export const preferencesSchema = z
  .object({
    theme: z.enum(["light", "dark", "system"]),
    courseSuggestions: z.boolean(),
    notifications: z.boolean(),
    saveHistory: z.boolean(),
    answerStyle: z.enum(["concise", "detailed"]),
  })
  .partial();

const actionCard = z.object({ title: label(200), description: z.string().max(500).optional(), href: z.string().max(500) });

const messageSchema = z.object({
  id: z.string().min(1).max(100),
  role: z.enum(["user", "assistant"]),
  text: z.string().max(20_000),
  // Computed blocks are produced by our own tools; keep them intact.
  parts: z.array(z.unknown()).max(200).optional(),
  activity: z.string().max(300).optional(),
  offline: z.boolean().optional(),
  createdAt: z.string().max(40),
  source: z.enum(["text", "voice"]),
  actions: z.array(actionCard).max(20).optional(),
  suggestions: z.array(z.string().max(300)).max(20).optional(),
  promo: z.object({ title: z.string().max(200), text: z.string().max(500), url: z.string().max(500), button: z.string().max(100) }).optional(),
  panel: z.string().max(500).optional(),
  panelTrail: z.array(z.string().max(500)).max(30).optional(),
  panelClosed: z.boolean().optional(),
  status: z.enum(["streaming", "done", "stopped", "error"]).optional(),
});

export const conversationSchema = z.object({
  id: z.string().min(1).max(100),
  title: z.string().max(200),
  topic: z.string().max(200),
  createdAt: z.string().max(40),
  updatedAt: z.string().max(40),
  messages: z.array(messageSchema).max(200),
});

export const conversationBody = conversationSchema as unknown as z.ZodType<Conversation>;

const orderStatus = z.enum(["paid", "pending", "unpaid"]);

export const orderSchema = z.object({
  id: z.string().min(1).max(100),
  title: label(200),
  amount: toman,
  status: orderStatus,
  createdAt: z.string().max(40),
  courseSlug: z.string().max(100).optional(),
});

export const consultSchema = z.object({
  id: z.string().min(1).max(100),
  topic: label(200),
  summary: z.string().max(1000),
  day: z.string().max(40),
  slot: z.string().max(40),
  phone: z.string().max(30),
  status: z.enum(["pending", "cancelled"]),
  createdAt: z.string().max(40),
});

export const ticketSchema = z.object({
  id: z.string().min(1).max(100),
  category: label(200),
  message: z.string().trim().min(1).max(2000),
  createdAt: z.string().max(40),
});

export const notificationSchema = z.object({
  id: z.string().min(1).max(100),
  title: label(200),
  body: z.string().max(1000),
  href: z.string().max(500),
  createdAt: z.string().max(40),
  read: z.boolean(),
});

export const reportSchema = z.object({
  id: z.string().min(1).max(100),
  title: label(200),
  areas: z.tuple([z.string().max(100), z.string().max(100)]),
  budget: toman,
  createdAt: z.string().max(40),
});

export const phoneSchema = z.string().trim().regex(/^09\d{9}$/, "شماره موبایل معتبر وارد کن");

export const codeSchema = z.string().trim().regex(/^\d{5}$/, "کد ۵ رقمی را وارد کن");

export const adminSchema = z
  .object({
    guardrails: z
      .object({ promptInjectionBlock: z.boolean(), priceDisclaimer: z.boolean() })
      .partial(),
    chatbot: z
      .object({
        active: z.boolean(),
        welcome: z.string().max(500),
        instruction: z.string().max(1000),
        name: z.string().max(80),
        expertise: z.string().max(200),
        style: z.string().max(300),
      })
      .partial(),
    limit: z.object({ freeMessages: z.number().int().min(0).max(1000), warnAt: z.number().int().min(0).max(1000) }).partial(),
    promo: z
      .object({
        enabled: z.boolean(),
        title: z.string().max(200),
        text: z.string().max(500),
        url: z.string().max(500),
        button: z.string().max(100),
      })
      .partial(),
  })
  .partial();
