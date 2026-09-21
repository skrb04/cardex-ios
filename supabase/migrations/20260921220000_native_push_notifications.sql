-- Native push notification support: a table of registered device tokens,
-- and a trigger that fires an outbound HTTP call to the new `send-push` Edge
-- Function every time a row lands in `notifications` (friend requests,
-- trade offers, friend catches, crown-taken — all of it, whatever already
-- writes to that table). The Edge Function is the only thing that actually
-- talks to Apple; this trigger just hands it who/what/where.

-- ---------------------------------------------------------------------------
-- Device tokens
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.push_tokens (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token text NOT NULL,
  platform text NOT NULL DEFAULT 'ios',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (token)
);
CREATE INDEX IF NOT EXISTS push_tokens_user_idx ON public.push_tokens (user_id);

-- No client policies: a signed-in spotter registers/unregisters their own
-- token only through the SECURITY DEFINER RPCs below, and the send-push
-- function reads this table with its own service-role client. There's no
-- legitimate reason for a client to read push tokens directly (not even
-- their own), so the table itself stays locked down.
ALTER TABLE public.push_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_tokens FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.push_tokens TO service_role;

CREATE OR REPLACE FUNCTION public.register_push_token(_token text, _platform text DEFAULT 'ios')
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;
  IF _token IS NULL OR btrim(_token) = '' THEN RETURN; END IF;
  -- A reinstalled app can hand out a token that used to belong to a
  -- different signed-in account on the same device — the newest owner wins.
  INSERT INTO public.push_tokens (user_id, token, platform)
  VALUES (auth.uid(), btrim(_token), coalesce(nullif(btrim(_platform), ''), 'ios'))
  ON CONFLICT (token) DO UPDATE SET user_id = EXCLUDED.user_id, platform = EXCLUDED.platform;
END;
$$;

-- Capacitor's plugin only hands back the device token inside the
-- registration listener, not on demand, so sign-out (where that listener
-- isn't firing again) can't name the one token to drop. Clearing every
-- token this account owns is the practical alternative — a spotter with
-- several devices just re-registers each one next time they sign back in.
CREATE OR REPLACE FUNCTION public.unregister_all_push_tokens()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;
  DELETE FROM public.push_tokens WHERE user_id = auth.uid();
END;
$$;

REVOKE ALL ON FUNCTION public.register_push_token(text, text) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_push_token(text, text) TO authenticated;
REVOKE ALL ON FUNCTION public.unregister_all_push_tokens() FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.unregister_all_push_tokens() TO authenticated;

-- ---------------------------------------------------------------------------
-- Trigger -> send-push Edge Function
-- ---------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- A random per-project secret, generated once, that the trigger sends as a
-- header and the Edge Function checks — since the trigger has no user JWT to
-- present, this is what stops anyone else from POSTing fake pushes to it.
-- Locked down the same way as push_tokens: nothing but a SECURITY DEFINER
-- function ever reads it.
CREATE TABLE IF NOT EXISTS public.app_push_secret (
  singleton boolean NOT NULL PRIMARY KEY DEFAULT true CHECK (singleton),
  secret text NOT NULL
);
REVOKE ALL ON public.app_push_secret FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.app_push_secret TO service_role;

INSERT INTO public.app_push_secret (singleton, secret)
VALUES (true, encode(gen_random_bytes(24), 'hex'))
ON CONFLICT (singleton) DO NOTHING;

CREATE OR REPLACE FUNCTION public.notify_push_on_notification_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  secret text;
BEGIN
  SELECT s.secret INTO secret FROM public.app_push_secret s WHERE s.singleton = true;
  IF secret IS NULL THEN RETURN NEW; END IF;

  PERFORM net.http_post(
    url := 'https://gfjvesnfgjgioimlqqxt.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', secret),
    body := jsonb_build_object(
      'user_id', NEW.user_id,
      'title', NEW.title,
      'body', NEW.body,
      'link', NEW.link
    )
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notify_push_on_notification_insert_trg ON public.notifications;
CREATE TRIGGER notify_push_on_notification_insert_trg
AFTER INSERT ON public.notifications
FOR EACH ROW EXECUTE FUNCTION public.notify_push_on_notification_insert();

-- Run this once after applying the migration, and copy the value into the
-- send-push function's PUSH_TRIGGER_SECRET secret (see README/chat for the
-- exact command) — it never appears in git history since it's generated
-- server-side:
--   select secret from public.app_push_secret;
