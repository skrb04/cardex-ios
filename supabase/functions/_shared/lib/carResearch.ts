/**
 * Ported from src/lib/carResearch.server.ts for the Supabase Edge Functions
 * runtime (Deno).
 *
 * Deviation from the source: the AI call now goes through the shared
 * `callOpenAIChat` helper (OpenAI's Chat Completions API, `gpt-4o`,
 * `Authorization: Bearer OPENAI_API_KEY`) instead of a direct `fetch` to
 * Lovable's gateway (`Lovable-API-Key`, model `openai/gpt-6-astra`). The
 * request shape (system/user messages, `response_format: json_schema`) and
 * every parsing/validation rule are otherwise unchanged.
 *
 * Researches a vehicle model that the AutoDex does not know yet.
 *
 * Triggered when a spotter corrects a card's title to a model that has no
 * `public.cars` row. The researched facts are filed in `public.car_submissions`
 * for admin approval — nothing enters the AutoDex automatically.
 */
import { ASPIRATIONS } from "./cars.ts";
import { callOpenAIChat } from "../openai.ts";

const RARITIES = ["Common", "Uncommon", "Rare", "Exotic", "Legendary"] as const;

export interface ResearchedCar {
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
  description: string | null;
  fun_facts: string[];
  source_name: string;
  source_url: string;
}

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["make", "model", "year_start"],
  properties: {
    make: { type: "string" },
    model: { type: "string" },
    generation: { type: ["string", "null"] },
    trim: { type: ["string", "null"] },
    year_start: { type: "integer" },
    year_end: { type: ["integer", "null"] },
    body_style: { type: ["string", "null"] },
    engine: { type: ["string", "null"] },
    displacement_liters: { type: ["number", "null"] },
    cylinder_count: { type: ["integer", "null"] },
    aspiration: { type: ["string", "null"], enum: [...ASPIRATIONS, null] },
    horsepower: { type: ["integer", "null"] },
    torque_lb_ft: { type: ["integer", "null"] },
    drivetrain: { type: ["string", "null"] },
    transmission: { type: ["string", "null"] },
    fuel_type: { type: ["string", "null"] },
    country_of_origin: { type: ["string", "null"] },
    top_speed_mph: { type: ["integer", "null"] },
    zero_to_sixty_seconds: { type: ["number", "null"] },
    rarity: { type: ["string", "null"], enum: [...RARITIES, null] },
    description: { type: ["string", "null"] },
    fun_facts: { type: "array", items: { type: "string" } },
    source_name: { type: "string" },
    source_url: { type: "string" },
    enough_data: { type: "boolean" },
  },
} as const;

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function int(value: unknown): number | null {
  const n = num(value);
  return n === null ? null : Math.round(n);
}

function str(value: unknown): string | null {
  const text = typeof value === "string" ? value.trim() : "";
  return text.length > 0 ? text : null;
}

function oneOf(value: unknown, allowed: readonly string[]): string | null {
  const text = str(value);
  if (!text) return null;
  return allowed.find((option) => option.toLowerCase() === text.toLowerCase()) ?? null;
}

/**
 * Looks the model up and returns verified-style facts, or null when there is
 * not enough reliable data (rather than guessing).
 */
export async function researchCar(
  make: string,
  model: string,
  year: string | null,
): Promise<ResearchedCar | null> {
  try {
    const payload = await callOpenAIChat({
      messages: [
        {
          role: "system",
          content: `You compile a reference record for one real production vehicle model, for a
car-spotting reference library. Report published manufacturer / motoring-press figures only.

Rules:
- Use the exact trim named. An "X5 M" is not an "X5"; a "911 Targa 4 GTS" is not a "911 Carrera".
- Split the name properly: "model" is the model line ("911", "Civic"), "trim" is the variant
  ("Targa 4 GTS", "Type R"). "generation" is the factory code when there is one ("992", "FK8").
- year_start / year_end cover the production years of that exact trim and generation. Leave
  year_end null when it is still on sale.
- Choose the generation that was sold in the model year given.
- aspiration must be one of: ${ASPIRATIONS.join(", ")}.
- rarity is how often a spotter sees one on public roads: Common (mass-market), Uncommon
  (sporty or upmarket versions), Rare (performance, low-volume), Exotic (supercars, high-end
  luxury), Legendary (hypercars, historic icons).
- description: two friendly, knowledgeable sentences for a beginner. fun_facts: 2-3 short facts.
- source_name / source_url: the single most authoritative public source (manufacturer press
  release, or Wikipedia). Never invent a URL.
- Set enough_data to false and leave figures null if you are not confident about this exact
  trim and year. Never guess numbers.
- Never mention owners, license plates, VINs or locations, and never encourage unsafe driving.`,
        },
        {
          role: "user",
          content: `Compile the reference record for: ${year ?? ""} ${make} ${model}`.trim(),
        },
      ],
      response_format: {
        type: "json_schema",
        json_schema: { name: "car_record", strict: false, schema: SCHEMA },
      },
    });

    const content = payload.choices?.[0]?.message?.content;
    if (!content) return null;

    const raw = JSON.parse(content) as Record<string, unknown>;
    if (raw["enough_data"] === false) return null;

    const resolvedMake = str(raw["make"]);
    const resolvedModel = str(raw["model"]);
    const yearStart = int(raw["year_start"]);
    if (!resolvedMake || !resolvedModel || !yearStart) return null;
    // A record with no performance data at all is not worth reviewing.
    if (!int(raw["horsepower"]) && !str(raw["engine"])) return null;

    const facts = Array.isArray(raw["fun_facts"])
      ? (raw["fun_facts"] as unknown[]).map(str).filter((fact): fact is string => Boolean(fact))
      : [];

    return {
      make: resolvedMake,
      model: resolvedModel,
      generation: str(raw["generation"]),
      trim: str(raw["trim"]),
      year_start: yearStart,
      year_end: int(raw["year_end"]),
      body_style: str(raw["body_style"]),
      engine: str(raw["engine"]),
      displacement_liters: num(raw["displacement_liters"]),
      cylinder_count: int(raw["cylinder_count"]),
      aspiration: oneOf(raw["aspiration"], ASPIRATIONS),
      horsepower: int(raw["horsepower"]),
      torque_lb_ft: int(raw["torque_lb_ft"]),
      drivetrain: str(raw["drivetrain"]),
      transmission: str(raw["transmission"]),
      fuel_type: str(raw["fuel_type"]),
      country_of_origin: str(raw["country_of_origin"]),
      top_speed_mph: int(raw["top_speed_mph"]),
      zero_to_sixty_seconds: num(raw["zero_to_sixty_seconds"]),
      rarity: oneOf(raw["rarity"], RARITIES),
      description: str(raw["description"]),
      fun_facts: facts.slice(0, 4),
      source_name: str(raw["source_name"]) ?? "AI research",
      source_url: str(raw["source_url"]) ?? "",
    };
  } catch {
    return null;
  }
}
