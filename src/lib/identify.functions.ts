import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import type { CarSpec } from "@/lib/carCatalog";
import type { CarCandidate } from "@/lib/carFacts";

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
   * plate text itself. null whenever no plate was legible, so saveSpot's
   * matching logic only ever uses a plate to split two cards apart when the
   * read was actually trustworthy, never on a shaky or partial one.
   */
  plateFingerprint?: string | null;
  /**
   * A short, concrete tip on what visible detail (a badge, vent, splitter,
   * exhaust tip count, wing shape...) would confirm which of two visually
   * near-identical trims/generations this is. null when the AI is already
   * confident or there's no real look-alike to confuse the car with.
   */
  disambiguationHint?: string | null;
}

const IdentifyInput = z.object({
  photoDataUrls: z.array(z.string().startsWith("data:image/")).min(1).max(3),
});

/**
 * Identifies the car in 1-3 photos. The actual AI vision call lives in the
 * `car-ai` Supabase Edge Function (`action: "identify"`) because it needs an
 * AI-provider secret that can never ship inside this native client.
 */
export async function identifyCar(input: z.infer<typeof IdentifyInput>): Promise<IdentifyResult> {
  const data = IdentifyInput.parse(input);

  const { data: result, error } = await supabase.functions.invoke<IdentifyResult>("car-ai", {
    body: { action: "identify", photoDataUrls: data.photoDataUrls },
  });
  if (error) {
    // FunctionsHttpError exposes the raw Response on `.context` — read it so
    // a 429 scan-limit response surfaces a real message instead of
    // supabase-js's generic "non-2xx status code" text.
    const context = (error as { context?: Response }).context;
    if (context) {
      const body: unknown = await context.json().catch(() => null);
      if (
        body &&
        typeof body === "object" &&
        "code" in body &&
        body.code === "scan_limit_reached"
      ) {
        throw new Error("You've hit your monthly scan limit — it resets next month.");
      }
    }
    throw new Error(error.message);
  }
  if (!result) throw new Error("Scan failed — no response from the identification service.");
  return result;
}
