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
    [locale]/                # localized public site (en, te, ta)
      layout.tsx             # NextIntlClientProvider
      page.tsx               # home: hero, benefits, products, FAQ, lead form
    api/leads/route.ts       # POST endpoint — zod validation, honeypot, rate limit
    admin/
      login/page.tsx         # staff sign-in
      page.tsx               # protected real-time lead list
  components/                # site-header, lead-form, locale-switcher, admin-lead-list
  i18n/                      # routing, request config, navigation helpers
  lib/
    site-config.ts           # company name, phone, WhatsApp — single source of truth
    lead-schema.ts           # zod schema + shared enums
    rate-limit.ts            # in-memory per-IP rate limiter
    supabase/                # browser / server (session) / service-role clients
  messages/                  # en.json, te.json, ta.json
  proxy.ts                   # next-intl middleware (Next.js 16 "proxy" convention)
supabase/
  migrations/0001_init.sql   # tables, enums, RLS policies, realtime publication
  seed.sql                   # fake sample leads
  config.toml
scripts/
  create-admin.mjs           # one-time admin user creation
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
`supabase/migrations/0001_init.sql`, then `supabase/seed.sql`.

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

## Scripts

```bash
npm run dev      # dev server
npm run build    # production build
npm start        # serve production build
npm run lint     # eslint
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
- Rate limiting is in-memory per instance — on serverless it is best-effort.
  Swap `src/lib/rate-limit.ts` for Upstash/Redis if you need strict limits.
- Telugu/Tamil strings need native-speaker review — see
  `translations-review.md`.
- The project directory had a space in its name (`E:\LEAD GENERATOR`), which
  broke `create-next-app`, so the code lives in `E:\lead-generator`.
