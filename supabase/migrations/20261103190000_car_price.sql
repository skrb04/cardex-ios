-- Lets a card show the car's approximate price (new MSRP for current models,
-- typical market value for older/rare ones) alongside hp, 0-60 and top speed.
-- Nullable everywhere: most cars already in the AutoDex library predate this
-- column and simply have no price until a scan or a manual update fills one
-- in -- a saved card without a price just omits that line rather than
-- showing a wrong or made-up number.
--
-- previous_price_usd captures whatever price_usd held right before its most
-- recent change, so the UI can show a trend arrow (this catch's AI estimate
-- came back higher/lower than last time, or an AutoDex price was manually
-- revised) instead of just a static number. The trigger below is the single
-- place that maintains it, so it stays correct however price_usd gets
-- updated -- a rescan through the app, or a manual SQL edit to the AutoDex.
alter table public.cars
  add column if not exists price_usd numeric,
  add column if not exists previous_price_usd numeric;

alter table public.spots
  add column if not exists price_usd numeric,
  add column if not exists previous_price_usd numeric;

create or replace function public.track_price_change()
returns trigger
language plpgsql
as $$
begin
  -- Only shift history when price_usd actually changed and there was a real
  -- prior value -- the first time a row ever gets a price, there's nothing
  -- to compare it against yet, so no trend should show.
  if new.price_usd is distinct from old.price_usd and old.price_usd is not null then
    new.previous_price_usd := old.price_usd;
  end if;
  return new;
end;
$$;

drop trigger if exists cars_track_price_change on public.cars;
create trigger cars_track_price_change
  before update on public.cars
  for each row execute function public.track_price_change();

drop trigger if exists spots_track_price_change on public.spots;
create trigger spots_track_price_change
  before update on public.spots
  for each row execute function public.track_price_change();
