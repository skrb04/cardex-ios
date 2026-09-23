-- Switches scan_usage from calendar-month buckets to a per-user rolling
-- cycle anchored to cycle_start, so the reset date lines up with a paid
-- member's actual billing anniversary (e.g. bought Sep 18 -> resets Oct 18,
-- same day Apple renews and charges them) instead of the 1st of the month.
-- Free users are anchored to whenever they first scan.
--
-- Safe to drop and recreate: this table only has pre-launch test rows.
drop function if exists public.increment_scan_usage(integer);
drop table if exists public.scan_usage;

create table public.scan_usage (
  user_id uuid primary key references auth.users (id) on delete cascade,
  cycle_start date not null default current_date,
  count integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.scan_usage enable row level security;

create policy "users can view their own scan usage"
  on public.scan_usage for select
  using (auth.uid() = user_id);

-- Atomically rolls the caller's cycle forward (past any boundaries missed
-- while the app was unused) then increments and checks the count for the
-- current cycle. FOR UPDATE holds the row lock for the whole call, so
-- concurrent requests from the same user serialize safely.
create or replace function public.increment_scan_usage(_limit integer)
returns table (allowed boolean, used integer, remaining integer, resets_at date)
language plpgsql
security definer
set search_path = public
as $$
declare
  _user_id uuid := auth.uid();
  _cycle_start date;
  _new_count integer;
begin
  if _user_id is null then
    raise exception 'increment_scan_usage requires an authenticated caller';
  end if;

  insert into public.scan_usage (user_id, cycle_start, count)
  values (_user_id, current_date, 0)
  on conflict (user_id) do nothing;

  select s.cycle_start into _cycle_start
    from public.scan_usage s
    where s.user_id = _user_id
    for update;

  while _cycle_start + interval '1 month' <= now() loop
    _cycle_start := _cycle_start + interval '1 month';
  end loop;

  update public.scan_usage
  set cycle_start = _cycle_start, count = 0
  where user_id = _user_id and cycle_start <> _cycle_start;

  update public.scan_usage
  set count = count + 1, updated_at = now()
  where user_id = _user_id and count < _limit
  returning count into _new_count;

  if _new_count is null then
    select s.count into _new_count from public.scan_usage s where s.user_id = _user_id;
    return query select false, _new_count, greatest(_limit - _new_count, 0), (_cycle_start + interval '1 month')::date;
  else
    return query select true, _new_count, greatest(_limit - _new_count, 0), (_cycle_start + interval '1 month')::date;
  end if;
end;
$$;

grant execute on function public.increment_scan_usage(integer) to authenticated;
