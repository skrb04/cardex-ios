import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Outlet, Link, createRootRouteWithContext, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { AppSplash } from "@/components/AppSplash";
import { Toaster } from "@/components/ui/sonner";
import { supabase } from "@/integrations/supabase/client";
import { attachAuthDeepLinkListener } from "@/lib/authDeepLink";
import { ClanThemeProvider } from "@/lib/clanTheme";
import { CLANS_ENABLED } from "@/lib/featureFlags";
import { consumePendingFriendCode } from "@/lib/onboarding";
import { attachPushListeners, ensurePushRegistered, unregisterPush } from "@/lib/pushNotifications";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    setBooting(false);
  }, []);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event === "SIGNED_IN") {
        void ensurePushRegistered();
        // Bridges a friend code from an invite link across however long it
        // takes this signup to actually get a session -- immediately, or
        // later via the separate email-confirmation deep link.
        const friendCode = consumePendingFriendCode();
        if (friendCode) {
          void supabase.rpc("add_friend_by_code", { _code: friendCode }).then(({ error }) => {
            if (!error) toast.success("Friend request sent!");
          });
        }
      }
      if (event === "SIGNED_OUT") void unregisterPush();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
    });
    return () => data.subscription.unsubscribe();
  }, [router, queryClient]);

  // Native push: register this device on launch if already signed in, and
  // open whatever the notification links to when a spotter taps one. This
  // has to be a client-side router navigation, not window.location.assign --
  // tapping a notification from the lock screen cold-launches the app, and a
  // hard reload fired that early can collide with Capacitor's own native
  // bridge still wiring itself up, leaving the WebView stuck on a blank
  // (here, effectively black) screen instead of ever finishing the load.
  useEffect(() => {
    void ensurePushRegistered();
    return attachPushListeners((link) => {
      const [pathname, search] = link.split("?");
      void router.navigate({
        to: pathname,
        search: search ? Object.fromEntries(new URLSearchParams(search)) : undefined,
      } as never);
    });
  }, [router]);

  // Tapping the email confirmation link hands the app a com.apexgarage.app://
  // URL instead of loading it as a page, so it never reaches supabase-js's
  // usual on-page-load parsing -- finish the sign-in by hand and land on Scan.
  useEffect(() => {
    return attachAuthDeepLinkListener(
      () => window.location.assign("/scan"),
      (path) => window.location.assign(path),
    );
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      {CLANS_ENABLED ? <ClanThemeProvider /> : null}
      <Outlet />
      {booting ? <AppSplash /> : null}
      <Toaster />
    </QueryClientProvider>
  );
}
