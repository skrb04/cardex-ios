import { RARITY_ORDER, type Rarity } from "./carCatalog";

/**
 * Rough market value estimate used only to break ties between two cars of the
 * same rarity (for example when picking the Car of the Day). These are ballpark
 * figures derived from rarity, power and brand tier — never quoted as real
 * prices anywhere in the app.
 */
const RARITY_BASE: Record<Rarity, number> = {
  Common: 24000,
  Uncommon: 42000,
  Rare: 95000,
  Exotic: 280000,
  Legendary: 850000,
};

const BRAND_TIER: Record<string, number> = {
  bugatti: 6,
  koenigsegg: 6,
  pagani: 6,
  rimac: 5,
  ferrari: 3.2,
  lamborghini: 3.1,
  mclaren: 2.9,
  "aston martin": 2.4,
  bentley: 2.6,
  "rolls-royce": 3.4,
  porsche: 1.9,
  maserati: 1.6,
  lotus: 1.4,
  "mercedes-benz": 1.35,
  "mercedes-amg": 1.5,
  bmw: 1.3,
  audi: 1.25,
  lexus: 1.2,
  cadillac: 1.15,
  jaguar: 1.15,
  "land rover": 1.3,
  tesla: 1.15,
  lucid: 1.3,
  rivian: 1.2,
  polestar: 1.1,
  volvo: 1.05,
  acura: 1.05,
  genesis: 1.05,
  infiniti: 1,
};

export function rarityRank(rarity: Rarity) {
  return RARITY_ORDER.indexOf(rarity);
}

export function estimateValue(car: {
  make: string;
  rarity: Rarity;
  hp: number;
  year?: string | number | null;
}): number {
  const base = RARITY_BASE[car.rarity] ?? 30000;
  const tier = BRAND_TIER[car.make.trim().toLowerCase()] ?? 1;
  const power = Math.max(0, car.hp - 150) * 260;
  let value = (base + power) * tier;

  // Age adjustment: newer cars hold more value, while genuinely old cars of the
  // rarer tiers gain a modest collector premium instead of depreciating.
  const year = Number(String(car.year ?? "").slice(0, 4));
  if (Number.isFinite(year) && year > 1900) {
    const age = Math.max(0, new Date().getFullYear() - year);
    const collectible = rarityRank(car.rarity) >= 3;
    if (collectible && age >= 25) {
      value *= 1 + Math.min(0.6, (age - 25) * 0.02);
    } else {
      value *= Math.max(0.28, Math.pow(0.94, Math.min(age, 30)));
    }
  }

  return Math.round(value / 500) * 500;
}

/**
 * The price a card is worth. A real researched market quote always wins; the
 * rarity-based estimate is only a fallback until the quote arrives.
 */
export function priceFor(
  car: { make: string; rarity: Rarity; hp: number; year?: string | number | null },
  priceUsd?: number | null,
): number {
  return priceUsd && priceUsd > 0 ? priceUsd : estimateValue(car);
}

/**
 * Ranking score used for Car of the Day: real market price carries the weight,
 * with rarity as a multiplier, so an expensive card can out-rank a rarer but
 * cheaper one.
 */
export function carScore(
  car: {
    make: string;
    rarity: Rarity;
    hp: number;
    year?: string | number | null;
  },
  priceUsd?: number | null,
): number {
  return priceFor(car, priceUsd) * (1 + rarityRank(car.rarity) * 0.35);
}

/**
 * The only price shown in the UI: a researched real market figure. When a car
 * has not been researched yet we say so instead of showing a made-up estimate.
 */
export function formatMarketPrice(priceUsd?: number | null): string {
  return priceUsd && priceUsd > 0 ? formatValue(priceUsd, true) : "Pricing…";
}

/** `exact` = a real market quote, so it is shown without the "~" hedge. */
export function formatValue(value: number, exact = false) {
  const tilde = exact ? "" : "~";
  if (value >= 1_000_000) {
    const millions = value / 1_000_000;
    return `${tilde}$${millions >= 10 ? Math.round(millions) : millions.toFixed(1)}M`;
  }
  if (value >= 1000) return `${tilde}$${Math.round(value / 1000)}k`;
  return `${tilde}$${Math.round(value)}`;
}
