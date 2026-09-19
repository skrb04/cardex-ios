-- Promoting a member to admin was failing — set_clan_role() on this project
-- may still be the pre-admin-role version (only accepted 'coleader'/'member'),
-- since "admin" support was added to the web app's schema after this
-- project's database was copied. Redeploy the current definition.
CREATE OR REPLACE FUNCTION public.set_clan_role(_user_id uuid, _role text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE _uid UUID := auth.uid(); _clan_id UUID;
BEGIN
  IF _role NOT IN ('coleader','admin','member') THEN RETURN 'invalid_role'; END IF;
  SELECT clan_id INTO _clan_id FROM public.clan_members WHERE user_id = _uid AND role = 'leader';
  IF _clan_id IS NULL THEN RETURN 'forbidden'; END IF;
  UPDATE public.clan_members SET role = _role
   WHERE user_id = _user_id AND clan_id = _clan_id AND role <> 'leader';
  RETURN 'updated';
END; $function$;

GRANT EXECUTE ON FUNCTION public.set_clan_role(uuid, text) TO authenticated;
