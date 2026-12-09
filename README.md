# FleetTrack — Lead Generation Website

Marketing site + admin dashboard for a company that **sells and installs GPS
vehicle trackers and fuel sensors** across **Telangana, Tamil Nadu and
Andhra Pradesh**, India.

## Stack

- **Next.js 16** (App Router) + **TypeScript** + **Tailwind CSS 4**
- **Supabase** — Postgres, Auth, Realtime
- **next-intl** — English (`en`), Telugu (`te`), Tamil (`ta`)
- Deploys to **Vercel**

## Project structure

```
src/
  app/
    layout.tsx               # root layout (html/body)
    page.tsx                 # redirects / → /en
    sitemap.ts / robots.ts   # SEO
    [locale]/                # localized public site (en, te, ta)
      layout.tsx             # NextIntlClientProvider + floating contact buttons
      page.tsx               # home: hero, benefits, products, FAQ, lead form
      products/[product]/    # 3 product landing pages
      areas/[slug]/          # 9 location pages (3 states + 6 cities)
      savings/               # fuel-savings calculator
    api/leads/route.ts       # POST — zod, honeypot, rate limit, OTP verify,
                             # consent, assignment + notifications
    api/otp/send|verify/     # OTP issue/verify endpoints (fail-closed limits)
    api/cron/process-notifications/  # Vercel Cron: queue drain + stale-New alerts
    api/health/              # GET — liveness + DB connectivity
    api/admin/leads/[id]/    # DELETE — admin data-erasure + audit_log
    admin/
      login/page.tsx         # staff sign-in
      page.tsx               # kanban pipeline + filters + CSV export
      leads/[id]/            # lead detail: status, notes, follow-ups, call/WhatsApp
      reports/               # leads/day, source, state/city, campaign, funnel
      settings/              # admin: staff coverage + notification prefs
  components/                # site-header, lead-form (+OTP), savings-calculator,
                             # kanban-board, lead-detail, coverage-manager,
                             # floating-contact, json-ld, admin-lead-list, ...
  i18n/                      # routing, request config, navigation helpers
  lib/
    otp/                     # core (pure), providers (mock/msg91/twilio),
                             # token (HMAC), service (DB orchestration)
    assignment.ts            # coverage-based round-robin auto-assignment
    notify/                  # whatsapp/sms/email providers + durable queue
    site-config.ts           # company name, phone, WhatsApp, savings %, address
    locations.ts             # area-page config — add a city = one entry
    products.ts              # product-page config
    calculator.ts            # pure savings-estimate logic (unit-tested)
    lead-schema.ts           # zod schema + shared enums (unit-tested)
    rate-limit.ts            # supabase | memory provider
    reports.ts               # pure report aggregation (unit-tested)
    analytics.ts             # GA4/Meta Pixel event helper (client)
    log.ts                   # structured JSON logging
    seo.ts                   # hreflang alternates helper
    supabase/                # browser / server (session) / service-role clients
  messages/                  # en.json, te.json, ta.json
  proxy.ts                   # next-intl middleware (Next.js 16 "proxy" convention)
supabase/
  migrations/0001_init.sql   # tables, enums, RLS policies, realtime publication
  migrations/0002_*.sql      # lead attribution columns, rate_limits table + RPC
  migrations/0003_*.sql      # OTP codes, staff coverage, notification log,
                             # verified_at, sales-scoped RLS
  migrations/0004_*.sql      # consent, gclid/fbclid, notification_queue,
                             # audit_log, new_alerted_at
  migrations/0005_*.sql      # lead_status_history + trigger, whatsapp_inbound,
                             # provider_message_id columns
  seed.sql                   # fake sample leads
  config.toml
scripts/
  create-admin.mjs           # one-time admin user creation
tests/                       # vitest unit tests + tests/integration (opt-in)
translations-review.md       # strings needing native te/ta review
```

## Local setup

### 1. Install

```bash
npm install
```

### 2. Create a Supabase project

1. Go to <https://supabase.com> → **New project**.
2. In **Project Settings → API**, copy the Project URL and keys.

### 3. Apply the database schema

Either use the Supabase CLI:

```bash
npm i -g supabase
supabase link --project-ref <your-project-ref>
supabase db push
supabase db execute --file supabase/seed.sql   # optional sample data
```

Or open **SQL Editor** in the dashboard and run, in order:
`supabase/migrations/0001_init.sql`, `supabase/migrations/0002_attribution_and_rate_limits.sql`,
`supabase/migrations/0003_otp_assignment_notifications.sql`,
`supabase/migrations/0004_launch.sql`,
`supabase/migrations/0005_status_history_whatsapp.sql`,
then `supabase/seed.sql`.

> The migration enables RLS and adds `leads`, `lead_notes`, `lead_followups`
> and `profiles` to the `supabase_realtime` publication.

### 4. Environment variables

```bash
cp .env.example .env.local
```

Fill in:

| Variable                        | Where to get it           | Notes                         |
| ------------------------------- | ------------------------- | ----------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | Supabase → Settings → API | public                        |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Settings → API | public, RLS-protected         |
| `SUPABASE_SERVICE_ROLE_KEY`     | Supabase → Settings → API | **server-only, never expose** |
| `NEXT_PUBLIC_SITE_URL`          | your production domain    | sitemap, canonicals, JSON-LD  |
| `RATE_LIMIT_PROVIDER`           | `supabase` or `memory`    | see "Rate limiting" below     |
| `OTP_PROVIDER` + keys           | see `.env.example`        | mock/msg91/twilio             |
| `NOTIFY_*_PROVIDER` + keys      | see `.env.example`        | WhatsApp/SMS/email            |
| `NEXT_PUBLIC_GA_ID`             | GA4 admin                 | optional analytics            |
| `NEXT_PUBLIC_META_PIXEL_ID`     | Meta Events Manager       | optional pixel                |
| `CRON_SECRET`                   | any random string         | protects `/api/cron/*`        |

### 5. Create the first admin user

Admin passwords are **not** stored in `.env`. Create the first admin once:

```bash
node scripts/create-admin.mjs admin@yourcompany.com "ChooseAStrongPassword" "Admin Name"
```

The script uses the service role key, creates the auth user, and promotes the
auto-created profile to `role = 'admin'`. You can also create users manually in
**Supabase Dashboard → Authentication → Users**, then set their role in
`public.profiles` (SQL: `update public.profiles set role='admin' where id='<uuid>';`).

Additional sales staff can be invited the same way (role defaults to `sales`).

### 6. Run

```bash
npm run dev     # http://localhost:3000 → redirects to /en
```

- Public site: `/en`, `/te`, `/ta` (language switcher in footer)
- Admin: `/admin/login` → `/admin` (real-time lead list)

## How leads flow

1. Visitor submits the form on the home page.
2. `POST /api/leads` validates with **zod**, checks a hidden **honeypot**
   field, applies a **rate limit** (5 submissions / IP / 10 min), then inserts
   into `public.leads` using the **service role** key (bypasses RLS).
3. **RLS** gives the `anon` role **no** direct table access — inserts only
   happen server-side.
4. Staff sign in at `/admin`; the lead list subscribes to Supabase
   **Realtime** `postgres_changes` so new leads appear instantly.

## OTP verification (Phase 3)

Every public form (home, product, area, calculator gate) requires phone OTP
verification before a lead is saved — `leads.verified_at` / `phone_verified`
are set only after `/api/otp/verify` succeeds and the signed token is accepted
by `/api/leads`.

- **Rules:** 6-digit codes, 5-minute expiry, max 3 attempts per code,
  30-second resend cooldown, SHA-256 hashed storage (plaintext never stored).
- **Providers** (`OTP_PROVIDER`): `mock` (console — dev only), `msg91`, `twilio`.
- **Abuse protection:** `/api/otp/send` is rate-limited per phone (5/hour) and
  per IP (20/10min) and **fails closed** if the limiter errors. Optional
  Cloudflare Turnstile via `NEXT_PUBLIC_TURNSTILE_SITE_KEY` +
  `TURNSTILE_SECRET_KEY`.
- Indian mobiles only: 10 digits starting 6–9, optional +91.

## Auto-assignment & notifications

- `staff_coverage` maps staff → state (+ optional city). New verified leads go
  to a city match, else state coverage, round-robin (least-recently-assigned);
  fallback = first admin with `leads.unassigned = true`.
- Manage coverage at `/admin/settings` (admin only); staff alert phone and
  per-channel notification preferences are managed there too.
- On save, the assignee is notified via WhatsApp/SMS/email
  (`NOTIFY_*_PROVIDER`, default `mock` → server console). Up to 3 attempts;
  every attempt is recorded in `notification_log`. Failures never block the
  lead save.

## Roles & RLS summary

| Role                  | Can do                                                        |
| --------------------- | ------------------------------------------------------------- |
| anon                  | nothing on tables (only server routes via service role)       |
| sales (authenticated) | read/update **own assigned** leads, notes & followups on them |
| admin                 | everything + manage profiles/coverage, all leads              |

Sales scoping is enforced in RLS (`leads_select_scoped`,
`leads_sales_update_own`), not just the UI.

## Rate limiting

`/api/leads` allows **5 submissions per IP per 10 minutes**, in addition to the
honeypot field. Two providers (`src/lib/rate-limit.ts`):

- **`supabase`** (recommended, serverless-safe): fixed-window counters in the
  `public.rate_limits` table via the `rate_limit_hit()` RPC (migration 0002).
  Selected automatically when `SUPABASE_SERVICE_ROLE_KEY` is set, or force it
  with `RATE_LIMIT_PROVIDER=supabase`.
- **`memory`**: in-memory per instance — fine for `next dev`, best-effort only
  on serverless. Force with `RATE_LIMIT_PROVIDER=memory`.

## Scripts

```bash
npm run dev      # dev server
npm run build    # production build
npm start        # serve production build
npm run lint     # eslint
npm test         # vitest unit tests
npx prettier --write .   # format
```

## Consent, legal & data erasure (Phase 4)

- Every public form requires a **consent checkbox** (phone/SMS/WhatsApp
  contact). Leads store `consent_given_at` + `consent_version`.
- `/en|te|ta/privacy` and `/en|te|ta/terms` ship **placeholder text marked
  DRAFT** — have a lawyer review before launch (te/ta are English fallbacks).
- **Data erasure:** admins can delete a lead from `/admin/leads/[id]` —
  notes, follow-ups and queued notifications cascade; an `audit_log` row
  records who deleted what.

## Reliability

- **Durable notifications:** `enqueueNotifications` writes to
  `notification_queue`; `GET|POST /api/cron/process-notifications` delivers
  with exponential backoff (2^n minutes, max 5 attempts).
- **Cron auth is mandatory:** if `CRON_SECRET` is unset the route returns 500
  and processes nothing; when set, requests must send
  `Authorization: Bearer $CRON_SECRET`.
- The same cron alerts the assignee **and** admin about leads still `new`
  after 15 minutes (once per lead, `new_alerted_at`).
- `GET /api/health` reports DB connectivity for uptime monitors.
- Server code logs structured JSON via `src/lib/log.ts` (`logEvent`).
- `lead_status_history` (trigger-written) powers the reports "avg time to
  first call" metric — the first transition out of `new`.

### Scheduling the cron

`vercel.json` schedules `/api/cron/process-notifications` every 5 minutes.

- **Vercel Pro:** cron jobs run on the declared schedule — nothing else needed.
- **Vercel Hobby:** cron jobs run **at most once per day**, and only the
  first invocation of the day is guaranteed. For 5-minute processing either
  upgrade to Pro or use the included GitHub Actions fallback
  (`.github/workflows/cron.yml`): add repository secrets `CRON_URL`
  (full endpoint URL) and `CRON_SECRET`, and it will POST every 5 minutes.
  Note GitHub may delay scheduled workflows by several minutes under load.

## Meta WhatsApp Cloud API (optional)

Set `NOTIFY_WHATSAPP_PROVIDER=meta` plus the `META_WA_*` vars to send lead
alerts through the WhatsApp Business Cloud API instead of Gupshup/Twilio.

- `META_WA_PHONE_NUMBER_ID`, `META_WA_ACCESS_TOKEN` (permanent **System User**
  token), `META_WA_BUSINESS_ACCOUNT_ID`, `META_WA_API_VERSION` (default v21.0)
- `META_WA_LEAD_TEMPLATE_NAME` + `META_WA_TEMPLATE_LANGUAGE` — approved
  template used for **all business-initiated lead alerts**
- `META_WA_APP_SECRET` + `META_WA_WEBHOOK_VERIFY_TOKEN` — webhook security
- `META_WA_CONFIRM_TEMPLATE_NAME` + `META_WA_SEND_CUSTOMER_CONFIRM=true` —
  optional "we'll call you" template to the customer after OTP (default OFF)

### Submit this template in Meta Business Manager (category: Utility)

Name suggestion: `new_lead_alert` — **6 body variables, in this order:**

```
New lead: {{1}}
Phone: {{2}}
City: {{3}}
Vehicle: {{4}}
Interest: {{5}}
View lead: {{6}}
```

| # | Variable | Example        |
|---|----------|----------------|
| 1 | Customer name | Ravi Kumar |
| 2 | Phone | 9876543210 |
| 3 | City | Hyderabad |
| 4 | Vehicle type × count | truck × 4 |
| 5 | Product interest | gps-tracker |
| 6 | Admin lead URL | https://…/admin/leads/… |

Variable order is fixed in `leadTemplateParams()` (`src/lib/notify/service.ts`)
— keep it in sync if you edit the template.

### Webhook setup

In Meta App → WhatsApp → Configuration, set the callback URL to
`https://<your-domain>/api/whatsapp/webhook` and the verify token to
`META_WA_WEBHOOK_VERIFY_TOKEN`. Subscribe to `messages` field. The route:

- `GET` answers Meta's verification handshake
- `POST` verifies `X-Hub-Signature-256` (HMAC-SHA256 with `META_WA_APP_SECRET`)
- delivery statuses (`sent`/`delivered`/`read`/`failed` + reason) update
  `notification_log` via `provider_message_id`
- inbound replies are stored in `whatsapp_inbound` — the 24-hour
  customer-service window used to decide template vs free-form text

Meta error codes are mapped to clear `notification_log` reasons
(`invalid_access_token`, `template_not_approved`, `recipient_not_on_whatsapp`,
`recipient_not_opted_in`, `rate_limited`). The access token is never logged.

## Conversion tracking

Set `NEXT_PUBLIC_GA_ID` (GA4) and/or `NEXT_PUBLIC_META_PIXEL_ID` to load the
tags. Tracked events: `form_started`, `otp_sent`, `otp_verified`,
`lead_submitted`, `calculator_used`, `call_click`, `whatsapp_click`.
`gclid`/`fbclid` + UTM params are captured on first landing and stored on the
lead for ad attribution.

## Integration tests

`tests/integration/supabase.test.ts` exercises real RLS (sales scoping),
anon denial and the `rate_limit_hit` RPC. It **skips** unless these are set:

```bash
supabase start                 # needs Docker
supabase db reset              # applies migrations
supabase status                # copy the local keys
export SUPABASE_INTEGRATION_URL=http://127.0.0.1:54321
export SUPABASE_INTEGRATION_ANON_KEY=...
export SUPABASE_INTEGRATION_SERVICE_ROLE_KEY=...
npm test
```

## Deploying to Vercel

1. Push this repo to GitHub/GitLab.
2. Import the project in Vercel — framework preset **Next.js** is auto-detected.
3. Add **all** env vars from `.env.example` in **Project → Settings →
   Environment Variables** (`SUPABASE_SERVICE_ROLE_KEY` must stay server-only).
   At minimum: Supabase URL/keys, `NEXT_PUBLIC_SITE_URL`, `OTP_PROVIDER=mock`
   until a real provider is configured, `CRON_SECRET=<random>`.
4. Deploy. `vercel.json` already schedules the notification cron.
5. In Supabase: set **Authentication → URL Configuration → Site URL** and add
   the production domain to redirect URLs; enable the Realtime publication
   (already in migrations).
6. Attach your custom domain in **Project → Settings → Domains**; update
   `NEXT_PUBLIC_SITE_URL` and redeploy.

### Pre-launch checklist

- [ ] All 4 migrations applied to the production Supabase project
- [ ] First admin created (`node scripts/create-admin.mjs`), staff + coverage set
- [ ] `OTP_PROVIDER` switched from `mock` to msg91/twilio; test a real OTP
- [ ] `NOTIFY_*_PROVIDER` configured for at least email or WhatsApp; send a test lead
- [ ] `CRON_SECRET` set; confirm `/api/cron/process-notifications` returns 200 in Vercel logs
- [ ] GA4/Meta Pixel IDs set; verify events in GA4 DebugView / Meta Test Events
- [ ] Privacy Policy + Terms reviewed by a lawyer; `[DATE]` placeholders filled
- [ ] `translations-review.md` items reviewed by native te/ta speakers
- [ ] `NEXT_PUBLIC_SITE_URL` = production domain; sitemap/robots return 200
- [ ] `/api/health` returns `{"status":"ok"}`
- [ ] Turnstile keys set if bot traffic becomes a problem

## Notes & decisions

- Company name "FleetTrack" and phone/WhatsApp numbers are placeholders —
  edit `src/lib/site-config.ts` (single source of truth).
- Rate limiting defaults to the Supabase-backed provider when the service key
  is configured; `RATE_LIMIT_PROVIDER=memory` for local-only limiting.
- Savings percentages live in `siteConfig.savingsPercent` (default 8–15%) and
  are always shown with an estimates-not-guarantees disclaimer.
- Location pages are data-driven from `src/lib/locations.ts` — adding a city
  is a single config entry (copy is template-based; per-area intro text is
  currently English-only).
- Telugu/Tamil strings need native-speaker review — see
  `translations-review.md`.
- The project directory had a space in its name (`E:\LEAD GENERATOR`), which
  broke `create-next-app`, so the code lives in `E:\lead-generator`.
