import { chmodSync, mkdtempSync, rmSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { configureDriver, databaseInfo, getDriver, one, resetDb, run, transaction } from "./db";
import { createPgMemDriver } from "./drivers/pgmem";
import { createSqliteDriver } from "./drivers/sqlite";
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
  attachBale,
  attachTelegram,
  choosePlan,
  countMessage,
  createUser,
  deleteUser,
  exportUser,
  findUser,
  findUserByBaleId,
  findUserByTelegramId,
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

/**
 * The same repository code runs on the local file and on PostgreSQL, so the
 * same expectations run on both: SQLite for real, and `pg-mem` for PostgreSQL.
 */
const TARGETS = [
  {
    name: "SQLite",
    setup: () => configureDriver(() => Promise.resolve(createSqliteDriver(":memory:"))),
  },
  {
    name: "PostgreSQL",
    setup: () => configureDriver(createPgMemDriver),
  },
];

for (const target of TARGETS) {
  describe(`${target.name}: a new account`, () => {
    beforeEach(async () => {
      await resetDb();
      await target.setup();
    });

    afterEach(async () => {
      await resetDb();
    });

    it("arrives with demo history, a free plan and settings of its own", async () => {
      await createUser("u1");
      const user = (await findUser("u1"))!;
      expect(user.kind).toBe("guest");
      expect((await listConversations("u1")).map((c) => c.id)).toContain("seed_invest");
      expect(await getUsage("u1")).toEqual({ plan: "free", credits: START_CREDITS, sentMessages: 0 });
      const library = await getLibrary("u1");
      expect(library.notifications.length).toBeGreaterThan(0);
      expect(library.reports.length).toBeGreaterThan(0);
      expect((await getPreferences("u1")).saveHistory).toBe(true);
    });

    it("gives every visitor the same demo ids without clashing", async () => {
      await createUser("u1");
      await createUser("u2");
      expect((await listConversations("u1")).length).toBe((await listConversations("u2")).length);
      await saveConversation("u2", conversation("seed_invest", "از حساب دوم"));
      const second = (await listConversations("u2")).find((c) => c.id === "seed_invest")!;
      expect(second.messages[0]!.text).toBe("از حساب دوم");
      const first = (await listConversations("u1")).find((c) => c.id === "seed_invest")!;
      expect(first.messages[0]!.text).not.toBe("از حساب دوم");
    });

    it("removes everything with the account", async () => {
      await createUser("u1");
      await saveConversation("u1", conversation("conv_1"));
      await addOrder("u1", { id: "o1", title: "دوره", amount: 1000, status: "paid", createdAt: "2026-01-01T00:00:00.000Z" });
      await deleteUser("u1");
      expect(await findUser("u1")).toBeNull();
      expect(await listConversations("u1")).toEqual([]);
      expect((await getLibrary("u1")).orders).toEqual([]);
    });
  });

  describe(`${target.name}: conversations`, () => {
    beforeEach(async () => {
      await resetDb();
      await target.setup();
      await createUser("u1");
    });

    afterEach(async () => {
      await resetDb();
    });

    it("keeps computed blocks, the voice flag and the open screen", async () => {
      await saveConversation("u1", conversation("conv_1"));
      const stored = (await listConversations("u1")).find((c) => c.id === "conv_1")!;
      expect(stored.messages).toHaveLength(2);
      const reply = stored.messages[1]!;
      expect(reply.parts?.[0]).toEqual({ type: "block", block: { kind: "power", totalAssets: 3, reserved: 0, loan: 0, power: 3, basis: "profile" } });
      expect(reply.source).toBe("voice");
      expect(reply.suggestions).toEqual(["سؤال بعدی"]);
      expect(reply.panel).toBe("/areas/salsabil");
      expect(reply.panelTrail).toEqual(["/courses"]);
      expect(stored.topic).toBe("گفتگوی تازه");
    });

    it("replaces the whole document on save and can delete one or all", async () => {
      await saveConversation("u1", conversation("conv_1"));
      const shorter = { ...conversation("conv_1", "ویرایش"), messages: conversation("conv_1", "ویرایش").messages.slice(0, 1) };
      await saveConversation("u1", shorter);
      expect((await listConversations("u1")).find((c) => c.id === "conv_1")!.messages).toHaveLength(1);

      await saveConversation("u1", conversation("conv_2"));
      await deleteConversation("u1", "conv_1");
      expect((await listConversations("u1")).map((c) => c.id)).toContain("conv_2");
      expect((await listConversations("u1")).map((c) => c.id)).not.toContain("conv_1");
      await clearConversations("u1");
      expect(await listConversations("u1")).toEqual([]);
    });

    it("keeps a long amount of money exact", async () => {
      await saveProfile("u1", PROFILE);
      expect((await getProfile("u1"))!.cash).toBe(3_000_000_000);
      await addOrder("u1", { id: "big", title: "دوره", amount: 4_900_000_000, status: "paid", createdAt: "2026-01-01T00:00:00.000Z" });
      expect((await getLibrary("u1")).orders[0]!.amount).toBe(4_900_000_000);
    });
  });

  describe(`${target.name}: money profile and preferences`, () => {
    beforeEach(async () => {
      await resetDb();
      await target.setup();
      await createUser("u1");
    });

    afterEach(async () => {
      await resetDb();
    });

    it("stores the profile and merges preference patches", async () => {
      expect(await getProfile("u1")).toBeNull();
      await saveProfile("u1", PROFILE);
      expect(await getProfile("u1")).toEqual(PROFILE);
      expect(await patchPreferences("u1", { theme: "dark" })).toEqual({ ...(await getPreferences("u1")), theme: "dark" });
      expect((await getPreferences("u1")).saveHistory).toBe(true);
      expect((await patchPreferences("u1", { saveHistory: false })).saveHistory).toBe(false);
    });
  });

  describe(`${target.name}: usage`, () => {
    beforeEach(async () => {
      await resetDb();
      await target.setup();
      await createUser("u1");
    });

    afterEach(async () => {
      await resetDb();
    });

    it("counts messages and enforces credits", async () => {
      expect((await countMessage("u1")).sentMessages).toBe(1);
      expect(await spendCredits("u1", START_CREDITS + 1)).toBeNull();
      expect((await spendCredits("u1", START_CREDITS))!.credits).toBe(0);
      expect(await spendCredits("u1", 1)).toBeNull();
      expect((await choosePlan("u1", "plus", 10)).credits).toBe(10);
    });
  });

  describe(`${target.name}: the library`, () => {
    beforeEach(async () => {
      await resetDb();
      await target.setup();
      await createUser("u1");
    });

    afterEach(async () => {
      await resetDb();
    });

    it("writes and reads every list", async () => {
      expect(await setSavedArea("u1", "salsabil", true)).toEqual(["salsabil"]);
      expect(await setSavedArea("u1", "salsabil", false)).toEqual([]);

      await setCart("u1", "first-smart-buy");
      expect((await getLibrary("u1")).cart).toBe("first-smart-buy");

      await addOrder("u1", { id: "o1", title: "دورهٔ اولین خرید", amount: 490, status: "paid", createdAt: "2026-02-01T00:00:00.000Z", courseSlug: "first-smart-buy" });
      expect((await getLibrary("u1")).cart).toBeNull();
      expect((await getLibrary("u1")).orders[0]!.courseSlug).toBe("first-smart-buy");

      await addConsult("u1", { id: "c1", topic: "خرید", summary: "مشاوره", day: "شنبه", slot: "۱۰", phone: "09120000000", status: "pending", createdAt: "2026-02-01T00:00:00.000Z" });
      await setConsultStatus("u1", "c1", "cancelled");
      expect((await getLibrary("u1")).consults[0]!.status).toBe("cancelled");

      await addTicket("u1", { id: "t1", category: "پرداخت", message: "کمک", createdAt: "2026-02-01T00:00:00.000Z" });
      await addTicket("u1", { id: "t1", category: "پرداخت", message: "کمک", createdAt: "2026-02-01T00:00:00.000Z" });
      expect((await getLibrary("u1")).tickets).toHaveLength(1);

      await addNotification("u1", { id: "n1", title: "خبر", body: "متن", href: "/", createdAt: "2026-02-01T00:00:00.000Z", read: false });
      expect((await markNotificationsRead("u1")).every((item) => item.read)).toBe(true);
    });

    it("spends credits for a report and refuses when there are none", async () => {
      const report = { id: "r1", title: "مقایسه", areas: ["salsabil", "jeyhoon"] as [string, string], budget: 1000, createdAt: "2026-02-01T00:00:00.000Z" };
      expect((await addReport("u1", report))!.credits).toBe(0);
      expect(await addReport("u1", { ...report, id: "r2" })).toBeNull();
      expect((await getLibrary("u1")).reports.map((r) => r.id)).toContain("r1");
    });
  });

  describe(`${target.name}: login codes`, () => {
    beforeEach(async () => {
      await resetDb();
      await target.setup();
    });

    afterEach(async () => {
      await resetDb();
    });

    it("accepts the issued code once", async () => {
      const { code } = await issueCode("09120000000");
      expect(await verifyCode("09120000000", code)).toEqual({ ok: true });
      expect(await verifyCode("09120000000", code)).toEqual({ ok: false, reason: "missing" });
    });

    it("refuses a wrong code, an expired one, and stops after five tries", async () => {
      const { code } = await issueCode("09120000000");
      expect(await verifyCode("09120000000", code === "11111" ? "22222" : "11111")).toEqual({ ok: false, reason: "invalid" });

      await run("UPDATE otp_codes SET expires_at = ? WHERE phone = ?", [Date.now() - 1000, "09120000000"]);
      expect(await verifyCode("09120000000", code)).toEqual({ ok: false, reason: "expired" });

      await issueCode("09120000000");
      for (let i = 0; i < 5; i += 1) await verifyCode("09120000000", "99999");
      expect(await verifyCode("09120000000", "99999")).toEqual({ ok: false, reason: "locked" });
    });
  });

  describe(`${target.name}: admin settings`, () => {
    beforeEach(async () => {
      await resetDb();
      await target.setup();
    });

    afterEach(async () => {
      await resetDb();
    });

    it("starts from the shipped defaults and merges a section", async () => {
      expect(await getAdminSettings()).toEqual(DEFAULT_ADMIN);
      const saved = await saveAdminSettings({ limit: { freeMessages: 8 } });
      expect(saved.limit).toEqual({ ...DEFAULT_ADMIN.limit, freeMessages: 8 });
      expect(saved.chatbot).toEqual(DEFAULT_ADMIN.chatbot);
      expect((await getAdminSettings()).limit.freeMessages).toBe(8);
    });
  });

  describe(`${target.name}: the catalog`, () => {
    beforeEach(async () => {
      await resetDb();
      await target.setup();
    });

    afterEach(async () => {
      await resetDb();
    });

    it("serves areas, courses, rates and plans from the database", async () => {
      const catalog = await getCatalog();
      expect(catalog.areas.length).toBeGreaterThan(0);
      expect(catalog.courses.length).toBeGreaterThan(0);
      expect(catalog.market.length).toBeGreaterThan(0);
      expect(catalog.plans.map((plan) => plan.id)).toEqual(expect.arrayContaining(["free", "plus", "pro"]));
      expect((await findArea("salsabil"))?.slug).toBe("salsabil");
      expect((await listAreas()).some((area) => area.slug === "salsabil")).toBe(true);
      expect(await findArea("nope")).toBeNull();
      expect(await findCourse("first-smart-buy")).not.toBeNull();
    });
  });

  describe(`${target.name}: export`, () => {
    beforeEach(async () => {
      await resetDb();
      await target.setup();
      await createUser("u1");
    });

    afterEach(async () => {
      await resetDb();
    });

    it("holds the whole account", async () => {
      await saveProfile("u1", PROFILE);
      await saveConversation("u1", conversation("conv_1"));
      const dump = await exportUser("u1");
      expect(dump.profile).toEqual(PROFILE);
      expect(dump.conversations.some((c) => c.id === "conv_1")).toBe(true);
      expect(dump.library.notifications.length).toBeGreaterThan(0);
      expect(dump.user.phone).toBeNull();
    });
  });

  describe(`${target.name}: bale identity`, () => {
    beforeEach(async () => {
      await resetDb();
      await target.setup();
    });

    afterEach(async () => {
      await resetDb();
    });

    it("a guest keeps its data and becomes a bale account after linking", async () => {
      await createUser("u1");
      const result = await attachBale("u1", "bale-100", "آذین");
      expect(result.status).toBe("linked");
      const user = (await findUser("u1"))!;
      expect(user.bale_id).toBe("bale-100");
      expect(user.kind).toBe("bale");
      expect(user.name).toBe("آذین");
      expect((await listConversations("u1")).length).toBeGreaterThan(0);
    });

    it("one bale account can never occupy two vahidi accounts", async () => {
      await createUser("u1");
      await createUser("u2");
      expect((await attachBale("u1", "bale-200", "آذین")).status).toBe("linked");
      const second = await attachBale("u2", "bale-200", "آذین");
      expect(second.status).toBe("taken");
      expect((await findUserByBaleId("bale-200"))!.id).toBe("u1");
    });

    it("a phone account keeps its kind and gains the bale link", async () => {
      await createUser("u1", { phone: "09120000000", name: "نازنین" });
      expect((await attachBale("u1", "bale-300", "آذین")).status).toBe("linked");
      const user = (await findUser("u1"))!;
      expect(user.kind).toBe("phone");
      expect(user.bale_id).toBe("bale-300");
    });

    it("the same user can hold both a telegram and a bale link at once", async () => {
      await createUser("u1");
      expect((await attachTelegram("u1", "tg-600", "آذین")).status).toBe("linked");
      expect((await attachBale("u1", "bale-600", "آذین")).status).toBe("linked");
      const user = (await findUser("u1"))!;
      expect(user.telegram_id).toBe("tg-600");
      expect(user.bale_id).toBe("bale-600");
      // …and a different bale id is refused while the bale link exists.
      expect((await attachBale("u1", "bale-601", "آذین")).status).toBe("already-linked");
    });

    it("the identical numeric id on the other platform is a separate namespace", async () => {
      await createUser("u1");
      await attachTelegram("u1", "shared-1", "آذین");
      const row = await one<{ n: number }>("SELECT count(*) AS n FROM users WHERE bale_id = ?", ["shared-1"]);
      expect(Number(row?.n)).toBe(0);
    });
  });

  describe(`${target.name}: telegram identity`, () => {
    beforeEach(async () => {
      await resetDb();
      await target.setup();
    });

    afterEach(async () => {
      await resetDb();
    });

    it("a guest keeps its data and becomes a telegram account after linking", async () => {
      await createUser("u1");
      const result = await attachTelegram("u1", "tg-100", "آزاده");
      expect(result.status).toBe("linked");
      const user = (await findUser("u1"))!;
      expect(user.telegram_id).toBe("tg-100");
      expect(user.kind).toBe("telegram");
      expect(user.name).toBe("آزاده");
      expect((await listConversations("u1")).length).toBeGreaterThan(0);
    });

    it("one telegram account can never occupy two vahidi accounts", async () => {
      await createUser("u1");
      await createUser("u2");
      expect((await attachTelegram("u1", "tg-200", "آزاده")).status).toBe("linked");
      const second = await attachTelegram("u2", "tg-200", "آزاده");
      expect(second.status).toBe("taken");
      expect((await findUserByTelegramId("tg-200"))!.id).toBe("u1");
    });

    it("a phone account keeps its kind and gains the telegram link", async () => {
      await createUser("u1", { phone: "09120000000", name: "نازنین" });
      expect((await attachTelegram("u1", "tg-300", "آزاده")).status).toBe("linked");
      const user = (await findUser("u1"))!;
      expect(user.kind).toBe("phone");
      expect(user.phone).toBe("09120000000");
      expect(user.telegram_id).toBe("tg-300");
    });

    it("re-linking the same id is a no-op, not an error", async () => {
      await createUser("u1");
      await attachTelegram("u1", "tg-400", "آزاده");
      expect((await attachTelegram("u1", "tg-400", "آزاده")).status).toBe("already-linked");
    });

    it("a session that carries one telegram id is not silently switched to another", async () => {
      await createUser("u1");
      await attachTelegram("u1", "tg-500", "آزاده");
      expect((await attachTelegram("u1", "tg-501", "آزاده")).status).toBe("already-linked");
      expect((await findUser("u1"))!.telegram_id).toBe("tg-500");
    });
  });
}

describe("the database choice", () => {
  afterEach(async () => {
    await resetDb();
    delete process.env.DATABASE_URL;
    delete process.env.DATABASE_FALLBACK;
  });

  it("reports which engine is answering", async () => {
    await resetDb();
    process.env.DATABASE_PATH = ":memory:";
    await configureDriver(() => Promise.resolve(createSqliteDriver(":memory:")));
    expect((await databaseInfo()).engine).toBe("sqlite");
    expect((await databaseInfo()).fallback).toBeNull();
    delete process.env.DATABASE_PATH;
  });

  it("keeps the local file even when a bad DATABASE_URL is set, if asked to fall back", async () => {
    await resetDb();
    process.env.DATABASE_URL = "postgresql://nobody@127.0.0.1:1/none";
    process.env.DATABASE_FALLBACK = "on";
    process.env.DATABASE_PATH = ":memory:";
    const driver = await getDriver();
    expect(driver.kind).toBe("sqlite");
    expect((await databaseInfo()).fallback).toBeTruthy();
    delete process.env.DATABASE_PATH;
  });

  it("runs in memory when the disk is read-only, so a serverless host still answers", async () => {
    // Vercel mounts the code read-only and a file database fails with EROFS there.
    if (process.getuid?.() === 0) return; // root may write into the read-only directory
    await resetDb();
    const directory = mkdtempSync(join(tmpdir(), "read-only-"));
    chmodSync(directory, 0o555);
    try {
      process.env.DATABASE_PATH = join(directory, ".data", "melkara.db");
      const info = await databaseInfo();
      expect(info.engine).toBe("sqlite");
      expect(info.memory).toBe(true);
      expect(info.path).toBeNull();
      // The catalogue is seeded in memory too, which is what the chat reads.
      const areas = await one<{ n: number }>("SELECT count(*) AS n FROM catalog WHERE kind = 'area'");
      expect(Number(areas?.n)).toBeGreaterThan(0);
    } finally {
      chmodSync(directory, 0o755);
      rmSync(directory, { recursive: true, force: true });
      delete process.env.DATABASE_PATH;
    }
  });

  it("takes an explicit switch for an in-memory database", async () => {
    await resetDb();
    delete process.env.DATABASE_PATH;
    process.env.DATABASE_MEMORY = "on";
    const driver = await getDriver();
    expect(driver.kind).toBe("sqlite");
    expect((await databaseInfo()).memory).toBe(true);
    delete process.env.DATABASE_MEMORY;
  });

  it("refuses to run on a broken PostgreSQL instead of silently losing data", async () => {
    await resetDb();
    process.env.DATABASE_URL = "postgresql://nobody@127.0.0.1:1/none";
    await expect(getDriver()).rejects.toThrow(/PostgreSQL/);
  });
});

describe("the SQLite file", () => {
  beforeEach(async () => {
    await resetDb();
    process.env.DATABASE_PATH = ":memory:";
    await configureDriver(() => Promise.resolve(createSqliteDriver(":memory:")));
    await createUser("u1");
  });

  afterEach(async () => {
    await resetDb();
    delete process.env.DATABASE_PATH;
  });

  it("rolls a failed group of writes back", async () => {
    await expect(
      transaction(async () => {
        await run("UPDATE users SET name = ? WHERE id = ?", ["تغییر", "u1"]);
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect((await findUser("u1"))!.name).toBe("مهمان");
  });

  it("refuses a file written by another schema instead of half-working", async () => {
    const dir = await mkdtemp(join(tmpdir(), "melkara-test-"));
    const file = join(dir, "old.db");
    try {
      await configureDriver(() => Promise.resolve(createSqliteDriver(file)));
      await run("UPDATE meta SET value = ? WHERE key = 'schema_version'", ["0"]);
      await resetDb();
      await expect(configureDriver(() => Promise.resolve(createSqliteDriver(file)))).rejects.toThrow(new RegExp(SCHEMA_VERSION));
    } finally {
      await resetDb();
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("upgrades a version-2 file in place, keeping its rows", async () => {
    const dir = await mkdtemp(join(tmpdir(), "melkara-v2-"));
    const file = join(dir, "v2.db");
    try {
      // A minimal version-2 database, exactly as version 2 shipped it.
      const legacy = createSqliteDriver(file);
      await legacy.exec(
        "CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);\n" +
          "INSERT INTO meta (key, value) VALUES ('schema_version', '2');\n" +
          "CREATE TABLE users (id TEXT PRIMARY KEY, phone TEXT UNIQUE, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'guest', created_at TEXT NOT NULL);\n" +
          "INSERT INTO users (id, phone, name, kind, created_at) VALUES ('u_old', NULL, 'قدیمی', 'guest', '2026-01-01T00:00:00.000Z');",
      );
      await legacy.close();
      await resetDb();
      await configureDriver(() => Promise.resolve(createSqliteDriver(file)));
      const user = (await findUser("u_old"))!;
      expect(user).not.toBeNull();
      expect(user.telegram_id).toBeNull();
      expect((await one<{ value: string }>("SELECT value FROM meta WHERE key = 'schema_version'"))!.value).toBe(SCHEMA_VERSION);
      // …and telegram linking works on the migrated rows.
      expect((await attachTelegram("u_old", "tg-migrated", "آزاده")).status).toBe("linked");
    } finally {
      await resetDb();
      await rm(dir, { recursive: true, force: true });
    }
  });
});
