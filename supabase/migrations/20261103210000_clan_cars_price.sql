-- Carries price_usd/previous_price_usd through clan_cars() so the clan
-- leaderboard can rank by garage value like the rest of the app now does,
-- instead of the old rarity->points table. Postgres refuses to CREATE OR
-- REPLACE a function whose output columns changed at all (SQLSTATE 42P13,
-- "cannot change return type of existing function"), even just appending
-- new ones at the end -- it has to be dropped and recreated instead.
DROP FUNCTION IF EXISTS public.clan_cars();

CREATE FUNCTION public.clan_cars()
 RETURNS TABLE(id uuid, user_id uuid, owner_name text, clan_id uuid, clan_name text, car_slug text, make text, model text, year text, color text, mods text, rarity text, hp integer, zero_to_sixty numeric, top_speed integer, engine text, drivetrain text, last_spotted_at timestamp with time zone, photo_path text, photo_count bigint, cotd_comment text, cotd_song jsonb, price_usd numeric, previous_price_usd numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  me uuid := auth.uid();
  my_clan uuid;
BEGIN
  IF me IS NULL THEN
    RETURN;
  END IF;

  SELECT cm.clan_id INTO my_clan FROM public.clan_members cm WHERE cm.user_id = me;
  IF my_clan IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    s.id,
    s.user_id,
    COALESCE(NULLIF(btrim(p.display_name), ''), 'Spotter') AS owner_name,
    my_clan AS clan_id,
    c.name AS clan_name,
    s.car_slug,
    s.make,
    s.model,
    s.year,
    s.color,
    s.mods,
    s.rarity,
    s.hp,
    s.zero_to_sixty,
    s.top_speed,
    s.engine,
    s.drivetrain,
    s.last_spotted_at,
    COALESCE(
      (SELECT sp.photo_path FROM public.spot_photos sp WHERE sp.spot_id = s.id ORDER BY sp.created_at ASC LIMIT 1),
      s.photo_path
    ) AS photo_path,
    (SELECT count(*) FROM public.spot_photos sp WHERE sp.spot_id = s.id) AS photo_count,
    s.cotd_comment,
    s.cotd_song,
    s.price_usd,
    s.previous_price_usd
  FROM public.clan_members cm
  JOIN public.spots s ON s.user_id = cm.user_id
  JOIN public.clans c ON c.id = cm.clan_id
  LEFT JOIN public.profiles p ON p.id = s.user_id
  WHERE cm.clan_id = my_clan
  ORDER BY s.last_spotted_at DESC;
END;
$function$;

grant execute on function public.clan_cars() to authenticated;
