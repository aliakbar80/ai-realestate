/**
 * Contracts between the UI and any data source. The UI only depends on these interfaces;
 * swap the implementations in `services/index.ts` to connect a real backend.
 */
import type {
  ActionCard,
  Area,
  ChatBlock,
  ChatMessage,
  ConsultRequest,
  Course,
  FinancialProfile,
  MarketRate,
  Order,
  SupportTicket,
  Toman,
} from "@/types";

export interface ChatRequest {
  conversationId: string;
  history: ChatMessage[];
  text: string;
  profile: FinancialProfile | null;
  answerStyle?: "concise" | "detailed";
  /** The answer will be read aloud, so the model must say its numbers in sentences. */
  voice?: boolean;
  /** Something the user did that deserves a follow-up without a typed message. */
  event?: "profile-saved";
}

export type ChatEvent =
  | { type: "activity"; label: string }
  | { type: "block"; block: ChatBlock }
  | { type: "delta"; text: string }
  | { type: "done"; actions?: ActionCard[]; suggestions?: string[] };

export interface ChatService {
  streamReply(request: ChatRequest, signal?: AbortSignal): AsyncIterable<ChatEvent>;
}

export type VoiceEvent =
  | { type: "connected" }
  | { type: "user-transcript"; text: string; final: boolean }
  | { type: "thinking" }
  | { type: "assistant-speech"; text: string; final: boolean }
  | { type: "speech-ended" }
  | { type: "disconnected" }
  /** The answer is written but its voice is still being made. */
  | { type: "preparing" }
  /** A computed card, kept for the chat history. */
  | { type: "block"; block: ChatBlock }
  /** The browser can't listen here, so the scripted sample is answering. */
  | { type: "demo" };

export interface VoiceSession {
  setMuted(muted: boolean): void;
  /** Freezes the current turn; resuming continues where it stopped. */
  setPaused(paused: boolean): void;
  stopResponse(): void;
  /** Skip the rest of the current listening turn. */
  finishTurn(): void;
  close(): void;
}

export interface VoiceConnectOptions {
  /** Skip the microphone and play the scripted sample, e.g. for the design demo. */
  demo?: boolean;
}

export interface VoiceService {
  connect(profile: FinancialProfile | null, onEvent: (event: VoiceEvent) => void, options?: VoiceConnectOptions): VoiceSession;
}

export interface UserProfileService {
  save(profile: FinancialProfile): Promise<FinancialProfile>;
}

export interface AuthService {
  /** With no SMS gateway the server returns the code so the screen can show it. */
  requestCode(phone: string): Promise<{ demoCode?: string }>;
  verifyCode(phone: string, code: string): Promise<{ name: string; phone: string }>;
  telegram(): Promise<{ name: string; phone: string }>;
  /** Bale Mini App sign-in with the raw initData Bale injected. */
  bale(): Promise<{ name: string; phone: string }>;
  signOut(): Promise<void>;
}

export interface RecommendationService {
  getAreas(budget: Toman): Promise<Area[]>;
  getArea(slug: string): Promise<Area | null>;
  getMarketRates(): Promise<MarketRate[]>;
  getCourses(): Promise<Course[]>;
}

export interface CommerceService {
  pay(course: Course): Promise<Order>;
}

export interface SupportService {
  requestConsult(input: Pick<ConsultRequest, "topic" | "summary" | "day" | "slot" | "phone">): Promise<ConsultRequest>;
  createTicket(input: Pick<SupportTicket, "category" | "message">): Promise<SupportTicket>;
}
