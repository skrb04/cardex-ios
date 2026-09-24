import { App, type URLOpenListenerEvent } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

import { supabase } from "@/integrations/supabase/client";

/** Must match the scheme registered in ios/App/App/Info.plist (CFBundleURLTypes). */
const SCHEME = "com.apexgarage.app://";
export const AUTH_CALLBACK_URL = `${SCHEME}auth-callback`;

/**
 * Finishes the sign-in when a spotter taps the confirmation link from their
 * email on the same device the app is installed on. Tapping a link with our
 * custom scheme hands the raw URL to this listener instead of loading it as
 * a page, so supabase-js's usual "parse window.location on load" handling
 * (detectSessionInUrl) never sees it -- the tokens/code have to be pulled out
 * of that URL and applied by hand. Covers both flows Supabase might send:
 * a `#access_token=`/`refresh_token=` fragment (implicit), or a `?code=`
 * query param (PKCE).
 */
export function attachAuthDeepLinkListener(onSignedIn: () => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};

  const listener = App.addListener("appUrlOpen", (event: URLOpenListenerEvent) => {
    void handleAuthCallbackUrl(event.url, onSignedIn);
  });

  return () => {
    void listener.then((handle) => handle.remove());
  };
}

async function handleAuthCallbackUrl(url: string, onSignedIn: () => void): Promise<void> {
  if (!url.startsWith(SCHEME)) return;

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
  if (hashIndex === -1) return;
  const params = new URLSearchParams(url.slice(hashIndex + 1));
  const access_token = params.get("access_token");
  const refresh_token = params.get("refresh_token");
  if (access_token && refresh_token) {
    const { error } = await supabase.auth.setSession({ access_token, refresh_token });
    if (!error) onSignedIn();
  }
}
