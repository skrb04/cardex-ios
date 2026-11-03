/**
 * POST /functions/v1/admin-fix-spot-identity
 *
 * One-time (not scheduled) job: corrects a spot's make/model (and, when
 * given, its year) and re-runs the full resolveVehicle chain for the
 * corrected identity -- same as using the in-app rename feature, but
 * driven from here for a batch of specific spots at once instead of one at
 * a time through the UI.
 *
 * Exists for the handful of hand-entered cards whose make/model fields were
 * filled in swapped or garbled (e.g. the model typed into the make field) --
 * resync-spot-stats can fill in missing stats for a spot's *existing*
 * make/model, but can't fix the identity itself, and a wrong identity means
 * everything resolved from it (stats, price) was resolved for the wrong
 * car too.
 *
 * Body: { corrections: [{ spotId, make, model, year? }] } -- year is
 * optional; omitting it keeps the spot's current year.
 *
 * Gated by the same CRON_SECRET as the other admin jobs.
 */
import { createClient } from "npm:@supabase/supabase-js@2";

import { handlePreflight, jsonResponse } from "../_shared/cors.ts";
import { vehicleSlugFrom } from "../_shared/lib/carCatalog.ts";
import { resolveVehicle } from "../_shared/lib/resolveVehicle.ts";

interface Correction {
  spotId: string;
  make: string;
  model: string;
  year?: string;
}

function isCorrection(value: unknown): value is Correction {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.spotId === "string" &&
    typeof v.make === "string" &&
    v.make.trim().length > 0 &&
    typeof v.model === "string" &&
    v.model.trim().length > 0 &&
    (v.year === undefined || typeof v.year === "string")
  );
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
    const corrections =
      rawBody && typeof rawBody === "object" && Array.isArray((rawBody as { corrections?: unknown }).corrections)
        ? (rawBody as { corrections: unknown[] }).corrections
        : null;
    if (!corrections || !corrections.every(isCorrection)) {
      return jsonResponse(
        { error: "Body must be { corrections: [{ spotId, make, model, year? }] }" },
        { status: 400 },
      );
    }

    const results: Array<{
      spotId: string;
      make: string;
      model: string;
      year: string;
      ok: boolean;
      error?: string;
    }> = [];

    for (const correction of corrections as Correction[]) {
      const { data: spot, error: fetchError } = await supabase
        .from("spots")
        .select("id, user_id, year, color, mods")
        .eq("id", correction.spotId)
        .maybeSingle();
      if (fetchError || !spot) {
        results.push({
          spotId: correction.spotId,
          make: correction.make,
          model: correction.model,
          year: correction.year ?? "",
          ok: false,
          error: fetchError?.message ?? "Spot not found",
        });
        continue;
      }

      const make = correction.make.trim();
      const model = correction.model.trim();
      const year = (correction.year ?? spot.year ?? "").trim();

      const { stats, researched } = await resolveVehicle(make, model, year);
      const carSlug = vehicleSlugFrom({ make, model, year, color: spot.color, mods: spot.mods });

      const { error: updateError } = await supabase
        .from("spots")
        .update({
          car_slug: carSlug,
          make,
          model,
          year,
          rarity: stats.rarity,
          hp: stats.hp,
          zero_to_sixty: stats.zeroToSixty,
          top_speed: stats.topSpeed,
          engine: stats.engine,
          drivetrain: stats.drivetrain,
          price_usd: stats.price,
        })
        .eq("id", correction.spotId);

      if (updateError) {
        results.push({ spotId: correction.spotId, make, model, year, ok: false, error: updateError.message });
        continue;
      }

      results.push({ spotId: correction.spotId, make, model, year, ok: true });

      // File a freshly-researched model for AutoDex review, same as a
      // rename does. A duplicate pending record is rejected, which is fine.
      if (researched) {
        await supabase.from("car_submissions").insert({
          ...researched,
          submitted_by: spot.user_id,
          source_spot_id: correction.spotId,
          status: "pending",
        } as never);
      }
    }

    return jsonResponse({ results });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected error";
    console.error("[admin-fix-spot-identity]", message);
    return jsonResponse({ error: message }, { status: 500 });
  }
});
