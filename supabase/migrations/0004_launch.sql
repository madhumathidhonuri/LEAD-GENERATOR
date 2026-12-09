-- Phase 4: consent, ad click-IDs, durable notification queue, audit log, stale-lead alerts

-- ---------- Consent ----------
alter table public.leads
  add column if not exists consent_given_at timestamptz,
  add column if not exists consent_version text,
  add column if not exists gclid text,
  add column if not exists fbclid text,
  add column if not exists new_alerted_at timestamptz;

-- ---------- Durable notification queue ----------
create table if not exists public.notification_queue (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references public.leads (id) on delete cascade,
  channel text not null,               -- whatsapp | sms | email
  provider text not null,
  recipient text not null,
  payload jsonb not null,              -- {to, body, subject?}
  status text not null default 'pending', -- pending | sent | failed
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists idx_notification_queue_due
  on public.notification_queue (status, next_attempt_at)
  where status = 'pending';
alter table public.notification_queue enable row level security;
-- No policies: service role only.

-- Keep notification_log for the audit trail of final outcomes.
-- (Queue rows that exhaust attempts also write a 'failed' log row.)

-- ---------- Audit log (admin actions) ----------
create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,                -- e.g. 'lead.delete'
  entity text not null,
  entity_id text,
  metadata jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_audit_log_entity on public.audit_log (entity, entity_id);
alter table public.audit_log enable row level security;

create policy "audit_log_admin_select" on public.audit_log
  for select to authenticated
  using (public.is_admin());

create policy "audit_log_staff_insert" on public.audit_log
  for insert to authenticated
  with check (public.is_staff() and actor_id = auth.uid());
