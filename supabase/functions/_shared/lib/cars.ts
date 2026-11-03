/**
 * Ported from src/lib/cars.server.ts for the Supabase Edge Functions runtime
 * (Deno).
 *
 * Deviation from a straight line-for-line port: the original file imports the
 * app's generated `Database` type (from `@/integrations/supabase/types`, a
 * large file outside `supabase/functions/`) to type the Supabase client and
 * exposes a full query/filter layer (`queryCars`, `loadCarFilterOptions`,
 * `carFactToBrief`, `CarFilters`) used by other, unrelated web routes. Only
 * `createCarsReader`, `CarFact`, `CAR_COLUMNS` and `ASPIRATIONS` are actually
 * needed by identify/research/stats, so this port keeps those four (with a
 * hand-written `CarFact` interface matching `CAR_COLUMNS` instead of deriving
 * it from `Database`) and drops the rest. `createCarsReader`'s logic —
 * including its `sb_`-prefixed-key fetch shim — is otherwise unchanged, and
 * now reads `SUPABASE_URL` / `SUPABASE_ANON_KEY`, the env vars Supabase
 * auto-injects into every edge function (the web app's equivalents are
 * `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY`).
 */
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

export type CarsClient = SupabaseClient;

/** One row of the `public.cars` table (every readable column except the internal search index). */
export interface CarFact {
  id: string;
  make: string;
  model: string;
  generation: string | null;
  trim: string | null;
  year_start: number;
  year_end: number | null;
  body_style: string | null;
  engine: string | null;
  displacement_liters: number | null;
  cylinder_count: number | null;
  aspiration: string | null;
  horsepower: number | null;
  torque_lb_ft: number | null;
  drivetrain: string | null;
  transmission: string | null;
  fuel_type: string | null;
  country_of_origin: string | null;
  top_speed_mph: number | null;
  zero_to_sixty_seconds: number | null;
  rarity: string | null;
  price_usd: number | null;
  previous_price_usd: number | null;
  description: string | null;
  fun_facts: string[];
  image_url: string | null;
  source_name: string;
  source_url: string;
  last_verified_at: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

/** Every readable column except the internal search index. */
export const CAR_COLUMNS =
  "id, make, model, generation, trim, year_start, year_end, body_style, engine, displacement_liters, cylinder_count, aspiration, horsepower, torque_lb_ft, drivetrain, transmission, fuel_type, country_of_origin, top_speed_mph, zero_to_sixty_seconds, rarity, price_usd, previous_price_usd, description, fun_facts, image_url, source_name, source_url, last_verified_at, is_active, created_at, updated_at";

export const ASPIRATIONS = [
  "Naturally Aspirated",
  "Turbocharged",
  "Twin-Turbocharged",
  "Supercharged",
  "Hybrid",
  "Electric",
] as const;

function isNewSupabaseApiKey(value: string): boolean {
  return value.startsWith("sb_");
}

function createSupabaseFetch(supabaseKey: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(init?.headers);
    if (isNewSupabaseApiKey(supabaseKey) && headers.get("Authorization") === `Bearer ${supabaseKey}`) {
      headers.delete("Authorization");
    }
    headers.set("apikey", supabaseKey);
    return fetch(input, { ...init, headers });
  };
}

/** A publishable/anon-key client for reading the public `cars` table (RLS already allows public SELECT on `is_active` rows). */
export function createCarsReader(): CarsClient {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !key) throw new Error("The car database is not configured yet.");

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: createSupabaseFetch(key) },
  });
}
