import { useEffect, useState } from "react";

import { searchRegistryModels, type RegistryModelResult } from "@/lib/registry.functions";

/**
 * Debounced vehicle-database search that kicks in when the local spec list
 * has no (or few) matches for what the user typed. "Takes a second" — the
 * registry lookup runs after a short pause and streams results back.
 */
export function useRegistryModels(query: string, localMatchCount: number) {
  const [results, setResults] = useState<RegistryModelResult[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 3 || localMatchCount > 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(() => {
      searchRegistryModels({ query: q })
        .then((rows) => {
          if (!cancelled) setResults(rows);
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 600);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, localMatchCount]);

  return { results, searching };
}
