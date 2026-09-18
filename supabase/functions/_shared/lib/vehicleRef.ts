/**
 * Ported as-is from src/lib/vehicleRef.server.ts for the Supabase Edge
 * Functions runtime (Deno). No behavior changes — it had no path-alias
 * imports to rewrite.
 *
 * Vehicle registry verification against the public NHTSA vPIC database
 * (https://vpic.nhtsa.dot.gov) — the reference list of real makes, models and
 * model years. Used to confirm and correct what the scanner reads from a photo,
 * so a card never carries a make/model/year combination that does not exist.
 */

const BASE = "https://vpic.nhtsa.dot.gov/api/vehicles";
const cache = new Map<string, { at: number; models: string[] }>();
const TTL = 1000 * 60 * 60 * 12;

export interface VerifiedVehicle {
  make: string;
  model: string;
  year: string | null;
  /** True when make + model were found in the vehicle registry. */
  verified: boolean;
  /** True when the model is listed for that specific model year. */
  yearVerified: boolean;
  /** True when the registry answered at all (false = offline/unknown make). */
  registryReachable: boolean;
}

/** Sub-brands the registry files under a parent make. */
const REGISTRY_MAKE_ALIASES: Record<string, string> = {
  "mercedes amg": "Mercedes-Benz",
  "mercedes benz amg": "Mercedes-Benz",
  amg: "Mercedes-Benz",
  mercedes: "Mercedes-Benz",
  vw: "Volkswagen",
  chevy: "Chevrolet",
  "range rover": "Land Rover",
  vauxhall: "Opel",
  "bmw m": "BMW",
  "bmw alpina": "Alpina",
  "toyota gr": "Toyota",
  "gr toyota": "Toyota",
};

function norm(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function titleCase(value: string) {
  return value
    .toLowerCase()
    .split(/\s+/)
    .map((word) =>
      /^\d/.test(word) || word.length <= 2
        ? word.toUpperCase()
        : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(" ");
}

async function fetchModels(make: string, year?: number | null): Promise<string[]> {
  const key = `${norm(make)}|${year ?? "any"}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.models;

  const url =
    year != null
      ? `${BASE}/GetModelsForMakeYear/make/${encodeURIComponent(make)}/modelyear/${year}?format=json`
      : `${BASE}/GetModelsForMake/${encodeURIComponent(make)}?format=json`;

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) return [];
    const payload = (await response.json()) as {
      Results?: { Model_Name?: string }[];
    };
    const models = (payload.Results ?? [])
      .map((row) => row.Model_Name?.trim())
      .filter((name): name is string => Boolean(name));
    cache.set(key, { at: Date.now(), models });
    return models;
  } catch {
    return [];
  }
}

function bestModelMatch(query: string, models: string[]): string | null {
  const q = norm(query);
  if (!q) return null;
  const qTokens = new Set(q.split(" "));
  let best: string | null = null;
  let bestScore = 0;

  for (const candidate of models) {
    const c = norm(candidate);
    if (!c) continue;
    let score = 0;
    if (c === q) score = 1000;
    else if (q.includes(c)) score = 500 + c.length;
    else if (c.includes(q)) score = 400 + q.length;
    else {
      const shared = c.split(" ").filter((token) => qTokens.has(token));
      if (shared.length) score = 100 * shared.length + shared.join("").length;
    }
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return bestScore >= 100 ? best : null;
}

/**
 * Confirms a make/model/year against the registry and returns the registry's
 * canonical spelling. Falls back to the input when the registry is unreachable.
 */
export async function verifyVehicle(input: {
  make: string;
  model: string;
  year?: string | null;
}): Promise<VerifiedVehicle> {
  const yearMatch = /(19|20)\d{2}/.exec(input.year ?? "");
  const year = yearMatch ? Number(yearMatch[0]) : null;
  const fallback: VerifiedVehicle = {
    make: input.make,
    model: input.model,
    year: yearMatch ? yearMatch[0] : (input.year?.trim() || null),
    verified: false,
    yearVerified: false,
    registryReachable: false,
  };

  const currentYear = new Date().getUTCFullYear() + 1;
  const usableYear = year !== null && year >= 1981 && year <= currentYear ? year : null;
  const registryMake = REGISTRY_MAKE_ALIASES[norm(input.make)] ?? input.make;

  let models = usableYear !== null ? await fetchModels(registryMake, usableYear) : [];
  let yearVerified = models.length > 0;
  if (!models.length) {
    models = await fetchModels(registryMake);
    yearVerified = false;
  }
  if (!models.length) return fallback;

  const displayMake =
    /[a-z]/.test(input.make) && /[A-Z]/.test(input.make)
      ? input.make.trim()
      : titleCase(input.make);
  const match = bestModelMatch(input.model, models);
  if (!match) {
    // Registry knows the make but not this model name — keep the scanned name.
    return { ...fallback, make: displayMake, registryReachable: true };
  }

  // Keep any extra trim/generation wording the scan added, appended to the
  // registry's canonical model name.
  const extra = norm(input.model)
    .split(" ")
    .filter((token) => !norm(match).split(" ").includes(token))
    .join(" ");

  return {
    make: displayMake,
    model: extra ? `${match} ${titleCase(extra)}` : match,
    year: yearVerified && usableYear !== null ? String(usableYear) : fallback.year,
    verified: true,
    yearVerified,
    registryReachable: true,
  };
}

/* ------------------------------------------------------------------ */
/* Free-text registry search — used when a name is not in the local    */
/* spec list, so any real make/model can still be found and added.     */
/* ------------------------------------------------------------------ */

let makesCache: { at: number; makes: string[] } | null = null;

async function fetchAllMakes(): Promise<string[]> {
  if (makesCache && Date.now() - makesCache.at < TTL) return makesCache.makes;
  try {
    const response = await fetch(`${BASE}/GetAllMakes?format=json`, {
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return makesCache?.makes ?? [];
    const payload = (await response.json()) as { Results?: { Make_Name?: string }[] };
    const makes = (payload.Results ?? [])
      .map((row) => row.Make_Name?.trim())
      .filter((name): name is string => Boolean(name));
    if (makes.length) makesCache = { at: Date.now(), makes };
    return makes;
  } catch {
    return makesCache?.makes ?? [];
  }
}

export interface RegistrySearchResult {
  make: string;
  model: string;
}

/**
 * Searches the vehicle registry for a free-text "make model …" query. Returns
 * up to 8 canonical make/model pairs, best matches first. Empty when the
 * registry is unreachable or the make is unknown.
 */
export async function searchRegistry(query: string): Promise<RegistrySearchResult[]> {
  const q = norm(query);
  if (!q) return [];
  const tokens = q.split(" ").filter(Boolean);

  // Strip a model-year token (e.g. "2019") — it narrows, it isn't a name.
  const nameTokens = tokens.filter((token) => !/^(19|20)\d{2}$/.test(token));
  if (!nameTokens.length) return [];

  const makes = await fetchAllMakes();
  if (!makes.length) return [];

  // Find the longest make whose normalized tokens prefix the query. Registry
  // aliases count too ("mercedes amg c63" → Mercedes-Benz).
  let bestMake: string | null = null;
  let bestLen = 0;
  const consider = (makeName: string, makeTokens: string[]) => {
    if (makeTokens.length > nameTokens.length) return;
    if (makeTokens.length <= bestLen) return;
    if (makeTokens.every((token, i) => nameTokens[i] === token)) {
      bestMake = makeName;
      bestLen = makeTokens.length;
    }
  };
  for (const make of makes) consider(make, norm(make).split(" ").filter(Boolean));
  for (const [alias, target] of Object.entries(REGISTRY_MAKE_ALIASES)) {
    consider(target, alias.split(" "));
  }
  if (!bestMake) return [];
  const chosenMake: string = bestMake;

  const modelTokens = nameTokens.slice(bestLen);
  const models = await fetchModels(chosenMake);
  if (!models.length) return [];

  const scored = models
    .map((model) => {
      const c = norm(model);
      if (!c) return { model, score: 0 };
      const cTokens = c.split(" ");
      let score = 0;
      if (!modelTokens.length) score = 1;
      else if (c === modelTokens.join(" ")) score = 1000;
      else if (modelTokens.every((token) => cTokens.includes(token)))
        score = 500 + modelTokens.join("").length;
      else {
        const shared = modelTokens.filter((token) => cTokens.includes(token));
        if (shared.length) score = 100 * shared.length;
      }
      return { model, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.model.localeCompare(b.model));

  const seen = new Set<string>();
  const results: RegistrySearchResult[] = [];
  // Keep the registry's own spelling ("Mercedes-Benz") when it has real
  // casing; title-case only all-caps or alias-normalized names.
  const displayMake = /[a-z]/.test(chosenMake) ? chosenMake.trim() : titleCase(norm(chosenMake));
  for (const entry of scored) {
    const key = norm(entry.model);
    if (seen.has(key)) continue;
    seen.add(key);
    results.push({ make: displayMake, model: entry.model });
    if (results.length >= 8) break;
  }

  // The registry is US-market and skips trims and imports (e.g. "C63",
  // "Silvia"). When the make is real but no model matches, offer the
  // name as typed so the save flow can still research its figures.
  if (!results.length && modelTokens.length) {
    results.push({ make: displayMake, model: titleCase(modelTokens.join(" ")) });
  }
  return results;
}
