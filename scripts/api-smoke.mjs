/**
 * Exercises the API the way the browser does: one cookie jar, one guest account.
 *   npm run build && npm start   # in another terminal
 *   node scripts/api-smoke.mjs
 */
import assert from "node:assert/strict";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
let cookie = "";

async function call(path, init = {}) {
  const response = await fetch(BASE + path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(cookie ? { cookie } : {}), ...init.headers },
  });
  const set = response.headers.getSetCookie?.() ?? [];
  for (const line of set) {
    const pair = line.split(";")[0];
    if (pair.startsWith("melkara_sid=")) cookie = pair;
  }
  const type = response.headers.get("content-type") ?? "";
  const body = type.includes("json") ? await response.json() : await response.text();
  return { status: response.status, body, type };
}

let passed = 0;
const step = async (name, fn) => {
  try {
    await fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    console.log(`  ✗ ${name}\n    ${error.message}`);
    process.exitCode = 1;
  }
};

const json = (method, body) => ({ method, body: JSON.stringify(body) });

await step("health reports the database", async () => {
  const { status, body } = await call("/api/health");
  assert.equal(status, 200);
  assert.equal(body.ok, true);
  assert.ok(["sqlite", "postgres"].includes(body.database.engine));
  // A local run may fall back to SQLite when the configured PostgreSQL is out of reach.
  if (body.database.fallback) console.log(`    (PostgreSQL in reach نیست: ${body.database.fallback})`);
});

await step("bootstrap gives a guest an account, content and seeded history", async () => {
  const { status, body } = await call("/api/bootstrap");
  assert.equal(status, 200);
  assert.equal(body.user.signedIn, false);
  assert.ok(body.user.id);
  assert.ok(body.catalog.areas.length > 0);
  assert.ok(body.conversations.some((c) => c.id === "seed_invest"));
  assert.equal(body.usage.plan, "free");
  assert.ok(cookie.startsWith("melkara_sid="));
});

await step("the same cookie keeps the same account", async () => {
  const first = await call("/api/bootstrap");
  const second = await call("/api/bootstrap");
  assert.equal(first.body.user.id, second.body.user.id);
});

await step("a saved area and the cart are stored on the server", async () => {
  assert.equal((await call("/api/saved-areas", json("PUT", { slug: "salsabil", saved: true }))).body.savedAreas.includes("salsabil"), true);
  assert.equal((await call("/api/saved-areas", json("PUT", { slug: "salsabil", saved: false }))).body.savedAreas.includes("salsabil"), false);
  assert.equal((await call("/api/cart", json("PUT", { slug: "first-smart-buy" }))).body.cart, "first-smart-buy");
  const { body } = await call("/api/bootstrap");
  assert.equal(body.library.cart, "first-smart-buy");
});

await step("the profile survives a reload and rejects nonsense", async () => {
  const profile = {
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
  assert.equal((await call("/api/me/profile", json("PUT", profile))).status, 200);
  assert.equal((await call("/api/bootstrap")).body.profile.cash, 3_000_000_000);
  const bad = await call("/api/me/profile", json("PUT", { ...profile, city: "" }));
  assert.equal(bad.status, 400);
  assert.ok(bad.body.error);
});

await step("a conversation is kept with its computed blocks", async () => {
  const conversation = {
    id: "conv_smoke",
    title: "قدرت خرید",
    topic: "گفتگوی تازه",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    messages: [
      { id: "m1", role: "user", text: "قدرت خرید من چقدر است؟", createdAt: new Date().toISOString(), source: "text" },
      {
        id: "m2",
        role: "assistant",
        text: "قدرت خرید شما ۳ میلیارد است.",
        parts: [{ type: "block", block: { kind: "power", totalAssets: 3, reserved: 0, loan: 0, power: 3, basis: "statement" } }, { type: "text", text: "قدرت خرید شما ۳ میلیارد است." }],
        createdAt: new Date().toISOString(),
        source: "text",
        status: "done",
      },
    ],
  };
  assert.equal((await call("/api/conversations/conv_smoke", json("PUT", conversation))).status, 200);
  const stored = (await call("/api/conversations")).body.conversations.find((c) => c.id === "conv_smoke");
  assert.equal(stored.messages.length, 2);
  assert.equal(stored.messages[1].parts[0].block.kind, "power");
  assert.equal((await call("/api/conversations/conv_smoke", { method: "DELETE" })).status, 200);
  assert.equal((await call("/api/conversations")).body.conversations.some((c) => c.id === "conv_smoke"), false);
});

await step("orders, tickets, consults, notifications and reports are written", async () => {
  const order = { id: "ord_smoke", title: "دورهٔ اولین خرید هوشمند", amount: 1_200_000, status: "paid", createdAt: new Date().toISOString(), courseSlug: "first-smart-buy" };
  assert.equal((await call("/api/orders", json("POST", order))).status, 201);
  const ticket = { id: "tkt_smoke", category: "پرداخت", message: "کمک لازم دارم", createdAt: new Date().toISOString() };
  assert.equal((await call("/api/tickets", json("POST", ticket))).status, 201);
  const consult = { id: "cns_smoke", topic: "خرید", summary: "مشاوره", day: "شنبه", slot: "۱۰:۰۰", phone: "09120000000", status: "pending", createdAt: new Date().toISOString() };
  assert.equal((await call("/api/consults", json("POST", consult))).status, 201);
  assert.equal((await call("/api/consults/cns_smoke", json("PATCH", { status: "cancelled" }))).status, 200);
  const notification = { id: "n_smoke", title: "تست", body: "متن", href: "/", createdAt: new Date().toISOString(), read: false };
  assert.equal((await call("/api/notifications", json("POST", notification))).status, 201);
  assert.equal((await call("/api/notifications/read", json("POST", {}))).status, 200);

  const usage = (await call("/api/usage")).body;
  const report = { id: "rep_smoke", title: "گزارش", areas: ["salsabil", "jeyhoon"], budget: 1000, createdAt: new Date().toISOString() };
  const made = await call("/api/reports", json("POST", report));
  assert.equal(made.status, 201);
  assert.equal(made.body.credits, usage.credits - 3);

  const library = (await call("/api/bootstrap")).body.library;
  assert.ok(library.orders.some((o) => o.id === "ord_smoke"));
  assert.ok(library.consults.some((c) => c.status === "cancelled"));
  assert.ok(library.notifications.every((n) => n.read));
  assert.ok(library.reports.some((r) => r.id === "rep_smoke"));
});

await step("a report without credits is refused", async () => {
  const report = { id: "rep_poor", title: "گزارش دوم", areas: ["salsabil", "jeyhoon"], budget: 1000, createdAt: new Date().toISOString() };
  const { status, body } = await call("/api/reports", json("POST", report));
  assert.equal(status, 409);
  assert.equal(body.credits, 0);
});

await step("choosing a plan adds its credits", async () => {
  const { body } = await call("/api/plan", json("PUT", { plan: "plus" }));
  assert.equal(body.usage.plan, "plus");
  assert.ok(body.usage.credits >= 10);
});

await step("messages are counted on the account", async () => {
  const before = (await call("/api/usage")).body.sentMessages;
  const after = (await call("/api/usage", json("POST", { delta: 1 }))).body.sentMessages;
  assert.equal(after, before + 1);
});

await step("admin settings are read and written", async () => {
  const saved = await call("/api/admin/settings", json("PUT", { limit: { freeMessages: 7 } }));
  assert.equal(saved.status, 200);
  assert.equal(saved.body.limit.freeMessages, 7);
  assert.equal((await call("/api/bootstrap")).body.admin.limit.freeMessages, 7);
  await call("/api/admin/settings", json("PUT", { limit: { freeMessages: 5 } }));
});

await step("catalog endpoints answer for areas and courses", async () => {
  assert.ok((await call("/api/areas")).body.areas.length > 0);
  assert.equal((await call("/api/areas/salsabil")).body.area.slug, "salsabil");
  assert.equal((await call("/api/areas/nope")).status, 404);
  assert.ok((await call("/api/courses")).body.courses.length > 0);
  assert.equal((await call("/api/market")).body.rates.length, 4);
  assert.equal((await call("/api/plans")).body.plans.length, 3);
});

await step("a code is issued, a wrong code is refused, the right one signs in", async () => {
  const issued = await call("/api/auth/code", json("POST", { phone: "09121234567" }));
  assert.equal(issued.status, 200);
  assert.match(issued.body.demoCode, /^\d{5}$/);
  const wrong = await call("/api/auth/verify", json("POST", { phone: "09121234567", code: "00000" }));
  assert.equal(wrong.status, 400);
  const right = await call("/api/auth/verify", json("POST", { phone: "09121234567", code: issued.body.demoCode }));
  assert.equal(right.status, 200);
  assert.equal(right.body.user.signedIn, true);
  // The guest kept their data: the same account now has a phone.
  const boot = (await call("/api/bootstrap")).body;
  assert.equal(boot.user.signedIn, true);
  assert.equal(boot.user.phone, "09121234567");
  assert.ok(boot.library.orders.some((o) => o.id === "ord_smoke"));
});

await step("export returns the account as a file", async () => {
  const { status, body, type } = await call("/api/me/export");
  assert.equal(status, 200);
  assert.match(type, /application\/json/);
  assert.equal(body.user.phone, "09121234567");
  assert.ok(body.conversations.length > 0);
});

await step("signing out ends the session", async () => {
  assert.equal((await call("/api/auth/signout", { method: "POST" })).status, 200);
  assert.equal((await call("/api/bootstrap")).body.user.signedIn, false);
});

// With no TELEGRAM_BOT_TOKEN the server answers the Mini App handshake with the demo
// session — the same convenience the phone login got. With one configured, only a
// correctly signed initData is accepted (exercised when TELEGRAM_SMOKE_TOKEN is set).
if (process.env.TELEGRAM_SMOKE_TOKEN) {
  await step("telegram mini app: without initData the handshake is refused", async () => {
    const result = await call("/api/auth/telegram", json("POST", {}));
    assert.equal(result.status, 400);
  });
} else {
  await step("telegram mini app: demo handshake signs the guest in", async () => {
    const result = await call("/api/auth/telegram", json("POST", {}));
    assert.equal(result.status, 200);
    assert.equal(result.body.user.signedIn, true);
    assert.equal((await call("/api/bootstrap")).body.user.signedIn, true);
    assert.equal((await call("/api/auth/signout", { method: "POST" })).status, 200);
  });
}

if (process.env.TELEGRAM_SMOKE_TOKEN || process.env.BALE_SMOKE_TOKEN) {
  const { createHmac } = await import("node:crypto");
  const sign = (token, fields) => {
    const secret = createHmac("sha256", "WebAppData").update(token).digest();
    const check = Object.entries(fields).map(([k, v]) => `${k}=${v}`).sort().join("\n");
    const hash = createHmac("sha256", secret).update(check).digest("hex");
    return new URLSearchParams({ ...fields, hash }).toString();
  };
  const authDate = String(Math.floor(Date.now() / 1000));
  const user = JSON.stringify({ id: 987654, first_name: "smoke" });

  if (process.env.TELEGRAM_SMOKE_TOKEN) {
    const token = process.env.TELEGRAM_SMOKE_TOKEN;
    await step("telegram mini app: a tampered initData is refused", async () => {
      const raw = sign(token, { auth_date: authDate, user }).slice(0, -1) + "0";
      const result = await call("/api/auth/telegram", json("POST", { initData: raw }));
      assert.equal(result.status, 401);
    });
    await step("telegram mini app: a correctly signed initData is accepted", async () => {
      const raw = sign(token, { auth_date: authDate, user });
      const result = await call("/api/auth/telegram", json("POST", { initData: raw }));
      assert.equal(result.status, 200);
      assert.equal(result.body.user.signedIn, true);
      assert.equal((await call("/api/auth/signout", { method: "POST" })).status, 200);
    });
  }

  if (process.env.BALE_SMOKE_TOKEN) {
    const token = process.env.BALE_SMOKE_TOKEN;
    await step("bale mini app: a tampered initData is refused", async () => {
      const raw = sign(token, { auth_date: authDate, user }).slice(0, -1) + "0";
      const result = await call("/api/auth/bale", json("POST", { initData: raw }));
      assert.equal(result.status, 401);
    });
    await step("bale mini app: a correctly signed initData is accepted", async () => {
      const raw = sign(token, { auth_date: authDate, user });
      const result = await call("/api/auth/bale", json("POST", { initData: raw }));
      assert.equal(result.status, 200);
      assert.equal(result.body.user.signedIn, true);
      assert.equal((await call("/api/auth/signout", { method: "POST" })).status, 200);
    });
  }
}
if (!process.env.BALE_SMOKE_TOKEN) {
  await step("bale mini app: without a bot token the handshake is refused (501)", async () => {
    const result = await call("/api/auth/bale", json("POST", {}));
    assert.equal(result.status, 501);
  });
}

await step("deleting the account removes the data", async () => {
  const before = (await call("/api/bootstrap")).body;
  assert.ok(before.library.notifications.length > 0);
  assert.equal((await call("/api/me", { method: "DELETE" })).status, 200);
  const after = (await call("/api/bootstrap")).body;
  assert.notEqual(after.user.id, before.user.id);
  assert.equal(after.library.orders.length, 0);
});

console.log(`\n${passed} passed${process.exitCode ? ", some failed" : ""}`);
