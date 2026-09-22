-- Adds a "trophies" count to spotter_profile(): how many distinct days this
-- spotter's own car has won the friends-scope Car of the Day, counted from
-- cotd_winners regardless of which friend's client recorded the win (each
-- friend keeps their own private pick history — see chooseDailyWinner()'s
-- comment in feed.functions.ts — so this counts by day, not by row, to avoid
-- double-counting the same win recorded by more than one friend).
CREATE OR REPLACE FUNCTION public.spotter_profile(_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _viewer uuid := auth.uid();
  _profile public.profiles;
  _clan_name text;
  _clan_crest_key text;
  _points int := 0;
  _cars_caught int := 0;
  _trophies int := 0;
  _best record;
BEGIN
  IF _viewer IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT * INTO _profile FROM public.profiles WHERE id = _user_id;
  IF _profile.id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT c.name, c.crest_key INTO _clan_name, _clan_crest_key
  FROM public.clan_members m
  JOIN public.clans c ON c.id = m.clan_id
  WHERE m.user_id = _user_id
  LIMIT 1;

  SELECT COALESCE(SUM(
    CASE lower(COALESCE(s.rarity, 'common'))
      WHEN 'legendary' THEN 250
      WHEN 'exotic' THEN 120
      WHEN 'rare' THEN 60
      WHEN 'uncommon' THEN 25
      ELSE 10
    END
  ), 0)::int,
  COUNT(*)::int
  INTO _points, _cars_caught
  FROM public.spots s
  WHERE s.user_id = _user_id;

  SELECT count(DISTINCT w.day)::int INTO _trophies
  FROM public.cotd_winners w
  JOIN public.spots s ON s.id = w.spot_id
  WHERE w.scope = 'friends' AND s.user_id = _user_id;

  SELECT s.id AS spot_id, s.make, s.model, s.year, s.rarity, s.hp, s.zero_to_sixty, s.top_speed,
         COALESCE(
           (SELECT sp.photo_path FROM public.spot_photos sp WHERE sp.spot_id = s.id ORDER BY sp.created_at ASC LIMIT 1),
           s.photo_path
         ) AS photo_path
  INTO _best
  FROM public.spots s
  WHERE s.user_id = _user_id
  ORDER BY CASE lower(COALESCE(s.rarity, 'common'))
             WHEN 'legendary' THEN 5
             WHEN 'exotic' THEN 4
             WHEN 'rare' THEN 3
             WHEN 'uncommon' THEN 2
             ELSE 1
           END DESC,
           CASE WHEN s.zero_to_sixty IS NULL OR s.zero_to_sixty <= 0 THEN 1 ELSE 0 END ASC,
           s.zero_to_sixty ASC,
           COALESCE(s.hp, 0) DESC,
           s.id ASC
  LIMIT 1;

  RETURN jsonb_build_object(
    'id', _profile.id,
    'displayName', COALESCE(NULLIF(btrim(_profile.display_name), ''), 'Spotter'),
    'friendCode', _profile.friend_code,
    'points', _points,
    'carsCaught', _cars_caught,
    'trophies', _trophies,
    'clanName', _clan_name,
    'clanCrestKey', _clan_crest_key,
    'bestCar', CASE WHEN _best IS NULL THEN NULL ELSE jsonb_build_object(
      'spotId', _best.spot_id,
      'make', _best.make,
      'model', _best.model,
      'year', _best.year,
      'rarity', COALESCE(_best.rarity, 'Common'),
      'hp', _best.hp,
      'zeroToSixty', _best.zero_to_sixty,
      'topSpeed', _best.top_speed,
      'photoPath', _best.photo_path
    ) END
  );
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.spotter_profile(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.spotter_profile(uuid) TO authenticated;
