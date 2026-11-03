/**
 * Ported as-is from src/lib/carFacts.ts for the Supabase Edge Functions
 * runtime (Deno). Only the `@/lib/...` path-alias import was rewritten to a
 * plain relative import; the logic is unchanged.
 *
 * Client-safe shapes and helpers for the AutoDex knowledge base (`public.cars`).
 */
import { buildCarSpec, type CarSpec } from "./carCatalog.ts";

export interface CarCardFact {
  id: string;
  make: string;
  model: string;
  generation: string | null;
  trim: string | null;
  yearStart: number;
  yearEnd: number | null;
  bodyStyle: string | null;
  engine: string | null;
  cylinderCount: number | null;
  aspiration: string | null;
  drivetrain: string | null;
  transmission: string | null;
  fuelType: string | null;
  country: string | null;
  rarity: string | null;
  hp: number | null;
  zeroToSixty: number | null;
  topSpeed: number | null;
  price: number | null;
  previousPrice: number | null;
  imageUrl: string | null;
  description: string | null;
  sourceName: string;
  sourceUrl: string;
}

/** One suggestion the spotter can pick and confirm. */
export interface CarCandidate {
  key: string;
  /** 0-100. */
  confidence: number;
  /** Where the suggestion came from. */
  source: "autodex" | "ai";
  /** The AutoDex record behind an `autodex` suggestion. */
  fact: CarCardFact | null;
  /** The card that will be saved if this suggestion is confirmed. */
  car: CarSpec;
}

export type ConfidenceTier = "strong" | "possible" | "low";

export const LOW_CONFIDENCE_MESSAGE =
  "I'm not confident enough to identify this car. Try a clearer photo showing the front, rear, side profile, badge, headlights, taillights, or grille.";

export function confidenceTier(confidence: number): ConfidenceTier {
  if (confidence >= 85) return "strong";
  if (confidence >= 65) return "possible";
  return "low";
}

export function confidenceLabel(confidence: number): string {
  const tier = confidenceTier(confidence);
  if (tier === "strong") return "Strong match";
  if (tier === "possible") return "Possible match — confirm details";
  return "Low confidence — suggestion only";
}

/** "WRX" + trim "STI" -> "WRX STI", without repeating a trim already in the name. */
export function carFactModel(fact: CarCardFact): string {
  const model = fact.model.trim();
  const trim = fact.trim?.trim();
  if (!trim) return model;
  const words = (value: string) =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .split(" ")
      .filter(Boolean);
  const modelWords = words(model);
  if (words(trim).every((word) => modelWords.includes(word))) return model;
  return `${model} ${trim}`;
}

export function carFactYears(fact: CarCardFact): string {
  return fact.yearEnd ? `${fact.yearStart}–${fact.yearEnd}` : `${fact.yearStart}–present`;
}

/** Builds the card that gets saved when a spotter confirms an AutoDex record. */
export function carFactToSpec(
  fact: CarCardFact,
  extra: { year?: string | null; color?: string | null; mods?: string | null } = {},
): CarSpec {
  const year = (extra.year ?? "").trim() || String(fact.yearStart);
  return buildCarSpec({
    make: fact.make,
    model: carFactModel(fact),
    year,
    color: extra.color ?? null,
    mods: extra.mods ?? null,
    rarity: fact.rarity,
    hp: fact.hp,
    zeroToSixty: fact.zeroToSixty,
    topSpeed: fact.topSpeed,
    engine: fact.engine,
    drivetrain: fact.drivetrain,
    price: fact.price,
    previousPrice: fact.previousPrice,
    registryVerified: true,
    keepNames: true,
  });
}
