import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeftRight, Check, Copy, Trophy, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/carCatalog";
import { getSpotterProfile } from "@/lib/profile.functions";

/**
 * Pop-up profile card for any other spotter. Mirrors the layout of the
 * viewer's own Profile page exactly (same foil card, same "Best car" hero)
 * so a friend's card looks like the same card, just presented as a sheet —
 * plus a trade button and friend actions underneath, which only make sense
 * for someone else's profile.
 */
export function SpotterProfileSheet({
  userId,
  fallbackName,
  onClose,
  children,
}: {
  userId: string;
  fallbackName: string;
  onClose: () => void;
  /** Extra action area rendered under the trade button (friend actions etc.). */
  children?: ReactNode;
}) {
  const [copied, setCopied] = useState(false);

  const { data: profile, isLoading } = useQuery({
    queryKey: ["spotter-profile", userId],
    queryFn: () => getSpotterProfile({ userId }),
  });

  const name = profile?.displayName ?? fallbackName;

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success("Friend code copied");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Couldn't copy that code");
    }
  };

  // Leave room for the fixed bottom nav (roughly 80px + safe-area).
  const bottomOffset = "calc(5rem + env(safe-area-inset-bottom))";

  useEffect(() => {
    // Plain `overflow: hidden` on body alone doesn't reliably block
    // touch-drag scrolling in this app's WKWebView — html can still scroll
    // even with body pinned. Lock both, the same way the scan camera view
    // does (see _authenticated/route.tsx), and restore on close.
    const scrollY = window.scrollY;
    const { body, documentElement: html } = document;
    const original = {
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyWidth: body.style.width,
      bodyOverflow: body.style.overflow,
      bodyOverscroll: body.style.overscrollBehavior,
      htmlOverflow: html.style.overflow,
    };
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.width = "100%";
    body.style.overflow = "hidden";
    body.style.overscrollBehavior = "none";
    html.style.overflow = "hidden";
    return () => {
      body.style.position = original.bodyPosition;
      body.style.top = original.bodyTop;
      body.style.width = original.bodyWidth;
      body.style.overflow = original.bodyOverflow;
      body.style.overscrollBehavior = original.bodyOverscroll;
      html.style.overflow = original.htmlOverflow;
      window.scrollTo(0, scrollY);
    };
  }, []);

  return createPortal(
    <div
      className="fixed inset-x-0 z-50 flex flex-col items-center justify-end bg-background/80 backdrop-blur-sm"
      style={{ top: "env(safe-area-inset-top)", bottom: bottomOffset }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${name}'s profile`}
    >
      <section
        className="tech-panel flex h-full w-full max-w-lg flex-col overflow-hidden rounded-t-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 justify-end px-4 pt-4">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onClose}
            className="size-9 bg-background/80 text-muted-foreground"
            aria-label="Close"
          >
            <X aria-hidden="true" />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-0 pt-2">
          {isLoading ? (
            <div className="space-y-3">
              <div className="tech-panel h-40 animate-pulse" />
              <div className="tech-panel h-64 animate-pulse" />
            </div>
          ) : !profile ? (
            <p className="text-sm text-muted-foreground">Couldn't load that spotter's profile.</p>
          ) : (
            <>
              <section className="tech-panel foil relative p-7 shadow-[0_0_28px_-6px_var(--primary)]">
                <span className="foil-sheen" aria-hidden="true" />
                <div
                  className="pointer-events-none absolute -top-12 -right-12 size-44 rounded-full blur-2xl"
                  style={{
                    background:
                      "radial-gradient(circle, color-mix(in oklab, var(--accent) 35%, transparent), transparent 70%)",
                  }}
                  aria-hidden="true"
                />
                <div
                  className="pointer-events-none absolute -bottom-14 -left-10 size-40 rounded-full blur-2xl"
                  style={{
                    background:
                      "radial-gradient(circle, color-mix(in oklab, var(--primary) 30%, transparent), transparent 70%)",
                  }}
                  aria-hidden="true"
                />

                <div className="relative flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h2 className="truncate font-bebas text-6xl uppercase leading-none">{name}</h2>
                    <button
                      type="button"
                      onClick={() => {
                        const code = profile.friendCode;
                        if (code) void copyCode(code);
                      }}
                      disabled={!profile.friendCode}
                      className="mt-4 flex items-center gap-2 font-data text-2xl font-bold text-accent drop-shadow-[0_0_8px_var(--accent)]"
                    >
                      {profile.friendCode ?? "········"}
                      {copied ? (
                        <Check className="size-4 text-accent" aria-hidden="true" />
                      ) : (
                        <Copy className="size-4 text-muted-foreground" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  <div className="h-24 w-px shrink-0 self-center bg-border" aria-hidden="true" />

                  <div className="flex shrink-0 flex-col items-end gap-3">
                    <div className="flex items-center gap-2">
                      <Trophy
                        className="size-9 text-rarity-legendary drop-shadow-[0_0_6px_var(--rarity-legendary)]"
                        aria-hidden="true"
                      />
                      <span className="font-bebas text-5xl leading-none text-rarity-legendary drop-shadow-[0_0_6px_var(--rarity-legendary)]">
                        {profile.trophies}
                      </span>
                    </div>
                    <span className="font-data text-base font-bold">
                      {formatPrice(profile.totalValue) || "$0"}{" "}
                      <span className="text-muted-foreground">value</span>
                    </span>
                  </div>
                </div>
              </section>

              {profile.bestCar ? (
                <Link
                  to="/spot/$spotId"
                  params={{ spotId: profile.bestCar.spotId ?? "" }}
                  onClick={onClose}
                  className="tech-panel mt-4 block overflow-hidden transition-colors hover:border-accent/60"
                >
                  <div className="relative h-64 w-full">
                    {profile.bestCar.photoUrl ? (
                      <img
                        src={profile.bestCar.photoUrl}
                        alt=""
                        className="size-full object-cover"
                      />
                    ) : (
                      <div className="flex size-full items-center justify-center bg-surface text-xs text-muted-foreground">
                        No photo yet
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-background/90 via-background/10 to-transparent" />
                    <span className="absolute top-4 left-4 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/40 px-3 py-1.5 font-data text-[0.6rem] font-bold uppercase tracking-wider text-foreground backdrop-blur-md">
                      <Trophy className="size-3 text-rarity-legendary" aria-hidden="true" /> Best
                      car
                    </span>
                    <div className="absolute inset-x-0 bottom-0 p-5">
                      <p className="font-bebas text-4xl leading-none uppercase drop-shadow-lg">
                        {profile.bestCar.year} {profile.bestCar.make} {profile.bestCar.model}
                      </p>
                    </div>
                  </div>
                </Link>
              ) : (
                <p className="tech-panel mt-4 p-4 text-xs text-muted-foreground">
                  {name} hasn't caught a car yet.
                </p>
              )}
            </>
          )}
        </div>

        {!isLoading && profile ? (
          <div className="shrink-0 border-t border-border/50 bg-background/95 p-4 pt-3">
            <Button asChild className="tech-button h-11 w-full text-[0.65rem]">
              <Link to="/trade" search={{ with: userId }}>
                <ArrowLeftRight aria-hidden="true" />
                Trade with {name}
              </Link>
            </Button>
            {children}
          </div>
        ) : null}
      </section>
    </div>,
    document.body,
  );
}
