import { z } from "zod";

import { searchRegistry } from "@/lib/vehicleRef";

export interface RegistryModelResult {
  make: string;
  model: string;
}

const SearchInput = z.object({ query: z.string().trim().min(2).max(60) });

/**
 * Free-text search of the NHTSA vehicle registry — used when a make/model is
 * not in the built-in spec list, so any real car can still be found.
 */
export async function searchRegistryModels(
  input: z.infer<typeof SearchInput>,
): Promise<RegistryModelResult[]> {
  const data = SearchInput.parse(input);
  return searchRegistry(data.query);
}
