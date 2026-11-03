/**
 * Ported as-is from src/lib/vehicleSpecs.ts for the Supabase Edge Functions
 * runtime (Deno). Only the `@/lib/...` path-alias import was rewritten to a
 * plain relative import; the logic and data are unchanged.
 */
import type { Rarity } from "./carCatalog.ts";

/**
 * Reference specification database.
 *
 * Every row holds published manufacturer / press figures for a real model
 * (optionally scoped to a generation by model year range). Scans look their car
 * up here so the card stats come from the database instead of an AI estimate.
 * Figures are published approximations for the base or most common trim.
 */
export interface SpecEntry {
  make: string;
  model: string;
  /** Normalised model fragments that should resolve to this row. */
  match: string[];
  /** Inclusive model-year range for this generation. */
  from?: number;
  to?: number;
  rarity: Rarity;
  hp: number;
  zeroToSixty: number;
  topSpeed: number;
  engine: string;
  drivetrain: string;
}

const e = (
  make: string,
  model: string,
  match: string[],
  years: [number | undefined, number | undefined],
  rarity: Rarity,
  hp: number,
  zeroToSixty: number,
  topSpeed: number,
  engine: string,
  drivetrain: string,
): SpecEntry => ({
  make,
  model,
  match,
  ...(years[0] !== undefined ? { from: years[0] } : {}),
  ...(years[1] !== undefined ? { to: years[1] } : {}),
  rarity,
  hp,
  zeroToSixty,
  topSpeed,
  engine,
  drivetrain,
});

const ANY: [undefined, undefined] = [undefined, undefined];

export const SPEC_DATABASE: SpecEntry[] = [
  // ---------------- Toyota / Lexus ----------------
  e("Toyota", "Corolla", ["corolla"], [2019, undefined], "Common", 169, 8.2, 118, "2.0L inline-4", "FWD"),
  e("Toyota", "Corolla", ["corolla"], [2014, 2018], "Common", 132, 9.8, 115, "1.8L inline-4", "FWD"),
  e("Toyota", "Corolla", ["corolla"], [undefined, 2013], "Common", 126, 10.2, 112, "1.8L inline-4", "FWD"),
  e("Toyota", "Camry", ["camry"], [2018, undefined], "Common", 203, 7.6, 135, "2.5L inline-4", "FWD"),
  e("Toyota", "Camry", ["camry"], [undefined, 2017], "Common", 178, 8.4, 130, "2.5L inline-4", "FWD"),
  e("Toyota", "RAV4", ["rav4", "rav 4"], [2019, undefined], "Common", 203, 8.0, 120, "2.5L inline-4", "AWD"),
  e("Toyota", "Prius", ["prius"], ANY, "Common", 121, 10.5, 112, "1.8L inline-4 hybrid", "FWD"),
  e("Toyota", "Highlander", ["highlander"], ANY, "Common", 295, 7.2, 118, "3.5L V6", "AWD"),
  e("Toyota", "Tacoma", ["tacoma"], ANY, "Common", 278, 7.7, 110, "3.5L V6", "4WD"),
  e("Toyota", "Tundra", ["tundra"], ANY, "Common", 389, 6.1, 107, "3.4L twin-turbo V6", "4WD"),
  e("Toyota", "Hilux", ["hilux"], ANY, "Common", 201, 10.0, 106, "2.8L turbo-diesel inline-4", "4WD"),
  e("Toyota", "Land Cruiser", ["land cruiser", "landcruiser"], ANY, "Uncommon", 409, 6.7, 130, "5.7L V8", "4WD"),
  e("Toyota", "Yaris", ["yaris"], ANY, "Common", 106, 11.0, 109, "1.5L inline-4", "FWD"),
  e("Toyota", "GR Yaris", ["gr yaris"], ANY, "Rare", 268, 5.2, 143, "1.6L turbo inline-3", "AWD"),
  e("Toyota", "GR86", ["gr86", "gr 86", "86", "gt86"], ANY, "Uncommon", 228, 6.1, 140, "2.4L flat-4", "RWD"),
  e("Toyota", "GR Supra", ["supra"], [2019, undefined], "Rare", 382, 3.9, 155, "3.0L turbo inline-6", "RWD"),
  e("Toyota", "Supra", ["supra"], [undefined, 2002], "Exotic", 320, 4.9, 155, "3.0L twin-turbo inline-6", "RWD"),
  e("Toyota", "MR2", ["mr2"], ANY, "Uncommon", 138, 7.7, 130, "1.8L inline-4", "RWD"),
  e("Lexus", "IS 350", ["is350", "is 350", "is"], ANY, "Uncommon", 311, 5.6, 143, "3.5L V6", "RWD"),
  e("Lexus", "RX 350", ["rx350", "rx 350", "rx"], ANY, "Common", 275, 7.7, 124, "3.5L V6", "AWD"),
  e("Lexus", "LC 500", ["lc500", "lc 500", "lc"], ANY, "Rare", 471, 4.4, 168, "5.0L V8", "RWD"),
  e("Lexus", "LFA", ["lfa"], ANY, "Legendary", 553, 3.6, 202, "4.8L V10", "RWD"),

  // ---------------- Honda / Acura ----------------
  e("Honda", "Civic", ["civic"], [2022, undefined], "Common", 158, 8.0, 125, "2.0L inline-4", "FWD"),
  e("Honda", "Civic", ["civic"], [2016, 2021], "Common", 158, 8.2, 125, "2.0L inline-4", "FWD"),
  e("Honda", "Civic", ["civic"], [undefined, 2015], "Common", 143, 8.8, 120, "1.8L inline-4", "FWD"),
  e("Honda", "Civic Si", ["civic si", "si"], [2022, undefined], "Uncommon", 200, 6.6, 137, "1.5L turbo inline-4", "FWD"),
  e("Honda", "Civic Si", ["civic si", "si"], [2017, 2021], "Uncommon", 205, 6.8, 137, "1.5L turbo inline-4", "FWD"),
  e("Honda", "Civic Si", ["civic si", "si"], [undefined, 2016], "Uncommon", 205, 6.9, 135, "2.4L inline-4", "FWD"),
  e("Honda", "Civic Type R", ["type r", "typer"], [2017, undefined], "Rare", 315, 4.9, 169, "2.0L turbo inline-4", "FWD"),
  e("Honda", "Accord", ["accord"], [2018, undefined], "Common", 192, 7.2, 125, "1.5L turbo inline-4", "FWD"),
  e("Honda", "Accord", ["accord"], [undefined, 2017], "Common", 185, 7.6, 125, "2.4L inline-4", "FWD"),
  e("Honda", "CR-V", ["crv", "cr v"], ANY, "Common", 190, 7.8, 124, "1.5L turbo inline-4", "AWD"),
  e("Honda", "Fit", ["fit", "jazz"], ANY, "Common", 128, 8.5, 115, "1.5L inline-4", "FWD"),
  e("Honda", "Pilot", ["pilot"], ANY, "Common", 280, 6.5, 115, "3.5L V6", "AWD"),
  e("Honda", "S2000", ["s2000"], ANY, "Rare", 237, 5.4, 150, "2.2L inline-4", "RWD"),
  e("Honda", "NSX", ["nsx"], [2016, undefined], "Rare", 573, 2.9, 191, "3.5L twin-turbo V6 hybrid", "AWD"),
  e("Honda", "NSX", ["nsx"], [undefined, 2005], "Rare", 290, 5.5, 168, "3.0L V6", "RWD"),
  e("Acura", "Integra Type R", ["integra type r"], ANY, "Rare", 195, 6.2, 145, "1.8L inline-4", "FWD"),
  e("Acura", "TLX", ["tlx"], ANY, "Uncommon", 272, 6.3, 135, "2.0L turbo inline-4", "FWD"),

  // ---------------- Nissan / Infiniti ----------------
  e("Nissan", "Altima", ["altima"], ANY, "Common", 188, 7.9, 130, "2.5L inline-4", "FWD"),
  e("Nissan", "Sentra", ["sentra"], ANY, "Common", 149, 8.9, 120, "2.0L inline-4", "FWD"),
  e("Nissan", "Rogue", ["rogue", "x trail", "xtrail"], ANY, "Common", 201, 8.2, 118, "1.5L turbo inline-3", "AWD"),
  e("Nissan", "Versa", ["versa", "note"], ANY, "Common", 122, 9.9, 115, "1.6L inline-4", "FWD"),
  e("Nissan", "Leaf", ["leaf"], ANY, "Common", 147, 7.4, 90, "Single electric motor", "FWD"),
  e("Nissan", "370Z", ["370z"], ANY, "Uncommon", 332, 5.1, 155, "3.7L V6", "RWD"),
  e("Nissan", "Z", ["nissan z", "400z"], [2023, undefined], "Rare", 400, 4.3, 155, "3.0L twin-turbo V6", "RWD"),
  e("Nissan", "350Z", ["350z"], ANY, "Uncommon", 306, 5.3, 155, "3.5L V6", "RWD"),
  e("Nissan", "GT-R", ["gtr", "gt r"], [2008, undefined], "Rare", 565, 2.9, 196, "3.8L twin-turbo V6", "AWD"),
  e("Nissan", "Skyline GT-R", ["skyline"], [undefined, 2002], "Exotic", 276, 4.9, 156, "2.6L twin-turbo inline-6", "AWD"),
  e("Nissan", "Silvia", ["silvia", "240sx", "180sx"], ANY, "Uncommon", 197, 6.5, 149, "2.0L turbo inline-4", "RWD"),
  e("Infiniti", "Q50", ["q50"], ANY, "Uncommon", 300, 5.4, 155, "3.0L twin-turbo V6", "RWD"),

  // ---------------- Mazda / Subaru / Mitsubishi ----------------
  e("Mazda", "Mazda3", ["mazda3", "mazda 3", "3"], ANY, "Common", 186, 7.5, 130, "2.5L inline-4", "FWD"),
  e("Mazda", "CX-5", ["cx5", "cx 5"], ANY, "Common", 187, 8.4, 124, "2.5L inline-4", "AWD"),
  e("Mazda", "MX-5 Miata", ["mx5", "mx 5", "miata"], [2016, undefined], "Uncommon", 181, 5.7, 136, "2.0L inline-4", "RWD"),
  e("Mazda", "MX-5 Miata", ["mx5", "mx 5", "miata"], [undefined, 2015], "Uncommon", 167, 6.8, 133, "2.0L inline-4", "RWD"),
  e("Mazda", "RX-7", ["rx7", "rx 7"], ANY, "Rare", 255, 5.3, 155, "1.3L twin-turbo rotary", "RWD"),
  e("Mazda", "RX-8", ["rx8", "rx 8"], ANY, "Uncommon", 232, 6.4, 146, "1.3L rotary", "RWD"),
  e("Subaru", "WRX", ["wrx"], [2015, undefined], "Uncommon", 268, 5.4, 155, "2.0L turbo flat-4", "AWD"),
  e("Subaru", "WRX", ["wrx"], [undefined, 2014], "Uncommon", 265, 5.3, 143, "2.5L turbo flat-4", "AWD"),
  // STI rows must out-score the base WRX row above, so they carry the full
  // "wrx sti" fragment as well as the bare "sti".
  e("Subaru", "WRX STI", ["wrx sti", "sti"], [2015, undefined], "Rare", 310, 4.7, 159, "2.5L turbo flat-4", "AWD"),
  e("Subaru", "WRX STI", ["wrx sti", "sti"], [2008, 2014], "Rare", 305, 4.9, 158, "2.5L turbo flat-4", "AWD"),
  e("Subaru", "WRX STI", ["wrx sti", "sti"], [undefined, 2007], "Rare", 300, 4.8, 158, "2.5L turbo flat-4", "AWD"),

  e("Subaru", "Impreza", ["impreza"], ANY, "Common", 152, 9.2, 120, "2.0L flat-4", "AWD"),
  e("Subaru", "Outback", ["outback"], ANY, "Common", 182, 8.7, 125, "2.5L flat-4", "AWD"),
  e("Subaru", "Forester", ["forester"], ANY, "Common", 182, 8.5, 120, "2.5L flat-4", "AWD"),
  e("Subaru", "BRZ", ["brz"], [2022, undefined], "Uncommon", 228, 6.1, 140, "2.4L flat-4", "RWD"),
  e("Mitsubishi", "Lancer Evolution", ["evolution", "evo"], ANY, "Rare", 291, 4.9, 155, "2.0L turbo inline-4", "AWD"),
  e("Mitsubishi", "Outlander", ["outlander"], ANY, "Common", 181, 9.0, 118, "2.5L inline-4", "AWD"),

  // ---------------- Hyundai / Kia / Genesis ----------------
  e("Hyundai", "Elantra", ["elantra"], ANY, "Common", 147, 8.4, 120, "2.0L inline-4", "FWD"),
  e("Hyundai", "Sonata", ["sonata"], ANY, "Common", 191, 7.9, 130, "2.5L inline-4", "FWD"),
  e("Hyundai", "Tucson", ["tucson"], ANY, "Common", 187, 8.8, 120, "2.5L inline-4", "AWD"),
  e("Hyundai", "i30 N", ["i30 n", "elantra n", "veloster n"], ANY, "Uncommon", 276, 5.2, 155, "2.0L turbo inline-4", "FWD"),
  e("Hyundai", "Ioniq 5", ["ioniq"], ANY, "Uncommon", 320, 5.1, 115, "Dual electric motors", "AWD"),
  e("Kia", "Sportage", ["sportage"], ANY, "Common", 187, 8.7, 120, "2.5L inline-4", "AWD"),
  e("Kia", "Rio", ["rio"], ANY, "Common", 120, 9.8, 115, "1.6L inline-4", "FWD"),
  e("Kia", "Stinger GT", ["stinger"], ANY, "Uncommon", 368, 4.7, 167, "3.3L twin-turbo V6", "RWD"),
  e("Genesis", "G70", ["g70"], ANY, "Uncommon", 300, 5.0, 155, "2.5L turbo inline-4", "RWD"),

  // ---------------- Ford / Lincoln ----------------
  e("Ford", "F-150", ["f150", "f 150"], ANY, "Common", 400, 6.0, 107, "5.0L V8", "4WD"),
  e("Ford", "Focus", ["focus"], ANY, "Common", 160, 8.6, 120, "2.0L inline-4", "FWD"),
  e("Ford", "Focus RS", ["focus rs"], ANY, "Rare", 350, 4.6, 165, "2.3L turbo inline-4", "AWD"),
  e("Ford", "Fiesta ST", ["fiesta st"], ANY, "Uncommon", 197, 6.5, 143, "1.6L turbo inline-4", "FWD"),
  e("Ford", "Fiesta", ["fiesta"], ANY, "Common", 120, 9.5, 120, "1.6L inline-4", "FWD"),
  e("Ford", "Explorer", ["explorer"], ANY, "Common", 300, 6.9, 143, "2.3L turbo inline-4", "AWD"),
  e("Ford", "Escape", ["escape", "kuga"], ANY, "Common", 181, 8.7, 118, "1.5L turbo inline-3", "AWD"),
  e("Ford", "Mustang GT", ["mustang gt"], [2015, undefined], "Uncommon", 460, 4.2, 155, "5.0L V8", "RWD"),
  e("Ford", "Mustang", ["mustang"], [2015, undefined], "Uncommon", 310, 5.3, 145, "2.3L turbo inline-4", "RWD"),
  e("Ford", "Mustang", ["mustang"], [undefined, 2014], "Uncommon", 305, 5.5, 145, "3.7L V6", "RWD"),
  e("Ford", "Mustang GTD", ["mustang gtd", "gtd"], [2024, undefined], "Exotic", 815, 3.0, 202, "5.2L supercharged V8", "RWD"),
  e("Ford", "Mustang Shelby GT500", ["gt500", "shelby"], ANY, "Rare", 760, 3.3, 180, "5.2L supercharged V8", "RWD"),
  e("Ford", "GT", ["ford gt"], [2017, undefined], "Legendary", 660, 3.0, 216, "3.5L twin-turbo V6", "RWD"),
  e("Ford", "GT40", ["gt40"], ANY, "Legendary", 485, 4.2, 210, "7.0L V8", "RWD"),
  e("Ford", "Bronco", ["bronco"], ANY, "Uncommon", 300, 6.2, 110, "2.7L turbo V6", "4WD"),
  e("Ford", "Ranger", ["ranger"], ANY, "Common", 270, 6.6, 108, "2.3L turbo inline-4", "4WD"),
  e("Ford", "Transit", ["transit"], ANY, "Common", 275, 9.0, 100, "3.5L V6", "RWD"),

  // ---------------- GM ----------------
  e("Chevrolet", "Silverado 1500", ["silverado"], ANY, "Common", 355, 6.4, 112, "5.3L V8", "4WD"),
  e("Chevrolet", "Malibu", ["malibu"], ANY, "Common", 160, 8.1, 130, "1.5L turbo inline-4", "FWD"),
  e("Chevrolet", "Equinox", ["equinox"], ANY, "Common", 170, 8.9, 115, "1.5L turbo inline-4", "AWD"),
  e("Chevrolet", "Cruze", ["cruze"], ANY, "Common", 153, 8.2, 125, "1.4L turbo inline-4", "FWD"),
  e("Chevrolet", "Tahoe", ["tahoe", "suburban"], ANY, "Common", 355, 6.6, 112, "5.3L V8", "4WD"),
  e("Chevrolet", "Camaro SS", ["camaro ss"], ANY, "Uncommon", 455, 4.0, 165, "6.2L V8", "RWD"),
  e("Chevrolet", "Camaro", ["camaro"], ANY, "Uncommon", 335, 5.2, 155, "3.6L V6", "RWD"),
  e("Chevrolet", "Corvette Stingray", ["corvette", "c8"], [2020, undefined], "Rare", 495, 2.9, 194, "6.2L V8", "RWD"),
  e("Chevrolet", "Corvette", ["corvette", "c7"], [2014, 2019], "Rare", 460, 3.8, 190, "6.2L V8", "RWD"),
  e("Chevrolet", "Corvette Z06", ["z06"], ANY, "Exotic", 670, 2.6, 195, "5.5L flat-plane V8", "RWD"),
  e("GMC", "Sierra 1500", ["sierra"], ANY, "Common", 355, 6.4, 112, "5.3L V8", "4WD"),
  e("Cadillac", "Escalade", ["escalade"], ANY, "Uncommon", 420, 6.1, 112, "6.2L V8", "4WD"),
  e("Cadillac", "CT5-V Blackwing", ["blackwing", "ctv", "ct5 v"], ANY, "Rare", 668, 3.4, 200, "6.2L supercharged V8", "RWD"),

  // ---------------- Stellantis ----------------
  e("Dodge", "Charger", ["charger"], ANY, "Uncommon", 292, 6.4, 140, "3.6L V6", "RWD"),
  e("Dodge", "Challenger Hellcat", ["hellcat"], ANY, "Rare", 717, 3.6, 199, "6.2L supercharged V8", "RWD"),
  e("Dodge", "Challenger", ["challenger"], ANY, "Uncommon", 305, 6.0, 140, "3.6L V6", "RWD"),
  e("Dodge", "Viper", ["viper"], ANY, "Exotic", 645, 3.3, 206, "8.4L V10", "RWD"),
  e("Ram", "1500", ["ram 1500", "1500"], ANY, "Common", 395, 6.3, 110, "5.7L V8", "4WD"),
  e("Jeep", "Wrangler Rubicon", ["rubicon"], ANY, "Uncommon", 285, 7.5, 112, "3.6L V6", "4WD"),
  e("Jeep", "Wrangler", ["wrangler"], ANY, "Common", 285, 7.6, 112, "3.6L V6", "4WD"),
  e("Jeep", "Grand Cherokee", ["grand cherokee"], ANY, "Common", 293, 7.4, 120, "3.6L V6", "4WD"),
  e("Fiat", "500", ["500"], ANY, "Common", 101, 11.5, 99, "1.4L inline-4", "FWD"),
  e("Alfa Romeo", "Giulia Quadrifoglio", ["quadrifoglio"], ANY, "Rare", 505, 3.8, 191, "2.9L twin-turbo V6", "RWD"),
  e("Alfa Romeo", "Giulia", ["giulia"], ANY, "Uncommon", 280, 5.1, 149, "2.0L turbo inline-4", "RWD"),
  e("Peugeot", "208", ["208"], ANY, "Common", 99, 11.5, 116, "1.2L inline-3", "FWD"),
  e("Peugeot", "3008", ["3008"], ANY, "Common", 128, 10.8, 117, "1.2L turbo inline-3", "FWD"),
  e("Citroen", "C3", ["c3"], ANY, "Common", 82, 12.7, 106, "1.2L inline-3", "FWD"),
  e("Maserati", "Ghibli", ["ghibli"], ANY, "Rare", 345, 5.3, 166, "3.0L twin-turbo V6", "RWD"),
  e("Maserati", "MC20", ["mc20"], ANY, "Exotic", 621, 2.9, 202, "3.0L twin-turbo V6", "RWD"),

  // ---------------- VW Group ----------------
  e("Volkswagen", "Golf GTI", ["gti"], [2022, undefined], "Uncommon", 241, 5.6, 155, "2.0L turbo inline-4", "FWD"),
  e("Volkswagen", "Golf GTI", ["gti"], [undefined, 2021], "Uncommon", 228, 6.0, 155, "2.0L turbo inline-4", "FWD"),
  e("Volkswagen", "Golf R", ["golf r"], ANY, "Rare", 315, 4.7, 155, "2.0L turbo inline-4", "AWD"),
  e("Volkswagen", "Golf", ["golf", "rabbit"], ANY, "Common", 147, 8.3, 126, "1.4L turbo inline-4", "FWD"),
  e("Volkswagen", "Passat", ["passat"], ANY, "Common", 174, 8.4, 130, "2.0L turbo inline-4", "FWD"),
  e("Volkswagen", "Polo", ["polo"], ANY, "Common", 94, 11.0, 116, "1.0L inline-3", "FWD"),
  e("Volkswagen", "Tiguan", ["tiguan"], ANY, "Common", 184, 8.9, 130, "2.0L turbo inline-4", "AWD"),
  e("Volkswagen", "ID.4", ["id4", "id 4"], ANY, "Common", 295, 5.4, 99, "Dual electric motors", "AWD"),
  e("Volkswagen", "Beetle", ["beetle"], ANY, "Uncommon", 174, 7.3, 127, "2.0L turbo inline-4", "FWD"),
  e("Audi", "A3", ["a3"], ANY, "Common", 201, 6.6, 130, "2.0L turbo inline-4", "FWD"),
  e("Audi", "A4", ["a4"], ANY, "Uncommon", 201, 6.8, 130, "2.0L turbo inline-4", "AWD"),
  e("Audi", "S3", ["s3"], ANY, "Uncommon", 306, 4.5, 155, "2.0L turbo inline-4", "AWD"),
  e("Audi", "RS 3", ["rs3", "rs 3"], ANY, "Rare", 401, 3.6, 180, "2.5L turbo inline-5", "AWD"),
  e("Audi", "RS 5", ["rs5", "rs 5"], ANY, "Rare", 444, 3.7, 174, "2.9L twin-turbo V6", "AWD"),
  e("Audi", "RS 6 Avant", ["rs6", "rs 6"], ANY, "Rare", 591, 3.5, 190, "4.0L twin-turbo V8", "AWD"),
  e("Audi", "Q5", ["q5"], ANY, "Common", 261, 5.7, 130, "2.0L turbo inline-4", "AWD"),
  e("Audi", "TT", ["tt"], ANY, "Uncommon", 228, 5.2, 155, "2.0L turbo inline-4", "AWD"),
  e("Audi", "R8 V10", ["r8"], ANY, "Exotic", 602, 3.2, 205, "5.2L V10", "AWD"),
  e("Porsche", "911 Targa 4 GTS", ["911 targa 4 gts", "targa 4 gts"], [2022, 2024], "Rare", 473, 3.3, 190, "3.0L twin-turbo flat-6", "AWD"),
  e("Porsche", "911 Carrera", ["911 carrera", "carrera", "992", "991"], ANY, "Rare", 379, 4.0, 182, "3.0L twin-turbo flat-6", "RWD"),
  e("Porsche", "911 Turbo S", ["911 turbo", "turbo s"], ANY, "Exotic", 640, 2.6, 205, "3.7L twin-turbo flat-6", "AWD"),
  e("Porsche", "911 GT3", ["gt3"], ANY, "Exotic", 502, 3.2, 197, "4.0L flat-6", "RWD"),
  e("Porsche", "911", ["911"], ANY, "Rare", 379, 4.0, 182, "3.0L twin-turbo flat-6", "RWD"),
  e("Porsche", "718 Cayman GT4", ["cayman gt4", "gt4"], ANY, "Rare", 414, 4.2, 188, "4.0L flat-6", "RWD"),
  e("Porsche", "718 Cayman", ["cayman"], ANY, "Rare", 300, 4.9, 171, "2.0L turbo flat-4", "RWD"),
  e("Porsche", "718 Boxster", ["boxster"], ANY, "Rare", 300, 4.9, 171, "2.0L turbo flat-4", "RWD"),
  e("Porsche", "Cayenne", ["cayenne"], ANY, "Uncommon", 335, 5.9, 152, "3.0L turbo V6", "AWD"),
  e("Porsche", "Macan", ["macan"], ANY, "Uncommon", 261, 6.0, 144, "2.0L turbo inline-4", "AWD"),
  e("Porsche", "Panamera", ["panamera"], ANY, "Rare", 325, 5.4, 168, "2.9L twin-turbo V6", "RWD"),
  e("Porsche", "Taycan", ["taycan"], ANY, "Rare", 402, 5.1, 143, "Single electric motor", "RWD"),
  e("Porsche", "918 Spyder", ["918"], ANY, "Legendary", 887, 2.5, 214, "4.6L V8 hybrid", "AWD"),
  e("Porsche", "Carrera GT", ["carrera gt"], ANY, "Legendary", 603, 3.5, 205, "5.7L V10", "RWD"),
  e("Skoda", "Octavia", ["octavia"], ANY, "Common", 148, 8.4, 139, "1.5L turbo inline-4", "FWD"),
  e("SEAT", "Leon", ["leon"], ANY, "Common", 148, 8.4, 139, "1.5L turbo inline-4", "FWD"),
  e("Bentley", "Continental GT", ["continental"], ANY, "Exotic", 626, 3.5, 208, "6.0L twin-turbo W12", "AWD"),
  e("Bentley", "Bentayga", ["bentayga"], ANY, "Exotic", 542, 4.4, 180, "4.0L twin-turbo V8", "AWD"),
  e("Lamborghini", "Huracan", ["huracan"], ANY, "Exotic", 631, 2.9, 202, "5.2L V10", "AWD"),
  e("Lamborghini", "Aventador", ["aventador"], ANY, "Exotic", 730, 2.9, 217, "6.5L V12", "AWD"),
  e("Lamborghini", "Urus", ["urus"], ANY, "Exotic", 641, 3.5, 190, "4.0L twin-turbo V8", "AWD"),
  e("Lamborghini", "Gallardo", ["gallardo"], ANY, "Exotic", 552, 3.7, 202, "5.2L V10", "AWD"),
  e("Lamborghini", "Murcielago", ["murcielago"], ANY, "Exotic", 631, 3.3, 212, "6.5L V12", "AWD"),
  e("Lamborghini", "Countach", ["countach"], ANY, "Legendary", 455, 4.7, 183, "5.2L V12", "RWD"),
  e("Lamborghini", "Revuelto", ["revuelto"], ANY, "Legendary", 1001, 2.5, 217, "6.5L V12 hybrid", "AWD"),

  // ---------------- BMW ----------------
  e("BMW", "330i", ["330i", "330", "328i", "320i"], ANY, "Uncommon", 255, 5.6, 155, "2.0L turbo inline-4", "RWD"),
  e("BMW", "3 Series", ["3 series", "3series"], ANY, "Uncommon", 255, 5.6, 155, "2.0L turbo inline-4", "RWD"),
  e("BMW", "M3 Competition", ["g80 m3", "m3 competition", "m3"], [2021, undefined], "Rare", 503, 3.8, 180, "3.0L twin-turbo inline-6", "RWD"),
  e("BMW", "M3", ["f80 m3", "m3"], [2015, 2018], "Rare", 425, 4.1, 155, "3.0L twin-turbo inline-6", "RWD"),
  e("BMW", "E92 M3", ["e92 m3", "m3"], [2008, 2013], "Rare", 414, 4.5, 155, "4.0L naturally aspirated V8", "RWD"),
  e("BMW", "E46 M3", ["e46 m3", "m3"], [2001, 2006], "Rare", 333, 4.8, 155, "3.2L naturally aspirated inline-6", "RWD"),
  e("BMW", "E36 M3", ["e36 m3", "m3"], [1995, 1999], "Rare", 240, 5.5, 137, "3.2L naturally aspirated inline-6", "RWD"),
  e("BMW", "M4", ["m4"], ANY, "Rare", 503, 3.8, 180, "3.0L twin-turbo inline-6", "RWD"),
  e("BMW", "M5", ["m5"], ANY, "Rare", 600, 3.2, 190, "4.4L twin-turbo V8", "AWD"),
  e("BMW", "5 Series", ["5 series", "530i", "540i"], ANY, "Uncommon", 248, 5.9, 155, "2.0L turbo inline-4", "RWD"),
  e("BMW", "X5 M", ["x5m", "x5 m"], [2020, undefined], "Rare", 617, 3.7, 177, "4.4L twin-turbo V8", "AWD"),
  e("BMW", "X5 M", ["x5m", "x5 m"], [undefined, 2019], "Rare", 567, 4.0, 155, "4.4L twin-turbo V8", "AWD"),
  e("BMW", "X5 M50i", ["x5 m50i", "m50i"], ANY, "Uncommon", 523, 4.1, 155, "4.4L twin-turbo V8", "AWD"),
  e("BMW", "X5", ["x5"], ANY, "Uncommon", 335, 5.3, 151, "3.0L turbo inline-6", "AWD"),
  e("BMW", "X3 M", ["x3m", "x3 m"], ANY, "Rare", 503, 4.1, 174, "3.0L twin-turbo inline-6", "AWD"),
  e("BMW", "X3", ["x3"], ANY, "Uncommon", 248, 6.0, 130, "2.0L turbo inline-4", "AWD"),
  e("BMW", "M340i", ["m340i", "m340"], ANY, "Uncommon", 382, 4.4, 155, "3.0L turbo inline-6", "RWD"),
  e("BMW", "i8", ["i8"], ANY, "Exotic", 369, 4.2, 155, "1.5L turbo inline-3 hybrid", "AWD"),
  e("BMW", "M2", ["m2"], ANY, "Rare", 453, 3.9, 177, "3.0L twin-turbo inline-6", "RWD"),
  e("BMW", "Z4", ["z4"], ANY, "Uncommon", 255, 5.2, 155, "2.0L turbo inline-4", "RWD"),
  e("BMW", "Z4 M40i", ["z4 m40i", "m40i"], ANY, "Uncommon", 382, 3.9, 155, "3.0L turbo inline-6", "RWD"),
  e("MINI", "Cooper S", ["cooper s"], ANY, "Uncommon", 189, 6.5, 146, "2.0L turbo inline-4", "FWD"),
  e("MINI", "Cooper", ["cooper", "mini"], ANY, "Common", 134, 7.9, 130, "1.5L turbo inline-3", "FWD"),
  e("Rolls-Royce", "Ghost", ["ghost"], ANY, "Exotic", 563, 4.6, 155, "6.75L twin-turbo V12", "AWD"),
  e("Rolls-Royce", "Phantom", ["phantom"], ANY, "Legendary", 563, 5.1, 155, "6.75L twin-turbo V12", "RWD"),
  e("Rolls-Royce", "Cullinan", ["cullinan"], ANY, "Exotic", 563, 4.8, 155, "6.75L twin-turbo V12", "AWD"),

  // ---------------- Mercedes-Benz ----------------
  e("Mercedes-Benz", "C 300", ["c300", "c 300", "c class", "cclass"], ANY, "Uncommon", 255, 5.9, 130, "2.0L turbo inline-4", "RWD"),
  e("Mercedes-AMG", "C 63", ["c63", "c 63"], ANY, "Rare", 503, 3.8, 180, "4.0L twin-turbo V8", "RWD"),
  e("Mercedes-Benz", "E 350", ["e350", "e 350", "e class", "eclass"], ANY, "Uncommon", 255, 6.1, 130, "2.0L turbo inline-4", "RWD"),
  e("Mercedes-Benz", "S 500", ["s500", "s 500", "s class", "sclass"], ANY, "Rare", 429, 4.9, 155, "3.0L turbo inline-6 hybrid", "AWD"),
  e("Mercedes-Benz", "GLC", ["glc"], ANY, "Uncommon", 255, 6.2, 130, "2.0L turbo inline-4", "AWD"),
  e("Mercedes-Benz", "GLE 450 4MATIC", ["gle 450 4matic", "gle450 4matic", "gle 450", "gle450", "gle class"], [2020, 2023], "Uncommon", 362, 5.5, 130, "3.0L turbocharged inline-6 with EQ Boost mild hybrid", "AWD"),
  e("Mercedes-Benz", "G-Class", ["g class", "gclass", "g wagon", "g63"], ANY, "Exotic", 577, 4.5, 137, "4.0L twin-turbo V8", "4WD"),
  e("Mercedes-AMG", "GT", ["amg gt"], ANY, "Exotic", 523, 3.7, 189, "4.0L twin-turbo V8", "RWD"),
  e("Mercedes-Benz", "SLS AMG", ["sls"], ANY, "Exotic", 563, 3.7, 197, "6.2L V8", "RWD"),
  e("Mercedes-Benz", "300 SL", ["300sl", "300 sl", "gullwing"], ANY, "Legendary", 215, 8.8, 163, "3.0L inline-6", "RWD"),
  e("Mercedes-Benz", "Sprinter", ["sprinter"], ANY, "Common", 188, 10.5, 100, "2.0L turbo-diesel inline-4", "RWD"),

  // ---------------- Other Europe ----------------
  e("Volvo", "XC90", ["xc90"], ANY, "Uncommon", 295, 6.5, 112, "2.0L turbo inline-4", "AWD"),
  e("Volvo", "XC60", ["xc60"], ANY, "Common", 247, 6.4, 112, "2.0L turbo inline-4", "AWD"),
  e("Volvo", "S60", ["s60"], ANY, "Common", 247, 6.2, 112, "2.0L turbo inline-4", "AWD"),
  e("Land Rover", "Range Rover Sport SVR", ["svr"], ANY, "Rare", 575, 4.3, 176, "5.0L supercharged V8", "AWD"),
  e("Land Rover", "Range Rover", ["range rover"], ANY, "Rare", 395, 5.9, 130, "3.0L turbo inline-6", "AWD"),
  e("Land Rover", "Defender", ["defender"], ANY, "Uncommon", 296, 7.7, 119, "3.0L turbo inline-6", "4WD"),
  e("Land Rover", "Discovery", ["discovery"], ANY, "Uncommon", 296, 7.2, 130, "3.0L turbo inline-6", "AWD"),
  e("Jaguar", "F-Type", ["f type", "ftype"], ANY, "Rare", 444, 4.4, 177, "5.0L supercharged V8", "RWD"),
  e("Jaguar", "XE", ["xe"], ANY, "Uncommon", 247, 6.3, 155, "2.0L turbo inline-4", "RWD"),
  e("Aston Martin", "Vantage", ["vantage"], ANY, "Exotic", 503, 3.6, 195, "4.0L twin-turbo V8", "RWD"),
  e("Aston Martin", "DB11", ["db11"], ANY, "Exotic", 503, 3.9, 187, "4.0L twin-turbo V8", "RWD"),
  e("Aston Martin", "DBS", ["dbs"], ANY, "Exotic", 715, 3.2, 211, "5.2L twin-turbo V12", "RWD"),
  e("Aston Martin", "Valkyrie", ["valkyrie"], ANY, "Legendary", 1160, 2.5, 220, "6.5L V12 hybrid", "RWD"),
  e("Lotus", "Elise", ["elise"], ANY, "Rare", 217, 4.2, 145, "1.8L supercharged inline-4", "RWD"),
  e("Lotus", "Emira", ["emira"], ANY, "Exotic", 400, 4.2, 180, "3.5L supercharged V6", "RWD"),
  e("Lotus", "Evora", ["evora"], ANY, "Rare", 416, 3.9, 174, "3.5L supercharged V6", "RWD"),
  e("Ferrari", "488 GTB", ["488"], ANY, "Exotic", 661, 3.0, 205, "3.9L twin-turbo V8", "RWD"),
  e("Ferrari", "F8 Tributo", ["f8"], ANY, "Exotic", 710, 2.9, 211, "3.9L twin-turbo V8", "RWD"),
  e("Ferrari", "296 GTB", ["296"], ANY, "Exotic", 819, 2.9, 205, "3.0L twin-turbo V6 hybrid", "RWD"),
  e("Ferrari", "SF90 Stradale", ["sf90"], ANY, "Exotic", 986, 2.5, 211, "4.0L twin-turbo V8 hybrid", "AWD"),
  e("Ferrari", "Roma", ["roma"], ANY, "Exotic", 612, 3.4, 199, "3.9L twin-turbo V8", "RWD"),
  e("Ferrari", "812 Superfast", ["812"], ANY, "Exotic", 789, 2.9, 211, "6.5L V12", "RWD"),
  e("Ferrari", "Portofino", ["portofino", "california"], ANY, "Exotic", 591, 3.5, 199, "3.9L twin-turbo V8", "RWD"),
  e("Ferrari", "458 Italia", ["458"], ANY, "Exotic", 562, 3.4, 202, "4.5L V8", "RWD"),
  e("Ferrari", "LaFerrari", ["laferrari"], ANY, "Legendary", 949, 2.5, 217, "6.3L V12 hybrid", "RWD"),
  e("Ferrari", "Enzo", ["enzo"], ANY, "Legendary", 651, 3.3, 218, "6.0L V12", "RWD"),
  e("Ferrari", "F40", ["f40"], ANY, "Legendary", 471, 4.1, 201, "2.9L twin-turbo V8", "RWD"),
  e("Ferrari", "F50", ["f50"], ANY, "Legendary", 513, 3.7, 202, "4.7L V12", "RWD"),
  e("Ferrari", "Testarossa", ["testarossa"], ANY, "Legendary", 385, 5.2, 180, "4.9L flat-12", "RWD"),
  e("McLaren", "720S", ["720s"], ANY, "Exotic", 710, 2.8, 212, "4.0L twin-turbo V8", "RWD"),
  e("McLaren", "570S", ["570s"], ANY, "Exotic", 562, 3.1, 204, "3.8L twin-turbo V8", "RWD"),
  e("McLaren", "765LT", ["765lt"], ANY, "Legendary", 755, 2.7, 205, "4.0L twin-turbo V8", "RWD"),
  e("McLaren", "Artura", ["artura"], ANY, "Exotic", 671, 3.0, 205, "3.0L twin-turbo V6 hybrid", "RWD"),
  e("McLaren", "P1", ["p1"], ANY, "Legendary", 903, 2.7, 217, "3.8L twin-turbo V8 hybrid", "RWD"),
  e("McLaren", "F1", ["mclaren f1"], ANY, "Legendary", 618, 3.2, 240, "6.1L V12", "RWD"),
  e("Bugatti", "Chiron", ["chiron"], ANY, "Legendary", 1479, 2.4, 261, "8.0L quad-turbo W16", "AWD"),
  e("Bugatti", "Veyron", ["veyron"], ANY, "Legendary", 1001, 2.5, 253, "8.0L quad-turbo W16", "AWD"),
  e("Koenigsegg", "Jesko", ["jesko"], ANY, "Legendary", 1280, 2.5, 300, "5.0L twin-turbo V8", "RWD"),
  e("Koenigsegg", "Agera RS", ["agera"], ANY, "Legendary", 1160, 2.6, 278, "5.0L twin-turbo V8", "RWD"),
  e("Pagani", "Huayra", ["huayra"], ANY, "Legendary", 730, 2.8, 238, "6.0L twin-turbo V12", "RWD"),
  e("Pagani", "Zonda", ["zonda"], ANY, "Legendary", 641, 3.4, 214, "7.3L V12", "RWD"),
  e("Rimac", "Nevera", ["nevera"], ANY, "Legendary", 1914, 1.8, 258, "Quad electric motors", "AWD"),

  // ---------------- EV / other ----------------
  e("Tesla", "Model 3", ["model 3", "model3"], ANY, "Uncommon", 425, 4.2, 145, "Dual electric motors", "AWD"),
  e("Tesla", "Model Y", ["model y", "modely"], ANY, "Common", 384, 4.8, 135, "Dual electric motors", "AWD"),
  e("Tesla", "Model S Plaid", ["plaid"], ANY, "Rare", 1020, 2.0, 200, "Tri electric motors", "AWD"),
  e("Tesla", "Model S", ["model s", "models"], ANY, "Uncommon", 670, 3.1, 155, "Dual electric motors", "AWD"),
  e("Tesla", "Model X", ["model x", "modelx"], ANY, "Uncommon", 670, 3.8, 155, "Dual electric motors", "AWD"),
  e("Tesla", "Cybertruck", ["cybertruck"], ANY, "Rare", 600, 4.1, 112, "Dual electric motors", "AWD"),
  e("Rivian", "R1T", ["r1t"], ANY, "Uncommon", 835, 3.0, 110, "Quad electric motors", "AWD"),
  e("Lucid", "Air", ["lucid air", "air"], ANY, "Rare", 620, 3.8, 168, "Dual electric motors", "AWD"),
  e("Polestar", "2", ["polestar 2"], ANY, "Uncommon", 408, 4.3, 127, "Dual electric motors", "AWD"),
  e("BYD", "Seal", ["seal"], ANY, "Common", 308, 5.9, 112, "Single electric motor", "RWD"),
  e("BYD", "Atto 3", ["atto"], ANY, "Common", 201, 7.3, 99, "Single electric motor", "FWD"),
  e("Suzuki", "Swift", ["swift"], ANY, "Common", 82, 12.0, 103, "1.2L inline-4", "FWD"),
  e("Suzuki", "Jimny", ["jimny"], ANY, "Uncommon", 101, 12.0, 90, "1.5L inline-4", "4WD"),
  e("Renault", "Clio", ["clio"], ANY, "Common", 89, 12.2, 112, "1.0L turbo inline-3", "FWD"),
  e("Renault", "Megane", ["megane"], ANY, "Common", 138, 9.5, 125, "1.3L turbo inline-4", "FWD"),
  e("Dacia", "Duster", ["duster"], ANY, "Common", 128, 10.2, 116, "1.3L turbo inline-4", "FWD"),
  e("Opel", "Corsa", ["corsa"], ANY, "Common", 99, 11.0, 116, "1.2L inline-3", "FWD"),
];

const MAKE_ALIASES: Record<string, string> = {
  vw: "volkswagen",
  chevy: "chevrolet",
  mercedes: "mercedesbenz",
  mercedesamg: "mercedesbenz",
  amg: "mercedesbenz",
  benz: "mercedesbenz",
  landrover: "landrover",
  rangerover: "landrover",
  rollsroyce: "rollsroyce",
  alfa: "alfaromeo",
  vauxhall: "opel",
  gm: "chevrolet",
  jdm: "",
};

function norm(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function makeKey(make: string) {
  const flat = norm(make).replace(/ /g, "");
  return MAKE_ALIASES[flat] ?? flat;
}

function yearNumber(year: string | null | undefined) {
  const match = /(19|20)\d{2}/.exec(year ?? "");
  return match ? Number(match[0]) : null;
}

/**
 * Finds the reference specification row for a make / model / year, or null when
 * the model is not in the database yet.
 */
export function lookupSpec(
  make: string,
  model: string,
  year?: string | null,
): SpecEntry | null {
  const mk = makeKey(make);
  if (!mk) return null;
  const modelText = ` ${norm(`${model}`)} `;
  const yr = yearNumber(year);

  let best: SpecEntry | null = null;
  let bestScore = -1;

  for (const entry of SPEC_DATABASE) {
    if (makeKey(entry.make) !== mk) continue;
    let fragmentScore = -1;
    for (const fragment of entry.match) {
      const needle = ` ${norm(fragment)} `;
      if (modelText.includes(needle) || modelText.includes(needle.trim() + " ")) {
        fragmentScore = Math.max(fragmentScore, norm(fragment).length);
      }
    }
    if (fragmentScore < 0) continue;

    let score = fragmentScore * 10;
    if (yr !== null) {
      const from = entry.from ?? -Infinity;
      const to = entry.to ?? Infinity;
      if (yr >= from && yr <= to) score += entry.from !== undefined || entry.to !== undefined ? 40 : 15;
      else score -= 60;
    } else if (entry.from === undefined && entry.to === undefined) {
      score += 10;
    }

    if (score > bestScore) {
      bestScore = score;
      best = entry;
    }
  }

  return bestScore > 0 ? best : null;
}

/** Every model name in the database, for the manual picker's search list. */
export const SPEC_MODEL_OPTIONS = Array.from(
  new Map(
    SPEC_DATABASE.map((entry) => [
      `${entry.make} ${entry.model}`.toLowerCase(),
      entry,
    ]),
  ).values(),
);
