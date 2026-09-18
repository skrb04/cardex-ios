-- Clan permissions: only the leader may change clan settings (already the
-- case — update_clan() already requires role = 'leader' and is untouched
-- here), but accepting/declining join requests and kicking members should
-- be usable by every promoted member (leader, coleader, admin), not just
-- leader/coleader. Plain members keep zero permissions either way.

-- Widen from is_clan_leader (leader/coleader) to is_clan_mod
-- (leader/coleader/admin) — matches the moderation tier already used for
-- chat mutes and message deletion.
CREATE OR REPLACE FUNCTION public.respond_to_clan_request(_request_id uuid, _accept boolean)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE _uid UUID := auth.uid(); _req public.clan_join_requests;
BEGIN
  SELECT * INTO _req FROM public.clan_join_requests WHERE id = _request_id;
  IF _req.id IS NULL THEN RETURN 'not_found'; END IF;
  IF NOT public.is_clan_mod(_uid, _req.clan_id) THEN RETURN 'forbidden'; END IF;
  IF _req.status <> 'pending' THEN RETURN 'already_handled'; END IF;
  IF _accept THEN
    IF EXISTS (SELECT 1 FROM public.clan_members WHERE user_id = _req.user_id) THEN
      UPDATE public.clan_join_requests SET status = 'declined' WHERE id = _req.id;
      RETURN 'already_in_clan';
    END IF;

    PERFORM pg_advisory_xact_lock(hashtextextended(_req.clan_id::text, 0));
    IF (SELECT count(*) FROM public.clan_members WHERE clan_id = _req.clan_id) >= 50 THEN
      RETURN 'clan_full';
    END IF;

    INSERT INTO public.clan_members (clan_id, user_id, role) VALUES (_req.clan_id, _req.user_id, 'member');
    UPDATE public.clan_join_requests SET status = 'accepted' WHERE id = _req.id;
    RETURN 'accepted';
  END IF;
  UPDATE public.clan_join_requests SET status = 'declined' WHERE id = _req.id;
  RETURN 'declined';
END;
$$;

-- Widen to leader/coleader/admin, but (mirroring block_clan_member's rule)
-- only the leader may remove another moderator — an admin can still only
-- kick plain members, not a coleader or fellow admin.
CREATE OR REPLACE FUNCTION public.kick_clan_member(_user_id UUID)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid UUID := auth.uid(); _clan_id UUID; _my_role TEXT; _target_role TEXT;
BEGIN
  SELECT clan_id, role INTO _clan_id, _my_role FROM public.clan_members WHERE user_id = _uid;
  IF _clan_id IS NULL OR _my_role NOT IN ('leader','coleader','admin') THEN RETURN 'forbidden'; END IF;
  IF _user_id = _uid THEN RETURN 'forbidden'; END IF;
  SELECT role INTO _target_role FROM public.clan_members WHERE user_id = _user_id AND clan_id = _clan_id;
  IF _target_role IS NULL THEN RETURN 'forbidden'; END IF;
  IF _target_role = 'leader' THEN RETURN 'forbidden'; END IF;
  IF _target_role IN ('coleader','admin') AND _my_role <> 'leader' THEN RETURN 'forbidden'; END IF;
  DELETE FROM public.clan_members WHERE user_id = _user_id AND clan_id = _clan_id;
  UPDATE public.clan_join_requests SET status = 'declined' WHERE clan_id = _clan_id AND user_id = _user_id;
  RETURN 'removed';
END; $$;
