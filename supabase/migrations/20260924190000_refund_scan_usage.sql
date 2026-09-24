-- increment_scan_usage charges a scan the moment a photo is identified
-- (that's when the OpenAI cost is actually incurred), independent of
-- whether the spotter goes on to save the card. That's the right place to
-- gate real cost, but it meant retaking the photo or backing out of the
-- confirm screen after a successful identify still permanently used up a
-- scan for nothing kept. Gives the client a way to hand that scan back
-- when nothing was saved, without touching the cost gate itself.
create or replace function public.refund_scan_usage()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  _user_id uuid := auth.uid();
begin
  if _user_id is null then
    raise exception 'refund_scan_usage requires an authenticated caller';
  end if;

  update public.scan_usage
  set count = greatest(count - 1, 0), updated_at = now()
  where user_id = _user_id;
end;
$$;

grant execute on function public.refund_scan_usage() to authenticated;
