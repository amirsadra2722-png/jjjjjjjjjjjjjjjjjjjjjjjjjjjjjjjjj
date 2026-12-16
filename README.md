# کلاس مجازی — Vercel deployment

اپلیکیشن کلاس آنلاین فارسی با React، Vite، صدا و تصویر WebRTC، چت، حضور افراد، تخته سفید، نظرسنجی و پرسش‌وپاسخ.

## معماری استقرار

- **Vercel Static Hosting:** فایل‌های React/Vite و رابط کاربری.
- **Vercel Functions:** APIهای ساخت/خواندن اتاق، تنظیمات ICE و endpoint زنده‌ی WebSocket در `api/`.
- **Redis از Vercel Marketplace:** وضعیت پایدار اتاق‌ها، قفل توزیع‌شده برای تغییرات هم‌زمان، اجاره‌ی حضور و Pub/Sub بین نمونه‌های مختلف Function.
- **WebRTC:** انتقال مستقیم رسانه بین مرورگرها؛ Vercel فقط سیگنالینگ و کنترل کلاس را انجام می‌دهد.

هیچ state اصلی اتاق یا فهرست شرکت‌کنندگان در حافظه‌ی یک Function نگهداری نمی‌شود. به همین دلیل، دو کاربر حتی اگر به نمونه‌های متفاوت Vercel وصل شوند، یک snapshot مشترک می‌خوانند و رویدادها را از Redis دریافت می‌کنند.

## راه‌اندازی روی Vercel

### 1) مخزن GitHub

محتویات این پروژه را مستقیماً در ریشه‌ی مخزن قرار دهید؛ `package.json` و `vercel.json` باید در ریشه باشند.

### 2) اتصال مخزن به Vercel

در Vercel گزینه‌ی **Add New → Project** را انتخاب کنید و مخزن GitHub را Import کنید.

تنظیمات Build:

- Framework Preset: `Vite`
- Build Command: `npm run build`
- Output Directory: `dist`
- Node.js: `22.x`

### 3) افزودن Redis از Marketplace

از داشبورد پروژه‌ی Vercel وارد **Storage / Marketplace** شوید و Integration مربوط به **Redis Cloud** را اضافه کنید. یک دیتابیس در همان منطقه‌ی نزدیک Functionها بسازید.

این پروژه به اتصال native Redis از طریق `REDIS_URL` نیاز دارد؛ اتصال باید پروتکل Redis روی TLS را پشتیبانی کند (معمولاً آدرس `rediss://...`). صرفاً REST URL و REST Token برای Pub/Sub زنده کافی نیست.

برای کلاس‌های واقعی، دیتابیس Redis با persistence فعال را انتخاب کنید. برای نیازمندی دسترس‌پذیری بالاتر، پلن دارای High Availability / Multi-zone را بررسی کنید. سطح availability و persistence به پلن ارائه‌دهنده وابسته است.

بعد از افزودن Integration، در **Project → Settings → Environment Variables** بررسی کنید `REDIS_URL` برای Production و Preview تعریف شده باشد. مقدار اتصال را در کد یا GitHub قرار ندهید.

### 4) متغیرهای WebRTC

در **Project → Settings → Environment Variables** این موارد را اضافه کنید:

| Name | مقدار |
|---|---|
| `STUN_URLS` | `stun:stun.cloudflare.com:3478` |
| `TURN_URLS` | آدرس‌های TURN از سرویس‌دهنده‌ی TURN |
| `TURN_USERNAME` | نام کاربری TURN |
| `TURN_CREDENTIAL` | رمز یا credential مربوط به TURN |

STUN برای بسیاری از اتصال‌ها کافی است، اما برای شبکه‌های موبایل، NAT محدود و فایروال سازمانی، TURN لازم می‌شود. بدون TURN نمی‌توان اتصال رسانه را روی تمام شبکه‌ها تضمین کرد. credentialهای TURN را فقط در Environment Variables سرور بگذارید.

### 5) فعال بودن WebSocket و Fluid Compute

در تنظیمات پروژه اطمینان حاصل کنید **Fluid Compute** فعال است. این قابلیت برای WebSocket در Vercel لازم است. مسیر WebSocket در این پروژه `/api/ws` است.

### 6) Deploy و تست سلامت

پس از تنظیم Environment Variables یک Deploy جدید انجام دهید. سپس آدرس زیر را باز کنید:

`https://YOUR-PROJECT.vercel.app/api/healthz`

پاسخ سالم باید شامل این مقدار باشد:

```json
{"ok":true,"redis":"ok"}
```

سپس دو مرورگر یا یک مرورگر و یک موبایل را با یک کد کلاس آزمایش کنید. نام هر دو نفر باید در فهرست شرکت‌کنندگان ظاهر شود.

## اجرای محلی

```bash
npm install
npm run dev
```

اجرای محلی از Express/Vite و حافظه‌ی موقت سرور فعلی استفاده می‌کند. برای تست کامل معماری چندنمونه‌ای Vercel، باید Redis واقعی را در فایل `.env` تنظیم کنید و از نسخه‌ی Deployشده استفاده کنید.

## پایداری و محدودیت‌های مهم

- اتصال WebSocket در Vercel به یک Function مشخص متصل می‌ماند و با رسیدن Function به حداکثر مدت اجرا بسته می‌شود. کلاینت با backoff و jitter دوباره وصل می‌شود و snapshot اتاق را از Redis بازیابی می‌کند. قطع کوتاه، حضور کاربر را فوراً حذف نمی‌کند؛ heartbeat هر ۲۵ ثانیه lease حضور را تازه می‌کند و حضور بدون heartbeat پس از ۹۰ ثانیه منقضی می‌شود تا recycle معمول Function باعث قطع و وصل غیرضروری تصویر دیگران نشود. سقف مدت اجرا به پلن Vercel وابسته است.
- Redis Pub/Sub رویدادهای زنده را بین نمونه‌ها پخش می‌کند؛ snapshot و پیام‌های مهم کلاس در Redis ذخیره می‌شوند. در زمان قطع موقت Pub/Sub، کلاینت پس از reconnect وضعیت کامل اتاق را دوباره می‌گیرد.
- ویدیو و صدا به‌صورت WebRTC مستقیم بین مرورگرها منتقل می‌شود. کد فعلی برای حداکثر ۱۶ شرکت‌کننده در اتصال مش بهینه شده است؛ این عدد محدودیت عملی رسانه است، نه ظرفیت ذخیره‌سازی Redis. برای کلاس‌های بزرگ‌تر یا ضبط/پخش انبوه باید SFU مدیریت‌شده مانند LiveKit اضافه شود.
- برای شبکه‌هایی که ارتباط مستقیم WebRTC را مسدود می‌کنند، باید TURN معتبر تنظیم شود. هیچ STUN عمومی نمی‌تواند جایگزین TURN در تمام شبکه‌ها باشد.
- هیچ سرویس ابری را نمی‌توان «صددرصد بدون قطعی» دانست؛ پلن، منطقه‌ی دیتابیس، تنظیمات HA، TURN و کیفیت شبکه‌ی شرکت‌کنندگان روی دسترس‌پذیری اثر دارند.

## تست‌ها

```bash
npm test
npm run typecheck
npm run build
```
