-- Two new notification triggers, replacing the clan chat idea with something
-- that works with how "friends" actually works here (each spotter's own
-- private circle, not a shared room):
--
-- 1. A friend catches a brand new car -> everyone who's friends with them
--    gets a notification pointing straight at the new card.
-- 2. Someone's Car of the Day pick gets knocked off the top spot by a better
--    catch -> the dethroned spotter gets told, pointing at the home feed so
--    they can see who beat them.

-- ---------------------------------------------------------------------------
-- 1. New catch -> notify friends
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_friends_of_new_catch()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  catcher_name text;
  article text;
  friend_row record;
BEGIN
  catcher_name := public.display_name_of(NEW.user_id);
  article := CASE
    WHEN left(lower(coalesce(NEW.rarity, '')), 1) IN ('a','e','i','o','u') THEN 'an'
    ELSE 'a'
  END;

  FOR friend_row IN
    SELECT CASE WHEN f.requester_id = NEW.user_id THEN f.addressee_id ELSE f.requester_id END AS friend_id
    FROM public.friends f
    WHERE f.status = 'accepted' AND NEW.user_id IN (f.requester_id, f.addressee_id)
  LOOP
    PERFORM public.push_notification(
      friend_row.friend_id,
      'friend_catch',
      catcher_name || ' just captured ' || article || ' ' || coalesce(NEW.rarity, 'new') || ' car!',
      'Tap to see the full card.',
      '/spot/' || NEW.id
    );
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notify_friends_of_new_catch_trg ON public.spots;
CREATE TRIGGER notify_friends_of_new_catch_trg
AFTER INSERT ON public.spots
FOR EACH ROW EXECUTE FUNCTION public.notify_friends_of_new_catch();

-- ---------------------------------------------------------------------------
-- 2. Dethroned Car of the Day -> notify the previous leader, exactly once
-- ---------------------------------------------------------------------------

-- Marks a (day, dethroned spot) transition as already notified. Every friend
-- in a shared circle keeps their own private cotd_winners history (see
-- chooseDailyWinner()'s comment in feed.functions.ts for why), so more than
-- one of their clients can independently notice the same leader change on
-- the same day and try to record it. This table's primary key is what makes
-- the notification fire exactly once per real transition no matter how many
-- clients race to record it.
CREATE TABLE IF NOT EXISTS public.cotd_crown_notices (
  day date NOT NULL,
  dethroned_spot_id uuid NOT NULL,
  new_spot_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (day, dethroned_spot_id)
);
REVOKE ALL ON public.cotd_crown_notices FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.cotd_crown_notices TO service_role;

CREATE OR REPLACE FUNCTION public.record_cotd_winner(_scope text, _scope_key uuid, _car_key text, _spot_id uuid, _day date)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me uuid := auth.uid();
  prev_spot_id uuid;
  prev_owner uuid;
  new_owner uuid;
BEGIN
  IF me IS NULL THEN RETURN 'unauthorized'; END IF;
  IF _scope NOT IN ('friends','clan') THEN RETURN 'invalid_scope'; END IF;
  IF _scope = 'friends' AND _scope_key <> me THEN RETURN 'forbidden'; END IF;
  IF _scope = 'clan' AND _scope_key IS DISTINCT FROM public.clan_of(me) THEN RETURN 'forbidden'; END IF;
  IF _car_key IS NULL OR btrim(_car_key) = '' THEN RETURN 'invalid_car'; END IF;
  IF _day IS NULL OR _day > current_date + 1 THEN RETURN 'invalid_day'; END IF;

  SELECT cw.spot_id INTO prev_spot_id
  FROM public.cotd_winners cw
  WHERE cw.scope = _scope AND cw.scope_key = _scope_key AND cw.day = _day;

  INSERT INTO public.cotd_winners (scope, scope_key, day, car_key, spot_id)
  VALUES (_scope, _scope_key, _day, btrim(_car_key), _spot_id)
  ON CONFLICT (scope, scope_key, day)
  DO UPDATE SET car_key = EXCLUDED.car_key, spot_id = EXCLUDED.spot_id;

  IF _scope = 'friends' AND prev_spot_id IS NOT NULL AND _spot_id IS NOT NULL AND prev_spot_id <> _spot_id THEN
    SELECT s.user_id INTO prev_owner FROM public.spots s WHERE s.id = prev_spot_id;
    SELECT s.user_id INTO new_owner FROM public.spots s WHERE s.id = _spot_id;
    IF prev_owner IS NOT NULL AND new_owner IS NOT NULL AND prev_owner <> new_owner THEN
      INSERT INTO public.cotd_crown_notices (day, dethroned_spot_id, new_spot_id)
      VALUES (_day, prev_spot_id, _spot_id)
      ON CONFLICT (day, dethroned_spot_id) DO NOTHING;
      IF FOUND THEN
        PERFORM public.push_notification(
          prev_owner,
          'crown_taken',
          public.display_name_of(new_owner) || ' just took the crown!',
          'Your Car of the Day pick got dethroned — check out who''s on top now.',
          '/feed'
        );
      END IF;
    END IF;
  END IF;

  RETURN 'ok';
END;
$$;

REVOKE ALL ON FUNCTION public.record_cotd_winner(text, uuid, text, uuid, date) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_cotd_winner(text, uuid, text, uuid, date) TO authenticated, service_role;
