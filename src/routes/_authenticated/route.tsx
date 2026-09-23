import { createFileRoute, Outlet, redirect, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";

import { cn } from "@/lib/utils";

import { supabase } from "@/integrations/supabase/client";
import { BottomNav } from "@/components/BottomNav";
import { OnboardingTourProvider } from "@/components/OnboardingTour";
import { PageTransition } from "@/components/PageTransition";
import { PullToRefresh } from "@/components/PullToRefresh";
import { ScanFullScreenProvider, useScanFullScreen } from "@/lib/scanFullScreen";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth", search: { mode: "signin" } });
    return { user: data.user };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  return (
    <ScanFullScreenProvider>
      <AuthenticatedLayoutInner />
    </ScanFullScreenProvider>
  );
}

function AuthenticatedLayoutInner() {
  const queryClient = useQueryClient();
  const refresh = useCallback(() => queryClient.refetchQueries({ type: "active" }), [queryClient]);

  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // Whether Outlet is wrapped in PullToRefresh/PageTransition stays tied to
  // the route alone (not the scan phase): those wrappers change the DOM
  // structure around Outlet, and toggling that mid-mount — e.g. when
  // scan.tsx flips phases — would make React unmount and remount the whole
  // route, wiping its state. Route changes already remount regardless, so
  // it's safe to key this off pathname only.
  const onScanRoute = pathname.startsWith("/scan");

  // Only the live camera phase needs the actual fixed, scroll-locked
  // layout — scan.tsx flips this off once it moves to the (normal,
  // scrollable) confirm/result screens. This is just a CSS/scroll-lock
  // toggle on the same tree, so it's safe to change mid-mount.
  const { fullScreen: scanFullScreen } = useScanFullScreen();
  const fullScreen = onScanRoute && scanFullScreen;

  // the scanner fills the viewport, so lock page scrolling entirely while it's open
  useEffect(() => {
    if (!fullScreen) return;
    const { body, documentElement: html } = document;
    const prev = {
      bodyOverflow: body.style.overflow,
      htmlOverflow: html.style.overflow,
      bodyHeight: body.style.height,
      overscroll: body.style.overscrollBehavior,
    };
    body.style.overflow = "hidden";
    html.style.overflow = "hidden";
    body.style.height = "100%";
    body.style.overscrollBehavior = "none";
    window.scrollTo(0, 0);
    return () => {
      body.style.overflow = prev.bodyOverflow;
      html.style.overflow = prev.htmlOverflow;
      body.style.height = prev.bodyHeight;
      body.style.overscrollBehavior = prev.overscroll;
    };
  }, [fullScreen]);

  return (
    <OnboardingTourProvider>
      <div
        className={cn(
          "screen-noise tech-grid mx-auto w-full max-w-lg",
          fullScreen ? "h-[100dvh] overflow-hidden" : "min-h-screen pb-24",
        )}
      >
        {onScanRoute ? (
          <Outlet />
        ) : (
          <PullToRefresh onRefresh={refresh}>
            <PageTransition>
              <Outlet />
            </PageTransition>
          </PullToRefresh>
        )}
        <BottomNav />
      </div>
    </OnboardingTourProvider>
  );
}
