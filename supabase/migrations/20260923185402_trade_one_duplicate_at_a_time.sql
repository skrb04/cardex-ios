-- Trading a card that has more than one catch on it (times_spotted > 1)
-- used to hand over the WHOLE stack — a 4x Mazda CX-5 traded away left the
-- sender with zero. Now it peels off exactly one: the sender keeps the
-- rest at times_spotted - 1, and the receiver gets +1 on their own matching
-- card if they already have one, or a fresh new card (times_spotted = 1)
-- if they don't. A card with only one catch on it (times_spotted = 1)
-- still transfers whole, same as before — there's nothing to split.
CREATE OR REPLACE FUNCTION public.respond_to_trade_offer(_offer_id uuid, _accept boolean)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  me uuid := auth.uid();
  offer public.trade_offers;
  item record;
  xfer record;
  existing_id uuid;
  offered_ids uuid[] := '{}';
  requested_ids uuid[] := '{}';
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;

  SELECT * INTO offer FROM public.trade_offers WHERE id = _offer_id FOR UPDATE;
  IF offer.id IS NULL THEN
    RAISE EXCEPTION 'That trade offer no longer exists';
  END IF;
  IF offer.to_user_id <> me THEN
    RAISE EXCEPTION 'Only the spotter who received this offer can answer it';
  END IF;
  IF offer.status <> 'pending' THEN
    RAISE EXCEPTION 'That trade offer has already been answered';
  END IF;

  IF NOT _accept THEN
    UPDATE public.trade_offers SET status = 'declined' WHERE id = offer.id;
    RETURN 'declined';
  END IF;

  -- Lock the involved cards first (no outer join, so row locking is allowed).
  PERFORM 1
  FROM public.spots s
  WHERE s.id IN (
    SELECT i.spot_id FROM public.trade_offer_items i WHERE i.offer_id = offer.id
  )
  ORDER BY s.id
  FOR UPDATE;

  FOR item IN
    SELECT i.spot_id, i.side, s.user_id, s.car_slug
    FROM public.trade_offer_items i
    LEFT JOIN public.spots s ON s.id = i.spot_id
    WHERE i.offer_id = offer.id
    ORDER BY i.side, i.created_at
  LOOP
    IF item.user_id IS NULL THEN
      UPDATE public.trade_offers SET status = 'cancelled' WHERE id = offer.id;
      RAISE EXCEPTION 'One of those cards is no longer in a garage';
    END IF;
    IF item.side = 'offered' THEN
      IF item.user_id <> offer.from_user_id THEN
        UPDATE public.trade_offers SET status = 'cancelled' WHERE id = offer.id;
        RAISE EXCEPTION 'One of those cards has already changed hands';
      END IF;
      offered_ids := offered_ids || item.spot_id;
    ELSE
      IF item.user_id <> offer.to_user_id THEN
        UPDATE public.trade_offers SET status = 'cancelled' WHERE id = offer.id;
        RAISE EXCEPTION 'One of those cards has already changed hands';
      END IF;
      requested_ids := requested_ids || item.spot_id;
    END IF;
  END LOOP;

  IF array_length(offered_ids, 1) IS NULL AND array_length(requested_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'That trade offer has no cards in it';
  END IF;

  -- A duplicate stack (times_spotted > 1) can always give up one copy, even
  -- if the other side already owns that same car — that just means it
  -- stacks onto their existing card below. Only a genuine single card
  -- (times_spotted <= 1) still can't move onto a card the other side
  -- already has, since there's no "rest" left behind to make that sane.
  IF EXISTS (
    SELECT 1
    FROM public.spots src
    JOIN public.spots dup ON dup.car_slug = src.car_slug AND dup.user_id = offer.to_user_id
    WHERE src.id = ANY(offered_ids) AND src.times_spotted <= 1 AND NOT (dup.id = ANY(requested_ids))
  ) OR EXISTS (
    SELECT 1
    FROM public.spots src
    JOIN public.spots dup ON dup.car_slug = src.car_slug AND dup.user_id = offer.from_user_id
    WHERE src.id = ANY(requested_ids) AND src.times_spotted <= 1 AND NOT (dup.id = ANY(offered_ids))
  ) THEN
    RAISE EXCEPTION 'One of you already has that exact card';
  END IF;

  -- Cards the sender is giving away, moving to the receiver.
  FOR xfer IN SELECT id, times_spotted, car_slug FROM public.spots WHERE id = ANY(offered_ids) LOOP
    IF xfer.times_spotted > 1 THEN
      UPDATE public.spots SET times_spotted = times_spotted - 1 WHERE id = xfer.id;

      SELECT id INTO existing_id FROM public.spots
        WHERE user_id = offer.to_user_id AND car_slug = xfer.car_slug
        LIMIT 1;

      IF existing_id IS NOT NULL THEN
        UPDATE public.spots
        SET times_spotted = times_spotted + 1, last_spotted_at = now()
        WHERE id = existing_id;
      ELSE
        INSERT INTO public.spots (
          user_id, car_slug, make, model, year, color, mods, rarity,
          hp, zero_to_sixty, top_speed, engine, drivetrain, times_spotted, for_trade
        )
        SELECT offer.to_user_id, car_slug, make, model, year, color, mods, rarity,
               hp, zero_to_sixty, top_speed, engine, drivetrain, 1, false
        FROM public.spots WHERE id = xfer.id;
      END IF;
    ELSE
      UPDATE public.spots SET user_id = offer.to_user_id, for_trade = false WHERE id = xfer.id;
      UPDATE public.spot_photos SET user_id = offer.to_user_id WHERE spot_id = xfer.id;
    END IF;
  END LOOP;

  -- Cards the receiver is giving back, moving to the sender.
  FOR xfer IN SELECT id, times_spotted, car_slug FROM public.spots WHERE id = ANY(requested_ids) LOOP
    IF xfer.times_spotted > 1 THEN
      UPDATE public.spots SET times_spotted = times_spotted - 1 WHERE id = xfer.id;

      SELECT id INTO existing_id FROM public.spots
        WHERE user_id = offer.from_user_id AND car_slug = xfer.car_slug
        LIMIT 1;

      IF existing_id IS NOT NULL THEN
        UPDATE public.spots
        SET times_spotted = times_spotted + 1, last_spotted_at = now()
        WHERE id = existing_id;
      ELSE
        INSERT INTO public.spots (
          user_id, car_slug, make, model, year, color, mods, rarity,
          hp, zero_to_sixty, top_speed, engine, drivetrain, times_spotted, for_trade
        )
        SELECT offer.from_user_id, car_slug, make, model, year, color, mods, rarity,
               hp, zero_to_sixty, top_speed, engine, drivetrain, 1, false
        FROM public.spots WHERE id = xfer.id;
      END IF;
    ELSE
      UPDATE public.spots SET user_id = offer.from_user_id, for_trade = false WHERE id = xfer.id;
      UPDATE public.spot_photos SET user_id = offer.from_user_id WHERE spot_id = xfer.id;
    END IF;
  END LOOP;

  UPDATE public.trade_offers SET status = 'accepted' WHERE id = offer.id;

  UPDATE public.trade_offers o SET status = 'cancelled'
  WHERE o.status = 'pending'
    AND o.id <> offer.id
    AND EXISTS (
      SELECT 1 FROM public.trade_offer_items i
      WHERE i.offer_id = o.id
        AND (i.spot_id = ANY(offered_ids) OR i.spot_id = ANY(requested_ids))
    );

  RETURN 'accepted';
END;
$function$;
