/**
 * Ported as-is from src/lib/wheelSpecs.ts for the Supabase Edge Functions
 * runtime (Deno). No behavior changes.
 *
 * Wheel and tyre reference data.
 *
 * Holds published factory wheel/tyre fitments for real models (base or most
 * common trim). When a model is not listed yet, we estimate a sensible fitment
 * from the car's power so the card still shows a wheel stat, clearly labelled.
 */
export interface WheelSpec {
  /** Wheel diameter in inches. */
  diameter: number;
  /** Factory tyre size, e.g. "225/40R18". */
  tire: string;
}

export interface WheelInfo extends WheelSpec {
  source: "database" | "estimated";
}

interface WheelRow extends WheelSpec {
  make: string;
  match: string[];
  from?: number;
  to?: number;
}

const w = (
  make: string,
  match: string[],
  diameter: number,
  tire: string,
  years?: [number | undefined, number | undefined],
): WheelRow => ({
  make,
  match,
  diameter,
  tire,
  ...(years?.[0] !== undefined ? { from: years[0] } : {}),
  ...(years?.[1] !== undefined ? { to: years[1] } : {}),
});

export const WHEEL_DATABASE: WheelRow[] = [
  // Toyota / Lexus
  w("Toyota", ["corolla"], 16, "205/55R16"),
  w("Toyota", ["camry"], 17, "215/55R17"),
  w("Toyota", ["rav4"], 17, "225/65R17"),
  w("Toyota", ["tacoma"], 16, "245/75R16"),
  w("Toyota", ["tundra"], 18, "255/70R18"),
  w("Toyota", ["supra"], 19, "255/35R19"),
  w("Toyota", ["86", "gr86"], 18, "215/40R18"),
  w("Toyota", ["prius"], 17, "195/60R17"),
  w("Lexus", ["is"], 18, "235/45R18"),
  w("Lexus", ["rx"], 20, "235/55R20"),
  w("Lexus", ["lc", "lc 500", "lc500"], 21, "245/40R21"),
  // Honda / Acura
  w("Honda", ["civic type r"], 19, "265/30R19"),
  w("Honda", ["civic si"], 18, "235/40R18"),
  w("Honda", ["civic"], 17, "215/50R17"),
  w("Honda", ["accord"], 17, "225/50R17"),
  w("Honda", ["cr-v", "crv"], 18, "235/60R18"),
  w("Honda", ["nsx"], 20, "245/35R20"),
  w("Acura", ["integra"], 18, "235/40R18"),
  w("Acura", ["tlx"], 19, "255/40R19"),
  // Ford
  w("Ford", ["mustang shelby gt500", "gt500"], 20, "305/30R20"),
  w("Ford", ["mustang gt", "mustang"], 19, "255/40R19"),
  w("Ford", ["f-150", "f150"], 17, "265/70R17"),
  w("Ford", ["bronco"], 17, "255/75R17"),
  w("Ford", ["explorer"], 18, "255/65R18"),
  w("Ford", ["focus rs"], 19, "235/35R19"),
  w("Ford", ["gt"], 20, "325/30R20"),
  // Chevrolet / GM
  w("Chevrolet", ["corvette z06"], 20, "345/25R21"),
  w("Chevrolet", ["corvette"], 19, "245/35R19"),
  w("Chevrolet", ["camaro ss", "camaro"], 20, "245/40R20"),
  w("Chevrolet", ["silverado"], 17, "255/70R17"),
  w("Chevrolet", ["tahoe"], 20, "275/60R20"),
  w("Cadillac", ["ct5-v", "blackwing"], 19, "275/35R19"),
  // Dodge
  w("Dodge", ["challenger hellcat", "hellcat"], 20, "305/35R20"),
  w("Dodge", ["challenger"], 20, "245/45R20"),
  w("Dodge", ["charger"], 20, "245/45R20"),
  // German
  w("BMW", ["m3", "m4"], 19, "275/35R19"),
  w("BMW", ["m5"], 20, "275/35R20"),
  w("BMW", ["3 series", "330i", "320i"], 18, "225/45R18"),
  w("BMW", ["5 series", "530i"], 18, "245/45R18"),
  w("BMW", ["x5"], 19, "265/50R19"),
  w("BMW", ["i8"], 20, "215/45R20"),
  w("Mercedes-Benz", ["c 63", "c63"], 19, "265/35R19"),
  w("Mercedes-Benz", ["c 300", "c-class", "c 200"], 18, "225/45R18"),
  w("Mercedes-Benz", ["e 350", "e-class"], 18, "245/45R18"),
  w("Mercedes-Benz", ["g 63", "g-class", "g wagon"], 20, "275/50R20"),
  w("Mercedes-Benz", ["gt", "amg gt"], 20, "295/30R20"),
  w("Audi", ["rs3"], 19, "245/35R19"),
  w("Audi", ["rs6"], 21, "275/35R21"),
  w("Audi", ["a4"], 18, "245/40R18"),
  w("Audi", ["r8"], 20, "295/30R20"),
  w("Volkswagen", ["golf r"], 19, "235/35R19"),
  w("Volkswagen", ["gti"], 18, "225/40R18"),
  w("Volkswagen", ["jetta"], 17, "205/55R17"),
  w("Porsche", ["911 turbo"], 20, "255/35R20"),
  w("Porsche", ["911"], 20, "245/35R20"),
  w("Porsche", ["cayman", "718"], 19, "235/40R19"),
  w("Porsche", ["macan"], 19, "235/55R19"),
  w("Porsche", ["taycan"], 20, "245/45R20"),
  // Japanese performance / other
  w("Nissan", ["gt-r", "gtr"], 20, "255/40R20"),
  w("Nissan", ["z", "370z"], 19, "255/40R19"),
  w("Nissan", ["altima"], 17, "215/60R17"),
  w("Subaru", ["wrx sti", "sti"], 18, "245/40R18"),
  w("Subaru", ["wrx"], 18, "245/40R18"),
  w("Subaru", ["outback"], 18, "225/60R18"),
  w("Mazda", ["mx-5", "miata"], 17, "205/45R17"),
  w("Mazda", ["mazda3", "3"], 18, "215/45R18"),
  w("Mitsubishi", ["lancer evolution", "evo"], 18, "245/40R18"),
  // Exotics / EV
  w("Ferrari", ["488", "f8", "296"], 20, "305/30R20"),
  w("Lamborghini", ["huracan"], 20, "305/30R20"),
  w("Lamborghini", ["aventador", "revuelto"], 21, "355/25R21"),
  w("McLaren", ["720s", "570s", "artura"], 20, "305/30R20"),
  w("Tesla", ["model 3"], 18, "235/45R18"),
  w("Tesla", ["model s"], 19, "255/45R19"),
  w("Tesla", ["model y"], 19, "255/45R19"),
  w("Rivian", ["r1t", "r1s"], 20, "275/65R20"),
  w("Lucid", ["air"], 19, "245/45R19"),
  w("Jeep", ["wrangler"], 17, "255/75R17"),
  w("Jeep", ["grand cherokee"], 18, "265/60R18"),
];

function normalise(value: string) {
  return value
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const MAKE_ALIASES: Record<string, string> = {
  vw: "volkswagen",
  chevy: "chevrolet",
  mercedes: "mercedesbenz",
  "mercedes benz": "mercedesbenz",
  "mercedes amg": "mercedesbenz",
  amg: "mercedesbenz",
  benz: "mercedesbenz",
};

function makeKey(make: string) {
  const n = normalise(make);
  return (MAKE_ALIASES[n] ?? n).replace(/\s+/g, "");
}

/** Factory wheel fitment for a real model, or null when not listed yet. */
export function lookupWheels(
  make: string,
  model: string,
  year?: string | number | null,
): WheelSpec | null {
  const wantMake = makeKey(make);
  const wantModel = normalise(model);
  if (!wantModel) return null;
  const yearNum = year ? Number(String(year).slice(0, 4)) : NaN;

  let best: { row: WheelRow; score: number } | null = null;
  for (const row of WHEEL_DATABASE) {
    if (makeKey(row.make) !== wantMake) continue;
    for (const fragment of row.match) {
      const frag = normalise(fragment);
      if (!wantModel.includes(frag)) continue;
      let score = frag.length * 10;
      if (Number.isFinite(yearNum)) {
        const okFrom = row.from === undefined || yearNum >= row.from;
        const okTo = row.to === undefined || yearNum <= row.to;
        if (okFrom && okTo) score += 25;
        else score -= 40;
      }
      if (!best || score > best.score) best = { row, score };
    }
  }
  if (!best || best.score <= 0) return null;
  return { diameter: best.row.diameter, tire: best.row.tire };
}

/** Sensible fitment for models the wheel database does not cover yet. */
export function estimateWheels(hp: number): WheelSpec {
  if (hp <= 150) return { diameter: 16, tire: "205/60R16" };
  if (hp <= 200) return { diameter: 17, tire: "215/55R17" };
  if (hp <= 300) return { diameter: 18, tire: "225/45R18" };
  if (hp <= 450) return { diameter: 19, tire: "245/40R19" };
  if (hp <= 650) return { diameter: 20, tire: "265/35R20" };
  return { diameter: 21, tire: "285/30R21" };
}

export function resolveWheels(
  make: string,
  model: string,
  year: string | number | null | undefined,
  hp: number,
): WheelInfo {
  const found = lookupWheels(make, model, year ?? null);
  if (found) return { ...found, source: "database" };
  return { ...estimateWheels(hp), source: "estimated" };
}
