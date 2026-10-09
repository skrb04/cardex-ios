import type { CapacitorConfig } from "@capacitor/cli";

/**
 * ApexGarage native shell (Capacitor) — self-contained build.
 *
 * Unlike the web app's shell (which points at the deployed lovable.app site),
 * this one bundles the built client SPA (`dist/`) straight into the app, so
 * it launches instantly and works without a server of our own. It still
 * needs a network connection to reach Supabase (auth/db/storage) and the two
 * `car-ai` / `shared-spot` Edge Functions for AI identification and stranger
 * card shares — same as any social app — but there is no bespoke backend to
 * keep alive.
 *
 * To point the app at a local dev server while developing instead of the
 * bundled build, run:
 *   CAP_SERVER_URL=http://192.168.x.x:5173 bunx cap sync
 */
const devServerUrl = process.env["CAP_SERVER_URL"];

const config: CapacitorConfig = {
  appId: "com.apexgarage.app",
  appName: "ApexGarage",
  webDir: "dist",
  ...(devServerUrl
    ? {
        server: {
          url: devServerUrl,
          cleartext: devServerUrl.startsWith("http://"),
          androidScheme: "https",
        },
      }
    : {}),
  ios: {
    // The web layer already pads for the notch/Dynamic Island itself
    // (`env(safe-area-inset-top)` in styles.css) — letting iOS *also*
    // auto-inset the WKWebView's scroll content ("always") double-counts
    // that space and leaves a bare black gap above the real content.
    contentInset: "never",
    limitsNavigationsToAppBoundDomains: false,
  },
  android: {
    allowMixedContent: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      // Matches the Splash.imageset artwork's own background and the web
      // app's --background CSS var -- plain #000000 showed a faint seam
      // around the splash mark since the artwork isn't pure black itself.
      backgroundColor: "#0b0b0e",
      showSpinner: false,
      androidScaleType: "CENTER_CROP",
    },
    StatusBar: {
      style: "DARK",
      backgroundColor: "#000000",
    },
    // Without this, iOS silently drops incoming pushes whenever the app is
    // already open on screen -- the OS only auto-shows a banner for a
    // backgrounded/closed app, and nothing here was telling it to display
    // one for a foregrounded app too.
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"],
    },
  },
};

export default config;
