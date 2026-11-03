/**
 * POST /functions/v1/shared-spot
 *
 * Body:   { "spotId": string }   // uuid
 * Result: SharedSpot | null
 *
 * Ports only `buildSharedSpot()` and its service-role usage from
 * src/lib/spots.functions.ts (see the `getSharedSpot` export and the
 * `buildSharedSpot` function right below it). This is for viewing a
 * stranger's card via a share link: the caller's own JWT-scoped client calls
 * the `shared_spot` Postgres RPC (already defined + granted to `authenticated`
 * in supabase/migrations), which returns the raw spot row scoped to what the
 * signed-in caller is allowed to see. A service-role client is then used only
 * for the two privileged reads normal RLS blocks for non-friends: signing the
 * stranger's storage photo URLs and reading their profile display_name.
 */
import { z } from "npm:zod@3";
import { createClient } from "npm:@supabase/supabase-js@2";

import { handlePreflight, jsonResponse } from "../_shared/cors.ts";
import { AuthError, requireUser } from "../_shared/auth.ts";
import { buildCarSpec, type CarSpec } from "../_shared/lib/carCatalog.ts";

const PHOTO_BUCKET = "spot-photos";

export interface SpotPhoto {
  id: string;
  url: string | null;
}

export interface SpotRecord {
  id: string;
  carSlug: string;
  car: CarSpec;
  note: string | null;
  timesSpotted: number;
  forTrade: boolean;
  firstSpottedAt: string;
  lastSpottedAt: string;
  photoUrl: string | null;
  photos: SpotPhoto[];
}

export interface SharedSpot {
  spot: SpotRecord;
  ownerId: string;
  ownerName: string;
  /** Only the owner of a card can change or delete it. */
  canEdit: boolean;
}

/** Structural shape of a spot row as returned by the shared_spot RPC. */
interface SharedSpotRow {
  id: string;
  user_id: string;
  car_slug: string;
  make: string | null;
  model: string | null;
  year: string | null;
  color: string | null;
  mods: string | null;
  rarity: string | null;
  hp: number | null;
  zero_to_sixty: number | null;
  top_speed: number | null;
  engine: string | null;
  drivetrain: string | null;
  price_usd: number | null;
  previous_price_usd: number | null;
  note: string | null;
  times_spotted: number;
  for_trade: boolean;
  first_spotted_at: string;
  last_spotted_at: string;
  photo_path: string | null;
}

/**
 * Builds a read-only SharedSpot for a viewer who isn't friends with the owner.
 * Photos are signed with the privileged (service-role) client because the
 * storage sharing rules only cover owners, friends and clanmates; the
 * `shared_spot` RPC has already confirmed the caller is signed in and only
 * exposes this one card.
 */
async function buildSharedSpot(
  row: SharedSpotRow,
  photoPaths: string[],
  viewerId: string,
  // deno-lint-ignore no-explicit-any
  serviceClient: any,
): Promise<SharedSpot> {
  const paths = [row.photo_path, ...photoPaths].filter((p): p is string => Boolean(p));
  const signed = new Map<string, string>();
  if (paths.length > 0) {
    const { data: urls } = await serviceClient.storage
      .from(PHOTO_BUCKET)
      .createSignedUrls([...new Set(paths)], 60 * 60);
    for (const entry of urls ?? []) {
      if (entry.path && entry.signedUrl) signed.set(entry.path, entry.signedUrl);
    }
  }

  const photos: SpotPhoto[] =
    photoPaths.length > 0
      ? photoPaths.map((p, i) => ({ id: `${row.id}-${i}`, url: signed.get(p) ?? null }))
      : row.photo_path
        ? [{ id: row.id, url: signed.get(row.photo_path) ?? null }]
        : [];

  const { data: profile } = await serviceClient
    .from("profiles")
    .select("display_name")
    .eq("id", row.user_id)
    .maybeSingle();

  return {
    ownerId: row.user_id,
    ownerName: profile?.display_name?.trim() || (row.user_id === viewerId ? "You" : "Spotter"),
    canEdit: row.user_id === viewerId,
    spot: {
      id: row.id,
      carSlug: row.car_slug,
      car: buildCarSpec({
        slug: row.car_slug,
        make: row.make,
        model: row.model,
        year: row.year,
        color: row.color,
        mods: row.mods,
        rarity: row.rarity,
        hp: row.hp,
        zeroToSixty: row.zero_to_sixty,
        topSpeed: row.top_speed,
        engine: row.engine,
        drivetrain: row.drivetrain,
        price: row.price_usd,
        previousPrice: row.previous_price_usd,
        keepNames: true,
      }),
      note: row.note,
      timesSpotted: row.times_spotted,
      forTrade: row.for_trade,
      firstSpottedAt: row.first_spotted_at,
      lastSpottedAt: row.last_spotted_at,
      photoUrl: photos[0]?.url ?? null,
      photos,
    },
  };
}

const RequestBody = z.object({ spotId: z.string().uuid() });

Deno.serve(async (req) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, { status: 405 });
  }

  try {
    // Verify the caller is a real signed-in user. The `shared_spot` RPC below
    // already scopes what it returns to `auth.uid()`, but the caller's
    // identity is still confirmed up front rather than skipped.
    const authHeader = req.headers.get("authorization") ?? "";
    const user = await requireUser(req);

    const rawBody: unknown = await req.json().catch(() => null);
    const parsed = RequestBody.safeParse(rawBody);
    if (!parsed.success) {
      return jsonResponse(
        { error: "Invalid request body", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const { spotId } = parsed.data;

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
    const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY");
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error("Supabase is not configured for this function.");
    }

    // The caller's own JWT-scoped client, used to call the shared_spot RPC so
    // it runs as this user (the RPC is SECURITY DEFINER and reads auth.uid()).
    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: shared, error } = await userClient.rpc("shared_spot", {
      _spot_id: spotId,
    });
    if (error) throw new Error(error.message);

    const payload = shared as { spot: SharedSpotRow; photoPaths: string[] } | null;
    if (!payload?.spot) {
      return jsonResponse(null);
    }

    // A separate service-role client, used only for the two privileged reads
    // normal RLS blocks for a non-friend viewer: signing the owner's storage
    // photo URLs and reading their profile display_name.
    const serviceClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const result = await buildSharedSpot(
      payload.spot,
      payload.photoPaths ?? [],
      user.id,
      serviceClient,
    );
    return jsonResponse(result);
  } catch (err) {
    if (err instanceof AuthError) {
      return jsonResponse({ error: err.message }, { status: 401 });
    }
    const message = err instanceof Error ? err.message : "Unexpected error";
    console.error("[shared-spot]", message);
    return jsonResponse({ error: message }, { status: 500 });
  }
});
