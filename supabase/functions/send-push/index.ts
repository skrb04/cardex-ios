/**
 * POST /functions/v1/send-push
 *
 * Called by a Postgres trigger (notify_push_on_notification_insert, see the
 * native_push_notifications migration) every time a row lands in
 * `notifications` — not by app clients, so there's no user JWT to check.
 * Instead the caller must present the same random secret the migration
 * generated into `app_push_secret`, via the `x-push-secret` header. This
 * function is deployed with verify_jwt = false (see supabase/config.toml)
 * for exactly that reason.
 *
 * Body: { user_id: string; title: string; body?: string | null; link?: string | null }
 *
 * Looks up every device token registered for that user (push_tokens),
 * sends each one an APNs push, and prunes tokens Apple reports as dead
 * (unregistered/expired) so the table doesn't accumulate junk.
 */
import { createClient } from "npm:@supabase/supabase-js@2";

import { handlePreflight, jsonResponse } from "../_shared/cors.ts";
import { signApnsJwt, type ApnsJwt } from "../_shared/lib/apns.ts";

interface RequestBody {
  user_id?: string;
  title?: string;
  body?: string | null;
  link?: string | null;
}

// Apple asks callers to reuse a signing token for up to ~50 minutes rather
// than minting a fresh one on every request — this survives across calls
// as long as the function instance stays warm, and just re-signs on a cold
// start or once it's stale. Best-effort only; never required for correctness.
let cachedJwt: ApnsJwt | null = null;

async function getApnsJwt(key: string, keyId: string, teamId: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedJwt && now - cachedJwt.issuedAt < 45 * 60) return cachedJwt.token;
  cachedJwt = await signApnsJwt({ key, keyId, teamId });
  return cachedJwt.token;
}

Deno.serve(async (req) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, { status: 405 });
  }

  const expectedSecret = Deno.env.get("PUSH_TRIGGER_SECRET");
  const gotSecret = req.headers.get("x-push-secret");
  if (!expectedSecret || gotSecret !== expectedSecret) {
    return jsonResponse({ error: "Unauthorized" }, { status: 401 });
  }

  const rawBody: unknown = await req.json().catch(() => null);
  const body = rawBody as RequestBody | null;
  if (!body?.user_id || !body.title) {
    return jsonResponse({ error: "Invalid request body" }, { status: 400 });
  }

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
  const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return jsonResponse({ error: "Supabase is not configured for this function." }, { status: 500 });
  }
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: tokens } = await supabase
    .from("push_tokens")
    .select("id, token")
    .eq("user_id", body.user_id);
  if (!tokens || tokens.length === 0) {
    return jsonResponse({ sent: 0 });
  }

  const APNS_KEY = Deno.env.get("APNS_KEY");
  const APNS_KEY_ID = Deno.env.get("APNS_KEY_ID");
  const APNS_TEAM_ID = Deno.env.get("APNS_TEAM_ID");
  const APNS_BUNDLE_ID = Deno.env.get("APNS_BUNDLE_ID");
  // "https://api.push.apple.com" once shipped to real devices via a
  // production/TestFlight build, "https://api.sandbox.push.apple.com" for a
  // debug build run straight from Xcode.
  const APNS_HOST = Deno.env.get("APNS_HOST") ?? "https://api.push.apple.com";
  if (!APNS_KEY || !APNS_KEY_ID || !APNS_TEAM_ID || !APNS_BUNDLE_ID) {
    // Not configured yet (no Apple Developer key set up) — a silent no-op
    // rather than an error, since the in-app alerts list already carries
    // this notification regardless of whether push delivery is wired up.
    return jsonResponse({ sent: 0, note: "APNs is not configured" });
  }

  const jwt = await getApnsJwt(APNS_KEY, APNS_KEY_ID, APNS_TEAM_ID);

  let sent = 0;
  const staleIds: string[] = [];
  await Promise.all(
    tokens.map(async (row) => {
      try {
        const res = await fetch(`${APNS_HOST}/3/device/${row.token}`, {
          method: "POST",
          headers: {
            authorization: `bearer ${jwt}`,
            "apns-topic": APNS_BUNDLE_ID,
            "apns-push-type": "alert",
            "apns-priority": "10",
          },
          body: JSON.stringify({
            aps: { alert: { title: body.title, body: body.body ?? "" }, sound: "default" },
            link: body.link ?? null,
          }),
        });
        if (res.ok) {
          sent += 1;
        } else if (res.status === 400 || res.status === 410) {
          // Usually BadDeviceToken / Unregistered (Apple's signal the token is
          // dead) -- but logging the body too, since a handful of other 400s
          // (BadTopic, DeviceTokenNotForTopic, ExpiredProviderToken) land here
          // as well and silently pruning those would hide a real config bug
          // behind what looks like routine dead-token cleanup.
          console.error(
            "[send-push] APNs rejected token, pruning",
            res.status,
            await res.text().catch(() => ""),
          );
          staleIds.push(row.id);
        } else {
          console.error("[send-push] APNs error", res.status, await res.text().catch(() => ""));
        }
      } catch (err) {
        console.error("[send-push] request failed", err instanceof Error ? err.message : err);
      }
    }),
  );

  if (staleIds.length > 0) {
    await supabase.from("push_tokens").delete().in("id", staleIds);
  }

  return jsonResponse({ sent, pruned: staleIds.length });
});
