/** Money is always expressed in Toman. */
export type Toman = number;

export type ThemePreference = "light" | "dark" | "system";

export type MessageRole = "user" | "assistant";

export interface ActionCard {
  title: string;
  description?: string;
  href: string;
}

export interface AreaMatch {
  slug: string;
  name: string;
  sizeMin: number;
  sizeMax: number;
  price: string;
  metro: string;
  limitation: string;
  confidence: string;
  /** Whether the budget reaches the smallest size the user accepts. */
  fits: boolean;
}

/** Data computed by the app and drawn inside a reply. No model tokens are spent on it. */
export type ChatBlock =
  | { kind: "power"; totalAssets: Toman; reserved: Toman; loan: Toman; power: Toman; basis: "profile" | "sample" | "stated"; stated?: { cash: Toman; gold: Toman }; profileKey?: string }
  | { kind: "area"; area: AreaMatch; summary: string; highlights: string; services: string }
  | { kind: "price"; meters: number; budget: Toman; rows: { name: string; min: Toman; max: Toman; gap: Toman }[] }
  | { kind: "loan"; amount: Toman; annualPercent: number; months: number; monthly: Toman; total: Toman; interest: Toman }
  | { kind: "savings"; area: string; meters: number; monthly: Toman; price: Toman; gap: Toman; months: number }
  | { kind: "rent"; deposit: Toman; rent: Toman; monthlyPercent: number; fullDeposit: Toman; fullRent: Toman }
  | { kind: "costs"; price: Toman; rows: { label: string; amount: Toman }[] }
  | { kind: "checklist"; title: string; say: string; groups: { title: string; items: string[] }[] }
  | { kind: "capabilities"; items: { group: string; title: string; example: string }[] }
  | { kind: "result"; title: string; headline: string; caption?: string; rows: { label: string; value: string }[]; note: string; say: string }
  | { kind: "areas"; areaMin: number; items: AreaMatch[] }
  | { kind: "compare"; items: AreaMatch[] }
  | { kind: "scenarios"; area: string; rows: { label: string; power: Toman; sizeMin: number; sizeMax: number }[] }
  | { kind: "market"; rates: MarketRate[] }
  | { kind: "courses"; items: { slug: string; title: string; price: Toman; freeLessons: number }[] };

export type MessagePart = { type: "text"; text: string } | { type: "block"; block: ChatBlock };

/** Sponsored card that links to a course on the provider's own site. */
export interface CoursePromo {
  title: string;
  text: string;
  url: string;
  button: string;
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  text: string;
  /** Text and computed blocks in the order they arrived. `text` keeps the plain text of all of it. */
  parts?: MessagePart[];
  /** What the assistant is working on while streaming. */
  activity?: string;
  /** The model was unreachable, so this is a sample reply. */
  offline?: boolean;
  createdAt: string;
  source: "text" | "voice";
  actions?: ActionCard[];
  suggestions?: string[];
  promo?: CoursePromo;
  /** A screen (areas, course, checkout…) shown inside the conversation, by its route. */
  panel?: string;
  panelTrail?: string[];
  panelClosed?: boolean;
  status?: "streaming" | "done" | "stopped" | "error";
}

export interface Conversation {
  id: string;
  title: string;
  topic: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export type InvestmentGoal = "long-term" | "living" | "rental" | "preserve";
export type LoanPreference = "none" | "loan";

export interface FinancialProfile {
  goal: InvestmentGoal;
  city: string;
  district: string;
  propertyType: "apartment" | "villa" | "land" | "commercial";
  areaMin: number;
  areaMax: number;
  cash: Toman;
  gold: Toman;
  currency: Toman;
  convertible: Toman;
  reserve: Toman;
  transactionCost: Toman;
  loan: LoanPreference;
  loanAmount: Toman;
  constraints: string;
}

export interface Area {
  slug: string;
  name: string;
  district: number;
  city: string;
  fit: "high" | "medium" | "low";
  pricePerMeterMin: Toman;
  pricePerMeterMax: Toman;
  confidence: "متوسط" | "بالا" | "پایین";
  summary: string;
  highlights: string;
  limitation: string;
  metro: string;
  services: string;
  updatedAt: string;
}

export interface MarketRate {
  id: string;
  name: string;
  value: string;
  change: number | null;
}

export interface Lesson {
  title: string;
  description: string;
  minutes: number;
  free: boolean;
}

export interface Course {
  slug: string;
  title: string;
  instructor: string;
  summary: string;
  price: Toman;
  lessons: Lesson[];
  /** Entered in the Spotplayer app; the videos are not played inside the site. */
  spotLicense: string;
  /** Where Spotplayer opens this course, when the provider gives a direct link. */
  spotUrl?: string;
}

export type OrderStatus = "paid" | "pending" | "unpaid";

export interface Order {
  id: string;
  title: string;
  amount: Toman;
  status: OrderStatus;
  createdAt: string;
  courseSlug?: string;
}

export interface ConsultRequest {
  id: string;
  topic: string;
  summary: string;
  day: string;
  slot: string;
  phone: string;
  status: "pending" | "cancelled";
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  category: string;
  message: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  href: string;
  createdAt: string;
  read: boolean;
}

export interface Report {
  id: string;
  title: string;
  areas: [string, string];
  budget: Toman;
  createdAt: string;
}

export interface Plan {
  id: "free" | "plus" | "pro";
  name: string;
  description: string;
  price: Toman;
  credits: number;
}
