/**
 * POST /functions/v1/backfill-spot-prices
 *
 * One-time (not scheduled) job: fills price_usd for every existing spot
 * across every account that predates the price feature. Prices by *distinct*
 * make/model pair rather than per spot -- many spotters catch the same
 * common models, so this is far cheaper than one AI call per caught car, and
 * matches how every other price in this app already works (a model's price
 * is the same for whoever caught it). The AutoDex library wins when it
 * already has a price for that pair; only a pair with no AutoDex price gets
 * a fresh AI estimate.
 *
 * Gated by the same CRON_SECRET as refresh-car-prices -- this is an
 * admin-triggered one-off, not reachable by a normal signed-in user.
 */
import { createClient } from "npm:@supabase/supabase-js@2";

import { handlePreflight, jsonResponse } from "../_shared/cors.ts";
import { matchKnownCar } from "../_shared/lib/carKnowledge.ts";
import { estimateCarPrice } from "../_shared/lib/priceEstimate.ts";

const CONCURRENCY = 8;

interface SpotGroup {
  make: string;
  model: string;
  year: string | null;
  rarity: string | null;
  hp: number | null;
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
    // One representative row per distinct (make, model) pair that still
    // needs a price -- its year/rarity/hp just give the AI estimate some
    // context when there's no AutoDex match to fall back on.
    const { data: rows, error } = await supabase
      .from("spots")
      .select("make, model, year, rarity, hp")
      .is("price_usd", null)
      .not("make", "is", null)
      .not("model", "is", null)
      .order("last_spotted_at", { ascending: false });
    if (error) throw new Error(error.message);

    const groups = new Map<string, SpotGroup>();
    for (const row of (rows ?? []) as SpotGroup[]) {
      const key = `${row.make}\u0000${row.model}`;
      if (!groups.has(key)) groups.set(key, row);
    }
    const groupList = [...groups.values()];

    let autodexMatched = 0;
    let aiEstimated = 0;
    let unresolved = 0;
    let spotsUpdated = 0;

    for (let i = 0; i < groupList.length; i += CONCURRENCY) {
      const batch = groupList.slice(i, i + CONCURRENCY);
      const results = await Promise.all(
        batch.map(async (group) => {
          const yearNumber = group.year ? Number(group.year) || null : null;
          const known = await matchKnownCar(group.make, group.model, yearNumber);
          let price = known?.price ?? null;
          const fromAutodex = price != null;
          if (price == null) {
            price = await estimateCarPrice({
              make: group.make,
              model: group.model,
              year: group.year,
              rarity: group.rarity,
              hp: group.hp,
            });
          }
          if (price == null) return { group, price: null, fromAutodex: false };
          return { group, price, fromAutodex };
        }),
      );

      for (const result of results) {
        if (result.price == null) {
          unresolved += 1;
          continue;
        }
        if (result.fromAutodex) autodexMatched += 1;
        else aiEstimated += 1;

        // Chaining .select(..., { head: true }) straight onto .update() turns
        // the request into something PostgREST treats as a plain HEAD read
        // -- the update values are never actually applied. Do the write and
        // the count as two separate calls instead.
        const { error: updateError } = await supabase
          .from("spots")
          .update({ price_usd: result.price })
          .is("price_usd", null)
          .eq("make", result.group.make)
          .eq("model", result.group.model);
        if (updateError) {
          console.error("[backfill-spot-prices] update failed", result.group, updateError.message);
          continue;
        }

        const { count } = await supabase
          .from("spots")
          .select("id", { count: "exact", head: true })
          .eq("make", result.group.make)
          .eq("model", result.group.model)
          .eq("price_usd", result.price);
        spotsUpdated += count ?? 0;
      }
    }

    return jsonResponse({
      distinctPairs: groupList.length,
      autodexMatched,
      aiEstimated,
      unresolved,
      spotsUpdated,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected error";
    console.error("[backfill-spot-prices]", message);
    return jsonResponse({ error: message }, { status: 500 });
  }
});
