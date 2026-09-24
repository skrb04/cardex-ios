import { supabase } from "@/integrations/supabase/client";

// Kept in sync by hand with MONTHLY_SCAN_LIMIT in
// supabase/functions/car-ai/index.ts — the edge function is the source of
// truth for enforcement, this is just what the UI displays.
export const MONTHLY_SCAN_LIMIT = 100;

export interface ScanUsage {
  used: number;
  limit: number;
  remaining: number;
  /** Midnight UTC on the anniversary of the user's cycle start. */
  resetsAt: Date;
}

function addMonthsUTC(date: Date, months: number): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, date.getUTCDate()));
}

/** Rolls `cycleStart` forward by whole months until its *next* boundary is in the future. */
function currentCycleStart(cycleStart: Date, now: Date): Date {
  let start = cycleStart;
  while (addMonthsUTC(start, 1).getTime() <= now.getTime()) start = addMonthsUTC(start, 1);
  return start;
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

/**
 * Hands back a scan charged by an identify call that didn't end in a saved
 * card (retaken, backed out of, or rejected as not a real car) — the AI cost
 * was already spent either way, but nothing kept shouldn't count against the
 * limit.
 */
export async function refundScanUsage(): Promise<void> {
  const { error } = await supabase.rpc("refund_scan_usage");
  if (error) throw new Error(error.message);
}

/**
 * Reads the caller's own scan usage (RLS-scoped) and reports it against
 * their *current* cycle. The stored row only rolls forward server-side on
 * the next scan (see increment_scan_usage), so if a cycle boundary has
 * already passed since the last scan, this recomputes it here for display
 * rather than showing a stale count or a reset date in the past.
 */
export async function getScanUsage(): Promise<ScanUsage> {
  const { data, error } = await supabase
    .from("scan_usage")
    .select("cycle_start, count")
    .maybeSingle();
  if (error) throw new Error(error.message);

  const now = new Date();
  // No row yet means no scan has ever been taken — the cycle effectively
  // starts today, once they take their first one.
  const storedCycleStart = data ? new Date(`${data.cycle_start}T00:00:00Z`) : now;
  const activeCycleStart = currentCycleStart(storedCycleStart, now);
  const used = data && activeCycleStart.getTime() === storedCycleStart.getTime() ? data.count : 0;

  return {
    used,
    limit: MONTHLY_SCAN_LIMIT,
    remaining: Math.max(MONTHLY_SCAN_LIMIT - used, 0),
    resetsAt: addMonthsUTC(activeCycleStart, 1),
  };
}
