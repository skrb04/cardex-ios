-- clan_members.role still had its original CHECK constraint
-- ('leader','coleader','member') from when the table was first created.
-- The 'admin' role was added to the app's logic later (is_clan_mod(),
-- set_clan_role()) but nothing in the migration history actually widened
-- this constraint — it was evidently applied directly on the original
-- project, so it never carried over to this one. Promoting anyone to admin
-- fails with "violates check constraint" until this runs.
ALTER TABLE public.clan_members DROP CONSTRAINT IF EXISTS clan_members_role_check;
ALTER TABLE public.clan_members
  ADD CONSTRAINT clan_members_role_check CHECK (role IN ('leader','coleader','admin','member'));
