/**
 * A stand-in for the model, for tests only. The app really calls it over the
 * OpenAI-compatible API (`AI_BASE_URL`), so the browser tests exercise the same
 * path as production: the "model" computes, and the app only draws the cards.
 *
 *   node scripts/model-stub.mjs            # listens on :4010
 *   AI_BASE_URL=http://127.0.0.1:4010/v1 AI_API_KEY=stub npm start
 *
 * Every number below is fixed on purpose: the tests check that the app shows
 * what the model sent, not that the app can calculate.
 */
import http from "node:http";

const PORT = Number(process.env.STUB_PORT || 4010);
const B = 1_000_000_000;
const M = 1_000_000;

const salsabil = { slug: "salsabil", name: "سلسبیل", sizeMin: 45, sizeMax: 58, price: "۷۸ تا ۹۲ میلیون هر متر", metro: "۸ دقیقه", limitation: "کوچه‌های باریک", confidence: "بالا", fits: true };
const jeyhoon = { slug: "jeyhoon", name: "جیحون", sizeMin: 42, sizeMax: 55, price: "۷۰ تا ۸۵ میلیون هر متر", metro: "۱۲ دقیقه", limitation: "شلوغی روزانه", confidence: "متوسط", fits: true };

const power = (basis) => ({ kind: "power", totalAssets: 5 * B, reserved: 500 * M, loan: 0, power: 4 * B, basis });
const areas = { kind: "areas", areaMin: 45, items: [salsabil, jeyhoon] };
const intake = { title: "بودجه‌ام را مشخص کنیم", description: "گام‌های کوتاه، داخل گفتگو", href: "/intake" };
const areasAction = { title: "دیدن پیشنهاد مناطق", href: "/areas" };

/** The reply the "model" gives, chosen by what was asked. */
function answer(text, { voice, event }) {
  const said = text.replace(/\s+/g, " ");
  if (event === "profile-saved") {
    return {
      content: "اطلاعاتت را گرفتم؛ با ۴ میلیارد تومان بودجه، متراژ حدود ۵۰ متر در محله‌های میانی در می‌آید. قدم بعدی: دو گزینهٔ اول را ببین.",
      cards: { blocks: [power("profile")], action: areasAction },
    };
  }
  if (/خطا/.test(said)) return { fail: true };
  if (/چه کارهایی بلدی/.test(said)) {
    return {
      content: "این‌ها را برایت حساب می‌کنم: قدرت خرید، محله‌های در بودجه، قسط وام، هزینهٔ معامله، پس‌انداز و تبدیل رهن و اجاره.",
      cards: {
        blocks: [{
          kind: "capabilities",
          items: [
            { group: "وام و اقساط", title: "قسط وام", example: "قسط وام ۸۰۰ میلیون ۵ ساله" },
            { group: "بودجه", title: "قدرت خرید", example: "قدرت خرید من چقدر است؟" },
            { group: "محله", title: "پیشنهاد محله", example: "کدام محله به بودجه‌ام می‌خورد؟" },
          ],
        }],
        suggestions: ["قسط وام ۸۰۰ میلیون ۵ ساله", "قدرت خرید من چقدر است؟"],
      },
    };
  }
  if (/قسط وام/.test(said)) {
    return {
      content: "نتیجه: ۸۰۰ میلیون وام پنج‌ساله با نرخ ۲۳ درصد، قسط ماهانه ۲۲ میلیون تومان می‌شود.",
      cards: { blocks: [{ kind: "loan", amount: 800 * M, annualPercent: 23, months: 60, monthly: 22 * M, total: 1_320 * M, interest: 520 * M }] },
    };
  }
  if (/برنامه/.test(said)) {
    // Some real models put the cards inside their own words like this.
    const card = { kind: "result", title: "از هدف تا برنامه", headline: "قدم اول: عددها را روشن کنیم", rows: [{ label: "اطلاعات لازم", value: "بودجهٔ فعلی، پس‌انداز ماهانه و محلهٔ هدف" }], note: "رشد قیمت یا سود تضمین‌شده نیست.", say: "سرمایهٔ فعلی و پس‌انداز ماهانه‌ات را بگو." };
    return { content: `**برای چیدن برنامه**، سرمایهٔ فعلی و پس‌انداز ماهانه‌ات را لازم دارم.\n\n[[کارت‌های نشان‌داده‌شده: [${JSON.stringify(card)}]]]\n\n- بعد با هم متراژ ممکن را حساب می‌کنیم.` };
  }
  if (/چک‌لیست/.test(said)) {
    return {
      content: "چک‌لیست بازدید را برایت ساختم؛ پیش از پرداخت، سند و مالک را ببین.",
      cards: { blocks: [{ kind: "checklist", title: "چک‌لیست بازدید خانه", say: "پنج مورد را در بازدید بررسی کن.", groups: [{ title: "سند و مالک", items: ["سند و نام مالک", "پایان کار"] }] }] },
    };
  }
  if (/متر در جیحون/.test(said)) {
    return {
      content: "۶۰ متر در جیحون با ۸۰ میلیون هر متر، ۴ میلیارد و ۸۰۰ میلیون می‌شود؛ کمی بالای بودجه‌ات.",
      cards: { blocks: [{ kind: "price", meters: 60, budget: 4 * B, rows: [{ name: "جیحون", min: 4_200 * M, max: 4_800 * M, gap: 800 * M }] }] },
    };
  }
  if (/نقد دارم/.test(said)) {
    return {
      content: "با عددی که گفتی، ۴ میلیارد تومان نقد و ذخیرهٔ خودت را کنار گذاشتم: قدرت خرید ۴ میلیارد است.",
      cards: { blocks: [power("stated")] },
    };
  }
  if (/محله/.test(said)) {
    const content = voice
      ? "با ۴ میلیارد تومان، سلسبیل و جیحون در بودجه‌ات هستند. تحلیل من همین است؛ قدم بعدی: جزئیات سلسبیل را ببین."
      : "با ۴ میلیارد تومان، دو محله در بودجه‌ات هستند؛ سلسبیل دسترسی بهتری دارد. تحلیل من همین است؛ قدم بعدی: جزئیات سلسبیل را ببین.";
    return { content, cards: { blocks: [areas], action: areasAction, suggestions: ["جزئیات سلسبیل"] } };
  }
  if (/آموزش/.test(said)) {
    return {
      content: "برای اولین خرید، دورهٔ «اولین خرید هوشمند» را ببین؛ دو درسش رایگان است.",
      cards: { blocks: [{ kind: "courses", items: [{ slug: "first-smart-buy", title: "اولین خرید هوشمند", price: 1_900_000, freeLessons: 2 }] }], action: { title: "آموزش‌های مرتبط", href: "/courses" } },
    };
  }
  if (/قدرت خرید/.test(said)) {
    return { content: voice ? "قدرت خریدت ۴ میلیارد تومان است؛ حدود ۵۰ متر." : "قدرت خریدت را حساب کردم: ۴ میلیارد تومان.", cards: { blocks: [power("profile")], action: intake } };
  }
  if (/نمونهٔ صدا/.test(said)) {
    // Deterministic reply for the tiny-ava (on-device TTS) verification: digits, percent with a
    // decimal, clock time, mixed English, Persian punctuation and نیم‌فاصله — one line.
    return { content: "قیمت امروز ۸۵٬۰۰۰٬۰۰۰ تومان است؛ رشدِ ۱۲٫۵ درصد داشته است! ساعت ۱۴:۳۰ جلسه داریم. RTX 4090 برای هوش مصنوعی مناسب است؟ پاسخ کوتاه: بله، می‌شود اما مراقب بودجه باش." };
  }
  return {
    content: "با عددی که گفتی، ۴ میلیارد تومان قدرت خرید داری. تحلیل من همین است؛ قدم بعدی: بودجه‌ات را دقیق کنیم.",
    cards: { blocks: [power("stated")], action: intake, suggestions: ["کدام محله به بودجه‌ام می‌خورد؟"] },
  };
}

let seen = {};
const id = () => `stub-${Math.random().toString(36).slice(2)}`;

function stream(res, { content, cards }) {
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
  const send = (delta, finish = null) => res.write(`data: ${JSON.stringify({ id: id(), object: "chat.completion.chunk", created: Math.floor(Date.now() / 1000), model: "stub", choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`);
  const words = content.match(/.{1,24}/gs) ?? [];
  let i = 0;
  const tick = () => {
    if (i < words.length) {
      send({ content: words[i++] });
      setTimeout(tick, 110);
      return;
    }
    if (cards) send({ tool_calls: [{ index: 0, id: id(), type: "function", function: { name: "show_cards", arguments: JSON.stringify(cards) } }] });
    send({}, "stop");
    res.write("data: [DONE]\n\n");
    res.end();
  };
  setTimeout(tick, 60);
}

const server = http.createServer((req, res) => {
  // The one GET the app uses: the account's model list (OpenAI-compatible /models).
  if (req.method === "GET" && req.url.endsWith("/models")) {
    return res.writeHead(200, { "Content-Type": "application/json" }).end(
      JSON.stringify({
        object: "list",
        data: [
          { id: "gpt-6-luna", object: "model" },
          { id: "gapgpt/deepseek-v4.1-flash", object: "model" },
          { id: "gapgpt/whisper-1", object: "model" },
          { id: "gapgpt/glm-4-flash", object: "model" },
          { id: "gemini-3.8-flash-tts", object: "model" },
          { id: "gpt-4o-mini-tts", object: "model" },
        ],
      }),
    );
  }
  if (req.method !== "POST") return res.writeHead(405).end();
  let raw = "";
  req.on("data", (chunk) => (raw += chunk));
  req.on("end", () => {
    const body = JSON.parse(raw || "{}");
    const messages = body.messages ?? [];
    const system = messages.find((m) => m.role === "system")?.content ?? "";
    const last = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
    const event = /پروفایل مالی‌ام را ذخیره کردم/.test(last) ? "profile-saved" : undefined;
    const voice = system.includes("شنیده می‌شود");
    const reply = answer(last, { voice, event });
    if (reply.fail) {
      // The server tries the second model after the first refusal, so both must
      // fail once: the message then shows the retry button, and the retry works.
      seen.failures = (seen.failures ?? 0) + 1;
      if (seen.failures <= 2) {
        res.writeHead(500, { "Content-Type": "application/json" }).end(JSON.stringify({ error: { message: "stub failure" } }));
        return;
      }
      return stream(res, { content: "در خدمتم؛ این بار پاسخ آمد. با عددی که گفتی ۴ میلیارد تومان قدرت خرید داری.", cards: { blocks: [power("stated")] } });
    }
    seen = {};
    stream(res, reply);
  });
});

server.listen(PORT, "127.0.0.1", () => console.log(`model stub on http://127.0.0.1:${PORT}/v1`));
