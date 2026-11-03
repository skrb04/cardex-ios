/**
 * Shared query layer for the CarDex knowledge base (`public.cars`).
 *
 * The table stores facts about vehicle *models* (a year range, generation and
 * trim) — never an individual real-world vehicle. Every row carries the source
 * it was verified against so the app and the AI Car Guide can cite it.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

export type CarsClient = SupabaseClient<Database>;

export type CarFact = Omit<Database["public"]["Tables"]["cars"]["Row"], "search_vector">;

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

export interface CarFilters {
  /** Free-text search across every descriptive column. */
  q?: string | undefined;
  make?: string | undefined;
  model?: string | undefined;
  /** Any model whose production range covers these years. */
  yearFrom?: number | undefined;
  yearTo?: number | undefined;
  bodyStyle?: string | undefined;
  hpMin?: number | undefined;
  hpMax?: number | undefined;
  drivetrain?: string | undefined;
  fuelType?: string | undefined;
  country?: string | undefined;
  rarity?: string | undefined;
  cylinderCount?: number | undefined;
  aspiration?: string | undefined;
  limit?: number | undefined;
}

/** A publishable-key client for reading the public `cars` table. */
export function createCarsReader(): CarsClient {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("The car database is not configured yet.");

  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) {
          headers.delete("Authorization");
        }
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

/** Runs a filtered / full-text search over the model facts table. */
export async function queryCars(supabase: CarsClient, filters: CarFilters): Promise<CarFact[]> {
  let query = supabase.from("cars").select(CAR_COLUMNS).eq("is_active", true);

  const q = filters.q?.trim();
  if (q) query = query.textSearch("search_vector", q, { type: "websearch", config: "english" });
  if (filters.make) query = query.ilike("make", `%${filters.make}%`);
  if (filters.model) query = query.ilike("model", `%${filters.model}%`);
  if (filters.bodyStyle) query = query.eq("body_style", filters.bodyStyle);
  if (filters.drivetrain) query = query.eq("drivetrain", filters.drivetrain);
  if (filters.fuelType) query = query.eq("fuel_type", filters.fuelType);
  if (filters.country) query = query.eq("country_of_origin", filters.country);
  if (filters.rarity) query = query.eq("rarity", filters.rarity);
  if (filters.aspiration) query = query.eq("aspiration", filters.aspiration);
  if (typeof filters.cylinderCount === "number") {
    query = query.eq("cylinder_count", filters.cylinderCount);
  }
  if (typeof filters.hpMin === "number") query = query.gte("horsepower", filters.hpMin);
  if (typeof filters.hpMax === "number") query = query.lte("horsepower", filters.hpMax);
  if (typeof filters.yearTo === "number") query = query.lte("year_start", filters.yearTo);
  if (typeof filters.yearFrom === "number") {
    // A model still in production has no end year, so it covers every later year.
    query = query.or(`year_end.is.null,year_end.gte.${filters.yearFrom}`);
  }

  const { data, error } = await query
    .order("make", { ascending: true })
    .order("model", { ascending: true })
    .order("year_start", { ascending: false })
    .limit(Math.min(filters.limit ?? 60, 200));

  if (error) throw new Error(error.message);
  return data ?? [];
}

export interface CarFilterOptions {
  makes: string[];
  models: string[];
  bodyStyles: string[];
  drivetrains: string[];
  fuelTypes: string[];
  countries: string[];
  rarities: string[];
  cylinderCounts: number[];
  aspirations: string[];
  yearRange: { min: number; max: number };
  hpRange: { min: number; max: number };
}

/** Every value that currently exists in the library, for the filter controls. */
export async function loadCarFilterOptions(supabase: CarsClient): Promise<CarFilterOptions> {
  const { data, error } = await supabase
    .from("cars")
    .select(
      "make, model, body_style, drivetrain, fuel_type, country_of_origin, rarity, cylinder_count, aspiration, year_start, year_end, horsepower",
    )
    .eq("is_active", true)
    .limit(2000);
  if (error) throw new Error(error.message);

  const rows = data ?? [];
  const unique = (values: (string | null)[]) =>
    [...new Set(values.filter((value): value is string => Boolean(value)))].sort();

  const years = rows.flatMap((row) => [row.year_start, row.year_end ?? new Date().getFullYear()]);
  const hp = rows.map((row) => row.horsepower ?? 0).filter((value) => value > 0);

  return {
    makes: unique(rows.map((row) => row.make)),
    models: unique(rows.map((row) => row.model)),
    bodyStyles: unique(rows.map((row) => row.body_style)),
    drivetrains: unique(rows.map((row) => row.drivetrain)),
    fuelTypes: unique(rows.map((row) => row.fuel_type)),
    countries: unique(rows.map((row) => row.country_of_origin)),
    rarities: ["Common", "Uncommon", "Rare", "Exotic", "Legendary"].filter((rarity) =>
      rows.some((row) => row.rarity === rarity),
    ),
    cylinderCounts: [...new Set(rows.map((row) => row.cylinder_count ?? 0))].sort((a, b) => a - b),
    aspirations: ASPIRATIONS.filter((value) => rows.some((row) => row.aspiration === value)),
    yearRange: {
      min: years.length ? Math.min(...years) : 1950,
      max: years.length ? Math.max(...years) : new Date().getFullYear(),
    },
    hpRange: { min: hp.length ? Math.min(...hp) : 0, max: hp.length ? Math.max(...hp) : 1500 },
  };
}

/** Compact, citation-carrying text the AI Car Guide reads instead of guessing. */
export function carFactToBrief(car: CarFact): string {
  const years = car.year_end ? `${car.year_start}-${car.year_end}` : `${car.year_start}-present`;
  const parts = [
    `MODEL RANGE: ${car.make} ${car.model}${car.generation ? ` (${car.generation})` : ""}${car.trim ? ` ${car.trim}` : ""}, ${years}`,
    car.body_style ? `body: ${car.body_style}` : null,
    car.engine ? `engine: ${car.engine}` : null,
    car.displacement_liters ? `displacement: ${car.displacement_liters}L` : null,
    car.cylinder_count ? `cylinders: ${car.cylinder_count}` : null,
    car.aspiration ? `aspiration: ${car.aspiration}` : null,
    car.horsepower ? `hp: ${car.horsepower}` : null,
    car.torque_lb_ft ? `torque: ${car.torque_lb_ft} lb-ft` : null,
    car.drivetrain ? `drivetrain: ${car.drivetrain}` : null,
    car.transmission ? `transmission: ${car.transmission}` : null,
    car.fuel_type ? `fuel: ${car.fuel_type}` : null,
    car.country_of_origin ? `origin: ${car.country_of_origin}` : null,
    car.top_speed_mph ? `top speed: ${car.top_speed_mph} mph` : null,
    car.zero_to_sixty_seconds ? `0-60: ${car.zero_to_sixty_seconds}s` : null,
    car.rarity ? `rarity: ${car.rarity}` : null,
    car.description ? `about: ${car.description}` : null,
    car.fun_facts.length ? `fun facts: ${car.fun_facts.join(" | ")}` : null,
    `source: ${car.source_name} <${car.source_url}>`,
    `verified: ${new Date(car.last_verified_at).toISOString().slice(0, 10)}`,
  ];
  return parts.filter(Boolean).join("; ");
}
