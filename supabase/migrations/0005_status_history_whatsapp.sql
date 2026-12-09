-- Phase 4 follow-up: status history, WhatsApp inbound window, provider message IDs

-- ---------- Lead status history (written by trigger) ----------
create table if not exists public.lead_status_history (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id) on delete cascade,
  from_status public.lead_status,
  to_status public.lead_status not null,
  changed_by uuid references public.profiles (id) on delete set null,
  changed_at timestamptz not null default now()
);
create index if not exists idx_lead_status_history_lead
  on public.lead_status_history (lead_id, changed_at);
alter table public.lead_status_history enable row level security;

-- Same visibility as the parent lead.
create policy "status_history_select_scoped" on public.lead_status_history
  for select to authenticated
  using (
    exists (
      select 1 from public.leads l
      where l.id = lead_status_history.lead_id
        and (public.is_admin() or l.assigned_to = auth.uid())
    )
  );

create or replace function public.log_lead_status_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.lead_status_history (lead_id, from_status, to_status)
    values (new.id, null, new.status);
    return new;
  end if;
  if new.status is distinct from old.status then
    insert into public.lead_status_history (lead_id, from_status, to_status, changed_by)
    values (new.id, old.status, new.status, auth.uid());
  end if;
  return new;
end;
$$;

drop trigger if exists leads_status_history on public.leads;
create trigger leads_status_history
  after insert or update of status on public.leads
  for each row execute function public.log_lead_status_change();

-- ---------- Provider message IDs (WhatsApp delivery receipts) ----------
alter table public.notification_queue
  add column if not exists provider_message_id text;
alter table public.notification_log
  add column if not exists provider_message_id text;
create index if not exists idx_notification_log_wamid
  on public.notification_log (provider_message_id)
  where provider_message_id is not null;

-- ---------- Inbound WhatsApp messages (24-hour customer-service window) ----------
create table if not exists public.whatsapp_inbound (
  id uuid primary key default gen_random_uuid(),
  wa_message_id text unique,          -- Meta message id (dedupe webhook retries)
  from_phone text not null,           -- digits only, international format
  to_phone text,                      -- our business number
  body text,
  received_at timestamptz not null default now()
);
create index if not exists idx_whatsapp_inbound_phone
  on public.whatsapp_inbound (from_phone, received_at desc);
alter table public.whatsapp_inbound enable row level security;
-- No policies: service role only (written by the webhook route).
