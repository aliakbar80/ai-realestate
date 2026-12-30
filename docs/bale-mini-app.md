# بله Mini App (Bale Mini App)

این سند بر اساس **مستندات رسمی بله** نوشته شده: [docs.bale.ai/miniapp](https://docs.bale.ai/miniapp) (بررسی‌شده در همین نشست؛ همهٔ نقل‌ها از همان‌جا هستند). چیزی که در مستندات تأیید نشده باشد، پیاده نشده یا صریحاً «تأییدنشده» اعلام شده است.

## وضعیت رسمی پلتفرم (تأییدشده از docs.bale.ai)

| مؤلفه | وضعیت | سند |
| --- | --- | --- |
| SDK | `<script src="https://tapi.bale.ai/miniapp.js"></script>` قبل از هر اسکریپت در `<head>`؛ می‌سازد `window.Bale.WebApp` | «پیاده‌سازی مینی‌اپ‌ها» |
| ثبت منوی مینی‌اپ | از طریق [@botfather](https://ble.ir/botfather) در بله | «مینی‌اپ اصلی» و «مینی‌اپ در دکمهٔ منو» |
| لینک مستقیم | `https://ble.ir/<bot_username>?startapp[=param]`؛ مقدار `startapp` در پارامتر `tgWebAppStartParam` آدرس می‌آید (**امضا ندارد**) — نسخهٔ معتبر را از `start_param` داخل initData بخوان | «مینی‌اپ اصلی» / `startParam` |
| مینی‌اپ داخل پیام | فیلد `web_app` در InlineKeyboardButton و KeyboardButton؛ فقط در گفتگوی خصوصی؛ در گروه/کانال `url` با [پیوند مینی‌اپ](https://docs.bale.ai/links#%D9%BE%DB%8C%D9%88%D9%86%D8%AF-%D9%85%DB%8C%D9%86%DB%8C%D8%A7%D9%BE) | «مینی‌اپ در پیام‌ها» |
| CSP برای نسخهٔ وب | `frame-ancestors` با مقدار `https://*.bale.ai` (سند در یک جای دیگر به `frame-src` هم اشاره می‌کند؛ هر دو در `next.config.ts` گذاشته شدند) + **نبودن** `X-Frame-Options` | «رفع اشکال باز نشدن مینی‌اپ در نسخهٔ وب» |
| WebAppUser | `id`, `first_name`, `username?`, `allows_write_to_pm?`, `photo_url?` — **`last_name` ندارد** | «WebAppUser» |
| تم | `colorScheme: 'light' \| 'dark'`؛ `themeParams` شامل `bg_color`, `text_color`, `hint_color`, `button_color`, `secondary_bg_color`, `header_bg_color`, **`bottom_bar_bg_color`**, `section_*`…؛ و متغیرهای CSS `--bale-*` روی `<html>` | «ThemeParams» |
| BackButton | `isVisible`, `show()`, `hide()`, `onClick`, `offClick` (معادل رویداد `backButtonPressed`) | «BackButton» |
| MainButton | **وجود ندارد.** فقط BackButton و SettingsButton در هدر | — |
| SettingsButton | ورودی «تنظیمات» در منوی زمینهٔ هدر | «SettingsButton» |
| HapticFeedback | `impactOccurred(light/medium/heavy/rigid/soft)`، `notificationOccurred(success/warning/error)`، `selectionChanged()` — از نسخهٔ API **1.5**؛ در وب فقط با Vibration API (Chrome اندروید)؛ iOS/دسکتاپ بی‌اثر | «HapticFeedback» |
| متدها | `ready()`, `expand()`, `close()`, `openLink()`, `setHeaderColor()` (1.1), `showConfirm/showAlert/showPopup` (1.5), `openInvoice()` (1.3), `sendData()` (1.2), `requestContact()` | «متدها» |
| نسخهٔ API | `version` (ما `1.0+` را تحمل می‌کنیم؛ haptics نیازمند 1.5) | «وب‌اپ WebApp» |

### اعتبارسنجی initData (شبه‌کد رسمی بله)

```
data_check_string = همهٔ فیلدها به‌جز hash، با کلید مرتب‌شده، کنار هم با \n
secret_key        = HMAC_SHA256("WebAppData", bot_token)
if hex(HMAC_SHA256(data_check_string, secret_key)) == hash → معتبر است
```

عیناً همان الگوریتم تلگرام است؛ **توکن‌ها جدا هستند**، بنابراین دادهٔ امضاشده با توکن تلگرام با توکن بله قبول نمی‌شود. چک تازگی `auth_date` هم توصیه شده؛ در ثابت `BALE_AUTH_MAX_AGE` (پیش‌فرض ۲۴ ساعت) پیاده شد. `initData` دادهٔ JSON-serialized فیلدهاست؛ `user` آبجکتی با `id` عددی است.

### آنچه بله *ندارد* یا تأیید نشده

- **MainButton** وجود ندارد؛ CTA اصلی صفحه را با دکمهٔ وب عادی نگه می‌داریم (در بله).
- `viewportHeight`/`viewportStableHeight`/`setBackgroundColor`/`platform` **در مستندات بله نیستند** — پیاده‌سازی ما از آن‌ها شرطی استفاده می‌کند.
- در نسخهٔ وب بله، مینی‌اپ داخل iframe باز می‌شود؛ BackButton در وب بله فقط با روتینگ in-memory درست کار می‌کند (مستند توصیه به MemoryRouter/createMemoryHistory دارد). Next.js App Router تاریخچهٔ مرورگر را جابه‌جا می‌کند؛ تا جایی که تست بلهٔ وب نشان دهد، در صورت مشکل باید به صفحات بدون `history.push` کوچ کرد — این یک **محدودیت باز** است.
- پرداخت با `openInvoice` و متد `createInvoiceLink` بازوی بله انجام می‌شود و تأیید پرداخت فقط از سمت وب‌هوک/`getUpdates` با `successful_payment` معتبر است — **در این پروژه پیاده نشده** و عمداً در محدودهٔ Mini App قرار نگرفته (پرداخت فعلی app ما نمایشی است).
- `requestContact()` شماره را تأیید نمی‌کند؛ تأیید فقط با آپدیت `contact` که `contact.user_id == from.id` باشد روی سرور بات ممکن است — پیاده نشده.
- `sendData()` داده به بازو می‌فرستد و مینی‌اپ را می‌بندد؛ استفاده نشده.

## پیاده‌سازی در vahidi ai (فایل‌ها)

- `src/lib/mini-app/detect.ts` — تشخیص خالص: حضور `window.Bale.WebApp.initData`؛ `sdkCandidates` برای UA/ریفرر `bale`/`ble.ir`.
- `src/lib/mini-app/types.ts` — تایپ مشترک سطح SDK استفاده‌شده (شامل `isIframe`, `isMiniAppSupported`, `bottom_bar_bg_color`, `SettingsButton`).
- `src/components/mini-app/mini-app-provider.tsx` — تشخیص و بارگذاری شرطی SDK بله **یا** تلگرام، `ready()` + `expand()`، همگام‌سازی `data-theme` با `colorScheme`، BackButton، haptics، ورود خودکار با initData.
- `src/server/init-data.ts` — اعتبارسنجی مشترک (همان الگوریتم بله، دقیقاً مستندشده در سر فایل).
- `src/server/bale.ts` — نام و `baleDisplayName()` (بدون `last_name`).
- `src/server/messenger-auth.ts` — جریان ورود/پیوند مشترک؛ مسیر `/api/auth/bale`.
- `src/app/api/auth/bale/route.ts` — دو حالت: با `BALE_BOT_TOKEN` فقط initData معتبر؛ بی‌توکن **همیشه ۵۰۱** مگر اینکه صراحتاً `BALE_DEMO=on`.
- `next.config.ts` — `frame-ancestors 'self' https://*.bale.ai https://*.telegram.org …` (و **بدون** `X-Frame-Options`).
- `src/server/schema.ts` (نسخهٔ `4`) — ستون `users.bale_id TEXT` + `CREATE UNIQUE INDEX idx_users_bale_id`؛ مهاجرت `3→4` در `db.ts` (مهاجرت زنجیره‌ای `2→3→4`).

### متغیرهای محیطی

| نام | کجا | نقش |
| --- | --- | --- |
| `BALE_BOT_TOKEN` | فقط سرور/Vercel | توکن از @botfather بله. کلید امضای Mini App است؛ هرگز در کلاینت |
| `BALE_AUTH_MAX_AGE` | سرور | حداکثر عمر initData بر حسب ثانیه (پیش‌فرض ۲۴ ساعت) |
| `BALE_DEMO` | سرور | `on` = ورود نمایشی (فقط برای تست محلی)؛ پیش‌فرض خاموش |

### توسعه و تست محلی

```bash
BALE_BOT_TOKEN=... npm run dev   # امضای واقعی
# یا برای UI بدون توکن:
BALE_DEMO=on npm run dev
# اجبار حالت بله روی مرورگر (فقط dev):
http://localhost:3000/?bale=1
```

تست «bale mini app» در `scripts/e2e.mjs` (stub دقیق SDK قبل از لود صفحه): نمایش BackButton، پنهان‌شدن سایدبار، تم تیره، نبود MainButton، مهمان‌ماندن بدون توکن. `api-smoke.mjs`: با `BALE_SMOKE_TOKEN` — initData خراب ⇒ ۴۰۱، صحیح ⇒ ۲۰۰، رد شدن در تلگرام و برعکس؛ بدون توکن ⇒ ۵۰۱.

## راه‌اندازی در بله (دستی — در این نشست انجام نشد)

در این محیط هیچ دسترسی احرازشده‌ای به بله (وب/دسکتاپ/بات) و هیچ کانکتوری برای آن وجود نداشت (`list_connector_tools("bale") → unsupported`)؛ خروجی اینترنت فقط به GitHub/npm/PyPI محدود است. **هیچ بازویی ساخته یا تغییر داده نشده است.** مراحل لازم تو:

1. در بله به [@botfather](https://ble.ir/botfather) برو؛ اگر vahidi ai بازوی موجود دارد همان را انتخاب کن (بازوی جدید نساز).
2. «مینی‌اپ اصلی» را فعال کن و URL پروداکشن (`https://vahidiai.vercel.app`) را بده (HTTPS واجب).
3. متن دکمهٔ منو و (اختیاری) پیام خوش‌آمد را تنظیم کن.
4. `BALE_BOT_TOKEN` را در Vercel → Environment Variables بگذار (بدون `NEXT_PUBLIC_`)، Redeploy.
5. بازوی را باز کن → دکمهٔ مینی‌اپ → ورود خودکار باید کار کند؛ با `api-smoke` و یک بازوی روی گوشی واقعی تأیید کن.
6. برای تجربهٔ بهینه در نسخهٔ وب بله: مطمئن شو `X-Frame-Options` نیست و CSP `frame-ancestors https://*.bale.ai` هست (همین‌جا در `next.config.ts` هست).

## محدودیت‌های بله (خلاصه)

- MainButton ندارد؛ CTAها دکمهٔ وب عادی‌اند.
- Haptics فقط از API 1.5؛ در وب فقط Chrome اندروید (Vibration API).
- تم را خود بله تعیین می‌کند (`colorScheme`)؛ داخل Mini App ترجیح تم کاربر در vahidi ai نادیده گرفته می‌شود (همان رفتار تلگرام).
- روتینگ مرورگر در iframe نسخهٔ وب بله می‌تواند با history API تداخل کند؛ برای BackButton وبِ بله ممکن است نیاز به in-memory routing باشد (تأییدنشده؛ در صورت بروز مشکل، همین‌طور اعلام می‌شود).
- پرداخت بومی از طریق `openInvoice` انجام می‌شود ولی تأیید آن فقط سرور↔بات است؛ در این اپ نه پیاده شده و نه فعال است.
- `allows_write_to_pm` در WebAppUser به‌معنای اجازهٔ پیام بازو به کاربر است؛ هیچ‌جا به آن اتکا نکرده‌ایم.
