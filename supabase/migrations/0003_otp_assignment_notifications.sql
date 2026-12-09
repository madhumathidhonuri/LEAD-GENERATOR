-- Phase 3: OTP verification, staff coverage/auto-assignment, notifications, sales scoping

-- ---------- OTP codes (service-role only; no policies = deny all) ----------
create table if not exists public.otp_codes (
  id uuid primary key default gen_random_uuid(),
  phone text not null,               -- normalized: digits only, with country code
  code_hash text not null,           -- sha256 of the 6-digit code
  expires_at timestamptz not null,
  attempts integer not null default 0,
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  ip text
);
create index if not exists idx_otp_codes_phone on public.otp_codes (phone, created_at desc);
alter table public.otp_codes enable row level security;

-- ---------- Staff coverage for auto-assignment ----------
-- A staff member can cover many rows; city NULL means "whole state".
create table if not exists public.staff_coverage (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  state public.service_state not null,
  city text,
  created_at timestamptz not null default now(),
  primary key (profile_id, state, city) nulls not distinct
);
alter table public.staff_coverage enable row level security;

create policy "coverage_admin_all" on public.staff_coverage
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "coverage_staff_read_own" on public.staff_coverage
  for select to authenticated
  using (profile_id = auth.uid() or public.is_admin());

-- Round-robin bookkeeping: least-recently-assigned staff member wins.
alter table public.profiles
  add column if not exists last_lead_assigned_at timestamptz;

-- Contact number for WhatsApp/SMS lead alerts (staff fill in via admin settings).
alter table public.profiles
  add column if not exists phone text;

-- Per-user notification channel preferences: {"whatsapp": true, "sms": true, "email": true}
alter table public.profiles
  add column if not exists notification_prefs jsonb not null default
    '{"whatsapp": true, "sms": true, "email": true}'::jsonb;

-- ---------- Lead verification + assignment ----------
alter table public.leads
  add column if not exists verified_at timestamptz,
  add column if not exists phone_verified boolean not null default false,
  add column if not exists unassigned boolean not null default false;

-- ---------- Notification log ----------
create table if not exists public.notification_log (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references public.leads (id) on delete set null,
  channel text not null,             -- whatsapp | sms | email
  provider text not null,
  recipient text,
  status text not null,              -- sent | failed
  attempts integer not null default 1,
  last_error text,
  payload jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_notification_log_lead on public.notification_log (lead_id);
alter table public.notification_log enable row level security;

create policy "notification_log_staff_select" on public.notification_log
  for select to authenticated
  using (public.is_staff());

-- ---------- Tighten leads RLS: sales see only their assigned leads ----------
-- Replace the broad staff select policy.
drop policy if exists "leads_staff_select" on public.leads;

create policy "leads_select_scoped" on public.leads
  for select to authenticated
  using (
    public.is_admin()
    or (public.is_staff() and assigned_to = auth.uid())
  );

-- Sales can update leads assigned to them (status, notes workflow).
create policy "leads_sales_update_own" on public.leads
  for update to authenticated
  using (public.is_staff() and assigned_to = auth.uid())
  with check (public.is_staff() and assigned_to = auth.uid());

-- Admin keeps full control (insert/update/delete) via existing admin policies.

-- Scope child tables to leads the staff member can see.
drop policy if exists "lead_notes_staff_select" on public.lead_notes;
create policy "lead_notes_select_scoped" on public.lead_notes
  for select to authenticated
  using (
    exists (
      select 1 from public.leads l
      where l.id = lead_notes.lead_id
        and (public.is_admin() or l.assigned_to = auth.uid())
    )
  );

drop policy if exists "lead_followups_staff_select" on public.lead_followups;
create policy "lead_followups_select_scoped" on public.lead_followups
  for select to authenticated
  using (
    exists (
      select 1 from public.leads l
      where l.id = lead_followups.lead_id
        and (public.is_admin() or l.assigned_to = auth.uid())
    )
  );

-- ---------- Realtime for admin updates ----------
alter publication supabase_realtime add table public.notification_log;
