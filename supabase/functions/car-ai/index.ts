/**
 * POST /functions/v1/car-ai
 *
 * A single edge function handling the three AI car flows the native (iOS)
 * build needs, via a JSON body discriminator, so they share one auth check
 * and one CORS / OpenAI-call boilerplate:
 *
 *   { "action": "identify",      "photoDataUrls": string[] }               -> IdentifyResult
 *   { "action": "resolveStats",  "make": string, "model": string, "year": string | null } -> ResolvedStats | null
 *   { "action": "research",      "make": string, "model": string, "year": string | null } -> ResearchedCar | null
 *   { "action": "resolveVehicle", "make": string, "model": string, "year": string }       -> { stats, researched }
 *
 * Ports the logic of:
 *   - src/lib/identify.functions.ts (`identifyCar`)
 *   - src/lib/carStats.server.ts (`resolveCarStats`)
 *   - src/lib/carResearch.server.ts (`researchCar`)
 *   - the vehicle-identity resolution chain inside src/lib/spots.functions.ts's
 *     `updateSpotCar` (registry verification, AutoDex match, AI research, then
 *     spec-database/AI fallback) — used when a spotter renames a card
 *
 * The AI provider is switched from the web app's Lovable AI gateway to
 * OpenAI's Chat Completions API directly (see ../_shared/openai.ts), since
 * the OPENAI_API_KEY secret can only live safely in this edge function, never
 * inside the iOS app bundle.
 *
 * Requires the `OPENAI_API_KEY` secret:
 *   supabase secrets set OPENAI_API_KEY=sk-...
 */
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";

import { handlePreflight, jsonResponse } from "../_shared/cors.ts";
import { AuthError, requireUser } from "../_shared/auth.ts";
import { OpenAIError } from "../_shared/openai.ts";
import { identifyCar } from "../_shared/lib/identify.ts";
import { resolveCarStats } from "../_shared/lib/carStats.ts";
import { researchCar, type ResearchedCar } from "../_shared/lib/carResearch.ts";
import { verifyVehicle } from "../_shared/lib/vehicleRef.ts";
import { matchKnownCar } from "../_shared/lib/carKnowledge.ts";
import { estimateCarPrice } from "../_shared/lib/priceEstimate.ts";

// No subscription tiers exist yet (Superwall/IAP is still pending the paid
// Apple Developer account), so every user shares one interim monthly cap,
// sized to the planned Pro allowance. This just guards against runaway
// OpenAI cost until per-user tier limits can be looked up here instead.
const MONTHLY_SCAN_LIMIT = 100;

const IdentifyBody = z.object({
  action: z.literal("identify"),
  photoDataUrls: z.array(z.string().startsWith("data:image/")).min(1).max(3),
});

const ResolveStatsBody = z.object({
  action: z.literal("resolveStats"),
  make: z.string().min(1).max(60),
  model: z.string().min(1).max(80),
  year: z.string().max(20).nullable(),
});

const ResearchBody = z.object({
  action: z.literal("research"),
  make: z.string().min(1).max(60),
  model: z.string().min(1).max(80),
  year: z.string().max(20).nullable(),
});

const ResolveVehicleBody = z.object({
  action: z.literal("resolveVehicle"),
  make: z.string().min(1).max(60),
  model: z.string().min(1).max(80),
  year: z.string().max(20),
});

const RequestBody = z.discriminatedUnion("action", [
  IdentifyBody,
  ResolveStatsBody,
  ResearchBody,
  ResolveVehicleBody,
]);

interface ResolveVehicleStats {
  rarity: string | null;
  hp: number | null;
  zeroToSixty: number | null;
  topSpeed: number | null;
  engine: string | null;
  drivetrain: string | null;
  price: number | null;
}

async function resolveVehicle(
  make: string,
  model: string,
  year: string,
): Promise<{ stats: ResolveVehicleStats; researched: ResearchedCar | null }> {
  const verified = await verifyVehicle({ make, model, year });

  // Does the AutoDex already know this exact model? A verified record beats
  // every other source, so it is checked first. If it is missing, research the
  // car so the record can be reviewed and added — then every later scan matches.
  const yearNumber = /^\d{4}$/.test(year) ? Number(year) : null;
  const known = await matchKnownCar(make, model, yearNumber);
  let researched: ResearchedCar | null = null;
  if (!known) {
    researched = await researchCar(make, model, year || null);
  }

  // Only fall back to the static catalog / gateway lookup when neither the
  // AutoDex nor fresh research knows the model — those generic matches can
  // land on a base trim ("911" for a "911 Targa 4 GTS").
  const resolved =
    known || researched
      ? null
      : ((await resolveCarStats(make, model, year)) ??
        (verified.verified ? await resolveCarStats(verified.make, verified.model, year) : null));

  // A rename replaces the card outright: the new identity is authoritative, so
  // no figure from the previous vehicle is ever inherited. Anything the new
  // source does not know is cleared rather than left behind.
  const baseStats: Omit<ResolveVehicleStats, "price"> = known
    ? {
        rarity: known.rarity ?? null,
        hp: known.hp ?? null,
        zeroToSixty: known.zeroToSixty ?? null,
        topSpeed: known.topSpeed ?? null,
        engine: known.engine ?? null,
        drivetrain: known.drivetrain ?? null,
      }
    : researched
      ? {
          rarity: researched.rarity ?? null,
          hp: researched.horsepower ?? null,
          zeroToSixty: researched.zero_to_sixty_seconds ?? null,
          topSpeed: researched.top_speed_mph ?? null,
          engine: researched.engine ?? null,
          drivetrain: researched.drivetrain ?? null,
        }
      : {
          rarity: resolved?.rarity ?? null,
          hp: resolved?.hp ?? null,
          zeroToSixty: resolved?.zeroToSixty ?? null,
          topSpeed: resolved?.topSpeed ?? null,
          engine: resolved?.engine ?? null,
          drivetrain: resolved?.drivetrain ?? null,
        };

  // The AutoDex only ever prices a model once, for its whole generation --
  // a rename always gives one specific year, so it gets its own fresh,
  // year-specific estimate rather than inheriting that one static figure
  // (or, for a model outside the AutoDex, being left unpriced entirely).
  const price =
    (await estimateCarPrice({
      make,
      model,
      year,
      rarity: baseStats.rarity,
      hp: baseStats.hp,
    })) ?? known?.price ?? null;

  return { stats: { ...baseStats, price }, researched };
}

Deno.serve(async (req) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, { status: 405 });
  }

  try {
    // Verify the caller is a real signed-in user before doing anything.
    const authHeader = req.headers.get("authorization") ?? "";
    await requireUser(req);

    const rawBody: unknown = await req.json().catch(() => null);
    const parsed = RequestBody.safeParse(rawBody);
    if (!parsed.success) {
      return jsonResponse(
        { error: "Invalid request body", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const body = parsed.data;

    if (body.action === "identify") {
      const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
      const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY");
      if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
        throw new Error("Supabase is not configured for this function.");
      }

      // The caller's own JWT-scoped client, so increment_scan_usage runs as
      // this user (it's SECURITY DEFINER and reads auth.uid() internally).
      const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        global: { headers: { Authorization: authHeader } },
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const { data: usage, error: usageError } = await userClient
        .rpc("increment_scan_usage", { _limit: MONTHLY_SCAN_LIMIT })
        .single();
      if (usageError) throw new Error(usageError.message);

      const { allowed } = usage as { allowed: boolean };
      if (!allowed) {
        return jsonResponse(
          {
            error: "Monthly scan limit reached",
            code: "scan_limit_reached",
            limit: MONTHLY_SCAN_LIMIT,
          },
          { status: 429 },
        );
      }

      const result = await identifyCar(body.photoDataUrls);
      return jsonResponse(result);
    }

    if (body.action === "resolveStats") {
      const result = await resolveCarStats(body.make, body.model, body.year);
      return jsonResponse(result);
    }

    if (body.action === "research") {
      const result = await researchCar(body.make, body.model, body.year);
      return jsonResponse(result);
    }

    // body.action === "resolveVehicle"
    const result = await resolveVehicle(body.make, body.model, body.year);
    return jsonResponse(result);
  } catch (err) {
    if (err instanceof AuthError) {
      return jsonResponse({ error: err.message }, { status: 401 });
    }
    if (err instanceof OpenAIError) {
      return jsonResponse({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : "Unexpected error";
    console.error("[car-ai]", message);
    return jsonResponse({ error: message }, { status: 500 });
  }
});
