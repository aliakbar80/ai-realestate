# دیپلوی web + Telegram Mini App + Bale Mini App

یک سرویس Next.js برای هر سه پوسته کافی است؛ هر سه از همان origin سرو می‌شوند.

## پیش‌نیازها

| مورد | چرا |
| --- | --- |
| `DATABASE_URL` روی PostgreSQL (pooled) | بدون آن روی Vercel هر نمونه DB تازه می‌سازد و حساب‌ها نمی‌مانند — **مقدم بر هر چیز** |
| دامنهٔ HTTPS (فعلی: `https://vahidiai.vercel.app`) | Mini Appها فقط HTTPS باز می‌شوند |
| بات تلگرام و/یا بازوی بله (از @BotFather هر کدام) | بدون توکن، ورود پیام‌رسان فعال نمی‌شود (تلگرام: نمایشی؛ بله: ۵۰۱) |

## متغیرهای محیطی (Vercel → Settings → Environment Variables)

### هسته (همان قبلی)
- `AI_API_KEY`، `AI_BASE_URL`، `AI_MODEL` … (چت)
- `DATABASE_URL` (pooled)، `DATABASE_SSL` در صورت نیاز، `DATABASE_POOL`، `DATABASE_CONNECT_TIMEOUT`
- `ADMIN_TOKEN` (توصیه می‌شود)
- `OTP_DEMO` (برای پروداکشن بدون درگاه پیامک بگذار بماند؛ بی‌آن ورود با پیامک کار نمی‌کند)
- `NEXT_PUBLIC_SITE_URL` (مثلاً `https://vahidiai.vercel.app`)

### تلگرام
| نام | مقدار | نکته |
| --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | توکن بات | فقط سرور؛ هرگز `NEXT_PUBLIC_` |
| `TELEGRAM_AUTH_MAX_AGE` | `86400` (یا کمتر، مثلاً `3600`) | تازگی initData |
| `TELEGRAM_DEMO` | `off` | ورود نمایشی را می‌بندد |

### بله
| نام | مقدار | نکته |
| --- | --- | --- |
| `BALE_BOT_TOKEN` | توکن بازو | فقط سرور |
| `BALE_AUTH_MAX_AGE` | `86400` | تازگی initData |
| `BALE_DEMO` | **تعریف نکن** | فقط برای تست محلی؛ پروداکشن بدون این همان ۵۰۱ِ امن است |

> هیچ سکرتی را در ریپو نگذار؛ `.env.local` در `.gitignore` است و `.env.example` فقط placeholder دارد.

## سربرگ‌های امنیتی (از قبل اعمال شده در `next.config.ts`)

```
Content-Security-Policy: frame-ancestors 'self' https://*.bale.ai https://*.telegram.org https://*.telegram.me https://web.telegram.org
```

و عمداً **بدون** `X-Frame-Options` (نسخهٔ وب بله iframe می‌شود و این هدر را تحمل نمی‌کند). اگر روزی سرویس را جداگانه میزبانی کردی، این CSP باید همراهش برود. هرگز `frame-ancestors *` نکن.

## چک‌لیست راه‌اندازی تلگرام

1. @BotFather (تلگرام) → ربات vahidi ai را پیدا کن (ربات جدید نساز).
2. `/setdescription` و `/setabouttext` → توضیح محصول.
3. `/setmenubutton` → «باز کردن vahidi ai» → `https://vahidiai.vercel.app`.
4. `/newapp` (یا `/myapps`) → Main Mini App روی همان URL؛ نام و آیکن.
5. `TELEGRAM_BOT_TOKEN` را در Vercel بگذار → Redeploy.
6. با `TELEGRAM_SMOKE_TOKEN=<token> node scripts/api-smoke.mjs` تأیید کن (۴۰۱ برای initData خراب، ۲۰۰ برای درست).
7. روی گوشی: بات → دکمهٔ Mini App ⇒ ورود خودکار.

## چک‌لیست راه‌اندازی بله

1. @botfather بله (`ble.ir/botfather`) → بازوی vahidi ai (بازوی جدید نساز).
2. «مینی‌اپ اصلی» فعال؛ URL پروداکشن؛ عنوان دکمه (≤۲۰ کاراکتر).
3. (اختیاری) دکمهٔ منو و پیام خوش‌آمد.
4. `BALE_BOT_TOKEN` در Vercel → Redeploy.
5. `BALE_SMOKE_TOKEN=<token> node scripts/api-smoke.mjs` ⇒ هر دو چک ۲۰۰/۴۰۱.
6. روی گوشی بله: بازو → مینی‌اپ → ورود خودکار؛ و در نسخهٔ بلهٔ وب: مطمئن شو صفحه در iframe باز می‌شود (CSP بالا).
7. (اختیاری) لینک مستقیم برای کمپین‌ها: `https://ble.ir/<bot_username>?startapp=…`؛ مقدار `startapp` را از `start_param` در initData معتبر بخوان (امضاشده)، نه از query آدرس.

## تست قبل از دیپلوی (همه لازم)

```bash
npx tsc --noEmit && npm run lint && npx vitest run
npm run build
# سرور روی :3001 با DATABASE_FALLBACK=on و AI_BASE_URL (مثلاً model-stub)
node scripts/api-smoke.mjs                       # بدون توکن‌ها
TELEGRAM_SMOKE_TOKEN=… BALE_SMOKE_TOKEN=… node scripts/api-smoke.mjs
node scripts/e2e.mjs                             # ۲۹ تست (نیازمند CHROMIUM_PATH محلی)
```

## جداسازی محیط‌ها

- **dev:** `.env.local` با `TELEGRAM_DEMO=on` یا `BALE_DEMO=on` برای UI بی‌توکن؛ یا توکن تست.
- **staging/preview (Vercel):** می‌توانی توکن‌های تست را جدا بگذاری و `*_AUTH_MAX_AGE` را تنگ کنی.
- **production:** فقط توکن‌های پروداکشن؛ `TELEGRAM_DEMO=off`؛ `BALE_DEMO` تعریف‌نشده.

## بازگشت (rollback)

- Mini App فقط از همان مسیرهای API موجود استفاده می‌کند؛ با حذف `*_BOT_TOKEN` ورود پیام‌رسان می‌خوابد (تلگرام: نمایشی؛ بله: ۵۰۱) و وب سالم می‌ماند — بازگشت یعنی حذف یک متغیر محیطی، نه migration داده.
- مهاجرت دیتابیس `2→3→4` فقط ستون/ایندکس اضافه می‌کند؛ downgrade خودکار ندارد ولی بی‌ضرر است (ستون‌ها خالی می‌مانند). برای بازگشت کامل، از بک‌آپ نسخهٔ `2`/`3` استفاده کن.
