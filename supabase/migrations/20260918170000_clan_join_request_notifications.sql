-- Clan join requests: notifications + visibility in the clan chat/timeline.
--
-- 1. get_clan_overview(): pending join requests are now returned to every
--    clan member (previously leader/coleader only), so the request can show
--    up in everyone's clan chat timeline. Accepting/declining stays
--    restricted to leader/coleader via respond_to_clan_request()'s existing
--    is_clan_leader() check — this migration only widens who can *see* a
--    pending request, never who can act on it.
-- 2. notify_clan_join_request_change(): pushes a notification (into the
--    existing public.notifications table / NotificationBell / /alerts page)
--    to every leader/coleader when someone requests to join, and to the
--    requester when their request is accepted or declined — mirroring the
--    existing notify_friend_change / notify_trade_change triggers.

CREATE OR REPLACE FUNCTION public.get_clan_overview()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE _uid UUID := auth.uid(); _clan public.clans; _my_role TEXT; _result JSONB; _clan_id UUID;
BEGIN
  IF _uid IS NULL THEN RETURN jsonb_build_object('clan', NULL); END IF;
  SELECT m.clan_id, m.role INTO _clan_id, _my_role
    FROM public.clan_members m WHERE m.user_id = _uid;
  IF _clan_id IS NOT NULL THEN
    SELECT * INTO _clan FROM public.clans WHERE id = _clan_id;
  END IF;
  IF _clan.id IS NULL THEN
    RETURN jsonb_build_object(
      'clan', NULL,
      'pendingRequests', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('id', r.id, 'clanName', c.name, 'status', r.status))
        FROM public.clan_join_requests r JOIN public.clans c ON c.id = r.clan_id
        WHERE r.user_id = _uid AND r.status = 'pending'), '[]'::jsonb)
    );
  END IF;
  _result := jsonb_build_object(
    'clan', jsonb_build_object(
      'id', _clan.id, 'name', _clan.name, 'code', _clan.code,
      'description', _clan.description, 'isPrivate', _clan.is_private,
      'leaderId', _clan.leader_id, 'createdAt', _clan.created_at,
      'primaryColor', _clan.primary_color, 'accentColor', _clan.accent_color,
      'crestKey', _clan.crest_key
    ),
    'myRole', _my_role,
    'members', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'userId', m.user_id,
        'role', m.role,
        'displayName', p.display_name,
        'joinedAt', m.created_at,
        'cars', (SELECT count(*) FROM public.spots s WHERE s.user_id = m.user_id)
      ) ORDER BY (m.role = 'leader') DESC, (m.role = 'coleader') DESC, m.created_at ASC)
      FROM public.clan_members m LEFT JOIN public.profiles p ON p.id = m.user_id
      WHERE m.clan_id = _clan.id), '[]'::jsonb),
    -- Visible to every clan member now (was leader/coleader only); acting on
    -- a request is still gated separately, inside respond_to_clan_request().
    'requests', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', r.id, 'userId', r.user_id, 'displayName', p.display_name, 'createdAt', r.created_at))
      FROM public.clan_join_requests r LEFT JOIN public.profiles p ON p.id = r.user_id
      WHERE r.clan_id = _clan.id AND r.status = 'pending'), '[]'::jsonb)
  );
  RETURN _result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.notify_clan_join_request_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _clan_name text;
  _mod record;
BEGIN
  IF TG_OP = 'INSERT' AND NEW.status = 'pending' THEN
    SELECT name INTO _clan_name FROM public.clans WHERE id = NEW.clan_id;
    FOR _mod IN
      SELECT user_id FROM public.clan_members
      WHERE clan_id = NEW.clan_id AND role IN ('leader', 'coleader')
    LOOP
      PERFORM public.push_notification(
        _mod.user_id, 'clan_join_request',
        public.display_name_of(NEW.user_id) || ' wants to join ' || COALESCE(_clan_name, 'your clan'),
        'Review the request in your clan chat.', '/clan-hub');
    END LOOP;
  ELSIF TG_OP = 'UPDATE' AND NEW.status <> COALESCE(OLD.status, '') AND NEW.status IN ('accepted', 'declined') THEN
    SELECT name INTO _clan_name FROM public.clans WHERE id = NEW.clan_id;
    PERFORM public.push_notification(
      NEW.user_id,
      CASE WHEN NEW.status = 'accepted' THEN 'clan_request_accepted' ELSE 'clan_request_declined' END,
      CASE WHEN NEW.status = 'accepted'
        THEN 'You''re in ' || COALESCE(_clan_name, 'the clan') || '!'
        ELSE 'Your request to join ' || COALESCE(_clan_name, 'the clan') || ' was declined' END,
      CASE WHEN NEW.status = 'accepted' THEN 'Say hello in the clan chat.' ELSE NULL END,
      '/clan-hub');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notify_clan_join_request_change_trg ON public.clan_join_requests;
CREATE TRIGGER notify_clan_join_request_change_trg
AFTER INSERT OR UPDATE ON public.clan_join_requests
FOR EACH ROW EXECUTE FUNCTION public.notify_clan_join_request_change();
