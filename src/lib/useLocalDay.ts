import { useEffect, useState } from "react";

function currentTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** The device's local calendar day as YYYY-MM-DD, usable outside React too. */
export function currentDay(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * The viewer's local calendar day, refreshed automatically the moment their
 * clock passes midnight (and whenever the tab comes back into focus), so
 * anything keyed on "today" rotates without a manual refresh.
 */
export function useLocalDay(): { day: string; timeZone: string } {
  const [day, setDay] = useState(currentDay);
  const [timeZone] = useState(currentTimeZone);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;

    const sync = () => {
      const next = currentDay();
      setDay((prev) => (prev === next ? prev : next));
    };

    const schedule = () => {
      const now = new Date();
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      // small buffer so we land just after the boundary
      const delay = Math.max(midnight.getTime() - now.getTime() + 1000, 1000);
      timer = setTimeout(() => {
        sync();
        schedule();
      }, delay);
    };

    schedule();

    const onVisible = () => {
      if (document.visibilityState === "visible") sync();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", sync);

    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", sync);
    };
  }, []);

  return { day, timeZone };
}
