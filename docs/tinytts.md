# tiny-ava v2 — خوانشِ پاسخ‌ها؛ داخل مرورگر (ONNX Runtime Web)، با فالبک سرور

این سند یکپارچگیٔ **tiny-ava v2** (TTS فارسی، ۲۴ kHz، ONNX) را توضیح می‌دهد: معماری، فایل‌ها، مجوز، ساخت، تأیید و نتایج اندازه‌گیری‌شده.

- موتور: [mallahyari/tiny-ava](https://github.com/mallahyari/tiny-ava) (v2؛ بر پایهٔ `tiny-voca`) — مدل ۸٫۲ میلیون پارامتری، سه صدا در یک فایل
- مدل: `tiny-ava-v2.onnx` (۳۴٫۴ MB) + `g2p_encoder.onnx` (۳٫۳ MB) + `g2p_decoder.onnx` (۵٫۱ MB) + `lexicon_en.tsv` (۳٫۳ MB)؛ مجموع ≈ **۴۶ MB**، یک‌بار دانلود و در Cache Storage نگه‌داری می‌شود
- اجرا: ONNX Runtime Web 1.20.1 (`ort.wasm.min.js`، WASM تک‌ریسمانی) داخل **Web Worker** — صدا از دستگاه خارج نمی‌شود
- نرخ نمونه: ۲۴ kHz؛ صداهای مجاز: **پریسا (parisa)** و **مانا (mana)** — Maya/voa_man عمداً سیم‌کشی نشده‌اند

## ۱) معماری

```
مرورگر
┌───────────────────┐   Cache Storage (tiny-tts-models-v1)   ┌─────────────────────┐
│ message-bubble    │         ↑ fetch یک‌بار                 │ /models/tiny-tts/*   │
│   ↓ speaker.ts    │         │                              └─────────────────────┘
│ createSpeaker     │   ┌─────┴──────────┐
│   ↓ say()         │   │ lib/speech/    │  صفِ جمله‌ها (pipeline) + watchdog
│ tiny-tts.ts      ├──►│ tiny-tts.ts    │  in-flight dedupe؛ سریال‌سازی داخل ورکر
│   │ speakTinyTts  │   │ speakTinyTts → │
│   ↓ chunk/done    │   └─────┬──────────┘
│ speaker-button    │         │ postMessage
└───────────────────┘   ┌─────▼──────────┐
                        │ vendor worker  │  normalize → G2P رسمی فارسی (Persian G2P ONNX)
                        │ (adapt از      │  → tiny-ava-v2.onnx → Float32 PCM (24 kHz)
                        │  upstream demo)│
                        └────────────────┘
```

تصمیم‌های کلیدی:

- **چرا داخل مرورگر (و نه فقط صدای سرور):** صدا از دستگاه خارج نمی‌شود؛ روی Vercel/هاست استاتیک بدون هیچ سرویس صدا کار می‌کند؛ اولین جملهٔ هر پاسخ بلافاصله پس از آماده‌شدن مدل صدا می‌گیرد؛ هزینهٔ هر خوانش صفر است. فالبک به ترتیب: tiny-ava ← صدای فارسیِ خود دستگاه (`speechSynthesis`) ← `/api/speech` (آخرین چاره؛ پیام خطای واقعی سرویس‌دهنده نشان داده می‌شود).
- **Worker:** استنتاج روی ترد جدا؛ UI قفل نمی‌شود. کش شدن مدل‌ها در Cache Storage (`tiny-tts-models-v1`) — بازدید دوم **صفر** درخواست شبکه برای مدل می‌کند.
- **Lazy-load:** مدل‌ها فقط هنگام اولین خوانش دانلود می‌شوند؛ در لندینگ/صفحات دیگر اصلاً لمس نمی‌شوند.
- **صف + dedupe:** جمله‌ها به ترتیب ساخته و پخش می‌شوند؛ درخواست تکراری همزمان برای همان متن پخش نمی‌شود؛ توقف («توقف صدا») کل سلسله را متوقف می‌کند.
- **G2P رسمی upstream:** همان `persian-g2p-tiny` و lexicon انگلیسی بالادست — جایگزین دستی/تجربی نشد.
- **ابزارِ گفتن «نمونهٔ صدا»:** نام «vahidi ai» و اعدادِ فارسی (۸۵٬۰۰۰٬۰۰۰ / ۱۲٫۵٪ / ۱۴:۳۰) برای خوانش تستی استفاده می‌شوند — متن آزمایشی محض است، نه رفتار تولیدی.

## ۲) مجوز و نگهداشت اعتبار

بر اساس [ریپوی رسمی tiny-ava](https://github.com/mallahyari/tiny-ava) (بخش «Credits & License»؛ ۲۰۲۶-۱۲-۲۲ تأیید شد — **کارت Hugging Face از این محیط قابل دسترس نبود**، پس معیار مجوز همان بیانیهٔ آپستریم است):

- **وزن مدل‌ها (tiny-ava-v2.onnx و اجزای G2P):** CC BY 4.0 — استفادهٔ آزاد شخصی/پژوهشی/تجاری با ذکر منبع. منبع لازم: «Powered by tiny-ava (Mehdi Allahyari / OncillaAI)» + لینک `mehdi-hf/tiny-ava`. این خط در کارت تنظیمات صدا (صفحهٔ پروفایل ← صدا) به کاربر نمایش داده می‌شود.
- **کد (worker.js):** Apache-2.0 (فایل `public/vendor/tiny-tts/LICENSE`).
- **ONNX Runtime Web:** MIT — © Microsoft.
- جزئیات و ارائهٔ کامل در `public/vendor/tiny-tts/NOTICE.md`.

مدل‌ها داخل گیت **نیستند**؛ `scripts/download-tinytts-model.mjs` (با `prebuild`) آن‌ها را از `huggingface.co` می‌گیرد و **SHA-256** آن‌ها را با مقادیر پین‌شده بررسی می‌کند (دانلود ناقص/خراب = بیلد شکست می‌خورد). `ort-wasm-simd-threaded.mjs` نیز (۱٫۲۰٫۱) همان‌جا پین می‌شود — نبودنش ORT را در اولین بارگذاری خفه می‌کرد (کشف و رفع شد).

## ۳) ساخت و تأیید

```bash
npm run build                    # prebuild → scripts/download-tinytts-model.mjs (مدل‌ها + SHA-256)
npm start                        # روی :3000
CHROMIUM_PATH=/tmp/chromium LD_LIBRARY_PATH=/tmp/al2023/lib:$LD_LIBRARY_PATH \
  node scripts/verify-tts.mjs    # تأیید سرتاسری (Playwright): دانلود ≥ ۴۰MB، کش، reload بدون شبکه، probe، فالبک ۴۰۴
CPU_THROTTLE=4 node scripts/verify-tts.mjs   # همان با CPU چهار برابر کند (proxy دستگاه ضعیف)
CHROMIUM_PATH=/tmp/chromium npm run test:e2e   # E2E کل اپ (۳۱ تست)
npx vitest run                    # واحدها (tiny-tts-text.test.ts و …)
```

`scripts/verify-tts.mjs` این‌ها را assert می‌کند: صفر تماس با `/api/speech` در مسیر موفق، کل دانلود مدل (بیش از ۴۰ MB روی سیم)، کلیدهای Cache Storage دقیقاً چهار تا، reload بازدید دوم با **صفر** درخواست `/models/*`، دکمهٔ pause/resume/stop، پیام تست صدا، پروب موجِ صدای واقعی (peak/RMS) برای پریسا و مانا، پیام خطای فارسی «پخش نشد.» وقتی مدل دانلود نشود، نبود دکمهٔ خوانش روی حباب خطا، و نبودن هیچ pageError. موج‌صداهای نمونه در `test-results/tiny-ava-{parisa,mana}.wav` (خارج از گیت) ذخیره می‌شوند.

## ۴) نتایج اندازه‌گیری‌شده (۲۰۲۶-۰۱-۰۱، Chromium روی سرور داخلی، نمونهٔ تکی)

| مورد | اندازه‌گیری |
|---|---|
| دانلود مدل‌ها (بار اول) | ۴ فایل، ≈ **۴۲٫۷ MB** روی سیم (tiny-ava-v2 ۳۶٫۰ MB + decoder ۵٫۳ MB + encoder ۳٫۵ MB + lexicon ۳٫۵ MB) |
| صفحهٔ بازدید دوم | **۰** درخواست شبکه برای مدل‌ها (Cache Storage؛ verify-tts اثبات می‌کند) |
| ساخت ۱ جملهٔ فارسی (پریسا) | ≈ ۰٫۴۵–۰٫۵۰ s کل (g2p ≈ ۰٫۲ s + استنتاج ≈ ۰٫۲۵ s) → ≈ **۶–۷ ثانیه صوت** در هر ساخت |
| ساخت ۳ جملهٔ یک‌جا (پریسا) | ≈ ۲٫۲ s → ۱۰٫۹ s صوت (≈ **۴٫۹× RT**) |
| ساخت با CPU throttled ۴× | ≈ همان (job با g2p ۰٫۲۴ s + tts ۰٫۲۵ s؛ نمونهٔ تکی، تنها proxy تقریبی است) |
| cold-run کل (دانلود+init+اولین جمله+پخش) | ≈ **۲۱ s** |
| JS heap (CDP JSHeapUsedSize، بعد از بارگذاری مدل+پخش) | ≈ **۹٫۸ MB** — NB: `performance.memory.usedJSHeapSize` در این بیلد headless ثابت ۱۰ MB برمی‌گرداند؛ CDP ترجیح داده شد |
| نسبت سرعت ×۱٫۴ (probe) | ۶٫۱۳ s → ۴٫۴۶ s (×1٫37 — با Sonic-WSOLA همتاییِ upstream نیست؛ speed از G2P×طول می‌گذرد) |

تخمین‌ها در برابر واقعیت:

- **حجم دانلود** (~۴۶ MB طبق بالادست) — اندازه‌یاب: درست (۴۲٫۷ MB).
- **سرعتِ h/w:** بالادست ۳۴–۸۱× RT روی CPU چندترده اعلام می‌کند؛ اندازهٔ ما ~۵× RT تک‌ریسمان headless است (ترد WASM تک‌ریسمانی + بدون Sonic). روی موبایلِ واقعی ممکن است کندتر باشد — **اندازه‌گیری نشده؛ تخمین محتاطانه: ۱–۴× RT**.
- **مصرف حافظه:** اندازهٔ snapshot قطعه‌ای WASM از چشم JS پنهان است؛ عدد CDP فقط heap JS را می‌سنجد، نه کل RSS — برای حافظهٔ واقعی باید روی دستگاه واقعی profile شود.

## ۵) محدودیت‌ها و کارهای بعدی

- **سرعت بالاتر از ۱٫۳×** در upstream با Sonic WSOLA (post-stretch) انجام می‌شود؛ این یکپارچه‌سازی speed را از G2P می‌گذراند، پس RT «واقعی» نیست — یعنی X>1 سریع‌تر بلند می‌شود، نه کندترِ فهم‌شده؛ هدف فعلی فقط فراهم‌کردن کنترل speed بوده است. Sonic-stretch در عوض کیفیت را روی X>2 بهتر حفظ می‌کند — در صورت نیاز، پورت کتابخانهٔ کوچکِ WSOLA به WASM، کار بعدیِ مشخص است.
- **محدودیت‌های صدا:** Maya/voa_man عمداً غیرفعال‌اند (تمرکز فارسی). parisa/mana هردو female‌اند.
- **thread:** ORT تک‌ریسمانی است؛ enable شدن چندتره (`ort-wasm-simd-threaded` چند-job) نتیجه‌اش باید روی دستگاه واقعی سنجیده شود.
- **شکست دانلود مدل** (۴۰۴/آفلاین) خودکار به صدای فارسی دستگاه، سپس صدای سرور می‌افتد؛ در همان لحظه خطای فارسی «صدای پاسخ پخش نشد.»/«…ادامه می‌یابد» toast می‌شود.
- **کش برای همیشه؟** نام Cache Storage نسخه‌بندی‌شده (`tiny-tts-models-v1`) است؛ با ارتقای مدل، نام را عوض کنید تا نسخه‌های قدیمی invalid شوند.
