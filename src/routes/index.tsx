import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Camera, Grid3x3, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";

import { AppSplash } from "@/components/AppSplash";
import { RARITY_ORDER, RARITY_META, type Rarity } from "@/lib/carCatalog";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ApexGarage — Catch Cars in the Wild" },
      {
        name: "description",
        content:
          "Snap cars on the street, get them identified, and collect stat cards in a Pokedex-style garage. Common to Legendary.",
      },
      { property: "og:title", content: "ApexGarage — Catch Cars in the Wild" },
      {
        property: "og:description",
        content:
          "Snap cars on the street, get them identified, and collect stat cards in a Pokedex-style garage.",
      },
    ],
  }),
  component: Landing,
});

function Landing() {
  const navigate = useNavigate();
  // Starts in "checking" rather than assuming signed-out, so a returning
  // spotter never sees this page's marketing content and sign-up buttons
  // flash on screen for a frame before the redirect to /scan kicks in --
  // the session check is async, but there's no reason the loading state
  // itself has to wait for it.
  const [status, setStatus] = useState<"checking" | "guest" | "returning">("checking");

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (!data.session) {
        setStatus("guest");
        return;
      }
      setStatus("returning");
      navigate({ to: "/scan", replace: true });
    });
    return () => {
      active = false;
    };
  }, [navigate]);

  if (status !== "guest") {
    return <AppSplash />;
  }

  return (
    <main className="screen-noise tech-grid relative mx-auto min-h-screen w-full max-w-lg overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[520px]"
        style={{ background: "radial-gradient(circle at 50% 20%, #1b1824, var(--background) 62%)" }}
      />

      <div className="relative flex flex-col gap-4 px-5 pt-[26px]">
        <div>
          <h1 className="font-bebas text-[2.875rem] leading-[0.9] tracking-[0.01em] uppercase">
            ApexGarage
          </h1>
          <h2 className="mt-2 font-bebas text-3xl leading-none tracking-[0.02em] uppercase">
            Catch cars
            <br />
            in the wild
          </h2>
        </div>

        <p className="border-l-2 border-primary pl-[13px] text-[0.78125rem] leading-[1.55] text-[#9C97B5]">
          Spot a car, snap it, and ApexGarage figures out what it is. Every catch becomes a
          collectible stat card in your garage — and the rare stuff glows.
        </p>

        <div className="mt-[2px] flex flex-col gap-[9px]">
          <Link
            to="/auth"
            search={{ mode: "signup" }}
            className="tech-panel flex items-center justify-center gap-2 border-primary bg-primary p-[13px] font-bebas text-[1.0625rem] tracking-[0.05em] text-primary-foreground uppercase"
            style={{ boxShadow: "0 0 22px -6px var(--primary)" }}
          >
            <Camera className="size-[15px]" aria-hidden="true" /> Sign up free
          </Link>
          <Link
            to="/auth"
            search={{ mode: "signin" }}
            className="tech-panel flex items-center justify-center p-[13px] font-bebas text-[1.0625rem] tracking-[0.05em] uppercase"
          >
            Log in
          </Link>
          <p className="text-center text-[0.5625rem] text-[#5F5A72]">
            An account keeps your garage saved on every device.
          </p>
        </div>

        <div className="mt-[4px]">
          <h2 className="text-[0.59375rem] font-bold tracking-[0.1em] text-[#7A7590] uppercase">
            Rarity spectrum // 05 tiers
          </h2>
          <ul className="mt-[9px] flex flex-col gap-[7px]">
            {RARITY_ORDER.map((rarity) => (
              <li
                key={rarity}
                className="tech-panel flex items-center justify-between gap-[10px] px-[12px] py-[9px]"
              >
                <span className="flex items-center gap-[8px]">
                  <span
                    className="block size-[7px] rounded-full"
                    style={{ background: rarityVar[rarity] }}
                  />
                  <span
                    className="text-[0.625rem] font-bold tracking-[0.05em] uppercase"
                    style={{ color: rarityVar[rarity] }}
                  >
                    {RARITY_META[rarity].label}
                  </span>
                </span>
                <span className="text-right text-[0.5625rem] text-[#7A7590]">
                  {RARITY_META[rarity].blurb}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <section className="grid grid-cols-2 gap-3">
          <Feature
            icon={<Sparkles className="size-4" aria-hidden="true" />}
            title="Auto ID"
            body="Photo in, make, model and year out."
          />
          <Feature
            icon={<Grid3x3 className="size-4" aria-hidden="true" />}
            title="Unlimited roster"
            body="Every verified make and model can join your garage."
          />
        </section>
      </div>

      <p className="relative px-5 pt-[10px] pb-[22px] text-center text-[0.5rem] text-[#4A4558]">
        Card stats are published approximations, not manufacturer-certified figures.
      </p>
    </main>
  );
}

const rarityVar: Record<Rarity, string> = {
  Common: "var(--rarity-common)",
  Uncommon: "var(--rarity-uncommon)",
  Rare: "var(--rarity-rare)",
  Exotic: "var(--rarity-exotic)",
  Legendary: "var(--rarity-legendary)",
};

function Feature({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="tech-panel p-4">
      <span className="text-primary">{icon}</span>
      <h3 className="mt-2 font-bebas text-base leading-none tracking-[0.02em] uppercase">
        {title}
      </h3>
      <p className="mt-1.5 text-xs text-muted-foreground">{body}</p>
    </div>
  );
}
