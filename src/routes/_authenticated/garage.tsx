import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { rarityText } from "@/components/StatCard";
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
      <div className="h-[0.8rem]" aria-hidden="true" />
      <h1 className="font-bebas text-4xl uppercase leading-none">Garage</h1>
      <p className="mt-2 font-data text-[0.7rem] text-muted-foreground">
        {spots.length} individual {spots.length === 1 ? "car" : "cars"} discovered ·{" "}
        {totals.catches} total {totals.catches === 1 ? "catch" : "catches"} · {totals.points} pts
      </p>

      {/* The rarity counts double as the sort controls — tap one to filter,
          tap it again to show everything. */}
      <div className="mt-5 grid grid-cols-5 gap-2">
        {RARITY_ORDER.map((tier) => {
          const active = filter === tier;
          return (
            <button
              key={tier}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(active ? "All" : tier)}
              className={cn(
                "flex flex-col items-center gap-1.5 rounded-[9px] border px-1 py-2.5 text-center transition-colors",
                active
                  ? "border-primary bg-primary/15 shadow-[0_0_8px_-1px_var(--primary)]"
                  : "border-border bg-surface hover:border-primary/60",
              )}
            >
              <span
                className={cn("block size-2 rounded-full", rarityDot[tier])}
                aria-hidden="true"
              />
              <span
                className={cn(
                  "font-bebas text-lg leading-none",
                  active ? "text-primary" : undefined,
                )}
              >
                {totals.byRarity[tier]}
              </span>
              <span
                className={cn(
                  "font-data text-[0.42rem] leading-none uppercase",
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
        <ul className="mt-5 flex flex-col gap-3">
          {visible.map((spot) => (
            <li key={spot.id}>
              <Link
                to="/car/$slug"
                params={{ slug: spot.carSlug }}
                className="tech-panel group flex items-stretch overflow-hidden transition-colors hover:border-primary/60"
              >
                <div
                  className={cn("w-1 shrink-0", rarityDot[spot.car.rarity])}
                  aria-hidden="true"
                />
                <div className="relative w-[60px] shrink-0 self-stretch overflow-hidden border-r border-border bg-background">
                  {spot.photoUrl ? (
                    <img
                      src={spot.photoUrl}
                      alt={`Your photo of a ${carLabel(spot.car)}`}
                      className="absolute inset-0 size-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center text-[0.5rem] text-muted-foreground">
                      No photo
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1 px-3.5 py-3">
                  <p className="font-data text-[0.5rem] font-bold uppercase tracking-wider text-muted-foreground">
                    {spot.car.make}
                  </p>
                  <p className="truncate font-bebas text-xl leading-none uppercase">
                    {spot.car.model}
                  </p>
                  <p className="mt-1.5 font-data text-[0.65rem] text-muted-foreground">
                    {spot.car.year}
                    {spot.car.color ? ` · ${spot.car.color}` : ""}
                    {spot.timesSpotted > 1 ? ` · x${spot.timesSpotted}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end justify-center gap-1 px-3.5 py-3">
                  <span
                    className={cn(
                      "font-data text-[0.56rem] font-bold tracking-wide uppercase",
                      rarityText[spot.car.rarity],
                    )}
                  >
                    {spot.car.rarity}
                  </span>
                  <span className="font-data text-[0.52rem] text-muted-foreground/70">
                    {spot.photos.length} {spot.photos.length === 1 ? "photo" : "photos"}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
