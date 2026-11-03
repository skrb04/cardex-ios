/**
 * POST /functions/v1/refresh-car-prices
 *
 * Re-estimates the current price_usd for every active row in public.cars,
 * once a day, via a text-only OpenAI call (no photo -- just the model's own
 * identity). Model-level, not per-user: a car's price applies to every
 * spotter who's caught it.
 *
 * Re-pricing public.cars alone would never actually reach anyone's garage,
 * though -- a saved spot's price_usd is its own column, copied in once at
 * catch time, so it stays frozen there forever unless something writes to
 * it again. The second half of this job is what keeps it live: for every
 * distinct (make, model) pair across every account, it re-matches against
 * the AutoDex library (now carrying today's fresh prices) and pushes the
 * current price onto every matching spot. The price_usd trigger on spots
 * shifts the old value into previous_price_usd whenever it actually
 * changes, so the trend arrow updates itself with no extra code here --
 * same as a manual rescan, just running for everyone at once.
 *
 * A model with no AutoDex match is left alone; its spots stay priced at
 * whatever they were given at catch time (or a later rescan) until one
 * exists.
 *
 * Not reachable by a normal signed-in user -- only a caller presenting the
 * CRON_SECRET (set via `supabase secrets set CRON_SECRET=...` and referenced
 * from a pg_cron + pg_net schedule) can trigger this. See the migration
 * notes for the one-time, not-git-tracked SQL that wires up the schedule.
 */
import { createClient } from "npm:@supabase/supabase-js@2";

import { handlePreflight, jsonResponse } from "../_shared/cors.ts";
import { matchKnownCar } from "../_shared/lib/carKnowledge.ts";
import { estimateCarPrice } from "../_shared/lib/priceEstimate.ts";

/** How many distinct spot (make, model) pairs get re-matched concurrently. */
const SPOT_CONCURRENCY = 8;

interface SpotGroup {
  make: string;
  model: string;
  year: string | null;
}

/** How many cars get re-priced concurrently -- keeps total run time well under the function timeout regardless of how large the AutoDex grows. */
const CONCURRENCY = 8;

interface CarRow {
  id: string;
  make: string;
  model: string;
  generation: string | null;
  trim: string | null;
  year_start: number;
  year_end: number | null;
  rarity: string | null;
  horsepower: number | null;
}

async function runBatch(cars: CarRow[], supabase: ReturnType<typeof createClient>) {
  let updated = 0;
  let failed = 0;
  for (let i = 0; i < cars.length; i += CONCURRENCY) {
    const batch = cars.slice(i, i + CONCURRENCY);
    const results = await Promise.all(
      batch.map(async (car) => {
        const yearRange = car.year_end
          ? `${car.year_start}-${car.year_end}`
          : `${car.year_start}-present`;
        const price = await estimateCarPrice({
          make: car.make,
          model: car.model,
          generation: car.generation,
          trim: car.trim,
          yearRange,
          rarity: car.rarity,
          hp: car.horsepower,
        });
        if (price == null) return false;
        const { error } = await supabase
          .from("cars")
          .update({ price_usd: price })
          .eq("id", car.id);
        return !error;
      }),
    );
    for (const ok of results) ok ? (updated += 1) : (failed += 1);
  }
  return { updated, failed };
}

/**
 * Re-matches every distinct (make, model) pair that's been caught by anyone
 * against the just-refreshed AutoDex library, and pushes the current price
 * onto every spot that shares that pair -- see the file header for why this
 * is the step that actually makes a saved card's value (and trend arrow)
 * move on its own.
 */
async function propagateToSpots(supabase: ReturnType<typeof createClient>) {
  const { data: rows, error } = await supabase
    .from("spots")
    .select("make, model, year")
    .not("make", "is", null)
    .not("model", "is", null);
  if (error) throw new Error(error.message);

  const groups = new Map<string, SpotGroup>();
  for (const row of (rows ?? []) as SpotGroup[]) {
    const key = `${row.make}\u0000${row.model}`;
    if (!groups.has(key)) groups.set(key, row);
  }
  const groupList = [...groups.values()];

  let matched = 0;
  let pushed = 0;

  for (let i = 0; i < groupList.length; i += SPOT_CONCURRENCY) {
    const batch = groupList.slice(i, i + SPOT_CONCURRENCY);
    const results = await Promise.all(
      batch.map(async (group) => {
        const yearNumber = group.year ? Number(group.year) || null : null;
        const known = await matchKnownCar(group.make, group.model, yearNumber);
        return { group, price: known?.price ?? null };
      }),
    );

    for (const result of results) {
      if (result.price == null) continue;
      matched += 1;
      const { error: updateError } = await supabase
        .from("spots")
        .update({ price_usd: result.price })
        .eq("make", result.group.make)
        .eq("model", result.group.model);
      if (updateError) {
        console.error("[refresh-car-prices] spot push failed", result.group, updateError.message);
        continue;
      }
      pushed += 1;
    }
  }

  return { distinctPairs: groupList.length, matched, pushed };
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
    const { data: cars, error } = await supabase
      .from("cars")
      .select("id, make, model, generation, trim, year_start, year_end, rarity, horsepower")
      .eq("is_active", true);
    if (error) throw new Error(error.message);

    const { updated, failed } = await runBatch((cars ?? []) as CarRow[], supabase);
    const { distinctPairs, matched, pushed } = await propagateToSpots(supabase);
    return jsonResponse({
      checked: cars?.length ?? 0,
      updated,
      failed,
      spotPairs: distinctPairs,
      spotsMatched: matched,
      spotsPushed: pushed,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected error";
    console.error("[refresh-car-prices]", message);
    return jsonResponse({ error: message }, { status: 500 });
  }
});
