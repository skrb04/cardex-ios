import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Camera, Lock } from "lucide-react";

import { StatCard } from "@/components/StatCard";
import { carLabel, rarityPoints } from "@/lib/carCatalog";
import { goBack } from "@/lib/smartBack";
import { getSharedSpot } from "@/lib/spots.functions";

export const Route = createFileRoute("/_authenticated/spot/$spotId")({
  head: () => ({
    meta: [
      { title: "Friend's Car Card — ApexGarage" },
      {
        name: "description",
        content:
          "View a friend's spotted car card in ApexGarage: rarity, stats, market value and photos.",
      },
      { property: "og:title", content: "Friend's Car Card — ApexGarage" },
      {
        property: "og:description",
        content:
          "View a friend's spotted car card in ApexGarage: rarity, stats, market value and photos.",
      },
    ],
  }),
  component: SharedCarDetail,
});

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-border/60 py-2 last:border-b-0">
      <span className="font-data text-[0.62rem] font-bold uppercase text-muted-foreground">
        {label}
      </span>
      <span className="font-data text-xs">{value}</span>
    </div>
  );
}

function SharedCarDetail() {
  const { spotId } = Route.useParams();
  const navigate = useNavigate();
  const router = useRouter();

  const { data, isLoading } = useQuery({
    queryKey: ["shared-spot", spotId],
    queryFn: () => getSharedSpot({ spotId }),
  });

  if (isLoading) {
    return (
      <main className="mx-auto w-full max-w-md px-4 pb-28 pt-[calc(env(safe-area-inset-top)+1.5rem)]">
        <p className="font-data text-xs text-muted-foreground">Loading card…</p>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="mx-auto w-full max-w-md px-4 pb-28 pt-[calc(env(safe-area-inset-top)+1.5rem)]">
        <h1 className="font-display text-2xl font-bold uppercase">Card unavailable</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This card doesn&apos;t exist anymore or the link is wrong.
        </p>
        <button
          type="button"
          onClick={() => goBack(router, () => router.navigate({ to: "/feed" }))}
          className="tech-button mt-4 inline-flex items-center gap-2 border border-border px-4 py-3 text-sm"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> Back
        </button>
      </main>
    );
  }

  const { spot, ownerName, canEdit } = data;
  const car = spot.car;

  if (canEdit) {
    // Your own card: send you to the editable version.
    navigate({ to: "/car/$slug", params: { slug: spot.carSlug }, replace: true });
  }

  return (
    <main className="mx-auto w-full max-w-md px-4 pb-28 pt-[calc(env(safe-area-inset-top)+1.5rem)]">
      <button
        type="button"
        onClick={() => goBack(router, () => router.navigate({ to: "/feed" }))}
        className="tech-button inline-flex items-center gap-2 border border-border px-3 py-2 font-data text-[0.62rem] font-bold uppercase"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" /> Back
      </button>

      <p className="mt-4 font-data text-[0.62rem] font-bold uppercase tracking-[0.24em] text-accent">
        {ownerName}&apos;s catch
      </p>
      <h1 className="font-display text-3xl font-bold uppercase leading-none">{carLabel(car)}</h1>

      <div className="mt-4">
        <StatCard
          car={car}
          photoUrl={spot.photoUrl}
          photoUrls={spot.photos.map((p) => p.url)}
          timesSpotted={spot.timesSpotted}
          capturedAt={spot.firstSpottedAt}
        />
      </div>

      <div className="tech-panel mt-4 flex items-center gap-2 px-3 py-3">
        <Lock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <p className="font-data text-[0.62rem] uppercase text-muted-foreground">
          View only — {ownerName} owns this card
        </p>
      </div>

      <section className="tech-panel mt-4 px-4 py-2">
        <Row label="Spotted by" value={ownerName} />
        <Row label="Rarity" value={`${car.rarity} · ${rarityPoints(car.rarity)} pts`} />
        <Row label="Times spotted" value={String(spot.timesSpotted)} />
        <Row label="Last seen" value={new Date(spot.lastSpottedAt).toLocaleDateString()} />
      </section>

      <section className="mt-4">
        <h2 className="font-data text-[0.65rem] font-bold uppercase text-muted-foreground">
          Photos ({spot.photos.length})
        </h2>
        {spot.photos.length === 0 ? (
          <p className="tech-panel mt-2 flex items-center gap-2 p-4 text-xs text-muted-foreground">
            <Camera className="size-4" aria-hidden="true" /> No photos on this card yet.
          </p>
        ) : (
          <ul className="mt-2 grid grid-cols-2 gap-2">
            {spot.photos.map((photo) =>
              photo.url ? (
                <li key={photo.id}>
                  <img
                    src={photo.url}
                    alt={`${carLabel(car)} spotted by ${ownerName}`}
                    className="aspect-square w-full rounded-sm object-cover"
                    loading="lazy"
                  />
                </li>
              ) : null,
            )}
          </ul>
        )}
      </section>
    </main>
  );
}
