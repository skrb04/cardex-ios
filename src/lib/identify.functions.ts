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
  if (error) throw new Error(error.message);
  if (!result) throw new Error("Scan failed — no response from the identification service.");
  return result;
}
