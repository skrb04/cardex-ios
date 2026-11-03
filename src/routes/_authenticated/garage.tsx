import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { RARITY_ORDER, carLabel, formatPrice, type Rarity } from "@/lib/carCatalog";
import { listSpots } from "@/lib/spots.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/garage")({
  head: () => ({
    meta: [
      { title: "Your Garage — ApexGarage" },
      {
        name: "description",
        content:
          "Every car you've caught, with rarity breakdowns for your ever-growing ApexGarage roster.",
      },
      { property: "og:title", content: "Your Garage — ApexGarage" },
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

const rarityVar: Record<Rarity, string> = {
  Common: "var(--rarity-common)",
  Uncommon: "var(--rarity-uncommon)",
  Rare: "var(--rarity-rare)",
  Exotic: "var(--rarity-exotic)",
  Legendary: "var(--rarity-legendary)",
};

function GaragePage() {
  const { data: spots = [], isLoading } = useQuery({
    queryKey: ["spots"],
    queryFn: () => listSpots(),
  });
  const [filter, setFilter] = useState<Rarity | "All">("All");

  // Catching the same make + model again is already merged server-side into
  // one row, but older cards saved before that rule existed (or any other
  // stray duplicate) can still leave more than one spots row for the same
  // car. Group by make + model here too so those never show as separate
  // tiles, and roll their catch counts into one combined "x_" badge.
  const groupedSpots = useMemo(() => {
    const groups = new Map<
      string,
      { representative: (typeof spots)[number]; totalTimesSpotted: number }
    >();
    for (const spot of spots) {
      const key = `${spot.car.make.trim().toLowerCase()}|${spot.car.model.trim().toLowerCase()}`;
      const existing = groups.get(key);
      if (!existing) {
        groups.set(key, { representative: spot, totalTimesSpotted: spot.timesSpotted });
        continue;
      }
      existing.totalTimesSpotted += spot.timesSpotted;
      if (new Date(spot.lastSpottedAt) > new Date(existing.representative.lastSpottedAt)) {
        existing.representative = spot;
      }
    }
    return Array.from(groups.values());
  }, [spots]);

  const totals = useMemo(() => {
    const byRarity = Object.fromEntries(RARITY_ORDER.map((r) => [r, 0])) as Record<Rarity, number>;
    let catches = 0;
    let totalValue = 0;
    for (const group of groupedSpots) {
      byRarity[group.representative.car.rarity] += 1;
      catches += group.totalTimesSpotted;
      totalValue += group.representative.car.price ?? 0;
    }
    return { byRarity, catches, totalValue };
  }, [groupedSpots]);

  const visible = useMemo(
    () =>
      filter === "All"
        ? groupedSpots
        : groupedSpots.filter((g) => g.representative.car.rarity === filter),
    [filter, groupedSpots],
  );

  return (
    <main className="px-4 pt-7">
      <div className="h-[0.8rem]" aria-hidden="true" />
      <h1 className="font-bebas text-4xl uppercase leading-none">Garage</h1>
      <p className="mt-2 font-data text-[0.7rem] text-muted-foreground">
        {groupedSpots.length} {groupedSpots.length === 1 ? "car" : "cars"} discovered ·{" "}
        {totals.catches} total {totals.catches === 1 ? "catch" : "catches"} ·{" "}
        {formatPrice(totals.totalValue) || "$0"}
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
        <ul className="mt-5 grid grid-cols-2 gap-2.5">
          {visible.map(({ representative: spot, totalTimesSpotted }) => {
            const color = rarityVar[spot.car.rarity];
            return (
              <li key={spot.id}>
                <Link
                  to="/car/$slug"
                  params={{ slug: spot.carSlug }}
                  className="relative block aspect-3/4 overflow-hidden rounded-xl border bg-surface transition-transform active:scale-[0.98]"
                  style={{ borderColor: color, boxShadow: `0 0 10px -2px ${color}` }}
                >
                  {spot.photoUrl ? (
                    <img
                      src={spot.photoUrl}
                      alt={`Your photo of a ${carLabel(spot.car)}`}
                      className="absolute inset-0 size-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center text-center text-[0.6rem] text-muted-foreground">
                      No photo
                    </div>
                  )}

                  <span
                    className="absolute top-1.5 right-1.5 rounded-full border px-1.5 py-0.5 font-data text-[0.5rem] font-bold uppercase backdrop-blur-sm"
                    style={{
                      borderColor: color,
                      color,
                      background: "color-mix(in oklab, var(--background) 55%, transparent)",
                    }}
                  >
                    {spot.car.rarity}
                  </span>

                  {totalTimesSpotted > 1 ? (
                    <span className="absolute top-1.5 left-1.5 rounded-full bg-background/60 px-1.5 py-0.5 font-data text-[0.55rem] font-bold text-foreground backdrop-blur-sm">
                      x{totalTimesSpotted}
                    </span>
                  ) : null}

                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-background via-background/60 to-transparent px-2.5 pt-8 pb-2.5">
                    <p className="truncate font-data text-[0.45rem] font-bold tracking-wider text-muted-foreground uppercase">
                      {spot.car.make}
                    </p>
                    <p className="truncate font-bebas text-lg leading-none uppercase">
                      {spot.car.model}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
