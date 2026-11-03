/**
 * POST /functions/v1/refresh-car-prices
 *
 * Re-estimates the current price_usd for every active row in public.cars,
 * once a day, via a text-only OpenAI call (no photo -- just the model's own
 * identity). Model-level, not per-user: a car's price applies to every
 * spotter who's caught it, so this is the one job that keeps every saved
 * card's "Value" section current without re-pricing the same model once per
 * owner.
 *
 * Not reachable by a normal signed-in user -- only a caller presenting the
 * CRON_SECRET (set via `supabase secrets set CRON_SECRET=...` and referenced
 * from a pg_cron + pg_net schedule) can trigger this. See the migration
 * notes for the one-time, not-git-tracked SQL that wires up the schedule.
 */
import { createClient } from "npm:@supabase/supabase-js@2";

import { handlePreflight, jsonResponse } from "../_shared/cors.ts";
import { callOpenAIChat, OpenAIError } from "../_shared/openai.ts";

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

async function estimatePrice(car: CarRow): Promise<number | null> {
  const years = car.year_end ? `${car.year_start}-${car.year_end}` : `${car.year_start}-present`;
  const name = [car.make, car.model, car.generation, car.trim].filter(Boolean).join(" ");

  let payload;
  try {
    payload = await callOpenAIChat({
      // Cheaper, non-vision model -- this is a plain text lookup, not a photo
      // identification, so there's no reason to pay for gpt-4o's vision tier here.
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content:
            "You estimate approximate current car prices in whole US dollars for a car-collecting app. " +
            "Give the original MSRP for a model still sold new or recent enough that one is meaningful, " +
            "or a reasonable current used/collector market value for an older or discontinued model. " +
            "Always give your best estimate -- never refuse, and never answer with 0 unless the vehicle " +
            "is entirely unknown to you.",
        },
        {
          role: "user",
          content: `${name} (${years})${car.rarity ? `, rarity tier: ${car.rarity}` : ""}${car.horsepower ? `, ${car.horsepower} hp` : ""}. What is this car worth today, in US dollars?`,
        },
      ],
      tools: [
        {
          type: "function",
          function: {
            name: "report_price",
            description: "Report the car's estimated current price in US dollars.",
            parameters: {
              type: "object",
              additionalProperties: false,
              properties: { price_usd: { type: "number" } },
              required: ["price_usd"],
            },
          },
        },
      ],
      tool_choice: { type: "function", function: { name: "report_price" } },
    });
  } catch (err) {
    if (err instanceof OpenAIError) {
      console.error("[refresh-car-prices]", car.id, name, err.message);
      return null;
    }
    throw err;
  }

  const args = payload.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
  if (!args) return null;
  const parsed = JSON.parse(args) as { price_usd?: number };
  const price = parsed.price_usd;
  return typeof price === "number" && Number.isFinite(price) && price > 0 ? Math.round(price) : null;
}

async function runBatch(cars: CarRow[], supabase: ReturnType<typeof createClient>) {
  let updated = 0;
  let failed = 0;
  for (let i = 0; i < cars.length; i += CONCURRENCY) {
    const batch = cars.slice(i, i + CONCURRENCY);
    const results = await Promise.all(
      batch.map(async (car) => {
        const price = await estimatePrice(car);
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
    return jsonResponse({ checked: cars?.length ?? 0, updated, failed });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected error";
    console.error("[refresh-car-prices]", message);
    return jsonResponse({ error: message }, { status: 500 });
  }
});
