import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Car, Download, Pencil, Trash2 } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { StatCard, rarityText } from "@/components/StatCard";
import { Button } from "@/components/ui/button";
import {
  CAR_BY_SLUG,
  RARITY_ORDER,
  carLabel,
  formatPrice,
  priceChangePercent,
  priceTrend,
  type Rarity,
} from "@/lib/carCatalog";
import { SPEC_MODEL_OPTIONS } from "@/lib/vehicleSpecs";
import { useRegistryModels } from "@/hooks/useRegistryModels";
import {
  deleteSpot,
  listSpots,
  setForTrade,
  updateSpotCar,
  type SpotRecord,
} from "@/lib/spots.functions";
import { photoFilename, savePhotoToDevice, savePhotosToDevice } from "@/lib/savePhoto";
import { goBack } from "@/lib/smartBack";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/car/$slug")({
  head: () => ({
    meta: [
      { title: "Car Card — ApexGarage" },
      {
        name: "description",
        content:
          "A collectible car card in your ApexGarage, with rarity, horsepower and spotting history.",
      },
      { property: "og:title", content: "Car Card — ApexGarage" },
      {
        property: "og:description",
        content:
          "A collectible car card in your ApexGarage, with rarity, horsepower and spotting history.",
      },
    ],
  }),
  component: CarDetail,
});

function CarDetail() {
  const { slug } = Route.useParams();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const router = useRouter();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editing, setEditing] = useState(false);

  const { data: spots = [], isLoading } = useQuery({
    queryKey: ["spots"],
    queryFn: () => listSpots(),
  });
  const spot = spots.find((s) => s.carSlug === slug);
  const car = spot?.car ?? CAR_BY_SLUG[slug];

  const mutation = useMutation({
    mutationFn: (vars: { spotId: string; forTrade: boolean }) => setForTrade(vars),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["spots"] }),
    onError: () => toast.error("Could not update that card"),
  });

  const deletion = useMutation({
    mutationFn: (spotId: string) => deleteSpot({ spotId }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["spots"] });
      toast.success("Card removed from your garage");
      navigate({ to: "/garage" });
    },
    onError: () => toast.error("Could not remove that card"),
  });

  async function saveToPhone(urls: { angle: string; url: string }[], label: string) {
    if (urls.length === 0) return;
    try {
      const { saved } =
        urls.length === 1
          ? {
              saved:
                (await savePhotoToDevice(urls[0]!.url, photoFilename(label, urls[0]!.angle))) ===
                "cancelled"
                  ? 0
                  : 1,
            }
          : await savePhotosToDevice(
              urls.map((entry) => ({
                source: entry.url,
                filename: photoFilename(label, entry.angle),
              })),
            );
      if (saved > 0)
        toast.success(
          saved === 1 ? "Photo sent to your phone" : `All ${saved} photos sent to your phone`,
        );
    } catch {
      toast.error("Could not save those photos");
    }
  }

  const dateFmt = (iso: string) =>
    new Date(iso).toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });

  const back = (
    <button
      type="button"
      onClick={() => goBack(router, () => router.navigate({ to: "/garage" }))}
      className="inline-flex items-center gap-1.5 font-data text-xs font-bold uppercase tracking-widest text-accent"
    >
      <ArrowLeft className="size-3.5" aria-hidden="true" /> Back
    </button>
  );

  if (!car) {
    return (
      <main className="px-4 pt-7">
        {back}
        <p className="mt-8 text-sm text-muted-foreground">
          {isLoading ? "Loading this card…" : "That card isn't in your garage yet."}
        </p>
      </main>
    );
  }

  return (
    <main className="px-4 pt-7">
      {back}

      <div className="mt-5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-data text-[0.6rem] font-bold uppercase tracking-[0.16em] text-muted-foreground">
            Vehicle record // {car.year}
          </p>
          <h1 className="mt-1 font-bebas text-3xl leading-tight uppercase">{carLabel(car)}</h1>
          <p className="mt-1 font-data text-[0.7rem] text-primary">
            {[car.rarity, car.color, car.mods].filter(Boolean).join(" · ")}
          </p>
        </div>
        <RarityGauge rarity={car.rarity} />
      </div>

      <div className="mt-5">
        <StatCard
          car={car}
          photoUrl={spot?.photoUrl}
          photoUrls={spot?.photos.map((p) => p.url) ?? []}
          timesSpotted={spot?.timesSpotted}
          capturedAt={spot?.firstSpottedAt}
        />
      </div>

      {spot && (
        <section className="tech-panel mt-5 p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-sm font-bold uppercase tracking-[0.16em]">Photos</h2>
            <span className="font-data text-xs text-muted-foreground">
              {spot.photos.length} {spot.photos.length === 1 ? "photo" : "photos"}
            </span>
          </div>
          {spot.photos.length > 0 ? (
            <ul className="mt-3 grid grid-cols-3 gap-2">
              {spot.photos.map((shot, index) => (
                <li key={shot.id} className="space-y-1">
                  <div className="aspect-square overflow-hidden rounded-xl border border-border bg-background">
                    {shot.url ? (
                      <img
                        src={shot.url}
                        alt={`Photo ${index + 1} of your ${carLabel(car)}`}
                        className="size-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex size-full items-center justify-center text-[0.6rem] text-muted-foreground">
                        Missing
                      </div>
                    )}
                  </div>
                  {shot.url ? (
                    <button
                      type="button"
                      onClick={() =>
                        void saveToPhone(
                          [{ angle: String(index + 1), url: shot.url! }],
                          carLabel(car),
                        )
                      }
                      className="flex w-full items-center justify-center gap-1 text-[0.6rem] uppercase tracking-[0.12em] text-primary"
                    >
                      <Download className="size-3" aria-hidden="true" /> Save
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-muted-foreground">No photos on this card yet.</p>
          )}
          {spot.photos.length > 0 && (
            <button
              type="button"
              onClick={() =>
                void saveToPhone(
                  spot.photos.flatMap((p, index) =>
                    p.url ? [{ angle: String(index + 1), url: p.url }] : [],
                  ),
                  carLabel(car),
                )
              }
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-border py-2.5 font-display text-[0.65rem] font-bold uppercase tracking-[0.18em]"
            >
              <Download className="size-3.5" aria-hidden="true" /> Save photos to my phone
            </button>
          )}
          <Link
            to="/add-photos/$slug"
            params={{ slug }}
            className="mt-3 block rounded-xl border border-border py-2.5 text-center font-display text-[0.65rem] font-bold uppercase tracking-[0.18em]"
          >
            Add more photos of this car
          </Link>
          <p className="mt-2 text-center font-data text-[0.55rem] uppercase text-muted-foreground">
            Added photos stack onto this card — no new card is made
          </p>
        </section>
      )}

      {spot ? (
        editing ? (
          <EditCarForm spot={spot} onDone={() => setEditing(false)} />
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-accent/40 bg-accent/10 py-3 font-display text-xs font-bold uppercase tracking-[0.18em] text-accent"
          >
            <Pencil className="size-4" aria-hidden="true" /> Edit these details
          </button>
        )
      ) : null}

      <dl className="tech-panel mt-5 space-y-2 p-4 font-data text-sm">
        {car.color ? <Row label="Colour" value={car.color} /> : null}
        {car.mods ? <Row label="Modifications" value={car.mods} /> : null}
        <Row label="Engine" value={car.engine} />
        <Row label="Drivetrain" value={car.drivetrain} />
        <Row label="Horsepower" value={`${car.hp} hp`} />
        <Row label="0-60 mph" value={`${car.zeroToSixty} s`} />
        <Row label="Top speed" value={`${car.topSpeed} mph`} />
        {car.wheels ? (
          <>
            <Row label="Wheel size" value={`${car.wheels.diameter} in`} />
            <Row
              label="Tyre size"
              value={
                car.wheels.source === "database"
                  ? car.wheels.tire
                  : `${car.wheels.tire} (estimated)`
              }
            />
          </>
        ) : null}
        {formatPrice(car.price) ? (
          <Row
            label="Value"
            value={
              <span className="inline-flex items-center gap-1.5">
                {formatPrice(car.price)}
                {priceTrend(car) === "up" || priceTrend(car) === "down" ? (
                  <span
                    className={
                      priceTrend(car) === "up" ? "text-rarity-uncommon" : "text-destructive"
                    }
                  >
                    {priceTrend(car) === "up" ? "▲" : "▼"}
                    {priceChangePercent(car) !== null
                      ? ` ${Math.abs(priceChangePercent(car)!).toFixed(1)}%`
                      : ""}
                  </span>
                ) : null}
              </span>
            }
          />
        ) : null}
        {spot ? (
          <>
            <Row label="First spotted" value={dateFmt(spot.firstSpottedAt)} />
            <Row label="Last spotted" value={dateFmt(spot.lastSpottedAt)} />
            <Row label="Times spotted" value={String(spot.timesSpotted)} />
          </>
        ) : (
          <Row label="Status" value="Not spotted yet" />
        )}
      </dl>

      {spot ? (
        <button
          type="button"
          disabled={mutation.isPending}
          onClick={() => mutation.mutate({ spotId: spot.id, forTrade: !spot.forTrade })}
          className={cn(
            "mt-4 w-full rounded-xl border py-3 font-display text-xs font-bold uppercase tracking-[0.18em]",
            spot.forTrade
              ? "border-primary bg-primary/15 text-primary"
              : "border-border text-muted-foreground",
          )}
        >
          {spot.forTrade ? "On the trade shelf" : "Offer for trade"}
        </button>
      ) : null}

      {spot ? (
        confirmDelete ? (
          <div className="mt-3 rounded-xl border border-destructive/50 bg-destructive/10 p-4">
            <p className="text-sm">
              Remove this {carLabel(car)} from your garage? Your photos of it are deleted too.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={deletion.isPending}
                onClick={() => deletion.mutate(spot.id)}
                className="flex-1 rounded-xl bg-destructive py-3 font-display text-xs font-bold uppercase tracking-[0.18em] text-destructive-foreground disabled:opacity-60"
              >
                {deletion.isPending ? "Removing…" : "Yes, delete"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="flex-1 rounded-xl border border-border py-3 font-display text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground"
              >
                Keep it
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-border py-3 font-display text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground"
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Delete this card
          </button>
        )
      ) : (
        <Link
          to="/scan"
          className="mt-4 block rounded-xl bg-primary py-3 text-center font-display text-xs font-bold uppercase tracking-[0.18em] text-primary-foreground"
        >
          Go catch one
        </Link>
      )}

      <p className="mt-6 text-center text-[0.7rem] text-muted-foreground">
        Stats are published approximations, not manufacturer-certified figures.
      </p>
    </main>
  );
}

function EditCarForm({ spot, onDone }: { spot: SpotRecord; onDone: () => void }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const car = spot.car;
  const [make, setMake] = useState(car.make);
  const [model, setModel] = useState(car.model);
  const [year, setYear] = useState(car.year ?? "");
  const [search, setSearch] = useState(`${car.make} ${car.model}`);
  const matches = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return SPEC_MODEL_OPTIONS.slice(0, 8);
    return SPEC_MODEL_OPTIONS.filter((entry) =>
      `${entry.make} ${entry.model}`.toLowerCase().includes(query),
    ).slice(0, 8);
  }, [search]);
  const registry = useRegistryModels(search, matches.length);

  const mutation = useMutation({
    mutationFn: () =>
      updateSpotCar({
        spotId: spot.id,
        make: make.trim(),
        model: model.trim(),
        year: year.trim(),
      }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["spots"] });
      await queryClient.invalidateQueries({ queryKey: ["feed"] });
      toast.success(
        result?.queuedForAutodex
          ? "Card updated — we researched this model and sent it for AutoDex review"
          : "Vehicle replaced with the matching record",
      );
      onDone();
      if (result?.carSlug && result.carSlug !== spot.carSlug) {
        navigate({ to: "/car/$slug", params: { slug: result.carSlug }, replace: true });
      }
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Could not match that vehicle"),
  });

  return (
    <section className="tech-panel mt-5 space-y-3 p-4">
      <h2 className="font-display text-sm font-bold uppercase tracking-[0.16em]">Edit this card</h2>
      <p className="font-data text-[0.6rem] uppercase text-muted-foreground">
        Choose the exact year, make, model and trim
      </p>
      <p className="font-data text-[0.55rem] uppercase text-primary">
        All factory specs refresh; your photos, notes and modifications stay
      </p>
      <label className="block">
        <span className="font-data text-[0.6rem] font-bold uppercase tracking-widest text-muted-foreground">
          Find vehicle
        </span>
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search make, model or trim"
          className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 font-data text-sm outline-none focus:border-accent"
        />
      </label>
      {matches.length > 0 ? (
        <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-border bg-background p-1.5">
          {matches.map((entry) => {
            const selected = entry.make === make && entry.model === model;
            return (
              <Button
                key={`${entry.make}-${entry.model}`}
                type="button"
                variant={selected ? "secondary" : "ghost"}
                onClick={() => {
                  setMake(entry.make);
                  setModel(entry.model);
                  setSearch(`${entry.make} ${entry.model}`);
                  if ((!year || year === "—") && entry.from) setYear(String(entry.from));
                }}
                className="h-auto w-full justify-between whitespace-normal px-3 py-2 text-left"
              >
                <span>
                  <span className="block font-display text-sm font-bold">{entry.model}</span>
                  <span className="block font-data text-[0.55rem] uppercase text-muted-foreground">
                    {entry.make}
                    {entry.from ? ` · ${entry.from}${entry.to ? `–${entry.to}` : "+"}` : ""}
                  </span>
                </span>
                <span className="font-data text-[0.52rem] uppercase text-primary">
                  {entry.rarity}
                </span>
              </Button>
            );
          })}
        </div>
      ) : null}
      {registry.searching || registry.results.length > 0 ? (
        <div className="rounded-xl border border-accent/40 bg-background p-1.5">
          <p className="px-2 pb-1 pt-1 font-data text-[0.55rem] uppercase tracking-widest text-muted-foreground">
            {registry.searching ? "Checking the vehicle database…" : "From the vehicle database"}
          </p>
          <div className="max-h-44 space-y-1 overflow-y-auto">
            {registry.results.map((entry) => {
              const selected = entry.make === make && entry.model === model;
              return (
                <Button
                  key={`db-${entry.make}-${entry.model}`}
                  type="button"
                  variant={selected ? "secondary" : "ghost"}
                  onClick={() => {
                    setMake(entry.make);
                    setModel(entry.model);
                    setSearch(`${entry.make} ${entry.model}`);
                  }}
                  className="h-auto w-full justify-between whitespace-normal px-3 py-2 text-left"
                >
                  <span>
                    <span className="block font-display text-sm font-bold">{entry.model}</span>
                    <span className="block font-data text-[0.55rem] uppercase text-muted-foreground">
                      {entry.make}
                    </span>
                  </span>
                  <span className="font-data text-[0.52rem] uppercase text-accent">Database</span>
                </Button>
              );
            })}
          </div>
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="font-data text-[0.6rem] font-bold uppercase tracking-widest text-muted-foreground">
            Make
          </span>
          <input
            value={make}
            onChange={(event) => setMake(event.target.value)}
            className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 font-data text-sm outline-none focus:border-accent"
          />
        </label>
        <label className="block">
          <span className="font-data text-[0.6rem] font-bold uppercase tracking-widest text-muted-foreground">
            Model / trim
          </span>
          <input
            value={model}
            onChange={(event) => setModel(event.target.value)}
            className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 font-data text-sm outline-none focus:border-accent"
          />
        </label>
      </div>
      <label className="block">
        <span className="font-data text-[0.6rem] font-bold uppercase tracking-widest text-muted-foreground">
          Model year
        </span>
        <input
          value={year}
          inputMode="numeric"
          maxLength={4}
          onChange={(event) => setYear(event.target.value.replace(/\D/g, "").slice(0, 4))}
          className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 font-data text-sm outline-none focus:border-accent"
        />
      </label>
      <div className="flex gap-2 pt-1">
        <Button
          type="button"
          disabled={mutation.isPending || !make.trim() || !model.trim() || year.length !== 4}
          onClick={() => mutation.mutate()}
          className="h-11 flex-1 font-display text-xs font-bold uppercase tracking-[0.18em]"
        >
          {mutation.isPending ? "Saving…" : "Save changes"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onDone}
          className="h-11 flex-1 font-display text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground"
        >
          Cancel
        </Button>
      </div>
    </section>
  );
}

const RARITY_FILL: Record<Rarity, number> = {
  Common: 0.2,
  Uncommon: 0.4,
  Rare: 0.6,
  Exotic: 0.8,
  Legendary: 1,
};

/** Dashboard-style dial: a ring filled to this car's rarity tier, car glyph at center. */
function RarityGauge({ rarity }: { rarity: Rarity }) {
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const dash = circumference * RARITY_FILL[rarity];
  return (
    <div className={cn("relative size-[72px] shrink-0", rarityText[rarity])}>
      <svg viewBox="0 0 72 72" className="size-full -rotate-90">
        <circle cx="36" cy="36" r={radius} fill="none" stroke="var(--border)" strokeWidth="6" />
        <circle
          cx="36"
          cy="36"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference}`}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <Car className="size-6" aria-hidden="true" />
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border/60 pb-2 last:border-0 last:pb-0">
      <dt className="font-data text-muted-foreground">{label}</dt>
      <dd className="text-right font-display font-bold">{value}</dd>
    </div>
  );
}
