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
    api/leads/route.ts       # POST endpoint — zod validation, honeypot, rate limit
    admin/
      login/page.tsx         # staff sign-in
      page.tsx               # protected real-time lead list
  components/                # site-header, lead-form, savings-calculator,
                             # floating-contact, json-ld, admin-lead-list, ...
  i18n/                      # routing, request config, navigation helpers
  lib/
    site-config.ts           # company name, phone, WhatsApp, savings %, address
    locations.ts             # area-page config — add a city = one entry
    products.ts              # product-page config
    calculator.ts            # pure savings-estimate logic (unit-tested)
    lead-schema.ts           # zod schema + shared enums (unit-tested)
    rate-limit.ts            # supabase | memory provider
    seo.ts                   # hreflang alternates helper
    supabase/                # browser / server (session) / service-role clients
  messages/                  # en.json, te.json, ta.json
  proxy.ts                   # next-intl middleware (Next.js 16 "proxy" convention)
supabase/
  migrations/0001_init.sql   # tables, enums, RLS policies, realtime publication
  migrations/0002_*.sql      # lead attribution columns, rate_limits table + RPC
  seed.sql                   # fake sample leads
  config.toml
scripts/
  create-admin.mjs           # one-time admin user creation
tests/                       # vitest: calculator + lead-schema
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

## Roles & RLS summary

| Role                  | Can do                                                         |
| --------------------- | -------------------------------------------------------------- |
| anon                  | nothing on tables (only `POST /api/leads` server route writes) |
| sales (authenticated) | read leads/notes/followups, add notes & followups              |
| admin                 | everything above + create/update/delete leads, manage profiles |

The `leads.assigned_to` column is in place so sales policies can later be
restricted to `assigned_to = auth.uid()` — see the TODO in the migration.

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

## Deploying to Vercel

1. Push this repo to GitHub/GitLab.
2. Import the project in Vercel — framework preset **Next.js** is auto-detected.
3. Add the three env vars from `.env.example` in **Project → Settings →
   Environment Variables** (`SUPABASE_SERVICE_ROLE_KEY` must stay server-only).
4. Deploy. Set the Supabase Auth **Site URL** and redirect URLs to your
   production domain.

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
