-- Phase 2: attribution fields, calculator payload, serverless rate limiting

alter table public.leads
  add column if not exists utm_source text,
  add column if not exists utm_medium text,
  add column if not exists utm_campaign text,
  add column if not exists utm_term text,
  add column if not exists utm_content text,
  add column if not exists landing_page text,
  add column if not exists calculator_inputs jsonb;

create index if not exists idx_leads_source on public.leads (source);

-- Fixed-window rate-limit counters, accessed only via the service role.
create table if not exists public.rate_limits (
  key text primary key,
  count integer not null default 0,
  reset_at timestamptz not null
);

alter table public.rate_limits enable row level security;
-- No policies: anon/authenticated get nothing; service_role bypasses RLS.

-- Atomic check-and-increment. Returns whether the request is allowed and
-- how many seconds until the window resets.
create or replace function public.rate_limit_hit(
  p_key text,
  p_window_seconds integer,
  p_max integer
)
returns table (allowed boolean, retry_after integer)
language plpgsql security definer set search_path = public as $$
declare
  v_now timestamptz := now();
  v_row public.rate_limits%rowtype;
begin
  insert into public.rate_limits (key, count, reset_at)
  values (p_key, 1, v_now + make_interval(secs => p_window_seconds))
  on conflict (key) do nothing;

  select * into v_row from public.rate_limits where key = p_key for update;

  if v_row.reset_at <= v_now then
    update public.rate_limits
      set count = 1, reset_at = v_now + make_interval(secs => p_window_seconds)
      where key = p_key;
    return query select true, 0;
    return;
  end if;

  if v_row.count >= p_max then
    return query select false, ceil(extract(epoch from (v_row.reset_at - v_now)))::integer;
    return;
  end if;

  update public.rate_limits set count = count + 1 where key = p_key;
  return query select true, 0;
end;
$$;

-- Only the service role (server-side) may call this.
revoke all on function public.rate_limit_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, integer, integer) to service_role;
