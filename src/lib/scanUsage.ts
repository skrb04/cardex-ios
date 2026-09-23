import { supabase } from "@/integrations/supabase/client";

// Kept in sync by hand with MONTHLY_SCAN_LIMIT in
// supabase/functions/car-ai/index.ts — the edge function is the source of
// truth for enforcement, this is just what the UI displays.
export const MONTHLY_SCAN_LIMIT = 50;

export interface ScanUsage {
  used: number;
  limit: number;
  remaining: number;
  /** Midnight UTC on the 1st of next month, when the count resets. */
  resetsAt: Date;
}

function currentPeriod(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

function nextResetDate(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

export function formatResetDate(date: Date): string {
  // resetsAt is midnight UTC — format in UTC too, or a phone behind UTC
  // would roll it back to the previous day's local date.
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

/** Reads the caller's own scan count for the current month (RLS-scoped). */
export async function getScanUsage(): Promise<ScanUsage> {
  const { data, error } = await supabase
    .from("scan_usage")
    .select("count")
    .eq("period", currentPeriod())
    .maybeSingle();
  if (error) throw new Error(error.message);

  const used = data?.count ?? 0;
  return {
    used,
    limit: MONTHLY_SCAN_LIMIT,
    remaining: Math.max(MONTHLY_SCAN_LIMIT - used, 0),
    resetsAt: nextResetDate(),
  };
}
