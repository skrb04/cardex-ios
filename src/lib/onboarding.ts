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

const JUST_SIGNED_UP_KEY = "apexgarage:just-signed-up";

/**
 * Flags that an account was just created, so the tour can tell that apart
 * from an existing spotter simply signing in fresh on a new device. Uses
 * localStorage (not sessionStorage) since a signup that requires email
 * confirmation resumes in a different tab/session once they tap the link.
 */
export function markJustSignedUp(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(JUST_SIGNED_UP_KEY, "1");
  } catch {
    // best-effort — worst case the auto-tour just doesn't show for this signup
  }
}

/** Reads and clears the just-signed-up flag in one step, so it never re-fires. */
export function consumeJustSignedUp(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const value = window.localStorage.getItem(JUST_SIGNED_UP_KEY) === "1";
    window.localStorage.removeItem(JUST_SIGNED_UP_KEY);
    return value;
  } catch {
    return false;
  }
}
