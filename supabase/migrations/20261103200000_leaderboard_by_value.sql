-- Switches the profile/leaderboard score from a fixed rarity->points table to
-- the sum of each caught car's current price_usd -- a spotter's score is now
-- literally "what my garage is worth today," which rises and falls as prices
-- change instead of only ever going up. Cars with no price yet (an old catch
-- that hasn't been rescanned since this feature shipped, or a model the
-- AutoDex hasn't priced) count as $0 until a real figure is known, same as
-- the old function counted an unrecognised rarity as "Common."
CREATE OR REPLACE FUNCTION public.spotter_profile(_user_id uuid, _today date DEFAULT CURRENT_DATE)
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
  _total_value numeric := 0;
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

  SELECT COALESCE(SUM(COALESCE(s.price_usd, 0)), 0),
  COUNT(*)::int
  INTO _total_value, _cars_caught
  FROM public.spots s
  WHERE s.user_id = _user_id;

  SELECT count(DISTINCT w.day)::int INTO _trophies
  FROM public.cotd_winners w
  JOIN public.spots s ON s.id = w.spot_id
  WHERE w.scope = 'friends' AND s.user_id = _user_id AND w.day < _today;

  -- "Best car" is still ranked by rarity tier first (a $0-priced Legendary
  -- you haven't rescanned yet is still the showpiece of the garage), falling
  -- back to price only to break a tie within the same tier.
  SELECT s.id AS spot_id, s.make, s.model, s.year, s.rarity, s.hp, s.zero_to_sixty, s.top_speed,
         s.price_usd, s.previous_price_usd,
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
           COALESCE(s.price_usd, 0) DESC,
           CASE WHEN s.zero_to_sixty IS NULL OR s.zero_to_sixty <= 0 THEN 1 ELSE 0 END ASC,
           s.zero_to_sixty ASC,
           COALESCE(s.hp, 0) DESC,
           s.id ASC
  LIMIT 1;

  RETURN jsonb_build_object(
    'id', _profile.id,
    'displayName', COALESCE(NULLIF(btrim(_profile.display_name), ''), 'Spotter'),
    'friendCode', _profile.friend_code,
    'totalValue', _total_value,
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
      'price', _best.price_usd,
      'previousPrice', _best.previous_price_usd,
      'photoPath', _best.photo_path
    ) END
  );
END;
$function$;
