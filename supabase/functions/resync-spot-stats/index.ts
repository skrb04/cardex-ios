/**
 * POST /functions/v1/resync-spot-stats
 *
 * One-time (not scheduled), per-account cleanup: re-resolves hp/0-60/top
 * speed/engine/drivetrain for every spot whose current numbers look like the
 * no-real-source fallback ("Unlisted" engine or drivetrain, or both missing
 * outright) -- these are cars the AI had no real info on at catch time, so
 * the app clamped in a generic placeholder rather than guessing. Re-runs the
 * same verify -> AutoDex match -> fresh research -> spec-database chain
 * `resolveVehicle` (car-ai's rename flow) uses, now that the AutoDex and spec
 * database may know a model they didn't back then.
 *
 * Deliberately never touches rarity, color, mods, year or price: rarity is
 * an owner-facing classification this job has no business overriding, color/
 * mods/year are the spotter's own description of that exact car, and price
 * already has its own dedicated, year-aware pipeline (refresh-car-prices /
 * the rename flow). Only the four physically-verifiable performance figures
 * move here.
 *
 * A freshly-researched model is also filed into car_submissions for review,
 * same as a rename does -- so once approved, the very next spotter to catch
 * it gets an AutoDex match instead of another guess.
 *
 * Gated by the same CRON_SECRET as the other admin jobs. Takes { userId },
 * a specific account's auth.users id -- look it up once via
 * `select id from auth.users where email = '...';` in the SQL editor.
 */
import { createClient } from "npm:@supabase/supabase-js@2";

import { handlePreflight, jsonResponse } from "../_shared/cors.ts";
import { verifyVehicle } from "../_shared/lib/vehicleRef.ts";
import { matchKnownCar } from "../_shared/lib/carKnowledge.ts";
import { researchCar, type ResearchedCar } from "../_shared/lib/carResearch.ts";
import { resolveCarStats } from "../_shared/lib/carStats.ts";

const CONCURRENCY = 5;

interface SpotRow {
  id: string;
  make: string;
  model: string;
  year: string | null;
  engine: string | null;
  drivetrain: string | null;
}

interface ResolvedFigures {
  hp: number | null;
  zeroToSixty: number | null;
  topSpeed: number | null;
  engine: string | null;
  drivetrain: string | null;
}

function isPlaceholder(value: string | null): boolean {
  const v = (value ?? "").trim();
  return !v || v.toLowerCase() === "unlisted";
}

async function resolveFigures(
  spot: SpotRow,
): Promise<{ figures: ResolvedFigures | null; researched: ResearchedCar | null }> {
  const yearNumber = spot.year ? Number(/(19|20)\d{2}/.exec(spot.year)?.[0]) || null : null;

  const known = await matchKnownCar(spot.make, spot.model, yearNumber);
  if (known && !isPlaceholder(known.engine)) {
    return {
      figures: {
        hp: known.hp,
        zeroToSixty: known.zeroToSixty,
        topSpeed: known.topSpeed,
        engine: known.engine,
        drivetrain: known.drivetrain,
      },
      researched: null,
    };
  }

  const researched = await researchCar(spot.make, spot.model, spot.year);
  if (researched && !isPlaceholder(researched.engine)) {
    return {
      figures: {
        hp: researched.horsepower,
        zeroToSixty: researched.zero_to_sixty_seconds,
        topSpeed: researched.top_speed_mph,
        engine: researched.engine,
        drivetrain: researched.drivetrain,
      },
      researched,
    };
  }

  const verified = await verifyVehicle({ make: spot.make, model: spot.model, year: spot.year });
  const resolved =
    (await resolveCarStats(spot.make, spot.model, spot.year)) ??
    (verified.verified ? await resolveCarStats(verified.make, verified.model, spot.year) : null);
  if (resolved && !isPlaceholder(resolved.engine)) {
    return {
      figures: {
        hp: resolved.hp,
        zeroToSixty: resolved.zeroToSixty,
        topSpeed: resolved.topSpeed,
        engine: resolved.engine,
        drivetrain: resolved.drivetrain,
      },
      researched: null,
    };
  }

  return { figures: null, researched: null };
}

Deno.serve(async (req) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, { status: 405 });
  }

  const cronSecret = Deno.env.get("CRON_SECRET");
  const presented = req.headers.get("x-cron-secret");
  if (!cronSecret || presented !== cronSecret) {
    return jsonResponse({ error: "Unauthorized" }, { status: 401 });
  }

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
  const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    return jsonResponse({ error: "Not configured" }, { status: 500 });
  }
  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const rawBody: unknown = await req.json().catch(() => null);
    const userId =
      rawBody && typeof rawBody === "object" && "userId" in rawBody
        ? (rawBody as { userId?: unknown }).userId
        : null;
    if (typeof userId !== "string" || !userId) {
      return jsonResponse({ error: "userId is required" }, { status: 400 });
    }

    const { data: rows, error } = await supabase
      .from("spots")
      .select("id, make, model, year, engine, drivetrain")
      .eq("user_id", userId);
    if (error) throw new Error(error.message);

    const candidates = (rows ?? []).filter(
      (row) => isPlaceholder(row.engine) || isPlaceholder(row.drivetrain),
    ) as SpotRow[];

    let fixed = 0;
    let stillUnknown = 0;
    const details: Array<{
      id: string;
      make: string;
      model: string;
      year: string | null;
      resolved: boolean;
    }> = [];

    for (let i = 0; i < candidates.length; i += CONCURRENCY) {
      const batch = candidates.slice(i, i + CONCURRENCY);
      const results = await Promise.all(
        batch.map(async (spot) => ({ spot, ...(await resolveFigures(spot)) })),
      );

      for (const result of results) {
        if (!result.figures) {
          stillUnknown += 1;
          details.push({
            id: result.spot.id,
            make: result.spot.make,
            model: result.spot.model,
            year: result.spot.year,
            resolved: false,
          });
          continue;
        }

        const { error: updateError } = await supabase
          .from("spots")
          .update({
            hp: result.figures.hp,
            zero_to_sixty: result.figures.zeroToSixty,
            top_speed: result.figures.topSpeed,
            engine: result.figures.engine,
            drivetrain: result.figures.drivetrain,
          })
          .eq("id", result.spot.id);

        if (updateError) {
          console.error("[resync-spot-stats] update failed", result.spot.id, updateError.message);
          stillUnknown += 1;
          details.push({
            id: result.spot.id,
            make: result.spot.make,
            model: result.spot.model,
            year: result.spot.year,
            resolved: false,
          });
          continue;
        }

        fixed += 1;
        details.push({
          id: result.spot.id,
          make: result.spot.make,
          model: result.spot.model,
          year: result.spot.year,
          resolved: true,
        });

        // File a freshly-researched model for AutoDex review -- same as a
        // rename does. A duplicate pending record is rejected by the
        // database, which is fine.
        if (result.researched) {
          await supabase.from("car_submissions").insert({
            ...result.researched,
            submitted_by: userId,
            source_spot_id: result.spot.id,
            status: "pending",
          } as never);
        }
      }
    }

    return jsonResponse({
      checked: rows?.length ?? 0,
      candidates: candidates.length,
      fixed,
      stillUnknown,
      details,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected error";
    console.error("[resync-spot-stats]", message);
    return jsonResponse({ error: message }, { status: 500 });
  }
});
