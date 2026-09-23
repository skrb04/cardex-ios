import { useQuery } from "@tanstack/react-query";

import { getScanUsage } from "@/lib/scanUsage";

export function useScanUsage() {
  return useQuery({
    queryKey: ["scan-usage"],
    queryFn: getScanUsage,
    staleTime: 15_000,
  });
}
