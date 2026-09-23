import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Camera, Grid3x3, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";

import { RARITY_ORDER, RARITY_META } from "@/lib/carCatalog";
import { RarityBadge } from "@/components/StatCard";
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
  const [returning, setReturning] = useState(false);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active || !data.session) return;
      setReturning(true);
      navigate({ to: "/scan", replace: true });
    });
    return () => {
      active = false;
    };
  }, [navigate]);

  if (returning) {
    return (
      <main className="screen-noise tech-grid mx-auto flex min-h-screen w-full max-w-lg items-center justify-center px-5">
        <p className="font-data text-[0.65rem] font-bold uppercase text-muted-foreground">
          Loading ApexGarage…
        </p>
      </main>
    );
  }

  return (
    <main className="screen-noise tech-grid mx-auto min-h-screen w-full max-w-lg px-5 pb-16 pt-12">
      <p className="font-data text-[0.65rem] font-bold uppercase text-accent">
        System online // Collection ready
      </p>
      <h1 className="mt-4 font-display text-[2.5rem] leading-[0.95] font-bold uppercase italic">
        ApexGarage<span className="text-primary">.</span>
      </h1>
      <h2 className="mt-5 font-display text-3xl leading-none font-bold uppercase">
        Catch cars
        <br />
        in the wild.
      </h2>
      <p className="mt-4 border-l-2 border-primary pl-4 text-sm leading-relaxed text-muted-foreground">
        Spot a car, snap it, and ApexGarage figures out what it is. Every catch becomes a
        collectible stat card in your garage — and the rare stuff glows.
      </p>

      <div className="mt-8 flex flex-col gap-3">
        <Link
          to="/auth"
          search={{ mode: "signup" }}
          className="tech-button inline-flex items-center justify-center gap-2 bg-primary px-5 py-4 text-sm text-primary-foreground shadow-[0_0_26px_-9px_var(--primary)] transition-opacity hover:opacity-90"
        >
          <Camera className="size-4" aria-hidden="true" /> Sign up free
        </Link>
        <Link
          to="/auth"
          search={{ mode: "signin" }}
          className="tech-button inline-flex items-center justify-center gap-2 border border-border px-5 py-4 text-sm transition-colors hover:border-accent/60 hover:bg-secondary"
        >
          Log in
        </Link>
        <p className="text-center font-data text-[0.62rem] text-muted-foreground">
          An account keeps your garage saved on every device.
        </p>
      </div>

      <section className="mt-12">
        <h2 className="font-data text-xs font-bold uppercase text-muted-foreground">
          Rarity spectrum // 05 tiers
        </h2>
        <ul className="mt-4 space-y-2">
          {RARITY_ORDER.map((rarity) => (
            <li
              key={rarity}
              className="tech-panel flex items-center justify-between gap-3 px-4 py-3"
            >
              <RarityBadge rarity={rarity} />
              <span className="text-right text-xs text-muted-foreground">
                {RARITY_META[rarity].blurb}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10 grid grid-cols-2 gap-3">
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

      <p className="mt-10 text-center font-data text-[0.62rem] text-muted-foreground">
        Card stats are published approximations, not manufacturer-certified figures.
      </p>
    </main>
  );
}

function Feature({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="tech-panel p-4">
      <span className="text-primary">{icon}</span>
      <h3 className="mt-2 font-display text-sm font-bold uppercase">{title}</h3>
      <p className="mt-1 text-xs text-muted-foreground">{body}</p>
    </div>
  );
}
