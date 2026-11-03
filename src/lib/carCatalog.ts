import { lookupSpec } from "./vehicleSpecs";
import { resolveWheels, type WheelInfo } from "./wheelSpecs";

export type Rarity = "Common" | "Uncommon" | "Rare" | "Exotic" | "Legendary";

export interface CarSpec {
  slug: string;
  make: string;
  model: string;
  year: string;
  /** Paint colour of the individual car that was spotted. */
  color?: string | undefined;
  /** Notable modifications / distinctive look of this individual car. */
  mods?: string | undefined;
  rarity: Rarity;
  /** Horsepower — the card's HP stat */
  hp: number;
  /** 0-60 mph in seconds */
  zeroToSixty: number;
  /** Top speed in mph */
  topSpeed: number;
  engine: string;
  drivetrain: string;
  /**
   * Approximate price in USD — new MSRP for a current model, typical market
   * value for an older or limited-run one. null/undefined when no source has
   * ever priced this exact card; the UI just omits the line rather than
   * showing a guess dressed up as a real figure.
   */
  price?: number | null | undefined;
  /** Whatever `price` held right before its most recent change — lets the UI show a trend arrow. null until there have been two real prices to compare. */
  previousPrice?: number | null | undefined;
  /** Where the numbers came from: the reference spec database or an estimate. */
  statsSource?: "database" | "estimated" | undefined;
  /** True when make/model were confirmed against the vehicle registry. */
  registryVerified?: boolean | undefined;
  /** Factory wheel diameter and tyre size. */
  wheels?: WheelInfo | undefined;
}

export const RARITY_ORDER: Rarity[] = ["Common", "Uncommon", "Rare", "Exotic", "Legendary"];

export const RARITY_META: Record<Rarity, { token: string; label: string; blurb: string }> = {
  Common: {
    token: "rarity-common",
    label: "Common",
    blurb: "Everywhere you look. Still counts.",
  },
  Uncommon: {
    token: "rarity-uncommon",
    label: "Uncommon",
    blurb: "A good day's find on a normal street.",
  },
  Rare: {
    token: "rarity-rare",
    label: "Rare",
    blurb: "Heads turn. Phones come out.",
  },
  Exotic: {
    token: "rarity-exotic",
    label: "Exotic",
    blurb: "Six figures rolling past you.",
  },
  Legendary: {
    token: "rarity-legendary",
    label: "Legendary",
    blurb: "You will tell people about this for years.",
  },
};

export const CAR_CATALOG: CarSpec[] = [
  // ---------- Common ----------
  {
    slug: "toyota-corolla",
    make: "Toyota",
    model: "Corolla",
    year: "2020",
    rarity: "Common",
    hp: 169,
    zeroToSixty: 8.2,
    topSpeed: 118,
    engine: "2.0L inline-4",
    drivetrain: "FWD",
  },
  {
    slug: "honda-civic",
    make: "Honda",
    model: "Civic",
    year: "2021",
    rarity: "Common",
    hp: 158,
    zeroToSixty: 8.0,
    topSpeed: 125,
    engine: "2.0L inline-4",
    drivetrain: "FWD",
  },
  {
    slug: "toyota-camry",
    make: "Toyota",
    model: "Camry",
    year: "2021",
    rarity: "Common",
    hp: 203,
    zeroToSixty: 7.6,
    topSpeed: 135,
    engine: "2.5L inline-4",
    drivetrain: "FWD",
  },
  {
    slug: "honda-crv",
    make: "Honda",
    model: "CR-V",
    year: "2020",
    rarity: "Common",
    hp: 190,
    zeroToSixty: 7.8,
    topSpeed: 124,
    engine: "1.5L turbo inline-4",
    drivetrain: "AWD",
  },
  {
    slug: "ford-f150",
    make: "Ford",
    model: "F-150",
    year: "2021",
    rarity: "Common",
    hp: 400,
    zeroToSixty: 6.0,
    topSpeed: 107,
    engine: "5.0L V8",
    drivetrain: "4WD",
  },
  {
    slug: "nissan-altima",
    make: "Nissan",
    model: "Altima",
    year: "2020",
    rarity: "Common",
    hp: 188,
    zeroToSixty: 7.9,
    topSpeed: 130,
    engine: "2.5L inline-4",
    drivetrain: "FWD",
  },
  {
    slug: "chevrolet-silverado",
    make: "Chevrolet",
    model: "Silverado 1500",
    year: "2021",
    rarity: "Common",
    hp: 355,
    zeroToSixty: 6.4,
    topSpeed: 112,
    engine: "5.3L V8",
    drivetrain: "4WD",
  },
  {
    slug: "vw-golf",
    make: "Volkswagen",
    model: "Golf",
    year: "2019",
    rarity: "Common",
    hp: 147,
    zeroToSixty: 8.3,
    topSpeed: 126,
    engine: "1.4L turbo inline-4",
    drivetrain: "FWD",
  },
  {
    slug: "hyundai-elantra",
    make: "Hyundai",
    model: "Elantra",
    year: "2021",
    rarity: "Common",
    hp: 147,
    zeroToSixty: 8.4,
    topSpeed: 120,
    engine: "2.0L inline-4",
    drivetrain: "FWD",
  },
  {
    slug: "mazda-3",
    make: "Mazda",
    model: "Mazda3",
    year: "2020",
    rarity: "Common",
    hp: 186,
    zeroToSixty: 7.5,
    topSpeed: 130,
    engine: "2.5L inline-4",
    drivetrain: "FWD",
  },

  // ---------- Uncommon ----------
  {
    slug: "vw-gti",
    make: "Volkswagen",
    model: "Golf GTI",
    year: "2022",
    rarity: "Uncommon",
    hp: 241,
    zeroToSixty: 5.6,
    topSpeed: 155,
    engine: "2.0L turbo inline-4",
    drivetrain: "FWD",
  },
  {
    slug: "subaru-wrx",
    make: "Subaru",
    model: "WRX",
    year: "2021",
    rarity: "Uncommon",
    hp: 268,
    zeroToSixty: 5.4,
    topSpeed: 155,
    engine: "2.0L turbo flat-4",
    drivetrain: "AWD",
  },
  {
    slug: "mini-cooper-s",
    make: "MINI",
    model: "Cooper S",
    year: "2020",
    rarity: "Uncommon",
    hp: 189,
    zeroToSixty: 6.5,
    topSpeed: 146,
    engine: "2.0L turbo inline-4",
    drivetrain: "FWD",
  },
  {
    slug: "mazda-mx5",
    make: "Mazda",
    model: "MX-5 Miata",
    year: "2021",
    rarity: "Uncommon",
    hp: 181,
    zeroToSixty: 5.7,
    topSpeed: 136,
    engine: "2.0L inline-4",
    drivetrain: "RWD",
  },
  {
    slug: "ford-mustang-gt",
    make: "Ford",
    model: "Mustang GT",
    year: "2020",
    rarity: "Uncommon",
    hp: 460,
    zeroToSixty: 4.2,
    topSpeed: 155,
    engine: "5.0L V8",
    drivetrain: "RWD",
  },
  {
    slug: "tesla-model-3",
    make: "Tesla",
    model: "Model 3 Long Range",
    year: "2022",
    rarity: "Uncommon",
    hp: 425,
    zeroToSixty: 4.2,
    topSpeed: 145,
    engine: "Dual electric motors",
    drivetrain: "AWD",
  },
  {
    slug: "bmw-330i",
    make: "BMW",
    model: "330i",
    year: "2021",
    rarity: "Uncommon",
    hp: 255,
    zeroToSixty: 5.6,
    topSpeed: 155,
    engine: "2.0L turbo inline-4",
    drivetrain: "RWD",
  },
  {
    slug: "audi-s3",
    make: "Audi",
    model: "S3",
    year: "2022",
    rarity: "Uncommon",
    hp: 306,
    zeroToSixty: 4.5,
    topSpeed: 155,
    engine: "2.0L turbo inline-4",
    drivetrain: "AWD",
  },
  {
    slug: "jeep-wrangler-rubicon",
    make: "Jeep",
    model: "Wrangler Rubicon",
    year: "2021",
    rarity: "Uncommon",
    hp: 285,
    zeroToSixty: 7.5,
    topSpeed: 112,
    engine: "3.6L V6",
    drivetrain: "4WD",
  },
  {
    slug: "chevrolet-camaro-ss",
    make: "Chevrolet",
    model: "Camaro SS",
    year: "2020",
    rarity: "Uncommon",
    hp: 455,
    zeroToSixty: 4.0,
    topSpeed: 165,
    engine: "6.2L V8",
    drivetrain: "RWD",
  },

  // ---------- Rare ----------
  {
    slug: "porsche-911-carrera",
    make: "Porsche",
    model: "911 Carrera (992)",
    year: "2021",
    rarity: "Rare",
    hp: 379,
    zeroToSixty: 4.0,
    topSpeed: 182,
    engine: "3.0L twin-turbo flat-6",
    drivetrain: "RWD",
  },
  {
    slug: "bmw-m3-competition",
    make: "BMW",
    model: "M3 Competition",
    year: "2022",
    rarity: "Rare",
    hp: 503,
    zeroToSixty: 3.8,
    topSpeed: 180,
    engine: "3.0L twin-turbo inline-6",
    drivetrain: "RWD",
  },
  {
    slug: "mercedes-amg-c63",
    make: "Mercedes-AMG",
    model: "C 63 S",
    year: "2020",
    rarity: "Rare",
    hp: 503,
    zeroToSixty: 3.8,
    topSpeed: 180,
    engine: "4.0L twin-turbo V8",
    drivetrain: "RWD",
  },
  {
    slug: "audi-rs5",
    make: "Audi",
    model: "RS 5",
    year: "2021",
    rarity: "Rare",
    hp: 444,
    zeroToSixty: 3.7,
    topSpeed: 174,
    engine: "2.9L twin-turbo V6",
    drivetrain: "AWD",
  },
  {
    slug: "toyota-supra-mk5",
    make: "Toyota",
    model: "GR Supra 3.0",
    year: "2022",
    rarity: "Rare",
    hp: 382,
    zeroToSixty: 3.9,
    topSpeed: 155,
    engine: "3.0L turbo inline-6",
    drivetrain: "RWD",
  },
  {
    slug: "nissan-gtr-r35",
    make: "Nissan",
    model: "GT-R (R35)",
    year: "2020",
    rarity: "Rare",
    hp: 565,
    zeroToSixty: 2.9,
    topSpeed: 196,
    engine: "3.8L twin-turbo V6",
    drivetrain: "AWD",
  },
  {
    slug: "chevrolet-corvette-c8",
    make: "Chevrolet",
    model: "Corvette C8 Stingray",
    year: "2022",
    rarity: "Rare",
    hp: 495,
    zeroToSixty: 2.9,
    topSpeed: 194,
    engine: "6.2L V8",
    drivetrain: "RWD",
  },
  {
    slug: "porsche-cayman-gt4",
    make: "Porsche",
    model: "718 Cayman GT4",
    year: "2021",
    rarity: "Rare",
    hp: 414,
    zeroToSixty: 4.2,
    topSpeed: 188,
    engine: "4.0L flat-6",
    drivetrain: "RWD",
  },
  {
    slug: "alfa-romeo-giulia-qv",
    make: "Alfa Romeo",
    model: "Giulia Quadrifoglio",
    year: "2021",
    rarity: "Rare",
    hp: 505,
    zeroToSixty: 3.8,
    topSpeed: 191,
    engine: "2.9L twin-turbo V6",
    drivetrain: "RWD",
  },
  {
    slug: "lexus-lc500",
    make: "Lexus",
    model: "LC 500",
    year: "2021",
    rarity: "Rare",
    hp: 471,
    zeroToSixty: 4.4,
    topSpeed: 168,
    engine: "5.0L V8",
    drivetrain: "RWD",
  },
  {
    slug: "honda-nsx-nc1",
    make: "Honda",
    model: "NSX",
    year: "2020",
    rarity: "Rare",
    hp: 573,
    zeroToSixty: 2.9,
    topSpeed: 191,
    engine: "3.5L twin-turbo V6 hybrid",
    drivetrain: "AWD",
  },
  {
    slug: "range-rover-svr",
    make: "Land Rover",
    model: "Range Rover Sport SVR",
    year: "2021",
    rarity: "Rare",
    hp: 575,
    zeroToSixty: 4.3,
    topSpeed: 176,
    engine: "5.0L supercharged V8",
    drivetrain: "AWD",
  },

  // ---------- Exotic ----------
  {
    slug: "lamborghini-huracan",
    make: "Lamborghini",
    model: "Huracán EVO",
    year: "2021",
    rarity: "Exotic",
    hp: 631,
    zeroToSixty: 2.9,
    topSpeed: 202,
    engine: "5.2L V10",
    drivetrain: "AWD",
  },
  {
    slug: "ferrari-488-gtb",
    make: "Ferrari",
    model: "488 GTB",
    year: "2019",
    rarity: "Exotic",
    hp: 661,
    zeroToSixty: 3.0,
    topSpeed: 205,
    engine: "3.9L twin-turbo V8",
    drivetrain: "RWD",
  },
  {
    slug: "ferrari-f8-tributo",
    make: "Ferrari",
    model: "F8 Tributo",
    year: "2021",
    rarity: "Exotic",
    hp: 710,
    zeroToSixty: 2.9,
    topSpeed: 211,
    engine: "3.9L twin-turbo V8",
    drivetrain: "RWD",
  },
  {
    slug: "mclaren-720s",
    make: "McLaren",
    model: "720S",
    year: "2020",
    rarity: "Exotic",
    hp: 710,
    zeroToSixty: 2.8,
    topSpeed: 212,
    engine: "4.0L twin-turbo V8",
    drivetrain: "RWD",
  },
  {
    slug: "porsche-911-turbo-s",
    make: "Porsche",
    model: "911 Turbo S",
    year: "2022",
    rarity: "Exotic",
    hp: 640,
    zeroToSixty: 2.6,
    topSpeed: 205,
    engine: "3.7L twin-turbo flat-6",
    drivetrain: "AWD",
  },
  {
    slug: "audi-r8-v10-performance",
    make: "Audi",
    model: "R8 V10 Performance",
    year: "2021",
    rarity: "Exotic",
    hp: 602,
    zeroToSixty: 3.2,
    topSpeed: 205,
    engine: "5.2L V10",
    drivetrain: "AWD",
  },
  {
    slug: "aston-martin-vantage",
    make: "Aston Martin",
    model: "Vantage",
    year: "2021",
    rarity: "Exotic",
    hp: 503,
    zeroToSixty: 3.6,
    topSpeed: 195,
    engine: "4.0L twin-turbo V8",
    drivetrain: "RWD",
  },
  {
    slug: "lamborghini-urus",
    make: "Lamborghini",
    model: "Urus",
    year: "2022",
    rarity: "Exotic",
    hp: 641,
    zeroToSixty: 3.5,
    topSpeed: 190,
    engine: "4.0L twin-turbo V8",
    drivetrain: "AWD",
  },
  {
    slug: "bentley-continental-gt",
    make: "Bentley",
    model: "Continental GT W12",
    year: "2021",
    rarity: "Exotic",
    hp: 626,
    zeroToSixty: 3.5,
    topSpeed: 208,
    engine: "6.0L twin-turbo W12",
    drivetrain: "AWD",
  },
  {
    slug: "rolls-royce-ghost",
    make: "Rolls-Royce",
    model: "Ghost",
    year: "2021",
    rarity: "Exotic",
    hp: 563,
    zeroToSixty: 4.6,
    topSpeed: 155,
    engine: "6.75L twin-turbo V12",
    drivetrain: "AWD",
  },
  {
    slug: "ferrari-sf90",
    make: "Ferrari",
    model: "SF90 Stradale",
    year: "2022",
    rarity: "Exotic",
    hp: 986,
    zeroToSixty: 2.5,
    topSpeed: 211,
    engine: "4.0L twin-turbo V8 hybrid",
    drivetrain: "AWD",
  },
  {
    slug: "lamborghini-aventador-svj",
    make: "Lamborghini",
    model: "Aventador SVJ",
    year: "2021",
    rarity: "Exotic",
    hp: 759,
    zeroToSixty: 2.8,
    topSpeed: 217,
    engine: "6.5L V12",
    drivetrain: "AWD",
  },

  // ---------- Legendary ----------
  {
    slug: "bugatti-chiron",
    make: "Bugatti",
    model: "Chiron",
    year: "2021",
    rarity: "Legendary",
    hp: 1479,
    zeroToSixty: 2.4,
    topSpeed: 261,
    engine: "8.0L quad-turbo W16",
    drivetrain: "AWD",
  },
  {
    slug: "koenigsegg-jesko",
    make: "Koenigsegg",
    model: "Jesko",
    year: "2022",
    rarity: "Legendary",
    hp: 1280,
    zeroToSixty: 2.5,
    topSpeed: 300,
    engine: "5.0L twin-turbo V8",
    drivetrain: "RWD",
  },
  {
    slug: "pagani-huayra",
    make: "Pagani",
    model: "Huayra",
    year: "2018",
    rarity: "Legendary",
    hp: 730,
    zeroToSixty: 2.8,
    topSpeed: 238,
    engine: "6.0L twin-turbo V12",
    drivetrain: "RWD",
  },
  {
    slug: "mclaren-p1",
    make: "McLaren",
    model: "P1",
    year: "2015",
    rarity: "Legendary",
    hp: 903,
    zeroToSixty: 2.7,
    topSpeed: 217,
    engine: "3.8L twin-turbo V8 hybrid",
    drivetrain: "RWD",
  },
  {
    slug: "ferrari-laferrari",
    make: "Ferrari",
    model: "LaFerrari",
    year: "2016",
    rarity: "Legendary",
    hp: 949,
    zeroToSixty: 2.5,
    topSpeed: 217,
    engine: "6.3L V12 hybrid",
    drivetrain: "RWD",
  },
  {
    slug: "porsche-918-spyder",
    make: "Porsche",
    model: "918 Spyder",
    year: "2015",
    rarity: "Legendary",
    hp: 887,
    zeroToSixty: 2.5,
    topSpeed: 214,
    engine: "4.6L V8 hybrid",
    drivetrain: "AWD",
  },
  {
    slug: "ferrari-f40",
    make: "Ferrari",
    model: "F40",
    year: "1990",
    rarity: "Legendary",
    hp: 471,
    zeroToSixty: 4.1,
    topSpeed: 201,
    engine: "2.9L twin-turbo V8",
    drivetrain: "RWD",
  },
  {
    slug: "porsche-carrera-gt",
    make: "Porsche",
    model: "Carrera GT",
    year: "2005",
    rarity: "Legendary",
    hp: 603,
    zeroToSixty: 3.5,
    topSpeed: 205,
    engine: "5.7L V10",
    drivetrain: "RWD",
  },
  {
    slug: "mercedes-300sl",
    make: "Mercedes-Benz",
    model: "300 SL Gullwing",
    year: "1957",
    rarity: "Legendary",
    hp: 215,
    zeroToSixty: 8.8,
    topSpeed: 163,
    engine: "3.0L inline-6",
    drivetrain: "RWD",
  },
  {
    slug: "ford-gt40",
    make: "Ford",
    model: "GT40",
    year: "1966",
    rarity: "Legendary",
    hp: 485,
    zeroToSixty: 4.2,
    topSpeed: 210,
    engine: "7.0L V8",
    drivetrain: "RWD",
  },
];

export const CAR_BY_SLUG: Record<string, CarSpec> = Object.fromEntries(
  CAR_CATALOG.map((car) => [car.slug, car]),
);

export function carLabel(car: CarSpec) {
  return `${car.year} ${car.make} ${car.model}`;
}

export function rarityPoints(rarity: Rarity) {
  return { Common: 10, Uncommon: 25, Rare: 60, Exotic: 150, Legendary: 500 }[rarity];
}

/** Compact display form for a card's price, e.g. "$58K" or "$2.4M". Empty string when there's nothing to show. */
export function formatPrice(price?: number | null): string {
  if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) return "";
  if (price >= 1_000_000) return `$${(price / 1_000_000).toFixed(price >= 10_000_000 ? 0 : 1)}M`;
  if (price >= 1_000) return `$${Math.round(price / 1000)}K`;
  return `$${Math.round(price)}`;
}

export type PriceTrend = "up" | "down" | "flat";

/** null until the car has two real prices to compare (no history yet). */
export function priceTrend(car: Pick<CarSpec, "price" | "previousPrice">): PriceTrend | null {
  if (typeof car.price !== "number" || typeof car.previousPrice !== "number") return null;
  if (car.previousPrice <= 0) return null;
  if (car.price === car.previousPrice) return "flat";
  return car.price > car.previousPrice ? "up" : "down";
}

/** Percent change from previousPrice to price, or null when there's nothing to compare. */
export function priceChangePercent(car: Pick<CarSpec, "price" | "previousPrice">): number | null {
  if (typeof car.price !== "number" || typeof car.previousPrice !== "number") return null;
  if (car.previousPrice <= 0) return null;
  return ((car.price - car.previousPrice) / car.previousPrice) * 100;
}

export function isRarity(value: unknown): value is Rarity {
  return typeof value === "string" && (RARITY_ORDER as string[]).includes(value);
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Model-level slug (make + model only). Used for reference lookups, not for
 * card identity.
 */
export function carSlugFrom(make: string, model: string) {
  return slugify(`${make} ${model}`).slice(0, 80) || "unknown-car";
}

function shortHash(value: string) {
  let hash = 5381;
  for (let i = 0; i < value.length; i += 1) hash = (hash * 33 + value.charCodeAt(i)) >>> 0;
  return hash.toString(36).slice(0, 6);
}

export function normalizeColor(value?: string | null) {
  const trimmed = (value ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  if (!trimmed) return "";
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function normalizeMods(value?: string | null) {
  const trimmed = (value ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
  if (!trimmed || /^(none|stock|standard|factory|no mods?)\.?$/i.test(trimmed)) return "";
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

const COLOR_FAMILIES: [string, RegExp][] = [
  ["white", /white|ivory|pearl|cream/i],
  ["black", /black|onyx|obsidian/i],
  ["silver", /silver|chrome|aluminium|aluminum/i],
  ["grey", /gr[ae]y|graphite|gunmetal|charcoal|anthracite|nardo/i],
  ["blue", /blue|navy|teal|turquoise|cyan/i],
  ["red", /red|crimson|maroon|burgundy|scarlet/i],
  ["orange", /orange|copper|bronze|amber/i],
  ["yellow", /yellow|gold/i],
  ["green", /green|olive|lime/i],
  ["brown", /brown|beige|tan|sand|khaki/i],
  ["purple", /purple|violet|magenta|lilac/i],
  ["pink", /pink|rose/i],
];

/**
 * Coarse colour bucket for card identity. The scanner phrases the same paint
 * differently between shots ("White", "Pearl white"), so identity uses the
 * family, not the wording.
 */
export function colorFamily(value?: string | null) {
  const raw = (value ?? "").toLowerCase();
  if (!raw.trim()) return "";
  for (const [family, pattern] of COLOR_FAMILIES) if (pattern.test(raw)) return family;
  return slugify(raw).split("-").pop() ?? "";
}

const MOD_TAGS: [string, RegExp][] = [
  ["wheels", /wheel|rim/i],
  ["wrap", /wrap|livery|vinyl|repaint/i],
  ["body", /body ?kit|widebody|wide body|bumper|splitter|diffuser|canards/i],
  ["wing", /wing|spoiler/i],
  ["low", /lower|slam|coilover|stanc/i],
  ["lift", /lift|off-?road suspension/i],
  ["exhaust", /exhaust|muffler/i],
  ["rack", /roof rack|light bar|roof box/i],
  ["tint", /tint/i],
];

/**
 * Coarse modification tags for card identity, so a re-scan describing the same
 * car's mods with different wording still lands on the same card.
 */
export function modTags(value?: string | null) {
  const raw = normalizeMods(value);
  if (!raw) return [] as string[];
  const tags = MOD_TAGS.filter(([, pattern]) => pattern.test(raw)).map(([tag]) => tag);
  return tags.length > 0 ? tags.sort() : ["mod"];
}

/**
 * Identity slug for one individual car. Two cars of the same model get
 * separate cards when the year, colour or modifications differ, so a photo set
 * can only be completed with shots of that same car.
 */
export function vehicleSlugFrom(input: {
  make: string;
  model: string;
  year?: string | null;
  color?: string | null | undefined;
  mods?: string | null | undefined;
}) {
  const parts = [carSlugFrom(input.make, input.model)];
  const year = (input.year ?? "").replace(/[^0-9]/g, "").slice(0, 4);
  if (year) parts.push(year);
  const color = colorFamily(input.color);
  if (color) parts.push(color);
  const tags = modTags(input.mods);
  if (tags.length > 0) parts.push(`m${shortHash(tags.join("-"))}`);
  return parts.join("-").slice(0, 80);
}

/**
 * Builds a valid CarSpec from loosely-typed values.
 *
 * Stats always come from the reference specification database when the model is
 * listed there; the loose input values are only a fallback for models the
 * database does not cover yet.
 */
export function buildCarSpec(input: {
  slug?: string | null;
  make?: string | null;
  model?: string | null;
  year?: string | null;
  color?: string | null | undefined;
  mods?: string | null | undefined;
  rarity?: string | null;
  hp?: number | null;
  zeroToSixty?: number | null;
  topSpeed?: number | null;
  engine?: string | null;
  drivetrain?: string | null;
  /** Approximate price in USD, from the AutoDex library, an AI estimate, or a saved card's own stored value. */
  price?: number | null | undefined;
  /** Whatever price held right before its most recent change, for the trend arrow. Never guessed by the AI — only ever comes from a stored row. */
  previousPrice?: number | null | undefined;
  registryVerified?: boolean | undefined;
  /**
   * Keep the make/model exactly as given instead of replacing them with the
   * reference database's wording. Used when reading a saved card, where the
   * owner may have corrected the name by hand.
   */
  keepNames?: boolean | undefined;
}): CarSpec {
  const rawMake = (input.make ?? "Unknown").trim() || "Unknown";
  const rawModel = (input.model ?? "Vehicle").trim() || "Vehicle";
  const year = (input.year ?? "").trim() || "—";
  const color = normalizeColor(input.color);
  const mods = normalizeMods(input.mods);

  const identity = (make: string, model: string) =>
    input.slug?.trim() || vehicleSlugFrom({ make, model, year: input.year ?? null, color, mods });

  // The reference spec database and the static catalog don't carry a price
  // for every entry (most never have one), so a valid input price is always
  // worth keeping even when one of them supplies the rest of the stats.
  const validPrice = (n: number | null | undefined): number | null =>
    typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.round(n) : null;

  const spec = lookupSpec(rawMake, rawModel, input.year ?? null);
  if (spec) {
    return {
      slug: identity(spec.make, spec.model),
      make: input.keepNames ? rawMake : spec.make,
      model: input.keepNames ? rawModel : spec.model,
      year,
      color: color || undefined,
      mods: mods || undefined,
      // A saved spot's rarity is frozen at catch time (and is what every
      // points total elsewhere, including the server-side profile RPC,
      // actually sums) -- recomputing it from whichever way the catalog
      // happens to classify that make/model *today* silently drifts the
      // displayed rarity (and points) away from the stored one the moment
      // the catalog's own tiering changes after the catch.
      rarity: isRarity(input.rarity) ? input.rarity : spec.rarity,
      hp: spec.hp,
      zeroToSixty: spec.zeroToSixty,
      topSpeed: spec.topSpeed,
      engine: spec.engine,
      drivetrain: spec.drivetrain,
      price: validPrice(input.price),
      previousPrice: validPrice(input.previousPrice),
      statsSource: "database",
      registryVerified: input.registryVerified ?? true,
      wheels: resolveWheels(spec.make, spec.model, input.year ?? null, spec.hp),
    };
  }

  const catalogHit = CAR_BY_SLUG[carSlugFrom(rawMake, rawModel)];
  if (catalogHit) {
    return {
      ...catalogHit,
      ...(input.keepNames ? { make: rawMake, model: rawModel } : {}),
      slug: identity(catalogHit.make, catalogHit.model),
      year,
      color: color || undefined,
      mods: mods || undefined,
      rarity: isRarity(input.rarity) ? input.rarity : catalogHit.rarity,
      price: validPrice(catalogHit.price ?? input.price),
      previousPrice: validPrice(input.previousPrice),
      statsSource: "database",
      registryVerified: input.registryVerified ?? true,
      wheels: resolveWheels(catalogHit.make, catalogHit.model, input.year ?? null, catalogHit.hp),
    };
  }

  const clamp = (n: number | null | undefined, min: number, max: number, fallback: number) =>
    typeof n === "number" && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  const fallbackHp = Math.round(clamp(input.hp, 20, 2500, 150));
  return {
    slug: identity(rawMake, rawModel),
    make: rawMake,
    model: rawModel,
    year,
    color: color || undefined,
    mods: mods || undefined,
    rarity: isRarity(input.rarity) ? input.rarity : "Common",
    hp: fallbackHp,
    zeroToSixty: Math.round(clamp(input.zeroToSixty, 1.5, 30, 9) * 10) / 10,
    topSpeed: Math.round(clamp(input.topSpeed, 40, 350, 120)),
    engine: (input.engine ?? "").trim() || "Unlisted",
    drivetrain: (input.drivetrain ?? "").trim() || "Unlisted",
    price: validPrice(input.price),
    previousPrice: validPrice(input.previousPrice),
    statsSource: "estimated",
    registryVerified: input.registryVerified ?? false,
    wheels: resolveWheels(rawMake, rawModel, input.year ?? null, fallbackHp),
  };
}
