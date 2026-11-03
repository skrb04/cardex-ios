/**
 * Ported from src/lib/carKnowledge.server.ts for the Supabase Edge Functions
 * runtime (Deno). Only the `@/lib/...` path-alias imports were rewritten to
 * plain relative imports; the logic is unchanged.
 *
 * Feeds the CarDex knowledge base (`public.cars`) into the photo scanner so the
 * AI recognises real models instead of guessing figures.
 *
 * Two jobs:
 *  1. `loadKnowledgeHints()` — a compact catalogue of known models injected into
 *     the scanner's system prompt.
 *  2. `matchKnownCar()` — after the AI names a car, snap its stats to the
 *     verified row for that model and year when one exists.
 */
import type { CarCardFact } from "./carFacts.ts";
import { createCarsReader, type CarFact, CAR_COLUMNS } from "./cars.ts";

/** Body-style and filler trim words that need not appear in the scanned name. */
const GENERIC_TRIM_WORDS = new Set([
  "base",
  "standard",
  "premium",
  "coupe",
  "sedan",
  "saloon",
  "hatchback",
  "hatch",
  "convertible",
  "cabriolet",
  "roadster",
  "wagon",
  "estate",
  "touring",
  "suv",
  "truck",
  "van",
  "door",
  "edition",
]);

const HINT_TTL_MS = 10 * 60 * 1000;
const ROW_TTL_MS = 30 * 60 * 1000;

let hintCache: { text: string; at: number } | null = null;
let rowCache: { rows: CarFact[]; at: number } | null = null;

/**
 * Drops the cached catalogue so a newly approved AutoDex record is matched by
 * the very next scan instead of waiting for the TTL to lapse.
 */
export function invalidateCarKnowledgeCache(): void {
  hintCache = null;
  rowCache = null;
}

async function loadRows(): Promise<CarFact[]> {
  if (rowCache && Date.now() - rowCache.at < ROW_TTL_MS) return rowCache.rows;

  const supabase = createCarsReader();
  const { data, error } = await supabase
    .from("cars")
    .select(CAR_COLUMNS)
    .eq("is_active", true)
    .order("make", { ascending: true })
    .limit(600);
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as unknown as CarFact[];
  rowCache = { rows, at: Date.now() };
  return rows;
}

function hintLine(car: CarFact): string {
  const years = car.year_end ? `${car.year_start}-${car.year_end}` : `${car.year_start}-present`;
  const name = [car.make, car.model, car.trim].filter(Boolean).join(" ");
  const bits = [
    car.generation ? `gen ${car.generation}` : null,
    car.engine,
    car.horsepower ? `${car.horsepower} hp` : null,
    car.zero_to_sixty_seconds ? `0-60 ${car.zero_to_sixty_seconds}s` : null,
    car.top_speed_mph ? `${car.top_speed_mph} mph` : null,
    car.drivetrain,
    car.rarity,
  ].filter(Boolean);
  return `${name} (${years}) — ${bits.join(", ")}`;
}

/**
 * The verified models the scanner knows cold. Returns an empty string when the
 * knowledge base is unreachable so a scan never fails because of it.
 */
export async function loadKnowledgeHints(): Promise<string> {
  if (hintCache && Date.now() - hintCache.at < HINT_TTL_MS) return hintCache.text;
  try {
    const rows = await loadRows();
    const text = rows.map(hintLine).join("\n");
    hintCache = { text, at: Date.now() };
    return text;
  } catch {
    return "";
  }
}

export interface KnownCarStats {
  make: string;
  model: string;
  rarity: string | null;
  hp: number | null;
  zeroToSixty: number | null;
  topSpeed: number | null;
  engine: string | null;
  drivetrain: string | null;
  price: number | null;
  previousPrice: number | null;
}

function normalise(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** "WRX" + trim "STI" -> "WRX STI", without repeating a trim already in the name. */
function displayModel(car: CarFact): string {
  const model = car.model.trim();
  const trim = car.trim?.trim();
  if (!trim) return model;
  const modelWords = normalise(model).split(" ").filter(Boolean);
  const trimWords = normalise(trim).split(" ").filter(Boolean);
  if (trimWords.every((word) => modelWords.includes(word))) return model;
  return `${model} ${trim}`;
}

function coversYear(car: CarFact, year: number | null): boolean {
  if (!year) return true;
  const end = car.year_end ?? new Date().getFullYear() + 1;
  return year >= car.year_start && year <= end;
}

/**
 * Scores every verified row against a scanned name. Scores on how much of the
 * scanned model text (including a trim like "STI" or a generation like "E92")
 * the row accounts for, and only considers rows inside the production years.
 */
async function scoreRows(
  make: string,
  model: string,
  year: number | null,
): Promise<{ car: CarFact; score: number; quality: number }[]> {
  let rows: CarFact[];
  try {
    rows = await loadRows();
  } catch {
    return [];
  }

  const wantMake = normalise(make);
  const wantModel = normalise(model);
  if (!wantMake || !wantModel) return [];

  const modelWords = wantModel.split(" ").filter(Boolean);
  const scored: { car: CarFact; score: number; quality: number }[] = [];

  for (const car of rows) {
    const rowMake = normalise(car.make);
    if (rowMake !== wantMake && !wantMake.includes(rowMake) && !rowMake.includes(wantMake))
      continue;
    if (!coversYear(car, year)) continue;

    const trimWords = normalise(car.trim ?? "")
      .split(" ")
      .filter(Boolean);
    const rowText = normalise([car.model, car.trim, car.generation].filter(Boolean).join(" "));
    const rowWords = rowText.split(" ").filter(Boolean);
    const baseModel = normalise(car.model);
    // The scanned text must at least mention the base model name.
    const mentionsModel =
      wantModel.includes(baseModel) ||
      baseModel.split(" ").every((word) => modelWords.includes(word));
    if (!mentionsModel) continue;

    // A named performance trim ("Type R", "STI", "Si") must actually be in the
    // scanned name — a plain "Civic" is not a Civic Type R. Version-style trims
    // ("3.0", "2.0T", "Base") are fine to fill in.
    const distinctiveTrim = trimWords.filter(
      (word) => !/^\d/.test(word) && !GENERIC_TRIM_WORDS.has(word),
    );
    const baseModelWords = baseModel.split(" ").filter(Boolean);
    const trimMissing = distinctiveTrim.some(
      (word) => !modelWords.includes(word) && !baseModelWords.includes(word),
    );
    if (trimMissing) continue;

    const overlap = rowWords.filter((word) => modelWords.includes(word)).length;
    const extras = rowWords.filter((word) => !modelWords.includes(word)).length;
    let score = overlap * 3 - extras;
    if (rowText === wantModel) score += 6;
    if (year) score += 1;

    // 0-1 reading of how completely the row accounts for the scanned name.
    // Judge completeness on the words that actually distinguish the model:
    // duplicates, filler body-style words and generation codes don't count.
    const generationWords = new Set(
      normalise(car.generation ?? "")
        .split(" ")
        .filter(Boolean),
    );
    const significant = [...new Set(rowWords)].filter(
      (word) => !generationWords.has(word) && !GENERIC_TRIM_WORDS.has(word),
    );
    const significantHits = significant.filter((word) => modelWords.includes(word)).length;
    let quality = significant.length > 0 ? significantHits / significant.length : 0;
    if (rowText === wantModel) quality = 1;
    if (year) quality += 0.05;
    quality = Math.max(0, Math.min(1, quality));

    scored.push({ car, score, quality });
  }

  return scored.sort((a, b) => b.score - a.score);
}

export async function matchKnownCar(
  make: string,
  model: string,
  year: number | null,
): Promise<KnownCarStats | null> {
  const best = (await scoreRows(make, model, year))[0];
  if (!best) return null;
  const car = best.car;
  return {
    make: car.make,
    model: displayModel(car),
    rarity: car.rarity,
    hp: car.horsepower,
    zeroToSixty: car.zero_to_sixty_seconds,
    topSpeed: car.top_speed_mph,
    engine: car.engine,
    drivetrain: car.drivetrain,
    price: car.price_usd,
    previousPrice: car.previous_price_usd,
  };
}

/** Maps a knowledge row into the client-safe card shape. */
export function toCardFact(car: CarFact): CarCardFact {
  return {
    id: car.id,
    make: car.make,
    model: car.model,
    generation: car.generation,
    trim: car.trim,
    yearStart: car.year_start,
    yearEnd: car.year_end,
    bodyStyle: car.body_style,
    engine: car.engine,
    cylinderCount: car.cylinder_count,
    aspiration: car.aspiration,
    drivetrain: car.drivetrain,
    transmission: car.transmission,
    fuelType: car.fuel_type,
    country: car.country_of_origin,
    rarity: car.rarity,
    hp: car.horsepower,
    zeroToSixty: car.zero_to_sixty_seconds,
    topSpeed: car.top_speed_mph,
    price: car.price_usd,
    previousPrice: car.previous_price_usd,
    imageUrl: car.image_url,
    description: car.description,
    sourceName: car.source_name,
    sourceUrl: car.source_url,
  };
}

/**
 * The AutoDex records that could be the scanned car, each with a 0-100
 * confidence blending the AI's own certainty with how well the record matches
 * the name it reported.
 */
export async function findCarCandidates(
  make: string,
  model: string,
  year: number | null,
  aiConfidence: number,
  limit = 5,
): Promise<{ fact: CarCardFact; confidence: number; year: number | null }[]> {
  const scored = await scoreRows(make, model, year);
  return scored.slice(0, limit).map(({ car, quality }, index) => {
    const inRange = coversYear(car, year) && year !== null;
    const blended = 0.6 * quality + 0.4 * Math.max(0, Math.min(1, aiConfidence));
    let confidence = Math.round(Math.min(100, blended * 100 + (inRange ? 4 : 0)));
    // Only the best match may read as a strong match; the rest are alternatives.
    if (index > 0) confidence = Math.min(confidence, 84);
    return {
      fact: toCardFact(car),
      confidence,
      year: year && coversYear(car, year) ? year : car.year_start,
    };
  });
}
