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

const PENDING_FRIEND_CODE_KEY = "apexgarage:pending-friend-code";

/**
 * Remembers a friend code picked up from an invite link at signup time, same
 * localStorage-bridge reasoning as markJustSignedUp -- a signup that requires
 * email confirmation only actually gets a session later, via a completely
 * separate deep link that carries no query params of its own.
 */
export function markPendingFriendCode(code: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PENDING_FRIEND_CODE_KEY, code);
  } catch {
    // best-effort — worst case this invite's friend code never gets applied
  }
}

/** Reads and clears the pending friend code in one step, so it's only ever applied once. */
export function consumePendingFriendCode(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(PENDING_FRIEND_CODE_KEY);
    window.localStorage.removeItem(PENDING_FRIEND_CODE_KEY);
    return value;
  } catch {
    return null;
  }
}
