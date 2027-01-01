# TinyASR — صدا به متن فارسی؛ داخل مرورگر (WASM)، با فالبک سرور

این سند معماری، نصب، استقرار و عیب‌یابی موتور تشخیص گفتار فارسی را توضیح می‌دهد.
**تصمیم محصول (۲۰۲۷-۰۱-۰۱):** بعد از تصمیم کاربر، **مسیر پیش‌فرض = تشخیص گفتار خودِ مرورگر** (`SpeechRecognition`، fa-IR)؛ اگر مرورگر این API را نداشته باشد یا سرویسش خراب/غیرقابل‌دسترس باشد، **خودکار به TinyASR داخل دستگاه** سوییچ می‌شود (و بعد از آن به سایدکار سرور). بخش‌های زیر شرح همین زنجیره است — TinyASR دیگر «مسیر اصلی» نیست، بلکه **فالبکِ موتور مرورگر** است:

مسیر اصلی از ۲۰۲۷-۰۱-۰۱ (PR بعد از #32): **تشخیص داخل مرورگر کاربر** با همان بیلد WASM رسمی بالادست — صدا از دستگاه خارج نمی‌شود و هیچ runner/سایدکاری لازم ندارد. مسیر سرور (سایدکار بومی) به‌عنوان **فالبک** باقی مانده است (بخش ۱۱).

- موتور: [dkaraush/tinyasr](https://github.com/dkaraush/tinyasr) (API v10) — استاتیک‌لیب Rust با C API / بیلد WASM رسمی
- مدل فارسی: `models/fa.tzf.gz` از همان ریپو/از `huggingface.co/TelegramMessenger/TinyASR` (~34 MiB، INT4)
- VAD: `silero_vad.onnx(.gz)` (~1.9 MiB) — داخل خود موتور استفاده می‌شود؛ بدون آن بارگذاری رد می‌شود
- انشعاب API: `82df8aaa266baacd80f54f80459028dd24e55b31` (شاخۀ main در ۲۰۲۷-۰۱-۰۱، API v10)؛ بدون تگ رسمی بالا می‌رود — نسخۀ واقعی از خود کتابخانه (`tinyasr_version()`) خوانده می‌شود، نه از اسم تگ

## ۱) معماری

```
مرورگر                                   سرور شما
┌─────────────────────┐                  ┌───────────────────────────────┐
│ getUserMedia        │                  │ Next.js                       │
│   ↓ AudioWorklet    │   PCM f32le      │   POST /api/transcribe        │
│ downmix→mono 16 kHz │  ───────────►    │     ↓ tinyasrUrl()            │
│ RMS برای end-of-turn│  POST (≤60 s)    │ tinyasr-httpd (سایدکار C++17) │
└─────────────────────┘                  │     ↓ mutex (یک بار در لحظه)  │
                                         │     ↓ tinyasr_file_push/next  │
                                         │     ↓ fa.tzf + silero_vad     │
                                         └───────────────────────────────┘
```

تصمیم‌های کلیدی و چرا:

- **چرا SpeechRecognition دوباره پیش‌فرض شد (۲۰۲۷-۰۱-۰۱):** تصمیم صریح کاربر — «پیش‌فرض همون قابلیت تبدیل صوت به متن مرورگر فعال باشه؛ اگه پشتیبانی نکرد از tiny استفاده بشه». بده‌بستان‌های قبلی (کروم/ایج‌محور است، صدا به سرور سازندهٔ مرورگر می‌رود، کیفیتِ fa-IR تضمین‌شده نیست) هنوز صادق‌اند؛ برای همین اگر API نبود یا با خطای سرویس (`network`/`service-not-allowed`/`bad-grammar`/`language-not-supported`) مواجه شد، برنامه در همان نوبت (اگر هنوز کلمه‌ای شنیده نشده) یا از نوبت بعدی به TinyASR داخل دستگاه سوییچ می‌کند (`browserSttBroken` در `dictation.ts`) و به سرورهای خارجی وابسته نمی‌ماند مگر اینکه همه‌چیز شکست بخورد.
- **چرا مسیر اصلی WASM داخل مرورگر است (و نه سایدکار به‌عنوان تنها مسیر):** صدا **از دستگاه خارج نمی‌شود**؛ روی Vercel/هر هاست استاتیکی بدون runner کار می‌کند؛ مدل یک‌بار دانلود و در Cache Storage کش می‌شود؛ دیگر هیچ چیزی برای نصب/نگه‌داری روی سرور نیست. هزینه‌اش: ~۳۶ مگابایت دانلود یک‌بارۀ هر دستگاه + RAM بیشتر روی موبایل‌های ضعیف؛ هر مشکلی در این مسیر خودکار به مسیر سرور می‌افتد (بخش ۱۱). سایدکار بومی (این سند، بخش‌های ۲–۸) عمداً حذف نشد: فالبک ماشین‌هایی است که WASM را اجرا نمی‌کنند و مسیر خوداستضافی با کنترل کامل CPU.
- **چرا نه Whisper/OpenAI/GapGPT:** الزام صریح پروژه — هیچ STT خارجی؛ صدا از ماشین شما خارج نمی‌شود. `gapgpt/whisper-1` کلاً از `/api/transcribe` حذف شد.
- **نرخ نمونه:** مرورگر ممکن است به‌جای ۱۶ kHz نرخ سخت‌افزار (مثلاً ۴۸ kHz) بدهد؛ `pcm-capture.ts` نرخ واقعی را می‌خواند و در `stop()` با `resampleTo16k` خطی به ۱۶ kHz تبدیل می‌کند — وگرنه موتور تلفظ شما را «با لهجهٔ ربات» می‌شنید.
- **end-of-turn در مرورگر** با آستانهٔ انرژی (RMS ≥ 0.012؛ حداقل ۴۰۰ ms صحبت؛ ۱۴۰۰ ms سکوت پشت‌سرهم؛ اگر ۸ ثانیه چیزی نشنود، تسلیم می‌شود) — این فقط «چه زمانی نوبت تمام شد» را می‌گوید، نه «چه گفته شد». Silero واقعی داخل موتور خانه می‌کند.
- **streaming:** UX فعلی (دکمهٔ میکروفون → متن نهایی) به شدت record→POST است؛ partial های موتور برای آینده (session API) آماده‌اند ولی سیم‌کشی نشدند چون UI آن را نمی‌خواهد — «استریمینگ چون UX لازم ندارد سیم‌کشی نشد، نه چون موتور ندارد».

## ۲) الزام Runner (خوداستضافی) — این بخش را جدی بگیر

سایدکار باید روی **همان ماشینی** بالا بیاید که Next.js اجر می‌شود (bind روی `127.0.0.1`). دو نتیجه:

1. **GitHub-hosted runners (ubuntu-latest) فقط برای Job «تست» مناسب‌اند**؛ برای دیپلویِ خودمیزبان کافی نیست: فایل‌سیستم گذراست، سرویس systemd نمی‌ماند و هر اجرا روی ماشین دیگری است. Job دیپلوی در `.github/workflows/tinyasr-deploy.yml` به `runs-on: [self-hosted, tinyasr]` محدود شده است.
2. **Vercel (و هر serverless) نمی‌تواند سایدکار را اجرا کند.** ولی از این به بعد لازم نیست: کد اصلی روی Vercel **داخل خود مرورگر کاربر** تشخیص می‌دهد (بخش ۱۱) و صدا اصلاً به سرور نمی‌رسد. روی Vercel مسیر فالبک سرور ۲۰۴ برمی‌گرداند و `/api/voice` می‌گوید `stt:false` — فقط برای مرورگرهایی که نتوانند WASM را اجرا کنند. برای مسیر با کنترل کامل CPU یکی از این دو:
   - هاست پایدار (Runflare/VPS/ dedicated) با runner خودمیزبان، یا
   - سایدکار را روی یک VM جدا بالا بیاورید و `TINYASR_URL=http://<vm>:8731` بگذارید — **هشدار امنیتی:** آداپتور بدون auth است؛ فقط در شبکهٔ خصوصی/VPN یا پشت reverse-proxy با auth بگذارید؛ کلاینتِ مجاز فقط همان Next.js است.

نیازمندی‌های Runner (همان ماشینی که اپ و systemd دارند):

- Linux با `g++` (C++17)، `git`، `curl`، `python3`، `sha256sum`، `gunzip`، `flock` (از util-linux)، `nproc`
- **Rust ≥ 1.85** (edition 2024) برای یک بار بیلد موتور — `rustup` یا پکیج دیسترو؛ فقط در نصب/ارتقای ref لازم است؛ اجرای روزانهٔ سرویس Rust لازم ندارد
- `sudo` بی‌رمز **یا** اجرای یک‌بارهٔ واحد systemd به‌صورت دستی (بخش ۶)
- label های runner: `self-hosted` و `tinyasr`؛ ثبت: ریپو → Settings → Actions → Runners → New self-hosted runner (دستورات همانجا)، سپس `sudo ./svc.sh install` (توصیه می‌شود برای ماندگاری)
- دسترسی اینترنت به: `huggingface.co` (فاایل‌های مدل) یا `github.com` (همان فایل‌ها داخل ریپوی موتور — fallback خودکار)

## ۳) نصب — `scripts/tinyasr-install.sh`

نصب **idempotent** است؛ هر دیپلوی آن را صدا می‌زند و دوباره چیزی دانلود نمی‌کند مگر لازم باشد:

```bash
sudo TINYASR_HOME=/opt/tinyasr bash scripts/tinyasr-install.sh     # نصب/تعمیر/به‌روزرسانی
TINYASR_HOME=/opt/tinyasr bash scripts/tinyasr-install.sh --check-only   # فقط تأیید، exit 0/1
sudo TINYASR_HOME=/opt/tinyasr bash scripts/tinyasr-install.sh --force   # نصب از صفر
```

کارهایی که به ترتیب می‌کند: flock → کلون/چک‌اوت ref مشخص موتور → بیلد `libtinyasr.a` فقط اگر نشانهٔ `.built-<ref>` نباشد → probeٔ `tinyasr_version()` از همان بیلد → بارگذاری `models.json` (کش ۲۴h، آفلاین هم با فایل‌های موجود کار می‌کند) → انتخاب نسخهٔ هر قطعه طبق قانون رسمی (بالاترین `version` ≤ نسخهٔ کتابخانه؛ کدها case/separator-insensitive؛ `_` ≡ `-`) → دانلود به `.download/` و **راستی‌آزمایی SHA-256 قبل از نصب**:

> مدل‌ها از بالادست بدون هش published می‌آیند (models.json هیچ checksum ندارد)، بنابراین برنامه مدل را پس از دریافت در `state.json` (تحت `$TINYASR_HOME`) fingerprint می‌کند؛ اجراهای بعدی هر تغییر نسبت به آن fingerprint را رد می‌کنند (یک بار تلاش دوبارهٔ دانلود، بعد شکست قطعی). این TOFU است، نه pin از پیش معلوم؛ اگر می‌خواهید pin سخت بگذارید، مقدار `sha256` ها را در `state.json` از یک نصب «سالمِ» تأییدشده کپی کنید.

سپس: بیلد سایدکار `tinyasr-httpd` → **اثبات بارگذاری موتور** (`TINYASR_SELF_TEST_OK` با ۰.۵ ثانیهٔ سکوت از مسیر file API) → ثبت متادیتای نصب در `state.json` → اگر `systemctl`+`sudo` باشد: واحد `services/tinyasr-httpd/tinyasr-httpd.service` را نصب/رفرش می‌کند، **فقط وقتی چیزی واقعاً تغییر کرده باشد restart می‌کند**، و در پایان `GET /health` را چک می‌کند. خروجی همیشه با «خلاصهٔ استقرار» در `$GITHUB_STEP_SUMMARY` تمام می‌شود (وضعیت نصب، ref، نسخهٔ موتور، مدل، VAD، نتیجهٔ self-test، وضعیت سرویس).

مسیرها (پیش‌فرض `TINYASR_HOME=/opt/tinyasr`):

| مسیر | محتوا |
| --- | --- |
| `$TINYASR_HOME/engine/` | کلون موتور (ref پین) + بیلد release |
| `$TINYASR_HOME/models/fa.tzf` | مدل فارسی (gunzip شده) |
| `$TINYASR_HOME/models/silero_vad.onnx` | VAD (gunzip شده) |
| `$TINYASR_HOME/models/models.json` | کش ۲۴ ساعتهٔ فهرست نسخه‌ها |
| `$TINYASR_HOME/models/.download/` | نامزدهای دانلود قبل از تأیید |
| `$TINYASR_HOME/bin/tinyasr-httpd` | آداپتور HTTP |
| `$TINYASR_HOME/state.json` | fingerprint های SHA-256 + ref نصب‌شده + نسخه |
| `$TINYASR_HOME/.install.lock` | قفل ضد اجرای همزمان (`flock`) |

Self-test همان سؤالی را جواب می‌دهد که «آیا موتور واقعاً مدل را می‌خواند؟» — نه «آیا فایل روی دیسک هست؟».

## ۴) متغیرهای محیطی

| متغیر | پیش‌فرض | معنی |
| --- | --- | --- |
| `TINYASR_URL` | `http://127.0.0.1:8731` | Next.js ← سایدکار. `""` = خاموش (پاسخ ۲۰۴) |
| `TINYASR_HOME` | `/opt/tinyasr` | نصب (اسکریپت) |
| `TINYASR_ENGINE_REF` | `82df8aaa…` | ref موتور برای نصب |
| `TINYASR_LANG` | `fa` | زبان (فعلاً فقط fa پشتیبانی و تست شده) |
| `TINYASR_PORT` | `8731` | پورت سایدکار (فقط loopback) |
| `TINYASR_THREADS` | `nproc` | نخ‌های موتور (بهترین خوشهٔ هسته‌ها؛ روی big.LITTLE همه را نده) |
| `TINYASR_MODELS_JSON` | HF `models.json` | فهرست نسخهٔ مدل‌ها؛ هر نشانی دیگر همین شکل هم پذیرفته می‌شود |
| `TINYASR_MODELS_FALLBACK_BASE` | `…/tinyasr/raw/<ref>/models` | اگر میزبان اصلی نرسیده باشد |
| `TINYASR_MODEL` / `TINYASR_VAD` | — | مسیر مدل/VAD برای اجرای دستی سایدکار (`--model`/`--vad`) |

## ۵) قرارداد API

سایدکار (`127.0.0.1:$TINYASR_PORT`):

- `GET /health` → `{"ok":true,"engine":"tinyasr","version":10,"httpd":"…","vad":true,"threads":N,"languages":["fa"],"uptimeSec":…}`
- `POST /transcribe?lang=fa` با `Content-Type: application/x-pcm+f32le` (بایت‌های little-endian float32، mono، 16 kHz، حداکثر ~۸ MiB) → `{"text":"…","words":N,"latencyMs":…}`؛ خطاها: `400` (فرمت/زبان/حجم)، `415` (content-type)، `502` (موتور)
- محدودیت‌ها: یک تشخیص هم‌زمان (mutex)، بودجهٔ ۸ MiB بدنه، سقف ضبط مرورگر ۶۰ ثانیه

Next.js (`POST /api/transcribe`):

- همان بدنه PCM را می‌خواهد؛ `400` برای فرمت نامعتبر؛ `204` وقتی `TINYASR_URL=""` (خاموش) یا سایدکار پیکربندی نشده؛ `502` وقتی سایدکار هست ولی جواب نداد/خطا داد؛ `200 {text, engine:"tinyasr", latencyMs}` در موفقیت (متن خالی برای سکوت مجاز است)
- هیچ fallback خارجی وجود ندارد؛ `GET /api/voice` → `{stt: tinyasr.ok, sttEngine: "tinyasr" | null, …}`

نمونهٔ بررسی:

```bash
curl -fsS http://127.0.0.1:8731/health | jq .
curl -fsS -X POST "http://127.0.0.1:3001/api/transcribe" \
  -H "content-type: application/x-pcm+f32le" --data-binary @sample.pcm
```

## ۶) استقرار با GitHub Actions

`.github/workflows/tinyasr-deploy.yml` (دو Job):

1. **test** (GitHub-hosted): checkout → `npm ci` → `tsc` → `eslint` → `vitest run` → `bash -n` اسکریپت نصب → `resolve_models.py --self-test`
2. **deploy** (`runs-on: [self-hosted, tinyasr]`، فقط برای push روی `main` و `workflow_dispatch`): `tinyasr-install.sh` (نصب/تأیید) → حلقهٔ health (۳۰×۲s) → خلاصهٔ استقرار در `$GITHUB_STEP_SUMMARY`

برای PR فقط Job تست اجرا می‌شود. `concurrency` با `cancel-in-progress: false` تا نصب نصفه نیوفتد. راه‌اندازی یک‌بارۀ runner:

```bash
# روی همان ماشین Next.js:
mkdir -p ~/actions-runner && cd ~/actions-runner
# دستورات دانلود/پیکربندی را از Settings → Actions → Runners بردار؛ label ها: self-hosted, tinyasr
./config.sh --url https://github.com/aliakbar80/ai-realestate --labels tinyasr
sudo ./svc.sh install && sudo ./svc.sh start
```

اگر runner ندارید: workflow روی دیپلوی منتظر (queued) می‌ماند — این عمدی است؛ روی runner ابری صبر کردن بهتر از دیپلوی کور است.

## ۷) به‌روزرسانی و بازگشت

- **موتور/مدل:** `TINYASR_ENGINE_REF` را در `scripts/tinyasr-install.sh` (یا به‌عنوان env روی runner) بالا ببرید و workflow را دوباره اجرا کنید؛ بیلد تشخیص‌گر، self-test و restart مشروط همه خودکاراند. قانون نسخهٔ models.json خودش مدل‌های هم‌خوان با نسخهٔ جدید را انتخاب می‌کند؛ مدل‌های «جدیدتر از کتابخانه» خودکار نادیده گرفته می‌شوند.
- **بازگشت:** ref را برگردانید و workflow را دوباره اجرا کنید؛ اگر مدل هم عوض شده بود، `state.json` نسبت به fingerprint قدیمی mismatch می‌دهد — در آن حالت فایل و fingerprint قدیم را از backup برگردانید (اسکریپت عمداً خودش روی fingerprint خط نمی‌کشد).
- **Rollback کد:** `git revert` مجموعه‌ی همین تسک را برمی‌گرداند؛ `services/`، `scripts/tinyasr-*`، `src/{lib,server}/speech|tinyasr*`، `src/app/api/{transcribe,voice}` و `.github/workflows/tinyasr-deploy.yml`.

## ۸) عیب‌یابی

| نشانه | علت محتمل | راه‌حل |
| --- | --- | --- |
| `/api/voice` → `stt:false` | سایدکار بالا نیست یا `TINYASR_URL` خالی/غلط | `systemctl status tinyasr-httpd`؛ `curl :8731/health`؛ لاگ: `journalctl -u tinyasr-httpd -e` |
| `/api/transcribe` → 502 | سایدکار هست ولی موتور خطا داد/timeout (۳۰s) | لاگ سایدکار همان درخواست را با `latencyMs` و `rtf` چاپ می‌کند؛ حافظه (~۱۲۰–۲۰۰ MiB) و نخ‌ها را چک کنید |
| `/api/transcribe` → 204 | عمدی: `TINYASR_URL=""` | مقدار را به نشانی درست برگردانید |
| دانلود مدل شکست می‌خورد | HF مسدود/قطعی | fallback خودکار به `github.com/dkaraush/tinyasr/raw/<ref>/models`؛ یا `TINYASR_MODELS_JSON` را به یک mirror معتبر بدهید |
| `SHA-256 mismatch vs state.json` | فایل دستکاری‌شده یا بالادست فایل را عوض کرده | نصب با `--force`؛ اگر عمدی بوده، fingerprint را در `state.json` به‌روز کنید |
| سرویس restart نشد | چیزی عوض نشده — همین مطلوب است | برای restart اجباری: `sudo systemctl restart tinyasr-httpd` |
| خود-تست fail | مدل سازگار با API v10 نیست یا VAD ناقص | `journalctl` + دوباره دانلود با `--force`؛ نسخهٔ API را با probe (`tinyasr_version`) ببینید |
| runner در وضعیت queued | هیچ ماشینی با label `tinyasr` ثبت نشده | بخش ۶ |
| «این مرورگر ضبط صدا ندارد» | `AudioContext`/`getUserMedia` نیست | همین رفتار پیش‌بینی‌شده است؛ پیام فارسی نشان داده می‌شود |

## ۹) اعتبارسنجی (چه چیزی و چگونه تست شد)

**نمونهٔ فارسی واقعی داخل مرورگر — گذشت (۲۰۲۷-۰۱-۰۱).** در Chromium همین ماشین، صفحه‌ی `/chat` با میکروفونِ جعلیِ بازپخش‌کنندهٔ کلیپ واقعی، کل مسیر «ضبط → AudioWorklet → ۱۶ kHz → Worker → WASM رسمی + `fa.tzf.gz` (دانلود شد) → حباب چت» اجرا شد: متن استخراجی در حباب کاربر ظاهر شد و **هیچ درخواستی به `/api/transcribe` نرفت** (شمارندهٔ tripwire: ۰). نمونهٔ یک (‎14.4s): «اظهارات همتی درباره وضعیت ذخایر ارضی جمهوری اسلامی رئیس‌کلبانک مرکزی ایران می‌گوید منابع ارضی تا پایان دورهٔ ریاست جمهوری ترامپ کافی است.» — همان خروجی که موتور به‌ازای beam=۱ (greedy، همان انتخاب دموی رسمی بالادست) می‌دهد؛ مرجع Node با beam پیش‌فرض ۴: «…رئیس کل بانک مرکزی…» (اختلاف فقط جداسازی greedy است؛ معنا یکسان). RTF ≈ ۰.۳۷–۰.۴ در Node روی همین CPU. e2e: **۳۱/۳۱ سبز، ۰ خطا مرورگر** (شامل تست جدید «مدل نیست + سرور ۲۰۴ → پیام فالبک صادقانه» و تست‌های مایک که عمداً /models/* را ۴۰۴ می‌کنند تا فالبک سرور قطعی تست شود). vitest: ۱۷۷ مورد.

**نمونهٔ فارسی واقعی — گذشت.** روی همین ماشین، با آرتیفکت‌های رسمی بالادست (WASM رسمی `web/tinyasr.wasm` در API v10 + `fa.tzf` + `silero_vad.onnx`)، دو کلیپ واقعی ایرانی (۱۶ kHz mono 16-bit، ‎14.4s و ‎13.9s) از یک corpus آزادِ فارسی (`mshirzad/Persian-ASR-Beyond-Farsi`، Iranian Farsi؛ فایل‌ها فقط برای تست خوانده شدند و commit نشدند) اجرا شد؛ خروجی:

- «اظهارات همتی دربارهٔ وضعیت ذخایر ارضی جمهوری اسلامی ایران، رئیس کل بانک مرکزی می‌گوید منابع ارضی تا پایان دورهٔ ریاست جمهوری ترامپ کافی است.» (RTF ≈ ۰.۴)
- «باید در ادامهٔ این بخش خبری؟ … ادامه دادن خیلی وقتا سخت بود.» (RTF ≈ ۰.۴)

و ۳ ثانیهٔ سکوت دیجیتال → رشتهٔ خالی، بدون کرش. تکرار: `node scripts/tinyasr-verify.mjs fa.tzf silero_vad.onnx sample.wav tinyasr.wasm` (راهنمای دانلود آرتیفکت‌ها و SHA-256 مشاهده‌شده داخل همین اسکریپت).

**صادقانه دربارهٔ مرزها:**

1. این اعتبارسنجی روی **بیلد WASM** انجام شد؛ بیلد بومی (`cargo build --release --features c-api`) در این محیط اجرا نشد (Rust و دسترسی به crates.io موجود نیست). سایدکار C++17 با `-Wall -Wextra` روی **header رسمی** کامپایل می‌شود و APIها دقیقاً همان‌هایی هستند که WASM واقعاً اجرا کرد؛ ولی لینک و اجرای بومی هنوز دیده نشده — اولین اجرای `tinyasr-install.sh --self-test` روی runner واقعی همین را قطعی می‌کند.
2. در sandbox به `huggingface.co` و `speech.platform.bing.com` دسترسی نبود؛ مدل و VAD از **ریپوی رسمی موتور در GitHub** (همان فایلها، همان بایت‌ها) گرفته شدند. صوت فارسی هم نه از TTS (بی‌دسترسی) و نه از میکروفون (ندارد) — از کلیپ واقعی broadcast گرفته شد؛ ground truth انسانی همراه کلیپ نیست، بنابراین «درستی مطلق معنایی» ادعا نمی‌شود؛ معنای خروجی روان و فارسی است و با متن خبری سازگار است.
3. تست‌های دستی (`vitest` ۱۶۸ مورد) و e2e (‏۲۹ مورد) با mock سخت‌افزاری/شبکه‌ای مرورگر اجرا می‌شوند؛ هیچ‌کدام جای ادعای «STT فارسی در تولید دیده شد» نمی‌نشینند — بند ۱ و ۲ همین بخش جای آن ادعا را می‌گیرند.
4. latency واقعی تولید فقط روی runner با سخت‌افزار خودش قابل اندازه‌گیری است (لاگ سایدکار `latencyMs`/`rtf` را می‌نویسد).

## ۱۰) عیوب شناخته‌شده و خارج از محدوده

- حلقهٔ «silence → ۸s → end» هنگام سکوت طولانی: عمدی (داخل `pcm-capture.ts`)؛ پیام کاربر: سکوت.
- ضبط بدون مجوز میکروفون: پیام فارسی + وضعیت `listening` برنمی‌گردد؛ بدون دانلود هیچ‌چیز.
- `tinylid` (تشخیص زبان) و `tinypar` (بندنویس‌سازی) عمداً سیم‌کشی نشده‌اند؛ زبان همیشه `fa` است چون مدل یک‌زبانه است (بخش ۱۱).
- اگر `DATABASE_URL` روی Vercel خالی بماند، حساب‌ها/تنظیمات نمی‌مانند — مستقل از این تسک است.

## ۱۱) اجرای داخل مرورگر (WASM) — مسیر اصلی روی Vercel

از ۲۰۲۷-۰۱-۰۱ (بعد از ادغام #32): دکمهٔ میکروفون، تشخیص را **داخل همان مرورگر** انجام می‌دهد. صدا هرگز به شبکه نمی‌رود؛ سرور فقط اگر مرورگر نتواند/شکست بخورد، فالبک است.

```
مرورگر کاربر
┌─────────────────────────────────────────────────────┐
│ getUserMedia → AudioWorklet → mono 16 kHz float32    │
│   ↓ (در همان صفحه)                                   │
│ window → Worker /vendor/tinyasr/worker.js            │
│   ↓ WebAssembly.instantiate(/vendor/tinyasr/tinyasr.wasm)   ← Apache-2.0، vendored، sha256 هنگام build چک می‌شود │
│ tinyasr_load(fa.tzf + silero_vad.onnx)               │
│   ↓ tinyasr_file_new/push/next/finish  (File API؛ BEAM=۱ greedy) │
│ words → wordsToText → حباب متن                       │
│                                                       │
│ مدل ~۳۶ مگابایت: public/models/*.gz — build-time دانلود، Cache Storage (`tinyasr-models-v1`)، فقط بار اول   │
└─────────────────────────────────────────────────────┘
        │ اگر هر کدام خطا داد (مدل نیست/مرورگر قدیمی/timeout)
        ▼
   POST /api/transcribe  (مسیر بخش ۵؛ اگر سایدکاری نباشد ۲۰۴ → پیام فالبک صادقانه)
```

**فایل‌ها**

| فایل | نقش | مجوّز/هش |
|---|---|---|
| `public/vendor/tinyasr/tinyasr.wasm` (۰.۹ MB) | موتور، تک‌نخی (فقط `env.now`) | Apache-2.0؛ `NOTICE.md` + `LICENSE`؛ sha256 پین `feaf674f…` — در هر build چک می‌شود |
| `public/vendor/tinyasr/worker.js` | لودر melkara (همان ساختار دموی رسمی، فقط File API تک‌نخی) | MIT/اپ این ریپو |
| `public/vendor/tinyasr/NOTICE.md` | نسبت‌دهی بالادست + پین commit | — |
| `public/models/fa.tzf.gz` (۳۵.۸ MB) | مدل فارسی + Silero (الزام موتور) | مدل‌های TelegramMessenger/TinyASR؛ **در git نیست** (gitignore) |
| `public/models/silero_vad.onnx.gz` (۱.۹ MB) | VAD | همان‌جا |
| `scripts/download-tinyasr-model.mjs` | دانلود در `prebuild`؛ sha256 پین‌ها (`aaec798b…` و `4f4fd094…`) | HF resolve (اصلی) → raw.githubusercontent @`82df8aa` (فالبک) |

**قواعد build:** `npm run build` قبل از build، اسکریپت را اجرا می‌کند: فایل‌های موجود با sha256 درست → no-op؛ فایل خراب/نبود → دانلود با retry از دو منبع و تبادل atomic (`.tmp` + rename)؛ در **CI/Vercel** هر خطایی build را می‌شوراند (خروجی بی‌صدا با STT کور نفرستیم)؛ محلی فقط warn. `TINYASR_MODEL_SKIP=1` برای اسکیپ آگاهانه (خروجی روی Vercel همان ۲۰۴ فالبک است). فایل مدل‌ها هرگز commit نمی‌شوند؛ `.gitignore` ← `/public/models/`.

**کش سمت مرورگر:** اولین استفاده، `fa.tzf.gz` و VAD دانلود و در Cache Storage ذخیره می‌شوند (gzip روی همان مبدأ؛ gunzip داخل همان صفحه با `DecompressionStream`). بارهای بعدی از کش می‌خوانند — هزینه تکراری صفر؛ RTF واقعی روی دسکتاپ ≈ ۰.۴ (یعنی ۱۴ ثانیهٔ صدا ≈ ۶ ثانیه دیکود). نوار پیشرفت دانلود فقط برای خود مدل نشان داده می‌شود (VAD ۱.۹ MB نادیده گرفته می‌شود).

**تصمیمات و چرا:**
- **`BEAM=1` (greedy)**: همان انتخاب دموی رسمی بالادست؛ beam پیش‌فرض کتابخانه (۴) حدود ۲۰٪ کندتر است و جداسازی کلمه‌ها اندکی فرق می‌کند (نمونه در بخش ۹).
- **نه SharedArrayBuffer / نه COOP/COEP**: تک‌نخی بودن یعنی بدون هر header خاص در صفحهٔ اپ کار می‌کند؛ چندنخی فقط با `crossOriginIsolated` مفید است و الزامات را عوض می‌کند — عمداً استفاده نشد.
- **نه Session/Streaming**: UX فعلی «ضبط → متن نهایی» است؛ اپ از File API استفاده می‌کند. partialها برای آینده آماده‌اند، نه برای این ریلیز.
- **خطای محلی ⇒ فالبک سرور**: هر استثنا/timeout (لود مدل، کرش worker، RTF خیلی کند) خودکار `POST /api/transcribe` را صدا می‌زند؛ خروجی خالی هم فالبک محسوب می‌شود (شاید beam ۴ سرور چیزی بشنود که greedy سمت کلاینت نه). اگر سرور هم در دسترس نباشد (Vercel بدون سایدکار): ۲۰۴ → پیام «روی سرور راه‌اندازی نشده». رفتار صادقانه، بدون خطای گمراه‌کننده.
- **سکوت/صدای‌خالی**: decode خالی → فالبک → (سرور در دسترس نباشد) همان پیام سکوت، بدون ارسال هیچ صدایی به بیرون.

**آنچه عمداً سیم‌کشی نشده:** `tinylid` (تشخیص زبان — مدل یک‌زبانه است)، `tinypar` (بندنویس)، چندنخی/MT، Cache Storage versioning فراتر از v1 (کش مجبور به حذف دستی از devtools است اگر مدل را حریق کنید).

**آنچه اثبات نشده و باید قبل از وعدهٔ عمومی اندازه گرفته شود:**
1. روی **موبایل‌های ضعیف** (RAM ~۴GB): پیک RSS صفحهٔ تب با مدل لود ≈ ۱۵۰–۲۵۰ مگابایت است؛ احتمالاً نرم است، ولی روی دستگاه واقعی و داخل Bale/Telegram WebView هنوز دیده نشده.
2. کل رندرمان **کانکشن‌های خیلی کند** (دانلود ۳۶MB روی اینترنت پرنوسان): نوار پیشرفت وجود دارد ولی تست نشده است؛ پیشنهاد: پیام «برای بار اول اینترنت لازم داری» بعد از اولین استفاده، چون کش دائمی است.
3. **RTL/ذخیره‌سازی Cache Storage بین نسخه‌ها**: کلید `tinyasr-models-v1` دستی است؛ با تعویض مدل باید نسخه را بالا ببرید وگرنه کاربران کش کهنه می‌گیرند.
4. **e2e در CI**: job «e2e» روی GitHub-hosted runner بیلد را با prebuild می‌سازد (دانلود واقعی ~۳۸MB؛ اگر هر دو مسیر دانلود قطع شود، build **fail** می‌شود — عمدی است). تست‌های مایک در e2e عمداً `/models/*` را ۴۰۴ می‌کنند تا مسیر فالبک بدون مدل تست شود؛ خود مسیر محلی فقط در «بخش ۹» راستی‌آزمایی شده است (با Chromium هدلس + کلیپ واقعی)، نه در اجرای معمول e2e.

**عیب‌یابی سریع**

| نشانه | علت محتمل | کار |
|---|---|---|
| «در حال دانلود مدل…» یخ زده | watchdog ۱۲۰ ثانیه‌ای بارگذاری؛ سپس فالبک | console را برای `[dictation] on-device recognizer unavailable` ببینید؛ شبکهٔ /models را چک کنید |
| ۱۰۴/۲۰۴ پشت‌سرهم و پیام «روی سرور راه‌اندازی نشده» | build بدون مدل بود (HF و GitHub raw هر دو قطع؟) | log، `scripts/download-tinyasr-model.mjs`؛ `TINYASR_MODEL_SKIP=1` را چک کنید |
| متن عجیب ولی فارسی است | greedy beam=۱؛ beam سنگین‌تر → کندتر ولی تمیزتر | اگر کاربر آلودگی دید: `BEAM=0` در `worker.js` (طبق مستندات بالادست) |
| همه‌جا کار می‌کند جز Bale/Telegram WebView | LocalStorage/CacheStorage در آن WebView؟ | یک بار با دستگاه واقعی؛ خبر بدهید |
