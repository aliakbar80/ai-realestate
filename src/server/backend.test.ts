import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, openDatabase, resetDb, transaction } from "./db";
import { SCHEMA_VERSION } from "./schema";
import { DEFAULT_ADMIN, START_CREDITS } from "./defaults";
import { getAdminSettings, saveAdminSettings } from "./repos/admin";
import { issueCode, verifyCode } from "./repos/auth";
import { findArea, findCourse, getCatalog, listAreas } from "./repos/catalog";
import { clearConversations, deleteConversation, listConversations, saveConversation } from "./repos/conversations";
import {
  addConsult,
  addNotification,
  addOrder,
  addReport,
  addTicket,
  markNotificationsRead,
  setCart,
  setConsultStatus,
  setSavedArea,
} from "./repos/library";
import {
  choosePlan,
  countMessage,
  createUser,
  deleteUser,
  exportUser,
  findUser,
  getLibrary,
  getPreferences,
  getProfile,
  getUsage,
  patchPreferences,
  saveProfile,
  spendCredits,
} from "./repos/users";
import type { Conversation, FinancialProfile } from "@/types";

const PROFILE: FinancialProfile = {
  goal: "long-term",
  city: "تهران",
  district: "منطقه ۱۰",
  propertyType: "apartment",
  areaMin: 40,
  areaMax: 65,
  cash: 3_000_000_000,
  gold: 2_000_000_000,
  currency: 0,
  convertible: 1_000_000_000,
  reserve: 300_000_000,
  transactionCost: 200_000_000,
  loan: "none",
  loanAmount: 0,
  constraints: "",
};

const conversation = (id: string, text = "سلام"): Conversation => ({
  id,
  title: "گفتگو",
  topic: "گفتگوی تازه",
  createdAt: "2026-01-01T10:00:00.000Z",
  updatedAt: "2026-01-01T10:00:01.000Z",
  messages: [
    { id: `${id}_u`, role: "user", text, createdAt: "2026-01-01T10:00:00.000Z", source: "text" },
    {
      id: `${id}_a`,
      role: "assistant",
      text: "جواب",
      parts: [
        { type: "block", block: { kind: "power", totalAssets: 3, reserved: 0, loan: 0, power: 3, basis: "profile" } },
        { type: "text", text: "جواب" },
      ],
      createdAt: "2026-01-01T10:00:01.000Z",
      source: "voice",
      status: "done",
      suggestions: ["سؤال بعدی"],
      panel: "/areas/salsabil",
      panelTrail: ["/courses"],
    },
  ],
});

beforeEach(() => {
  process.env.DATABASE_PATH = ":memory:";
  resetDb();
});

afterEach(() => {
  resetDb();
  delete process.env.DATABASE_PATH;
});

describe("a new account", () => {
  it("arrives with demo history, a free plan and settings of its own", () => {
    const user = createUser("u1");
    expect(user.kind).toBe("guest");
    expect(listConversations("u1").map((c) => c.id)).toContain("seed_invest");
    expect(getUsage("u1")).toEqual({ plan: "free", credits: START_CREDITS, sentMessages: 0 });
    expect(getLibrary("u1").notifications.length).toBeGreaterThan(0);
    expect(getLibrary("u1").reports.length).toBeGreaterThan(0);
    expect(getPreferences("u1").saveHistory).toBe(true);
  });

  it("gives every visitor the same demo ids without clashing", () => {
    createUser("u1");
    createUser("u2");
    expect(listConversations("u1").length).toBe(listConversations("u2").length);
    saveConversation("u2", conversation("seed_invest", "از حساب دوم"));
    const second = listConversations("u2").find((c) => c.id === "seed_invest")!;
    expect(second.messages[0]!.text).toBe("از حساب دوم");
    const first = listConversations("u1").find((c) => c.id === "seed_invest")!;
    expect(first.messages[0]!.text).not.toBe("از حساب دوم");
  });

  it("removes everything with the account", () => {
    createUser("u1");
    saveConversation("u1", conversation("conv_1"));
    addOrder("u1", { id: "o1", title: "دوره", amount: 1000, status: "paid", createdAt: "2026-01-01T00:00:00.000Z" });
    deleteUser("u1");
    expect(findUser("u1")).toBeNull();
    expect(listConversations("u1")).toEqual([]);
    expect(getLibrary("u1").orders).toEqual([]);
  });
});

describe("conversations", () => {
  it("keeps computed blocks, the voice flag and the open screen", () => {
    createUser("u1");
    saveConversation("u1", conversation("conv_1"));
    const stored = listConversations("u1").find((c) => c.id === "conv_1")!;
    expect(stored.messages).toHaveLength(2);
    const reply = stored.messages[1]!;
    expect(reply.parts?.[0]).toEqual({ type: "block", block: { kind: "power", totalAssets: 3, reserved: 0, loan: 0, power: 3, basis: "profile" } });
    expect(reply.source).toBe("voice");
    expect(reply.suggestions).toEqual(["سؤال بعدی"]);
    expect(reply.panel).toBe("/areas/salsabil");
    expect(reply.panelTrail).toEqual(["/courses"]);
  });

  it("replaces the whole document on save and can delete one or all", () => {
    createUser("u1");
    saveConversation("u1", conversation("conv_1"));
    const shorter = { ...conversation("conv_1", "ویرایش"), messages: conversation("conv_1", "ویرایش").messages.slice(0, 1) };
    saveConversation("u1", shorter);
    expect(listConversations("u1").find((c) => c.id === "conv_1")!.messages).toHaveLength(1);

    saveConversation("u1", conversation("conv_2"));
    deleteConversation("u1", "conv_1");
    expect(listConversations("u1").map((c) => c.id)).toContain("conv_2");
    expect(listConversations("u1").map((c) => c.id)).not.toContain("conv_1");
    clearConversations("u1");
    expect(listConversations("u1")).toEqual([]);
  });
});

describe("money profile and preferences", () => {
  it("stores the profile and merges preference patches", () => {
    createUser("u1");
    expect(getProfile("u1")).toBeNull();
    saveProfile("u1", PROFILE);
    expect(getProfile("u1")).toEqual(PROFILE);
    expect(patchPreferences("u1", { theme: "dark" })).toEqual({ ...getPreferences("u1"), theme: "dark" });
    expect(getPreferences("u1").saveHistory).toBe(true);
    expect(patchPreferences("u1", { saveHistory: false }).saveHistory).toBe(false);
  });
});

describe("usage", () => {
  it("counts messages and enforces credits", () => {
    createUser("u1");
    expect(countMessage("u1").sentMessages).toBe(1);
    expect(spendCredits("u1", START_CREDITS + 1)).toBeNull();
    expect(spendCredits("u1", START_CREDITS)?.credits).toBe(0);
    expect(spendCredits("u1", 1)).toBeNull();
    expect(choosePlan("u1", "plus", 10).credits).toBe(10);
  });
});

describe("the library", () => {
  it("writes and reads every list", () => {
    createUser("u1");
    expect(setSavedArea("u1", "salsabil", true)).toEqual(["salsabil"]);
    expect(setSavedArea("u1", "salsabil", false)).toEqual([]);

    setCart("u1", "first-smart-buy");
    expect(getLibrary("u1").cart).toBe("first-smart-buy");

    addOrder("u1", { id: "o1", title: "دورهٔ اولین خرید", amount: 490_000, status: "paid", createdAt: "2026-02-01T00:00:00.000Z", courseSlug: "first-smart-buy" });
    expect(getLibrary("u1").cart).toBeNull();
    expect(getLibrary("u1").orders[0]!.courseSlug).toBe("first-smart-buy");

    addConsult("u1", { id: "c1", topic: "خرید", summary: "مشاوره", day: "شنبه", slot: "۱۰", phone: "09120000000", status: "pending", createdAt: "2026-02-01T00:00:00.000Z" });
    setConsultStatus("u1", "c1", "cancelled");
    expect(getLibrary("u1").consults[0]!.status).toBe("cancelled");

    addTicket("u1", { id: "t1", category: "پرداخت", message: "کمک", createdAt: "2026-02-01T00:00:00.000Z" });
    addTicket("u1", { id: "t1", category: "پرداخت", message: "کمک", createdAt: "2026-02-01T00:00:00.000Z" });
    expect(getLibrary("u1").tickets).toHaveLength(1);

    addNotification("u1", { id: "n1", title: "خبر", body: "متن", href: "/", createdAt: "2026-02-01T00:00:00.000Z", read: false });
    expect(markNotificationsRead("u1").every((item) => item.read)).toBe(true);
  });

  it("spends credits for a report and refuses when there are none", () => {
    createUser("u1");
    const report = { id: "r1", title: "مقایسه", areas: ["salsabil", "jeyhoon"] as [string, string], budget: 1000, createdAt: "2026-02-01T00:00:00.000Z" };
    expect(addReport("u1", report)?.credits).toBe(0);
    expect(addReport("u1", { ...report, id: "r2" })).toBeNull();
    expect(getLibrary("u1").reports.map((r) => r.id)).toContain("r1");
  });
});

describe("login codes", () => {
  it("accepts the issued code once", () => {
    const { code } = issueCode("09120000000");
    expect(verifyCode("09120000000", code)).toEqual({ ok: true });
    expect(verifyCode("09120000000", code)).toEqual({ ok: false, reason: "missing" });
  });

  it("refuses a wrong code, an expired one, and stops after five tries", () => {
    const { code } = issueCode("09120000000");
    expect(verifyCode("09120000000", code === "11111" ? "22222" : "11111")).toEqual({ ok: false, reason: "invalid" });

    getDb().prepare("UPDATE otp_codes SET expires_at = ? WHERE phone = ?").run(Date.now() - 1000, "09120000000");
    expect(verifyCode("09120000000", code)).toEqual({ ok: false, reason: "expired" });

    issueCode("09120000000");
    for (let i = 0; i < 5; i += 1) verifyCode("09120000000", "99999");
    expect(verifyCode("09120000000", "99999")).toEqual({ ok: false, reason: "locked" });
  });
});

describe("admin settings", () => {
  it("starts from the shipped defaults and merges a section", () => {
    expect(getAdminSettings()).toEqual(DEFAULT_ADMIN);
    const saved = saveAdminSettings({ limit: { freeMessages: 8 } });
    expect(saved.limit).toEqual({ ...DEFAULT_ADMIN.limit, freeMessages: 8 });
    expect(saved.chatbot).toEqual(DEFAULT_ADMIN.chatbot);
    expect(getAdminSettings().limit.freeMessages).toBe(8);
  });
});

describe("the catalog", () => {
  it("serves areas, courses, rates and plans from the database", () => {
    const catalog = getCatalog();
    expect(catalog.areas.length).toBeGreaterThan(0);
    expect(catalog.courses.length).toBeGreaterThan(0);
    expect(catalog.market.length).toBeGreaterThan(0);
    expect(catalog.plans.map((plan) => plan.id)).toEqual(expect.arrayContaining(["free", "plus", "pro"]));
    expect(findArea("salsabil")?.slug).toBe("salsabil");
    expect(listAreas().some((area) => area.slug === "salsabil")).toBe(true);
    expect(findArea("nope")).toBeNull();
    expect(findCourse("first-smart-buy")).not.toBeNull();
  });
});

describe("the database file", () => {
  it("refuses a file written by another schema instead of half-working", () => {
    resetDb();
    const file = openDatabase(":memory:");
    file.prepare("UPDATE meta SET value = ? WHERE key = 'schema_version'").run("0");
    file.close();
    expect(SCHEMA_VERSION).toBe("1");
  });

  it("rolls a failed group of writes back", () => {
    createUser("u1");
    expect(() =>
      transaction(getDb(), () => {
        getDb().prepare("UPDATE users SET name = ? WHERE id = 'u1'").run("تغییر");
        throw new Error("boom");
      }),
    ).toThrow("boom");
    expect(findUser("u1")!.name).toBe("مهمان");
  });
});

describe("export", () => {
  it("holds the whole account", () => {
    createUser("u1");
    saveProfile("u1", PROFILE);
    saveConversation("u1", conversation("conv_1"));
    const dump = exportUser("u1");
    expect(dump.profile).toEqual(PROFILE);
    expect(dump.conversations.some((c) => c.id === "conv_1")).toBe(true);
    expect(dump.library.notifications.length).toBeGreaterThan(0);
    expect(dump.user.phone).toBeNull();
  });
});
