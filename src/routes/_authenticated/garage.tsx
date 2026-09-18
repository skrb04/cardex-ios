import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { RarityBadge } from "@/components/StatCard";
import { RARITY_ORDER, carLabel, rarityPoints, type Rarity } from "@/lib/carCatalog";
import { listSpots } from "@/lib/spots.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/garage")({
  head: () => ({
    meta: [
      { title: "Your Garage — Cardex" },
      {
        name: "description",
        content:
          "Every car you've caught, with rarity breakdowns for your ever-growing Cardex roster.",
      },
      { property: "og:title", content: "Your Garage — Cardex" },
      {
        property: "og:description",
        content:
          "Every car you've caught, with rarity breakdowns for your ever-growing collection.",
      },
    ],
  }),
  component: GaragePage,
});

const rarityDot: Record<Rarity, string> = {
  Common: "bg-rarity-common",
  Uncommon: "bg-rarity-uncommon",
  Rare: "bg-rarity-rare",
  Exotic: "bg-rarity-exotic",
  Legendary: "bg-rarity-legendary",
};

function GaragePage() {
  const { data: spots = [], isLoading } = useQuery({
    queryKey: ["spots"],
    queryFn: () => listSpots(),
  });
  const [filter, setFilter] = useState<Rarity | "All">("All");

  const totals = useMemo(() => {
    const byRarity = Object.fromEntries(RARITY_ORDER.map((r) => [r, 0])) as Record<Rarity, number>;
    let catches = 0;
    let points = 0;
    for (const spot of spots) {
      byRarity[spot.car.rarity] += 1;
      catches += spot.timesSpotted;
      points += rarityPoints(spot.car.rarity);
    }
    return { byRarity, catches, points };
  }, [spots]);

  const visible = useMemo(
    () => (filter === "All" ? spots : spots.filter((s) => s.car.rarity === filter)),
    [filter, spots],
  );

  return (
    <main className="px-4 pt-7">
      <div>
        <p className="font-data text-[0.6rem] font-bold uppercase text-accent">
          Collection // Online
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold uppercase">Garage</h1>
        <p className="mt-1 font-data text-[0.7rem] text-muted-foreground">
          {spots.length} individual {spots.length === 1 ? "car" : "cars"} discovered ·{" "}
          {totals.catches} total {totals.catches === 1 ? "catch" : "catches"} · {totals.points} pts
        </p>
      </div>

      <p className="mt-3 border-l-2 border-primary pl-3 font-data text-[0.65rem] text-muted-foreground">
        No limit — every car on the road can join your Cardex.
      </p>

      {/* The rarity counts double as the sort controls — tap one to filter,
          tap it again to show everything. */}
      <div className="mt-5 grid grid-cols-5 gap-1.5">
        {RARITY_ORDER.map((tier) => {
          const active = filter === tier;
          return (
            <button
              key={tier}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(active ? "All" : tier)}
              className={cn(
                "tech-panel px-1 py-2 text-center transition-colors",
                active ? "border-primary bg-primary/15" : "hover:border-primary/60",
              )}
            >
              <span
                className={cn("mx-auto block size-1.5 rounded-full", rarityDot[tier])}
                aria-hidden="true"
              />
              <span
                className={cn(
                  "mt-1 block font-data text-base font-bold",
                  active ? "text-primary" : undefined,
                )}
              >
                {totals.byRarity[tier]}
              </span>
              <span
                className={cn(
                  "block font-data text-[0.48rem] uppercase",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                {tier}
              </span>
            </button>
          );
        })}
      </div>

      {filter !== "All" ? (
        <button
          type="button"
          onClick={() => setFilter("All")}
          className="mt-3 font-data text-[0.6rem] uppercase tracking-widest text-accent"
        >
          Showing {filter} · show all cars
        </button>
      ) : null}

      {isLoading ? (
        <p className="mt-10 text-center text-sm text-muted-foreground">Loading your garage…</p>
      ) : spots.length === 0 ? (
        <div className="mt-10 text-center">
          <p className="text-sm text-muted-foreground">
            Your garage is empty — go snap your first car.
          </p>
          <Link
            to="/scan"
            className="mt-4 inline-block rounded-xl bg-primary px-5 py-3 font-display text-xs font-bold uppercase tracking-[0.18em] text-primary-foreground"
          >
            Open scanner
          </Link>
        </div>
      ) : visible.length === 0 ? (
        <p className="mt-10 text-center text-sm text-muted-foreground">
          No {filter.toLowerCase()} cars yet. Keep hunting.
        </p>
      ) : (
        <ul className="mt-5 grid grid-cols-1 gap-3">
          {visible.map((spot) => (
            <li key={spot.id}>
              <Link
                to="/car/$slug"
                params={{ slug: spot.carSlug }}
                className="tech-panel group flex items-center gap-3 overflow-hidden p-3 transition-colors hover:border-primary/60"
              >
                <div
                  className={cn("flex h-12 w-1 shrink-0 rounded-full", rarityDot[spot.car.rarity])}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-data text-[0.55rem] font-bold uppercase tracking-wider text-muted-foreground">
                    {spot.car.make}
                  </p>
                  <p className="truncate font-display text-base font-bold uppercase leading-tight">
                    {spot.car.model}
                  </p>
                  <div className="mt-0.5 flex items-center gap-2">
                    <span className="font-data text-xs text-muted-foreground">
                      {spot.car.year}
                      {spot.car.color ? ` · ${spot.car.color}` : ""}
                    </span>
                    <RarityBadge rarity={spot.car.rarity} />
                    {spot.timesSpotted > 1 && (
                      <span className="font-data text-[0.55rem] font-bold text-primary">
                        x{spot.timesSpotted}
                      </span>
                    )}
                  </div>
                  <p className="font-data text-[0.5rem] uppercase text-muted-foreground">
                    {spot.photos.length} {spot.photos.length === 1 ? "photo" : "photos"} on this
                    card
                  </p>
                </div>
                <div className="relative size-16 shrink-0 overflow-hidden rounded-md bg-background">
                  {spot.photoUrl ? (
                    <img
                      src={spot.photoUrl}
                      alt={`Your photo of a ${carLabel(spot.car)}`}
                      className="size-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex size-full items-center justify-center text-[0.6rem] text-muted-foreground">
                      No photo
                    </div>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
