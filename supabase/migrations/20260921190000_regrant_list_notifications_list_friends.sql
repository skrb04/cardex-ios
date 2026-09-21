-- "permission denied for function list_notifications" / "list_friends"
-- Both functions were granted EXECUTE TO authenticated back in auto-dex-go's
-- original migration history and never revoked there, but this project is a
-- point-in-time fork of that database — the same kind of drift we already
-- found once with the clan_members role CHECK constraint, which also never
-- made it into the fork even though it's in the original migration history.
-- GRANT is idempotent, so this is safe to run regardless of the live state.
GRANT EXECUTE ON FUNCTION public.list_notifications(int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_friends() TO authenticated;
