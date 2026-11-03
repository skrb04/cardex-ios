/**
 * Shared "what does this car cost today" AI estimate -- one text-only
 * gpt-4o-mini call (cheaper than the vision-capable model used for photo
 * identification; this is a plain lookup, not an image). Used anywhere a
 * fresh price is needed for a named vehicle: the daily AutoDex refresh, the
 * one-time spot backfill, and a spotter's manual rename/year edit.
 *
 * Takes a specific model year when one is known (a rename, a single AutoDex
 * row for a narrow generation) so the estimate reflects that exact year
 * rather than a whole generation's span -- an older or newer year within the
 * same generation can be worth meaningfully more or less.
 */
import { callOpenAIChat, OpenAIError } from "../openai.ts";

export interface CarPriceSubject {
  make: string;
  model: string;
  /** A specific model year, when one is known. */
  year?: string | number | null;
  /** A generation's year span, used only when there's no single year to anchor to. */
  yearRange?: string | null;
  generation?: string | null;
  trim?: string | null;
  rarity?: string | null;
  hp?: number | null;
}

export async function estimateCarPrice(car: CarPriceSubject): Promise<number | null> {
  const name = [car.make, car.model, car.generation, car.trim].filter(Boolean).join(" ");
  const years = car.year != null && car.year !== "" ? `${car.year}` : (car.yearRange ?? null);

  let payload;
  try {
    payload = await callOpenAIChat({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content:
            "You estimate approximate current car prices in whole US dollars for a car-collecting app. " +
            "Give the original MSRP for a model still sold new or recent enough that one is meaningful, " +
            "or a reasonable current used/collector market value for an older or discontinued model. " +
            "When you're given one specific model year, price that exact year -- the same generation can " +
            "be worth meaningfully more or less from one year to the next. When you're given a year range " +
            "instead, give one reasonable representative figure for that whole span. " +
            "Always give your best estimate -- never refuse, and never answer with 0 unless the vehicle " +
            "is entirely unknown to you.",
        },
        {
          role: "user",
          content: `${name}${years ? ` (${years})` : ""}${car.rarity ? `, rarity tier: ${car.rarity}` : ""}${car.hp ? `, ${car.hp} hp` : ""}. What is this car worth today, in US dollars?`,
        },
      ],
      tools: [
        {
          type: "function",
          function: {
            name: "report_price",
            description: "Report the car's estimated current price in US dollars.",
            parameters: {
              type: "object",
              additionalProperties: false,
              properties: { price_usd: { type: "number" } },
              required: ["price_usd"],
            },
          },
        },
      ],
      tool_choice: { type: "function", function: { name: "report_price" } },
    });
  } catch (err) {
    if (err instanceof OpenAIError) {
      console.error("[priceEstimate]", name, err.message);
      return null;
    }
    throw err;
  }

  const args = payload.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
  if (!args) return null;
  const parsed = JSON.parse(args) as { price_usd?: number };
  const price = parsed.price_usd;
  return typeof price === "number" && Number.isFinite(price) && price > 0 ? Math.round(price) : null;
}
