import { useNavigate, useRouterState } from "@tanstack/react-router";
import { Camera, Grid3x3, Trophy, Users, type LucideIcon } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import { consumeJustSignedUp, hasSeenOnboarding, markOnboardingSeen } from "@/lib/onboarding";

type TourStep = {
  route: "/scan" | "/garage" | "/feed" | "/profile";
  icon: LucideIcon;
  title: string;
  body: string;
  cta: string;
};

const STEPS: TourStep[] = [
  {
    route: "/scan",
    icon: Camera,
    title: "Welcome to ApexGarage",
    body: "Spot a car in the wild and snap one photo — any angle works. Our AI scans it, figures out the make and model, and turns it into a collectible card.",
    cta: "Show me my garage",
  },
  {
    route: "/garage",
    icon: Grid3x3,
    title: "Your garage",
    body: "Every car you catch lands here, sorted by rarity from Common up to Legendary. Tap any card any time to see its full stats and photos.",
    cta: "Take me home",
  },
  {
    route: "/feed",
    icon: Users,
    title: "Home & Car of the Day",
    body: "This is home base — see what your friends are catching, and chase the daily Car of the Day. Add friends and compete to see who can find the best cars.",
    cta: "Show my profile",
  },
  {
    route: "/profile",
    icon: Trophy,
    title: "You're all set",
    body: "Your best car and your Car of the Day trophies show up right here. Good luck out there — you can replay this tutorial from Settings any time.",
    cta: "Let's go",
  },
];

type TourContextValue = { start: () => void };
const TourContext = createContext<TourContextValue | null>(null);

/** Opens the guided tour from anywhere inside the authenticated app (e.g. a Settings button). */
export function useOnboardingTour(): TourContextValue {
  const ctx = useContext(TourContext);
  if (!ctx) throw new Error("useOnboardingTour must be used inside OnboardingTourProvider");
  return ctx;
}

/**
 * A guided first-run tour that drives real navigation between Scan, Garage,
 * Home and Profile, with a coach-mark popup on each stop. Starts on its own
 * the first time a new spotter lands on Scan (right after sign-up), and can
 * be replayed on demand via `useOnboardingTour().start()`.
 */
export function OnboardingTourProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [active, setActive] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (active || hasSeenOnboarding()) return;
    if (!pathname.startsWith("/scan")) return;
    // only auto-start for someone who just created an account — an existing
    // spotter signing in fresh on a new device shouldn't see this unprompted
    if (consumeJustSignedUp()) setActive(true);
  }, [pathname, active]);

  const start = useCallback(() => {
    setStep(0);
    setActive(true);
    void navigate({ to: STEPS[0]!.route });
  }, [navigate]);

  const finish = useCallback(() => {
    markOnboardingSeen();
    setActive(false);
  }, []);

  const advance = useCallback(() => {
    const next = step + 1;
    if (next >= STEPS.length) {
      finish();
      return;
    }
    setStep(next);
    void navigate({ to: STEPS[next]!.route });
  }, [step, navigate, finish]);

  const current = STEPS[step]!;
  const onTarget = pathname.startsWith(current.route);
  const showCard = active && onTarget;
  const Icon = current.icon;

  return (
    <TourContext.Provider value={{ start }}>
      {children}
      {showCard ? (
        <div className="fixed inset-0 z-[70] flex flex-col justify-end">
          <button
            type="button"
            onClick={finish}
            aria-label="Dismiss tutorial"
            className="absolute inset-0 bg-background/55"
          />

          <div className="tech-panel relative mx-4 mb-[max(1.25rem,env(safe-area-inset-bottom))] border-primary p-5 shadow-[0_0_30px_-8px_var(--primary)]">
            <button
              type="button"
              onClick={finish}
              className="absolute top-3 right-4 font-data text-[0.6rem] font-bold tracking-[0.14em] text-muted-foreground uppercase"
            >
              Skip
            </button>

            <span
              className="tech-panel flex size-11 items-center justify-center border-primary"
              style={{ boxShadow: "0 0 18px -6px var(--primary)" }}
            >
              <Icon className="size-5 text-primary" aria-hidden="true" />
            </span>

            <h2 className="mt-3 font-bebas text-2xl leading-none tracking-[0.01em] uppercase">
              {current.title}
            </h2>
            <p className="mt-2 pr-4 text-sm leading-relaxed text-muted-foreground">
              {current.body}
            </p>

            <div className="mt-4 flex items-center gap-2" role="tablist">
              {STEPS.map((s, i) => (
                <span
                  key={s.route}
                  role="tab"
                  aria-selected={i === step}
                  className={cn(
                    "h-1.5 rounded-full transition-all duration-200",
                    i === step ? "w-6 bg-primary" : "w-1.5 bg-border",
                  )}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={advance}
              className="tech-panel mt-4 flex w-full items-center justify-center border-primary bg-primary p-[13px] font-bebas text-lg tracking-[0.05em] text-primary-foreground uppercase"
              style={{ boxShadow: "0 0 22px -6px var(--primary)" }}
            >
              {current.cta}
            </button>
          </div>
        </div>
      ) : null}
    </TourContext.Provider>
  );
}
