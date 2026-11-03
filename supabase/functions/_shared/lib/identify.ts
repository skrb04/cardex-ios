/**
 * Ported from src/lib/identify.functions.ts (the `identifyCar` handler) for
 * the Supabase Edge Functions runtime (Deno).
 *
 * Deviations from the source:
 *  - The AI call goes through the shared `callOpenAIChat` helper (OpenAI's
 *    Chat Completions API, `gpt-4o`, `Authorization: Bearer OPENAI_API_KEY`)
 *    instead of a direct `fetch` to Lovable's gateway
 *    (`Lovable-API-Key` header, model `openai/gpt-6-astra`).
 *  - Auth (`requireSupabaseAuth`) and input validation (`IdentifyInput`) are
 *    handled once by `car-ai/index.ts` for all three actions, so this module
 *    only exports the pure `identifyCar(photoDataUrls)` function — the
 *    system-prompt builder, the tool schema, the response parsing and the
 *    AutoDex candidate matching are otherwise unchanged.
 *  - OpenAI has no 402 "credits used up" status the way Lovable's gateway
 *    did, so a non-429 failure now surfaces OpenAI's actual status/body
 *    instead of a hard-coded 402 message.
 *  - The original lazily `import()`ed `verifyVehicle` to keep it out of the
 *    client bundle (a TanStack Start server-function concern that does not
 *    apply to an edge function); it is imported statically here.
 */
import { CAR_CATALOG, buildCarSpec, type CarSpec } from "./carCatalog.ts";
import { carFactToSpec, type CarCandidate } from "./carFacts.ts";
import { findCarCandidates, loadKnowledgeHints, matchKnownCar } from "./carKnowledge.ts";
import { lookupSpec } from "./vehicleSpecs.ts";
import { verifyVehicle } from "./vehicleRef.ts";
import { callOpenAIChat, OpenAIError } from "../openai.ts";

export interface IdentifyResult {
  matched: boolean;
  car: CarSpec | null;
  confidence: number;
  reason: string | null;
  /** True when make/model were confirmed against the vehicle registry. */
  registryVerified?: boolean;
  /** True when the reference spec database supplied the stats. */
  statsFromDatabase?: boolean;
  /** True when the photos contain no vehicle at all. */
  noVehicle?: boolean;
  /** True when the photo is a shot of a screen, print or another photo. */
  screenPhoto?: boolean;
  /** AutoDex records (plus the raw AI reading) the spotter chooses between. */
  candidates: CarCandidate[];
  /** Highest candidate confidence, 0-100. */
  topConfidence: number;
  /**
   * An opaque hash of a confidently, fully read license plate -- never the
   * plate text itself, which never leaves this function. null whenever no
   * plate was visible or any character of it was unclear, so a shaky or
   * partial read is never trusted to split two catches of the same car into
   * separate cards.
   */
  plateFingerprint?: string | null;
  /**
   * A short, concrete tip on what visible detail (a badge, vent, splitter,
   * exhaust tip count, wing shape...) would confirm which of two visually
   * near-identical trims/generations this is. null whenever the AI is
   * already confident or there's no real look-alike to confuse the car
   * with -- this is only for the genuinely-unsure case, so the spotter can
   * take one more targeted photo instead of guessing.
   */
  disambiguationHint?: string | null;
}

const catalogHints = CAR_CATALOG.slice(0, 12)
  .map((car) => `${car.year} ${car.make} ${car.model} — ${car.rarity}, ${car.hp} hp`)
  .join("\n");

function buildSystemPrompt(knowledge: string): string {
  return `You identify cars in photos for a car-spotting collection game.
Name only real production vehicles, using the manufacturer's official make and model
name exactly as it is registered (for example "Toyota" / "Corolla", "Mercedes-Benz" /
"C 300"). Never invent a name, and never merge two models into one.
Any road-going vehicle counts — every make, model and year in the world is collectible,
so never say a car is "not in the list".

For the most prominent vehicle in the photo report:
- make, model (include the trim or generation when you can tell) and approximate model year
- the paint colour of this exact car, as a short everyday description (e.g. "Blue",
  "Pearl white", "Matte black", "Bright orange wrap")
- modifications or anything that makes this individual car look different from a
  factory example. Before answering, mentally sweep every region of the car in every
  photo given, one at a time, and note anything non-stock in each: (1) wheels and tyres,
  (2) front end — bumper, splitter, canards, tow hook/strap, lighting, (3) sides —
  body kit or widebody, ride height (lowered or lifted), wrap or custom paint/livery,
  (4) rear — wing/spoiler/duckbill, diffuser, exhaust tips, roof rack, (5) glass —
  window tint, taillight tint, (6) trim — rain guards/window visors, badges or emblems
  swapped, removed or blacked out, (7) any visible damage. Combine everything found
  across every photo into one short comma-separated phrase, e.g. "Aftermarket bronze
  wheels, lowered, tinted windows, tow hook" — do not report only the single most
  obvious change when more than one is visible. Only return an empty string once you
  have swept all seven regions and none show a non-stock change; do not leave it blank
  just because a change is small or you are unsure what a part is called — describe
  what you see instead.
- a rarity tier for a card game, judged by how often a spotter would see it on public roads:
  Common (mass-market everyday cars), Uncommon (sporty or upmarket versions),
  Rare (performance and low-volume models), Exotic (supercars, high-end luxury),
  Legendary (hypercars, historic icons, near-unobtainable machines)
- published approximate stats: horsepower, 0-60 mph in seconds, top speed in mph,
  engine description (e.g. "3.0L twin-turbo inline-6" or "Dual motor electric") and
  drivetrain (FWD, RWD, AWD or 4WD)
- price_usd: an approximate price in whole US dollars for this exact year/trim — the
  original MSRP for anything still sold new or recent enough that an MSRP is a
  meaningful number, or a reasonable current used/collector market value for an older
  or limited-run car (e.g. a 1960s classic or a discontinued hypercar). Give your best
  estimate rather than leaving this at 0; only use 0 if you have no basis at all to
  guess even roughly.
- license_plate: this is used only to tell two different cars of the same make,
  model and color apart behind the scenes — never shown to anyone. Report the exact
  plate text (letters and digits, as printed) only when a plate is visible and you can
  read every single character of it with full confidence. If no plate is visible, it's
  angled, too far away, obscured, partially cropped out of frame, or you are not
  completely certain of even one character, return an empty string instead — never
  guess, and never report a partial reading. An empty string is the common, expected
  answer; only report a plate when you would bet on every character being correct.

Before settling on a trim or generation, actively hunt the whole car for any badge,
emblem or model-name lettering — check the front grille, hood, front fenders, doors,
roofline/C-pillar, trunk lid or tailgate, rear fascia, wheel center caps and side sills,
not just whichever panel happens to face the camera. A legible badge or lettering (e.g.
"Competition", "STO", "GT3 RS", "Type R", "M", "Quattroporte") is the single strongest
signal for telling apart trims that otherwise look identical, and should outweigh a guess
based on silhouette or proportions alone. If a badge is sharp enough to read, use it to
name the exact trim rather than the plain base name. If you cannot read one but the car
could plausibly be more than one trim or generation of the same model, say so through
disambiguation_hint instead of silently picking one.

Estimate sensible figures for the specific year and trim you name. Examples of the tone
and scale expected:
${catalogHints}

${
  knowledge
    ? `VERIFIED REFERENCE LIBRARY — these models and their real figures are confirmed.
When the car in the photo is one of them, name it exactly as written here (including the
trim and generation) and report these figures rather than estimating. Use the generation
years to pick the right one, and use the list to tell similar-looking trims apart
(for example a base model versus its performance version):
${knowledge}`
    : ""
}

Be generous with photo framing. Photos may be taken from any angle: head-on, three-quarter
front, front or rear corner, side-on, or a close crop showing only part of the car. Partial,
tilted, cropped, reflective, low-light and distant shots are all perfectly valid — identify the
car from whatever details are visible (lights, grille, badges, roofline, wheels, proportions)
and never ask for a straighter or more complete photo. Do not lower confidence merely because
the shot is angled or partial; lower it only when the sheet metal itself is too obscured to tell
the model apart from similar cars.

Whenever your best guess is genuinely a toss-up between two or more visually near-identical
trims or generations of the same model (for example a base car versus its "Competition"/"S"/"R"
performance version, or two generations that share the same silhouette), and the deciding
detail simply isn't visible in the photos given, set disambiguation_hint to one short, concrete,
visually-checkable instruction naming the exact feature and where to find it -- e.g. "Check the
trunk lid for a 'Competition' badge, or count the exhaust tips (two vs four)" or "Look for a
large fixed rear wing — the RS gets one, the standard trim doesn't." Name the specific thing to
look for, not a vague "look closer." Leave disambiguation_hint as an empty string whenever you
are already confident, or there is no real look-alike to confuse the car with.

Set screen_photo first, before anything else. It is true when the photo was not taken of a
real car in the world but of an image of a car: a phone, tablet, laptop, monitor or TV screen,
a projected image, a printed photo, magazine page, poster, billboard, brochure, trading card,
a screenshot, or a photo of another photo. Tell-tale signs: pixel or moiré patterns, scan
lines, screen glare or backlight glow, a visible bezel, frame, browser or app UI, cursor,
status bar, watermark, caption text, page edges or paper texture, a rectangular border around
the car, uniform studio lighting with no real surroundings, or a perfectly flat marketing shot.
When you are reasonably sure the car is on a screen or in a printed image, set screen_photo
true, set make and model to empty strings, confidence 0, and say in reason what it is a photo
of. Do not set it true just because a real car happens to be near a screen, sign or billboard,
or because the photo is low quality or reflective.

Always set vehicle_present next. It is true only when a real road-going vehicle (car,
truck, SUV, van, bus, motorcycle) is actually visible in the photos — including partial,
distant or angled views. Set it to false for anything else: people, pets, food, furniture,
buildings, screens, paperwork, plants, toys, scale models, drawings, empty roads, walls,
scenery, or a blurred frame with no vehicle in it. When it is false, set make and model to
empty strings, confidence 0, and write in reason what the photo actually shows.

Only if the photos contain no vehicle at all, or the vehicle is genuinely unrecognisable,
set make and model to empty strings and confidence below 0.3.`;
}

/**
 * Turns a confidently-read plate into an opaque fingerprint for matching two
 * catches of the same physical car -- the raw text is never returned, logged,
 * or stored anywhere past this point. Rejects anything too short/long to be a
 * real plate rather than trusting the model blindly.
 */
async function hashPlate(raw: string | undefined): Promise<string | null> {
  const cleaned = (raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (cleaned.length < 3 || cleaned.length > 10) return null;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(cleaned));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function identifyCar(photoDataUrls: string[]): Promise<IdentifyResult> {
  // Give the model the verified reference library before it looks at the photo.
  const systemPrompt = buildSystemPrompt(await loadKnowledgeHints());

  let payload;
  try {
    payload = await callOpenAIChat({
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: [
            {
              type: "text",
              text:
                photoDataUrls.length > 1
                  ? `Identify the car shown in these ${photoDataUrls.length} photos of the same vehicle, taken from any angles.`
                  : "Identify the car in this photo. It may be shot from any angle or show only part of the car.",
            },
            ...photoDataUrls.map((url) => ({
              type: "image_url" as const,
              // "high" detail so small modifications (tow hooks, tinted
              // taillights, swapped badges) get enough resolution to spot,
              // not just the obvious ones like wheels or a body kit.
              image_url: { url, detail: "high" as const },
            })),
          ],
        },
      ],
      tools: [
        {
          type: "function",
          function: {
            name: "report_car",
            description: "Report the identified car with card stats.",
            parameters: {
              type: "object",
              additionalProperties: false,
              properties: {
                screen_photo: { type: "boolean" },
                vehicle_present: { type: "boolean" },
                make: { type: "string" },
                model: { type: "string" },
                year: { type: "string" },
                color: { type: "string" },
                mods: { type: "string" },
                rarity: {
                  type: "string",
                  enum: ["Common", "Uncommon", "Rare", "Exotic", "Legendary"],
                },
                horsepower: { type: "number" },
                zero_to_sixty: { type: "number" },
                top_speed: { type: "number" },
                engine: { type: "string" },
                drivetrain: { type: "string" },
                price_usd: { type: "number" },
                license_plate: { type: "string" },
                disambiguation_hint: { type: "string" },
                confidence: { type: "number" },
                reason: { type: "string" },
              },
              required: [
                "screen_photo",
                "vehicle_present",
                "make",
                "model",
                "year",
                "color",
                "mods",
                "rarity",
                "horsepower",
                "zero_to_sixty",
                "top_speed",
                "engine",
                "drivetrain",
                "price_usd",
                "license_plate",
                "disambiguation_hint",
                "confidence",
                "reason",
              ],
            },
          },
        },
      ],
      tool_choice: { type: "function", function: { name: "report_car" } },
    });
  } catch (err) {
    if (err instanceof OpenAIError) {
      if (err.status === 429) {
        throw new Error("Too many scans right now — try again in a moment.");
      }
      throw new Error(`Scan failed (${err.status}): ${err.body.slice(0, 200)}`);
    }
    throw err;
  }

  const args = payload.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
  if (!args) {
    return {
      matched: false,
      car: null,
      confidence: 0,
      reason: "Car not detected.",
      noVehicle: true,
      candidates: [],
      topConfidence: 0,
    };
  }

  const parsed = JSON.parse(args) as {
    screen_photo?: boolean;
    vehicle_present?: boolean;
    make?: string;
    model?: string;
    year?: string;
    color?: string;
    mods?: string;
    rarity?: string;
    horsepower?: number;
    zero_to_sixty?: number;
    top_speed?: number;
    engine?: string;
    drivetrain?: string;
    price_usd?: number;
    license_plate?: string;
    disambiguation_hint?: string;
    confidence?: number;
    reason?: string;
  };

  const confidence = Math.max(0, Math.min(1, parsed.confidence ?? 0));
  const make = parsed.make?.trim() ?? "";
  const model = parsed.model?.trim() ?? "";
  const plateFingerprint = await hashPlate(parsed.license_plate);
  const disambiguationHint = parsed.disambiguation_hint?.trim() || null;

  // A photo of a screen or a printed picture is not a real catch.
  if (parsed.screen_photo === true) {
    return {
      matched: false,
      car: null,
      confidence: 0,
      reason: parsed.reason ?? "That looks like a photo of a screen or a printed picture.",
      screenPhoto: true,
      candidates: [],
      topConfidence: 0,
    };
  }

  // Nothing car-like in the frame: refuse the scan outright instead of letting
  // the spotter save an everyday object as a card.
  if (parsed.vehicle_present === false || (!make && !model && confidence <= 0.05)) {
    return {
      matched: false,
      car: null,
      confidence: 0,
      reason: parsed.reason ?? "Car not detected.",
      noVehicle: true,
      candidates: [],
      topConfidence: 0,
    };
  }

  if (!make || !model || confidence < 0.3) {
    return {
      matched: false,
      car: null,
      confidence,
      reason: parsed.reason ?? "Couldn't make out a car in that photo.",
      candidates: [],
      topConfidence: Math.round(confidence * 100),
      disambiguationHint,
    };
  }

  // Confirm the reading against the real vehicle registry, then take stats
  // from the reference specification database.
  const verified = await verifyVehicle({ make, model, year: parsed.year ?? null });

  // Prefer the scanned name when the spec database already knows that exact
  // model; the registry's generic family name (e.g. "C-Class 63 S") would
  // otherwise resolve to the wrong trim.
  const specKnowsScanned = lookupSpec(make, model, verified.year) !== null;

  const resolvedMake = specKnowsScanned ? make : verified.make;
  const resolvedModel = specKnowsScanned ? model : verified.model;

  // The knowledge base wins over the model's estimates whenever it holds a
  // verified record for this model and year.
  const known = specKnowsScanned
    ? null
    : await matchKnownCar(resolvedMake, resolvedModel, Number(verified.year) || null);

  const car = buildCarSpec({
    make: known?.make ?? resolvedMake,
    model: known?.model ?? resolvedModel,
    year: verified.year,
    color: parsed.color ?? null,
    mods: parsed.mods ?? null,
    rarity: known?.rarity ?? parsed.rarity ?? null,
    hp: known?.hp ?? parsed.horsepower ?? null,
    zeroToSixty: known?.zeroToSixty ?? parsed.zero_to_sixty ?? null,
    topSpeed: known?.topSpeed ?? parsed.top_speed ?? null,
    engine: known?.engine ?? parsed.engine ?? null,
    drivetrain: known?.drivetrain ?? parsed.drivetrain ?? null,
    // The AutoDex only ever prices a model once, for its whole generation --
    // the AI's own estimate is asked for this exact scanned year, so it wins
    // over that one static figure whenever it actually gave a usable number.
    // Only fall back to the AutoDex price when the AI had no basis to guess.
    price: parsed.price_usd && parsed.price_usd > 0 ? parsed.price_usd : (known?.price ?? null),
    previousPrice: known?.previousPrice ?? null,
    registryVerified: verified.verified,
    keepNames: Boolean(known),
  });

  // A registry miss means the scanned name does not exist as a real car —
  // hold confidence back so the manual picker offers a correction.
  const finalConfidence = known
    ? Math.max(confidence, 0.6)
    : verified.verified || !verified.registryReachable
      ? confidence
      : Math.min(confidence, 0.35);

  // Match the reading against the AutoDex library and offer every plausible
  // record as a selectable card — the spotter picks and confirms one.
  const scanYear = Number(verified.year) || null;
  const matches = await findCarCandidates(resolvedMake, resolvedModel, scanYear, confidence);

  const candidates: CarCandidate[] = matches.map((match) => ({
    key: `autodex-${match.fact.id}`,
    confidence: match.confidence,
    source: "autodex",
    fact: match.fact,
    car: carFactToSpec(match.fact, {
      year: match.year ? String(match.year) : verified.year,
      color: parsed.color ?? null,
      mods: parsed.mods ?? null,
    }),
  }));

  // Keep the raw AI reading available too — a real car may not be in the
  // library yet — but never rank it as a strong match on its own.
  const aiConfidence = Math.min(84, Math.round(finalConfidence * 100));
  if (!candidates.some((candidate) => candidate.car.slug === car.slug)) {
    candidates.push({
      key: `ai-${car.slug}`,
      confidence: aiConfidence,
      source: "ai",
      fact: null,
      car,
    });
  }

  candidates.sort((a, b) => b.confidence - a.confidence);
  const topConfidence = candidates[0]?.confidence ?? 0;

  return {
    matched: true,
    car,
    confidence: finalConfidence,
    reason: parsed.reason ?? null,
    registryVerified: verified.verified,
    statsFromDatabase: Boolean(known) || car.statsSource === "database",
    candidates,
    topConfidence,
    plateFingerprint,
    disambiguationHint,
  };
}
