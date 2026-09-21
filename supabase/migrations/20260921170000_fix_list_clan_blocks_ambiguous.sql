-- "column reference user_id is ambiguous" whenever list_clan_blocks() ran
-- (the muted-members list in clan chat). RETURNS TABLE(user_id uuid, ...)
-- implicitly declares a PL/pgSQL variable named user_id for the whole
-- function body, and the lookup below queried clan_members (which has its
-- own real user_id column) with a bare, unqualified `WHERE user_id = me` —
-- Postgres couldn't tell which one was meant. Qualify it with a table alias,
-- the same pattern already used correctly everywhere else in this function.
CREATE OR REPLACE FUNCTION public.list_clan_blocks()
RETURNS TABLE(user_id uuid, display_name text, reason text, blocked_by uuid, blocked_by_name text, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE me uuid := auth.uid(); my_clan uuid;
BEGIN
  IF me IS NULL THEN RETURN; END IF;
  SELECT cm.clan_id INTO my_clan FROM public.clan_members cm WHERE cm.user_id = me;
  IF my_clan IS NULL THEN RETURN; END IF;
  RETURN QUERY
  SELECT b.user_id,
         COALESCE(NULLIF(btrim(p.display_name), ''), 'Spotter'),
         b.reason,
         b.blocked_by,
         COALESCE(NULLIF(btrim(pb.display_name), ''), 'A moderator'),
         b.created_at
  FROM public.clan_chat_blocks b
  LEFT JOIN public.profiles p ON p.id = b.user_id
  LEFT JOIN public.profiles pb ON pb.id = b.blocked_by
  WHERE b.clan_id = my_clan
  ORDER BY b.created_at DESC;
END; $$;
