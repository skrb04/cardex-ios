import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import type { CarCardFact } from "@/lib/carFacts";

export interface CarFilterChoices {
  makes: string[];
  bodyStyles: string[];
  drivetrains: string[];
  countries: string[];
  fuelTypes: string[];
  yearRange: { min: number; max: number };
}

const SearchInput = z.object({
  q: z.string().trim().max(80).optional(),
  make: z.string().trim().max(60).optional(),
  bodyStyle: z.string().trim().max(60).optional(),
  drivetrain: z.string().trim().max(40).optional(),
  country: z.string().trim().max(60).optional(),
  fuelType: z.string().trim().max(40).optional(),
  yearFrom: z.number().int().min(1900).max(2100).optional(),
  yearTo: z.number().int().min(1900).max(2100).optional(),
  limit: z.number().int().min(1).max(60).optional(),
});

/** Free-text + filtered search of the AutoDex model library. */
export async function searchCarFacts(input: z.infer<typeof SearchInput>): Promise<CarCardFact[]> {
  const data = SearchInput.parse(input);
  const { queryCars } = await import("@/lib/cars.server");
  const { toCardFact } = await import("@/lib/carKnowledge.server");

  const rows = await queryCars(supabase, {
    q: data.q || undefined,
    make: data.make || undefined,
    bodyStyle: data.bodyStyle || undefined,
    drivetrain: data.drivetrain || undefined,
    country: data.country || undefined,
    fuelType: data.fuelType || undefined,
    yearFrom: data.yearFrom,
    yearTo: data.yearTo,
    limit: data.limit ?? 40,
  });
  return rows.map(toCardFact);
}

/** The values that actually exist in the library, for the filter controls. */
export async function listCarFilterChoices(): Promise<CarFilterChoices> {
  const { loadCarFilterOptions } = await import("@/lib/cars.server");
  const options = await loadCarFilterOptions(supabase);
  return {
    makes: options.makes,
    bodyStyles: options.bodyStyles,
    drivetrains: options.drivetrains,
    countries: options.countries,
    fuelTypes: options.fuelTypes,
    yearRange: options.yearRange,
  };
}
