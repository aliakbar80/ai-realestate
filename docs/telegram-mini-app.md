# تلگرام Mini App برای vahidi ai

این سند می‌گوید vahidi ai بدون بازنویسی و بدون تغییر رفتار وب، برای [Telegram Mini Apps](https://core.telegram.org/bots/webapps) آماده شده است؛ هر چیزی که هنوز به تنظیمات دستی نیاز دارد، صریح آمده است.

## خلاصهٔ چیزهایی که عوض شده

| لایه | قبل | حالا |
| --- | --- | --- |
| اسکیمای دیتابیس | نسخهٔ `۲` | نسخهٔ `۴` — علاوه بر `users.telegram_id TEXT`، ستون `users.bale_id TEXT`؛ هر دو با ایندکس یکتا |
| مهاجرت | — | `src/server/db.ts`: مهاجرت زنجیره‌ای `۲→۳→۴`؛ داده‌های قدیمی می‌مانند |
| هویت | guest / phone (OTP) | guest / phone / **telegram** / **bale** — همه یک جدول `users` (جزئیات: `cross-platform-auth.md`) |
| احراز تلگرام | `POST /api/auth/telegram` «نمایشی» بود | با `TELEGRAM_BOT_TOKEN` اعتبارسنجی واقعی HMAC‑SHA256 + تازگی `auth_date`؛ بی‌توکن همان نمایشیِ قبلی |
| فرانت | — | `MiniAppProvider` مشترک (تلگرام/بله) + هوک‌ها: `useMiniApp`، `useMiniAppBack`، `useMiniAppMainButton` (MainButton فقط تلگرام) |
| بلاک‌های Mini App | — | سایدبار دسکتاپ پنهان می‌شود، BackButton نیتیو تلگرام جای لینک بازگشت را می‌گیرد، رنگ و تم از تلگرام خوانده می‌شود |

فایل‌های جدید/تغییرکرده:

- `src/lib/mini-app/types.ts` — تایپ مشترکِ سطح SDK استفاده‌شده (تلگرام + بله؛ بدون وابستگی جدید).
- `src/lib/mini-app/detect.ts` — تشخیص خالص محیط (تست‌پذیر)؛ `sdkCandidates` برای UA/ریفرر.
- `src/components/mini-app/mini-app-provider.tsx` — تشخیص و لود SDK درست، `ready()/expand()`، همگام‌سازی تم/viewport، haptics، BackButton/MainButton، ورود خودکار با `initData`. بیرون پیام‌رسان: هیچ SDK بار نمی‌شود.
- `src/server/init-data.ts` — اعتبارسنجی مشترک `initData` برای تلگرام و بله (همان الگوریتم: کلید HMAC به نام `WebAppData` روی توکن، سپس HMAC با کلید مشتق‌شده روی `key=value`های مرتب‌شده بدون `hash`؛ مقایسهٔ ثابت‌زمان؛ چک `auth_date` نه آینده/نه قدیمی‌تر از `*_AUTH_MAX_AGE`، پیش‌فرض ۲۴ ساعت).
- `src/server/telegram.ts` — نام و `telegramDisplayName()` (ری-اکسپورت اعتبارسنجی مشترک).
- `src/server/messenger-auth.ts` + `src/server/bale.ts` — جریان ورود/پیوند و نام بله (بدون `last_name`).
- `src/app/api/auth/telegram/route.ts` — دو حالت: توکن داریم ⇒ فقط initData معتبر؛ نداریم ⇒ همان نمایشیِ قبلی (یا اگر `TELEGRAM_DEMO=off` ⇒ ۵۰۱).
- `src/app/api/auth/bale/route.ts` — همان الگو برای بله؛ بی‌توکن ⇒ ۵۰۱ مگر `BALE_DEMO=on`.
- `src/server/repos/users.ts` — `findUserByTelegramId` / `findUserByBaleId`، `attachTelegram` / `attachBale` (مهمان ⇒ حساب پیام‌رسان؛ `phone` ⇒ همان نوع + لینک؛ هرگز دو حساب با یک شناسه).
- `src/server/schema.ts`، `src/server/db.ts` — نسخهٔ `۴` و مهاجرت زنجیره‌ای `۲ → ۳ → ۴`.
- `src/components/layout/page.tsx` — داخل Mini App لینک بازگشت وب پنهان و BackButton نیتیو جایگزین (تلگرام و بله)؛ haptic روی بازگشت.
- `src/components/layout/sidebar.tsx` — در Mini App سایدبار دسکتاپ نمایش داده نمی‌شود.
- `src/components/chat/composer.tsx` — haptic سبک هنگام ارسال.
- `src/features/finance/intake-form.tsx` — haptic «موفقیت» بعد از ذخیرهٔ پروفایل مالی.
- `src/features/account/support-views.tsx` — «ثبت درخواست» مشاوره در Mini App دکمهٔ MainButton نیتیو می‌شود و دکمهٔ وب پنهان می‌گردد.
- `src/components/layout/app-providers.tsx` — داخل Mini App (تلگرام/بله)، `data-theme` را خود پیام‌رسان تعیین می‌کند (ترجیح روشن/تیرهٔ کاربر از تنظیمات اعمال نمی‌شود).
- `src/app/layout.tsx` — متای `telegram-capable`، `userScalable: false`، و `MiniAppProvider` دور کل برنامه.
- `src/app/(app)/layout.tsx`، `src/components/layout/embedded.tsx` — بدون تغییر (چت همان Embedded الگوی قبلی را دارد).

## معماری

```
┌────────────────────────── vahidi ai ──────────────────────────┐
│  مرورگر وب                │  Telegram Web/Desktop/iOS/Android   │
│  (هیچ SDKای بار نمی‌شود)   │  telegram-web-app.js تزریق می‌شود   │
└─────────┬────────────────────┬─────────────────────────────────┘
          │  HTML/CSS/JS یکسان  │  + window.Telegram.WebApp (یا window.Bale.WebApp)
          ▼                     ▼
┌─────────────────────────────────────────────────────────────┐
│  Next.js App Router — همان کد، همان مسیرها، همان APIها        │
│  MiniAppProvider: فقط اگر واقعاً داخل پیام‌رسان باشیم فعال می‌شود │
└─────────┬───────────────────────────────────┬───────────────┘
          │ REST (cookies)                     │ REST (cookies)
          ▼                                     ▼
┌─────────────────────────────────────────────────────────────┐
│  بک‌اند مشترک: /api/* — session cookie `melkara_sid`          │
│  /api/auth/verify (OTP)   /api/auth/telegram (initData)      │
│  یک جدول users، یک نشست، یک تاریخچهٔ گفتگو — بی‌تفاوت از مبدأ  │
└─────────┬───────────────────────────────────────────────────┘
          ▼
   PostgreSQL (`DATABASE_URL`) یا SQLite محلی — اسکیمای نسخهٔ ۴
```

- **هیچ منطق تجاری دو بار نوشته نشده است.** Mini App همان صفحات، همان APIها و همان رکوردهای کاربر را دارد.
- **وب بدون تغییر رفتار.** بیرون تلگرام، `window.Telegram` نیست ⇒ SDK بار نمی‌شود، `isTelegram=false`، همهٔ هوک‌ها no-op‌اند و سایدبار/تم/بازگشت وب همان‌طور کار می‌کنند (توسط تست e2e پوشش داده شد).
- **سازگاری عقب‌رو:** پایگاه‌دادهٔ نسخهٔ `۲` به‌صورت خودکار با زنجیره‌ای `۲→۳→۴` ارتقا می‌یابد (ستون‌های `telegram_id` و `bale_id` + ایندکس‌ها). نسخهٔ بالاتر/ناشناخته باز هم رد می‌شود.

## مدل هویت (وب + هر دو Mini App روی یک حساب)

> جزئیات کامل و مشترک با بله: `docs/cross-platform-auth.md` و `docs/architecture.md`.

| وضعیت کاربر | ورود تلگرامی چه می‌کند؟ |
| --- | --- |
| مهمان ناشناس (`kind = guest`) | `telegram_id` را به همان ردیف پیوند می‌زند؛ تاریخچه و نام مهمان می‌مانند؛ `kind` ⇒ `telegram` (اگر نامش پیش‌فرض بود، اسم تلگرام جایگزین می‌شود) |
| حساب OTP (`kind = phone`) | `telegram_id` اضافه می‌شود؛ `kind` همان `phone` می‌ماند؛ شماره و داده‌ها دست‌نخورده |
| از قبل با همین `telegram_id` پیوند خورده است | وارد همان حساب می‌شود (روی هر دستگاهی) |
| این نشست قبلاً `telegram_id` دیگری دارد | حساب تازه‌ای ساخته می‌شود؛ پیوند قبلی ربوده نمی‌شود |
| دو دستگاه هم‌زمان با یک حساب تلگرام | محدودیت یکتای دیتابیس برنده را تعیین می‌کند؛ هر دو به یک ردیف می‌رسند |

**قاعدهٔ سخت:** هرگز بر اساس همنامی، یا ایمیل/شمارهٔ نانوشته "شبیه"، دو حساب ادغام نمی‌شوند. ادغام فقط با همان `telegram_id` تأییدشده اتفاق می‌افتد. اگر خواستی اتصال OTP و تلگرام را روی یک حساب جمع کنی، از همان نشست قبلی وارد تلگرام شو — پیوند خودبه‌خود انجام می‌شود.

مالکیت گفتگوها، پروفایل مالی، ترجیحات و سفارش‌ها به `users.id` وصل است و ربطی به مبدأ ورود ندارد.

## جریان ورود تلگرام (مشترک با بله؛ نام فایل‌ها در `docs/bale-mini-app.md`)

1. کاربر Mini App را باز می‌کند؛ تلگرام `initData` را به صفحه تزریق می‌کند.
2. `TelegramProvider` تشخیص می‌دهد (UA/ریفرر/`tgWebAppData`/وجود `window.Telegram.WebApp.initData`) و SDK را **فقط در آن صورت** لود می‌کند: `ready()` + `expand()` + اعمال تم.
3. اگر نشستی نباشد، خودکار `POST /api/auth/telegram` با **رشتهٔ خام `initData`** صدا زده می‌شود (نه `initDataUnsafe`).
4. سرور (`src/server/telegram.ts`) امضا را با `HMAC_SHA256(key=HMAC_SHA256(key="WebAppData", msg=bot_token), msg=sorted(key=value\n…))` بررسی و `timingSafeEqual` مقایسه می‌کند، `auth_date` را تازه می‌خواهد و بعد طبق جدول بالا پیوند/ساخت حساب انجام می‌شود.
5. کوکی `melkara_sid` همان قبلی است؛ بقیهٔ برنامه از نشست باخبر است.
6. `initDataUnsafe` فقط برای نمایش (اسم کاربر در UI) استفاده می‌شود و هرگز به سرور فرستاده/باور نمی‌شود.

## راه‌اندازی در BotFather (دستی — تا وقتی تلگرام وصل نشود، باتی ساخته نمی‌شود)

هیچ باتی در این نشست ساخته یا تغییر داده نشده (اتصال تلگرام در این محیط وجود ندارد؛ پایین‌تر توضیح داده شده). مراحل لازم:

1. در تلگرام [@BotFather](https://t.me/BotFather) را باز کن → `/newbot` (یا ربات موجود پروژه را انتخاب کن؛ ربات جدید نساز اگر معادل دارد).
2. نام و username بات را بده؛ توکن را کپی کن (هرگز در کد/ریپو/چت نگذار؛ فقط در متغیر محیطی سرور).
3. `/setdescription` و `/setabouttext` → توضیح vahidi ai را بگذار.
4. `/setmenubutton` → «Open App» → آدرسی که Mini App روی آن سرو می‌شود (HTTPS واجب است).
5. `/newapp` (یا `/myapps` اگر از قبل هست) → Main Mini App را روی همان URL ثبت کن.
6. در Vercel → Settings → Environment Variables: `TELEGRAM_BOT_TOKEN=…` (بدون پیشوند `NEXT_PUBLIC_`!) و Redeploy.
7. توصیه: `TELEGRAM_DEMO=off` تا ورود نمایشی خاموش شود و فقط initData معتبر پذیرفته شود.

کاربران بعد از آن با آیکن بات → «Open App» مستقیم وارد می‌شوند؛ اگر نشست نداشته باشند خودکار وارد می‌شوند.

## متغیرهای محیطی

| نام | کجا | پیش‌فرض | نقش |
| --- | --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | فقط سرور/Vercel | ندارد | توکن @BotFather؛ با بودن آن اعتبارسنجی واقعی فعال می‌شود. **هرگز در کلاینت.** |
| `TELEGRAM_AUTH_MAX_AGE` | سرور | `86400` (ثانیه) | حداکثر عمر مجاز `auth_date` |
| `TELEGRAM_DEMO` | سرور | `on` | وقتی توکنی نیست، ورود نمایشی قبلی را فعال نگه می‌دارد؛ با `off` خطای ۵۰۱ می‌دهد |
| `DATABASE_URL` | سرور | SQLite محلی | برای ماندگاری حساب‌ها روی Vercel **واجب** است (وصل نشده — هنوز خطای «فایل‌سیستم قابل نوشتن نیست» دیده می‌شود) |

`.env.example` به‌روز شده و هیچ سکرتی در آن نیست.

## توسعه و تست محلی

```bash
cp .env.example .env.local   # TELEGRAM_* را خالی بگذار تا حالت نمایشی بماند
npm run dev
# باز کردن http://localhost:3000 — وب عادی
# داخل تلگرام: https + تونل (مثلاً ngrok) و ثبت همان HTTPS در BotFather
```

اجبار به حالت Mini App روی مرورگر دسکتاپ (فقط dev): `http://localhost:3000/?tg=1` — اسکریپت رسمی تلگرام لود می‌شود؛ چون `initData` واقعی داخل مرورگر نیست، سرور حالت نمایشی را جواب می‌دهد.

تست‌ها:

- `npx vitest run` — اعتبارسنجی initData (امضای درست/غلط، انقضا، آینده، توکن اشتباه، نبودن کاربر، رد متقاطع تلگرام↔بله)، مهاجرت زنجیره‌ای `۲→۳→۴`، پیوند هویت تلگرام و بله روی SQLite و pg‑mem (دو دستگاه، پیوند دوباره، نشست دارای پیوند قبلی، namespaceهای جدا).
- `node scripts/api-smoke.mjs` — با توکن (`TELEGRAM_SMOKE_TOKEN=…`/`BALE_SMOKE_TOKEN=…`): initData خراب ⇒ ۴۰۱، درست ⇒ ۲۰۰؛ بدون توکن: تلگرام نمایشی ⇒ ۲۰۰، بله ⇒ ۵۰۱.
- `CHROMIUM_PATH=… node scripts/e2e.mjs` — تست «telegram mini app»: chrome نیتیو، پنهان‌شدن سایدبار، تم تیره از تلگرام، MainButton، BackButton، ورود خودکار.

## امنیت

- توکن ربات فقط روی سرور است؛ هیچ‌جا لاگ/کش/کلاینت نمی‌شود.
- `initData` با الگوریتم رسمی و مقایسهٔ ثابت‌زمان بررسی می‌شود؛ `initDataUnsafe` باور نمی‌شود.
- `auth_date` هم چک تازگی می‌شود (پیش‌فرض ۲۴ ساعت؛ با `TELEGRAM_AUTH_MAX_AGE` تنگ‌تر کن).
- هویت نشست فقط از کوکی `melkara_sid` می‌آید؛ شناسهٔ کلاینت هرگز هویت تلقی نمی‌شود.
- ایندکس یکتا روی `users.telegram_id` از پیوند دوگانه جلوگیری می‌کند (دیتابیس — نه فقط کد).
- دو حساب بر اساس نام/شماره شبیه هرگز ادغام نمی‌شوند.
- OTP و مسیر وب کاملاً دست‌نخورده‌اند.
- هر درخواست `/api/auth/telegram` ورودی را با zod اعتبارسنجی می‌کند و حداکثر طول `initData` را ۸ کیلوبایت می‌گیرد.

## محدودیت‌های فنی (همچنین بله را ببینید) (کند و کاو نشده‌اند تا جایی که ابزار اجازه داد)

- تلگرام `safeAreaInset` را فقط از Bot API 8+ به همراه `viewport` می‌دهد؛ تایپ‌های این پروژه پوشش نمی‌دهند و padding دستگاه (env) استفاده می‌شود. اگر در iOS فضای خالی اضافی دیدی، مقدار `viewportStableHeight` را به‌جای `viewportHeight` ملاک بگیر (در `--tg-viewport-stable-height` ست شده).
- `initData` تلگرام ≤ یک دقیقه عمر ذاتی ندارد؛ با `TELEGRAM_AUTH_MAX_AGE=3600` سخت‌تر کن اگر می‌خواهی.
- تم تیره/روشن فقط از تلگرام خوانده می‌شود؛ کاربر داخل Mini App نمی‌تواند «تیره اجباری» از تنظیمات خودمان اعمال کند (تصمیم عمدی، قابل تغییر).
- کوکی نشست همان `SameSite` و `httpOnly` قبلی است؛ در وب‌ویو تلگرام کانتکست third‑party حساب نمی‌شود (Mini App از همان دامنه سرو می‌شود).
- نصب/حذف Mini App از سمت تلگرام مدیریت می‌شود؛ حساب حذف‌شدهٔ کاربر روی تلگرام باقی می‌ماند تا کاربر از پروفایل vahidi ai حذفش کند.
- بدون `DATABASE_URL` روی Vercel، هر نمونهٔ تازه پایگاه‌دادهٔ تازه می‌سازد و حساب‌ها نمی‌مانند (همان مشکل شناخته‌شدهٔ بخش OTP؛ PR #25).

## فاز ۹ — وضعیت BotFather در این نشست: مسدود

در این محیط هیچ دسترسی احرازشده‌ای به تلگرام (نه کلاینت، نه Telegram Web، نه BotFather) وجود ندارد و کانکتور تلگرام هم ارائه نشده (`list_connector_tools("telegram") → unsupported`)؛ خروجی اینترنت به GitHub/npm/PyPI محدود است. بر اساس محدودیت‌های اتصال (عدم دور زدن CAPTCHA/2FA و نساختن چیزی که راستی‌آزمایی نشده) **هیچ باتی ساخته/تغییر داده نشده و توکنی وجود ندارد و چیزی هم لاگ نشده است.** مراحل بالا تنها مسیر دستی است؛ بعد از `TELEGRAM_BOT_TOKEN` و Redeploy، ورود واقعی فعال می‌شود و با `api-smoke` قابل راستی‌آزمایی است.

## چک‌لیست لانچ

- [ ] `DATABASE_URL` روی Vercel (pooled) + Redeploy — پیش‌نیاز هر چیز
- [ ] `TELEGRAM_BOT_TOKEN` روی Vercel (بدون `NEXT_PUBLIC_`)
- [ ] `TELEGRAM_DEMO=off`
- [ ] ثبت Main Mini App روی URL نهایی در BotFather (`/newapp` یا `/myapps`)
- [ ] `api-smoke` با `TELEGRAM_SMOKE_TOKEN`
- [ ] یک بار بازکردن Mini App روی گوشی واقعی و دیدن ورود خودکار
