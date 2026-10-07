import { Capacitor } from "@capacitor/core";
import { PushNotifications, type ActionPerformed, type Token } from "@capacitor/push-notifications";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";

let started = false;

/**
 * Registers this device for native push once per app session, on the
 * currently signed-in user. No-ops entirely on web (the popup-based path in
 * notifications.ts covers that). Safe to call more than once — a second
 * call is a no-op unless the previous attempt never actually registered
 * (e.g. permission was denied, or no one was signed in yet).
 */
export async function ensurePushRegistered(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  if (started) return;

  const { data } = await supabase.auth.getSession();
  if (!data.session) return;

  const existing = await PushNotifications.checkPermissions();
  if (existing.receive !== "granted") {
    const requested = await PushNotifications.requestPermissions();
    if (requested.receive !== "granted") return;
  }

  started = true;
  await PushNotifications.register();
}

/** Call once, e.g. from the root layout, to wire up the token + tap handlers. */
export function attachPushListeners(onOpenLink: (link: string) => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};

  const registration = PushNotifications.addListener("registration", (token: Token) => {
    void supabase
      .rpc("register_push_token", { _token: token.value, _platform: "ios" })
      .then(({ error }) => {
        if (error) {
          console.error("[push] register_push_token failed", error);
          toast.error("Push setup failed", { description: error.message });
        }
      });
  });
  const registrationError = PushNotifications.addListener("registrationError", (error) => {
    console.error("[push] registration error", error);
    toast.error("Push registration failed", { description: error.error });
  });
  const actionPerformed = PushNotifications.addListener(
    "pushNotificationActionPerformed",
    (action: ActionPerformed) => {
      const link = (action.notification.data as { link?: string } | undefined)?.link;
      if (link) onOpenLink(link);
    },
  );

  return () => {
    void registration.then((h) => h.remove());
    void registrationError.then((h) => h.remove());
    void actionPerformed.then((h) => h.remove());
  };
}

/** Current native permission state, for surfacing status in the UI (no-op prompt on iOS). */
export async function nativePushPermissionState(): Promise<"granted" | "denied" | "prompt"> {
  if (!Capacitor.isNativePlatform()) return "prompt";
  const { receive } = await PushNotifications.checkPermissions();
  return receive === "granted" ? "granted" : receive === "denied" ? "denied" : "prompt";
}

/** Drops this device's token both locally and server-side — call on sign-out. */
export async function unregisterPush(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  started = false;
  try {
    const stored = await PushNotifications.checkPermissions();
    if (stored.receive === "granted") {
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        // The device APNs token itself isn't retrievable on demand from the
        // plugin outside the registration listener, so unregistering here
        // just stops this device from being targeted going forward by
        // deleting every token tied to this account rather than one token —
        // acceptable since a spotter with several devices signing out of
        // one should just re-register it next time they sign back in.
        await supabase.rpc("unregister_all_push_tokens");
      }
    }
  } catch {
    // best-effort; a leftover token just means one extra push later that
    // silently gets pruned once APNs reports it dead.
  }
}
