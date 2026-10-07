import { App, type URLOpenListenerEvent } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

import { supabase } from "@/integrations/supabase/client";

/** Must match the scheme registered in ios/App/App/Info.plist (CFBundleURLTypes). */
const SCHEME = "com.apexgarage.app://";
export const AUTH_CALLBACK_URL = `${SCHEME}auth-callback`;

/**
 * The real web deployment -- also the Associated Domains entry (see
 * ios/App/App/App.entitlements), so a friend-invite link tapped on a device
 * that already has the app installed launches straight into it instead of
 * Safari/Chrome, the same way the custom scheme does for the email
 * confirmation link below.
 */
export const PUBLIC_WEB_ORIGIN = "https://cardex-ios.vercel.app";

/**
 * Finishes the sign-in when a spotter taps the confirmation link from their
 * email on the same device the app is installed on, or routes a tapped
 * friend-invite link to the in-app signup screen. Either kind of link hands
 * the raw URL to this listener instead of loading it as a page, so
 * supabase-js's usual "parse window.location on load" handling
 * (detectSessionInUrl) never sees it -- everything has to be pulled out of
 * the URL and applied by hand. Covers three cases: a `#access_token=`/
 * `refresh_token=` fragment or a `?code=` query param (the two flows
 * Supabase's email confirmation might send), and a plain `/auth` path (a
 * friend-invite link via Universal Links).
 */
export function attachAuthDeepLinkListener(
  onSignedIn: () => void,
  onAuthLink: (path: string) => void,
): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};

  const listener = App.addListener("appUrlOpen", (event: URLOpenListenerEvent) => {
    void handleAuthCallbackUrl(event.url, onSignedIn, onAuthLink);
  });

  return () => {
    void listener.then((handle) => handle.remove());
  };
}

async function handleAuthCallbackUrl(
  url: string,
  onSignedIn: () => void,
  onAuthLink: (path: string) => void,
): Promise<void> {
  if (!url.startsWith(SCHEME) && !url.startsWith(`${PUBLIC_WEB_ORIGIN}/`)) return;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return;
  }

  const code = parsed.searchParams.get("code");
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) onSignedIn();
    return;
  }

  const hashIndex = url.indexOf("#");
  if (hashIndex !== -1) {
    const params = new URLSearchParams(url.slice(hashIndex + 1));
    const access_token = params.get("access_token");
    const refresh_token = params.get("refresh_token");
    if (access_token && refresh_token) {
      const { error } = await supabase.auth.setSession({ access_token, refresh_token });
      if (!error) onSignedIn();
    }
    return;
  }

  if (parsed.pathname === "/auth") {
    onAuthLink(`/auth${parsed.search}`);
  }
}
