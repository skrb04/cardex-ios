-- Chat message deletion by rank: leader/coleader/admin can delete their own
-- messages plus messages from anyone strictly lower in the clan hierarchy
-- (leader > coleader > admin > member). Plain members get no delete
-- permission at all, not even on their own messages. Previously
-- clan_messages_delete_own_or_mod let ANY moderator (leader/coleader/admin)
-- delete ANY message, including a fellow moderator's or the leader's.
CREATE OR REPLACE FUNCTION public.clan_role_rank(_role text)
RETURNS int
LANGUAGE sql IMMUTABLE
AS $$
  SELECT CASE _role
    WHEN 'leader' THEN 4
    WHEN 'coleader' THEN 3
    WHEN 'admin' THEN 2
    WHEN 'member' THEN 1
    ELSE 0
  END
$$;

DROP POLICY IF EXISTS clan_messages_delete_own_or_mod ON public.clan_messages;
CREATE POLICY clan_messages_delete_by_rank
ON public.clan_messages FOR DELETE TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.clan_members me
    WHERE me.user_id = auth.uid()
      AND me.clan_id = clan_messages.clan_id
      AND public.clan_role_rank(me.role) >= 2
      AND (
        clan_messages.user_id = auth.uid()
        OR public.clan_role_rank(me.role) > COALESCE((
          SELECT public.clan_role_rank(target.role)
          FROM public.clan_members target
          WHERE target.user_id = clan_messages.user_id AND target.clan_id = clan_messages.clan_id
        ), 0)
      )
  )
);
