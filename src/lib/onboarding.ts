const SEEN_KEY = "apexgarage:onboarding-seen";

/** Whether this device has already dismissed the first-run tutorial. */
export function hasSeenOnboarding(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return true;
  }
}

export function markOnboardingSeen(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SEEN_KEY, "1");
  } catch {
    // storage unavailable (private mode, etc.) — the tour just shows again next launch
  }
}
