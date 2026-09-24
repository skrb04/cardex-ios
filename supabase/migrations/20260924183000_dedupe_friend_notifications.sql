-- notify_friend_change_trg (AFTER INSERT OR UPDATE on friends) already sent a
-- notification for every friend-request insert and every acceptance -- it was
-- the one actually producing them, not the push_notification(...) calls added
-- in 20260924170953_friend_request_notifications.sql. Those ran alongside this
-- trigger, doubling every friend-request/accepted notification (duplicate rows
-- in Alerts, one of them this trigger's old "Open your profile to accept or
-- decline." linking to '/profile', which has no accept/decline UI at all).
--
-- Removes the duplicate calls from add_friend_by_code/respond_to_friend_request
-- and fixes this trigger's own wording/link, so there's exactly one
-- notification per event, pointing at the Friend requests section that can
-- actually act on it. Covers add_friend_by_id too, since it shares this same
-- trigger and never had its own push_notification call.
CREATE OR REPLACE FUNCTION public.notify_friend_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.status = 'pending' THEN
    PERFORM public.push_notification(
      NEW.addressee_id, 'friend_request',
      public.display_name_of(NEW.requester_id) || ' sent you a friend request',
      'Accept or decline it in Settings.', '/settings?section=requests');
  ELSIF TG_OP = 'UPDATE' AND NEW.status = 'accepted' AND COALESCE(OLD.status,'') <> 'accepted' THEN
    PERFORM public.push_notification(
      NEW.requester_id, 'friend_accepted',
      public.display_name_of(NEW.addressee_id) || ' accepted your friend request',
      'Their catches now show up on your home board.', '/feed');
    PERFORM public.push_notification(
      NEW.addressee_id, 'friend_accepted',
      'You and ' || public.display_name_of(NEW.requester_id) || ' are now friends',
      'Their catches now show up on your home board.', '/feed');
  END IF;
  RETURN NEW;
END;
$function$;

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
      RETURN QUERY SELECT 'accepted'::TEXT, target.display_name;
    ELSE
      RETURN QUERY SELECT 'already_pending'::TEXT, target.display_name;
    END IF;
    RETURN;
  END IF;

  INSERT INTO public.friends (requester_id, addressee_id) VALUES (me, target.id);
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
    RETURN 'accepted';
  END IF;

  DELETE FROM public.friends
  WHERE (addressee_id = me AND requester_id = _friend_id)
     OR (requester_id = me AND addressee_id = _friend_id);
  RETURN 'removed';
END;
$function$;
