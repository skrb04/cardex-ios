-- Friend requests never actually created a notification row -- alerts.tsx
-- has had icon/chip entries for "friend_request"/"friend_accepted" with
-- nothing ever producing them, so there was nothing to tap in the first
-- place. Adds the missing public.push_notification(...) calls (the same
-- helper notify_friends_of_new_catch/record_cotd_winner already use), with
-- a link straight to the Friend requests section so tapping either the
-- in-app alert or the push notification lands you where you can actually
-- accept or decline.
CREATE OR REPLACE FUNCTION public.add_friend_by_code(_code text)
 RETURNS TABLE(outcome text, friend_name text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  me UUID := auth.uid();
  target public.profiles;
  existing public.friends;
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;

  SELECT * INTO target FROM public.profiles
  WHERE upper(friend_code) = upper(btrim(_code));

  IF target.id IS NULL THEN
    RAISE EXCEPTION 'No spotter found with that friend code';
  END IF;

  IF target.id = me THEN
    RAISE EXCEPTION 'That is your own friend code';
  END IF;

  SELECT * INTO existing FROM public.friends
  WHERE (requester_id = me AND addressee_id = target.id)
     OR (requester_id = target.id AND addressee_id = me);

  IF existing.id IS NOT NULL THEN
    IF existing.status = 'accepted' THEN
      RETURN QUERY SELECT 'already_friends'::TEXT, target.display_name;
    ELSIF existing.addressee_id = me THEN
      UPDATE public.friends SET status = 'accepted' WHERE id = existing.id;
      PERFORM public.push_notification(
        target.id,
        'friend_accepted',
        public.display_name_of(me) || ' accepted your friend request',
        'You''re now friends — their catches show up in your feed.',
        '/settings'
      );
      RETURN QUERY SELECT 'accepted'::TEXT, target.display_name;
    ELSE
      RETURN QUERY SELECT 'already_pending'::TEXT, target.display_name;
    END IF;
    RETURN;
  END IF;

  INSERT INTO public.friends (requester_id, addressee_id) VALUES (me, target.id);
  PERFORM public.push_notification(
    target.id,
    'friend_request',
    public.display_name_of(me) || ' sent you a friend request',
    'Accept or decline it in Settings.',
    '/settings?section=requests'
  );
  RETURN QUERY SELECT 'requested'::TEXT, target.display_name;
END;
$function$;

CREATE OR REPLACE FUNCTION public.respond_to_friend_request(_friend_id uuid, _accept boolean)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  me UUID := auth.uid();
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;

  IF _accept THEN
    UPDATE public.friends SET status = 'accepted'
    WHERE addressee_id = me AND requester_id = _friend_id AND status = 'pending';
    PERFORM public.push_notification(
      _friend_id,
      'friend_accepted',
      public.display_name_of(me) || ' accepted your friend request',
      'You''re now friends — their catches show up in your feed.',
      '/settings'
    );
    RETURN 'accepted';
  END IF;

  DELETE FROM public.friends
  WHERE (addressee_id = me AND requester_id = _friend_id)
     OR (requester_id = me AND addressee_id = _friend_id);
  RETURN 'removed';
END;
$function$;
