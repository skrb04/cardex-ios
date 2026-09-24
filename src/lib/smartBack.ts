import type { useRouter } from "@tanstack/react-router";

/**
 * Goes back to whatever screen actually opened this one. Falls back to a
 * fixed destination only when there's no real history to return to --
 * router.history.canGoBack() is false solely at the very first entry of
 * this session, which is exactly what a deep link (a push notification tap,
 * window.location.assign) leaves you at.
 */
export function goBack(router: ReturnType<typeof useRouter>, fallback: () => void): void {
  if (router.history.canGoBack()) {
    router.history.back();
  } else {
    fallback();
  }
}
