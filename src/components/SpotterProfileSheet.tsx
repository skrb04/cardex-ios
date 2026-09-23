import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  CarFront,
  Check,
  ChevronRight,
  Copy,
  Gauge,
  Shield,
  Sparkles,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";

import { ClanCrest } from "@/components/ClanCrest";
import { Button } from "@/components/ui/button";
import { CLANS_ENABLED } from "@/lib/featureFlags";
import { getSpotterProfile } from "@/lib/profile.functions";

/**
 * Pop-up profile card for any other spotter. Fills almost the whole screen
 * (just the bottom nav is left peeking through) and scrolls when needed.
 * Layout mirrors a Clash Royale player profile: name/tag at the top, then
 * points, then clan, then a "Best car" bubble and a trade button.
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
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = originalOverflow;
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
        <div className="relative shrink-0 overflow-hidden border-b border-border bg-surface/70 px-5 pb-5 pt-6">
          <div
            className="pointer-events-none absolute inset-0 tech-grid opacity-40"
            aria-hidden="true"
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onClose}
            className="absolute right-4 top-6 z-10 size-9 bg-background/80 text-muted-foreground"
            aria-label="Close"
          >
            <X aria-hidden="true" />
          </Button>

          <div className="relative flex flex-col items-center pr-0 text-center">
            <div className="relative flex size-24 items-center justify-center">
              <ClanCrest
                alt="ApexGarage clan crest"
                className="size-24 object-contain drop-shadow-[0_0_18px_var(--primary)]"
              />
              <Sparkles className="absolute right-0 top-2 size-5 text-primary" aria-hidden="true" />
            </div>
            <h2 className="mt-1 max-w-full truncate font-display text-3xl font-bold uppercase leading-none text-foreground">
              {name}
            </h2>
            <p className="mt-2 text-xs italic text-primary">
              Fueled by octane and questionable decisions.
            </p>
            {isLoading ? (
              <div className="mt-2 h-4 w-28 animate-pulse rounded bg-muted" />
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  const code = profile?.friendCode;
                  if (code) void copyCode(code);
                }}
                disabled={!profile?.friendCode}
                className="mt-1.5 h-7 gap-1.5 px-2 font-data text-[0.65rem] font-bold uppercase text-muted-foreground"
                aria-label="Copy friend code"
              >
                #{profile?.friendCode ?? "—"}
                {copied ? (
                  <Check className="text-primary" aria-hidden="true" />
                ) : (
                  <Copy aria-hidden="true" />
                )}
              </Button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-0 pt-4">
          {isLoading ? (
            <div className="space-y-3">
              <div className="tech-panel h-24 animate-pulse" />
              <div className="tech-panel h-16 animate-pulse" />
              <div className="tech-panel h-28 animate-pulse" />
            </div>
          ) : !profile ? (
            <p className="text-sm text-muted-foreground">Couldn't load that spotter's profile.</p>
          ) : (
            <>
              <div className="grid grid-cols-2 divide-x divide-border border-y border-border bg-background/60 py-3">
                <div className="flex items-center justify-center gap-2 px-3">
                  <Trophy className="size-6 text-primary" aria-hidden="true" />
                  <div>
                    <p className="font-data text-xl font-bold leading-none text-primary">
                      {profile.points.toLocaleString()}
                    </p>
                    <p className="mt-1 font-data text-[0.5rem] uppercase text-muted-foreground">
                      Total points
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-center gap-2 px-3">
                  <Gauge className="size-6 text-accent" aria-hidden="true" />
                  <div>
                    <p className="font-data text-xl font-bold leading-none text-accent">
                      {profile.carsCaught ?? 0}
                    </p>
                    <p className="mt-1 font-data text-[0.5rem] uppercase text-muted-foreground">
                      Cars caught
                    </p>
                  </div>
                </div>
              </div>

              {CLANS_ENABLED ? (
                <div className="mt-3 flex items-center justify-between gap-3 border-b border-border bg-surface/60 px-3 py-3">
                  <div className="flex items-center gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center border border-accent/40 bg-accent/10 shadow-[0_0_18px_-8px_var(--accent)]">
                      <Shield className="size-6 text-accent" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-data text-[0.55rem] font-bold uppercase text-muted-foreground">
                        Clan
                      </p>
                      <p className="truncate font-display text-lg font-bold uppercase leading-tight text-foreground">
                        {profile.clanName ?? "No clan yet"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Users className="size-4" aria-hidden="true" />
                    <span className="font-data text-[0.55rem] uppercase">Crew</span>
                  </div>
                </div>
              ) : null}

              <div className="mt-5">
                <div className="mb-2 flex items-center justify-between">
                  <p className="flex items-center gap-1.5 font-data text-[0.6rem] font-bold uppercase text-accent">
                    <Sparkles className="size-3.5" aria-hidden="true" />
                    Best car
                  </p>
                  <p className="font-data text-[0.5rem] uppercase text-muted-foreground">
                    Garage crown
                  </p>
                </div>
                {profile.bestCar ? (
                  <Link
                    to="/spot/$spotId"
                    params={{ spotId: profile.bestCar.spotId ?? "" }}
                    onClick={onClose}
                    className="tech-panel group block overflow-hidden border-primary/30 transition-colors hover:border-primary/70"
                  >
                    <div className="relative aspect-[16/8] overflow-hidden bg-muted">
                      {profile.bestCar.photoUrl ? (
                        <img
                          src={profile.bestCar.photoUrl}
                          alt={`${profile.bestCar.make ?? ""} ${profile.bestCar.model ?? ""}`}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center">
                          <CarFront className="size-14 text-muted-foreground" aria-hidden="true" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-background via-background/10 to-transparent" />
                      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4">
                        <div className="min-w-0">
                          <p className="font-data text-[0.6rem] font-bold uppercase text-primary">
                            {profile.bestCar.year || "Year unknown"} · {profile.bestCar.rarity}
                          </p>
                          <p className="truncate font-display text-2xl font-bold uppercase leading-tight text-foreground">
                            {[profile.bestCar.make, profile.bestCar.model]
                              .filter(Boolean)
                              .join(" ") || "Mystery car"}
                          </p>
                        </div>
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-primary/50 bg-background/80 text-primary">
                          <ChevronRight className="size-5" aria-hidden="true" />
                        </span>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 divide-x divide-border border-t border-border bg-background/70 py-3 text-center">
                      <CarStat
                        label="Horsepower"
                        value={profile.bestCar.hp ? `${profile.bestCar.hp} hp` : "—"}
                      />
                      <CarStat
                        label="0–60"
                        value={
                          profile.bestCar.zeroToSixty ? `${profile.bestCar.zeroToSixty}s` : "—"
                        }
                      />
                      <CarStat
                        label="Top speed"
                        value={profile.bestCar.topSpeed ? `${profile.bestCar.topSpeed} mph` : "—"}
                      />
                    </div>
                  </Link>
                ) : (
                  <div className="tech-panel flex min-h-36 flex-col items-center justify-center gap-2 border-dashed p-5 text-center">
                    <CarFront className="size-9 text-muted-foreground" aria-hidden="true" />
                    <p className="font-display text-lg font-bold uppercase">Garage empty</p>
                    <p className="text-xs text-muted-foreground">No cars caught yet.</p>
                  </div>
                )}
              </div>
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

function CarStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 px-2">
      <p className="truncate font-data text-sm font-bold text-foreground">{value}</p>
      <p className="mt-0.5 font-data text-[0.48rem] uppercase text-muted-foreground">{label}</p>
    </div>
  );
}
