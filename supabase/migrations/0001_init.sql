-- FleetTrack lead-generation foundation schema
-- Run with: supabase db push  (or paste into the Supabase SQL editor)

-- ---------- Enums ----------
create type public.user_role as enum ('admin', 'sales');
create type public.lead_status as enum ('new', 'called', 'demo', 'quoted', 'installed', 'lost');
create type public.service_state as enum ('Telangana', 'Tamil Nadu', 'Andhra Pradesh');
create type public.vehicle_type as enum ('car', 'two-wheeler', 'truck', 'bus', 'tempo-traveller', 'other');
create type public.product_interest as enum ('gps-tracker', 'fuel-sensor', 'both');

-- ---------- Tables ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  role public.user_role not null default 'sales',
  created_at timestamptz not null default now()
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  city text not null,
  state public.service_state not null,
  vehicle_type public.vehicle_type not null,
  vehicle_count integer not null check (vehicle_count > 0),
  product_interest public.product_interest not null,
  status public.lead_status not null default 'new',
  assigned_to uuid references public.profiles (id) on delete set null,
  source text not null default 'website',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.lead_notes (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  body text not null,
  created_at timestamptz not null default now()
);

create table public.lead_followups (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id) on delete cascade,
  assignee_id uuid references public.profiles (id) on delete set null,
  scheduled_at timestamptz not null,
  note text,
  done boolean not null default false,
  created_at timestamptz not null default now()
);

create index idx_leads_status on public.leads (status);
create index idx_leads_created_at on public.leads (created_at desc);
create index idx_lead_notes_lead on public.lead_notes (lead_id);
create index idx_lead_followups_lead on public.lead_followups (lead_id);

-- Keep updated_at fresh on leads
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger leads_set_updated_at
  before update on public.leads
  for each row execute function public.set_updated_at();

-- ---------- Helper functions (used by RLS policies) ----------
-- True when the caller is an authenticated staff member (admin or sales).
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'sales')
  );
$$;

-- True when the caller is an admin.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- Auto-create a profile row when a new auth user signs up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, role)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.email), 'sales');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Row Level Security ----------
alter table public.profiles enable row level security;
alter table public.leads enable row level security;
alter table public.lead_notes enable row level security;
alter table public.lead_followups enable row level security;

-- profiles: users can read their own row; staff can read all; only admins manage roles.
create policy "profiles_select_own_or_staff" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_staff());

create policy "profiles_admin_all" on public.profiles
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- leads: staff (admin + sales) can read. Admins can do everything.
-- TODO(assigned leads): to restrict sales users to their own leads, change the
-- sales policy below to also require `assigned_to = auth.uid()`.
create policy "leads_staff_select" on public.leads
  for select to authenticated
  using (public.is_staff());

create policy "leads_admin_insert" on public.leads
  for insert to authenticated
  with check (public.is_admin());

create policy "leads_admin_update" on public.leads
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "leads_admin_delete" on public.leads
  for delete to authenticated
  using (public.is_admin());

-- There is intentionally NO insert/update policy for the anon role:
-- the public form writes through POST /api/leads using the service role,
-- which bypasses RLS. Anon users get no direct table access.

-- lead_notes: staff can read/create; admins can update/delete.
create policy "lead_notes_staff_select" on public.lead_notes
  for select to authenticated
  using (public.is_staff());

create policy "lead_notes_staff_insert" on public.lead_notes
  for insert to authenticated
  with check (public.is_staff() and author_id = auth.uid());

create policy "lead_notes_admin_update" on public.lead_notes
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "lead_notes_admin_delete" on public.lead_notes
  for delete to authenticated
  using (public.is_admin());

-- lead_followups: staff can read/create/update; admins can delete.
create policy "lead_followups_staff_select" on public.lead_followups
  for select to authenticated
  using (public.is_staff());

create policy "lead_followups_staff_insert" on public.lead_followups
  for insert to authenticated
  with check (public.is_staff());

create policy "lead_followups_staff_update" on public.lead_followups
  for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

create policy "lead_followups_admin_delete" on public.lead_followups
  for delete to authenticated
  using (public.is_admin());

-- ---------- Realtime ----------
alter publication supabase_realtime add table public.leads;
alter publication supabase_realtime add table public.lead_notes;
alter publication supabase_realtime add table public.lead_followups;
