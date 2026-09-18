/**
 * Ported from src/lib/carStats.server.ts for the Supabase Edge Functions
 * runtime (Deno).
 *
 * Deviations from the source:
 *  - The AI call now goes through the shared `callOpenAIChat` helper (OpenAI's
 *    Chat Completions API, `gpt-4o`, `Authorization: Bearer OPENAI_API_KEY`)
 *    instead of a direct `fetch` to Lovable's gateway.
 *  - The source used a different model per call via Lovable's multi-provider
 *    gateway (`google/gemini-3.8-flash` here, `openai/gpt-6-astra` for
 *    identify/research). Calling OpenAI directly means only OpenAI models are
 *    available, so this now uses the same `gpt-4o` model as the other two
 *    actions. The request shape (tool-calling, schema, validation ranges) is
 *    otherwise unchanged.
 *
 * Resolves published card stats for a make / model / year.
 *
 * The reference spec database wins when it knows the exact model (including
 * performance trims such as "X5 M" or "Civic Si"). Otherwise OpenAI researches
 * published figures for that specific trim and year.
 */
import { isRarity, type Rarity } from "./carCatalog.ts";
import { lookupSpec } from "./vehicleSpecs.ts";
import { callOpenAIChat } from "../openai.ts";

export interface ResolvedStats {
  rarity: Rarity;
  hp: number;
  zeroToSixty: number;
  topSpeed: number;
  engine: string;
  drivetrain: string;
  /** Where the figures came from. */
  source: "database" | "research";
}

export async function resolveCarStats(
  make: string,
  model: string,
  year: string | null,
): Promise<ResolvedStats | null> {
  const spec = lookupSpec(make, model, year);
  if (spec) {
    return {
      rarity: spec.rarity,
      hp: spec.hp,
      zeroToSixty: spec.zeroToSixty,
      topSpeed: spec.topSpeed,
      engine: spec.engine,
      drivetrain: spec.drivetrain,
      source: "database",
    };
  }

  try {
    const payload = await callOpenAIChat({
      messages: [
        {
          role: "system",
          content: `You report published manufacturer / press specifications for a real production
vehicle trim, for a car-spotting card game. Use the exact trim named — an "X5 M" is not an
"X5", a "Civic Si" is not a base "Civic". Report figures for the model year given (use the
closest generation when that exact year was not sold). Rarity tiers, judged by how often a
spotter sees one on public roads: Common (mass-market), Uncommon (sporty or upmarket
versions), Rare (performance and low-volume models), Exotic (supercars, high-end luxury),
Legendary (hypercars and historic icons). Never invent a model that does not exist.`,
        },
        {
          role: "user",
          content: `Specifications for a ${year ?? ""} ${make} ${model}`.trim(),
        },
      ],
      tools: [
        {
          type: "function",
          function: {
            name: "report_specs",
            description: "Report published specifications for the trim.",
            parameters: {
              type: "object",
              properties: {
                known: { type: "boolean" },
                rarity: {
                  type: "string",
                  enum: ["Common", "Uncommon", "Rare", "Exotic", "Legendary"],
                },
                hp: { type: "number" },
                zero_to_sixty: { type: "number" },
                top_speed: { type: "number" },
                engine: { type: "string" },
                drivetrain: { type: "string" },
              },
              required: [
                "known",
                "rarity",
                "hp",
                "zero_to_sixty",
                "top_speed",
                "engine",
                "drivetrain",
              ],
              additionalProperties: false,
            },
          },
        },
      ],
      tool_choice: { type: "function", function: { name: "report_specs" } },
    });

    const args = payload.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
    if (!args) return null;
    const parsed = JSON.parse(args) as Record<string, unknown>;
    if (parsed["known"] === false) return null;

    const hp = Math.round(Number(parsed["hp"]));
    const zeroToSixty = Number(parsed["zero_to_sixty"]);
    const topSpeed = Math.round(Number(parsed["top_speed"]));
    const rarity = parsed["rarity"];
    const engine = String(parsed["engine"] ?? "").trim();
    const drivetrain = String(parsed["drivetrain"] ?? "").trim().toUpperCase();

    // Guard against nonsense figures.
    if (!isRarity(rarity)) return null;
    if (!Number.isFinite(hp) || hp < 40 || hp > 2000) return null;
    if (!Number.isFinite(zeroToSixty) || zeroToSixty < 1.4 || zeroToSixty > 20) return null;
    if (!Number.isFinite(topSpeed) || topSpeed < 60 || topSpeed > 320) return null;
    if (!engine || !drivetrain) return null;

    return {
      rarity,
      hp,
      zeroToSixty: Math.round(zeroToSixty * 10) / 10,
      topSpeed,
      engine,
      drivetrain,
      source: "research",
    };
  } catch {
    return null;
  }
}
