-- Per-user monthly cap on AI car-identify scans, so the OpenAI bill can't be
-- run up by a runaway client or a malicious user hammering the endpoint.
--
-- There's no subscription tier system wired up yet (Superwall/IAP is still
-- pending the paid Apple Developer account), so every user shares one
-- interim limit for now, sized to the planned Pro-tier allowance (50/mo) so
-- it protects against abuse without restricting real usage before paid
-- tiers exist. Once tiers ship, `increment_scan_usage`'s `_limit` argument
-- should be looked up per-user instead of hardcoded at the call site.
create table public.scan_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  period text not null,
  count integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, period)
);

alter table public.scan_usage enable row level security;

create policy "users can view their own scan usage"
  on public.scan_usage for select
  using (auth.uid() = user_id);

-- Atomically increments the caller's count for the current month and
-- reports whether they were still under `_limit` *before* this call. The
-- conditional UPDATE (count < _limit) makes this race-safe under
-- concurrent requests — two simultaneous calls can't both slip through
-- past the cap.
create or replace function public.increment_scan_usage(_limit integer)
returns table (allowed boolean, used integer, remaining integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  _user_id uuid := auth.uid();
  _period text := to_char(now(), 'YYYY-MM');
  _new_count integer;
begin
  if _user_id is null then
    raise exception 'increment_scan_usage requires an authenticated caller';
  end if;

  insert into public.scan_usage (user_id, period, count)
  values (_user_id, _period, 0)
  on conflict (user_id, period) do nothing;

  update public.scan_usage
  set count = count + 1, updated_at = now()
  where user_id = _user_id and period = _period and count < _limit
  returning count into _new_count;

  if _new_count is null then
    select s.count into _new_count from public.scan_usage s
      where s.user_id = _user_id and s.period = _period;
    return query select false, _new_count, greatest(_limit - _new_count, 0);
  else
    return query select true, _new_count, greatest(_limit - _new_count, 0);
  end if;
end;
$$;

grant execute on function public.increment_scan_usage(integer) to authenticated;
