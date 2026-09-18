import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Camera, Images, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { carLabel } from "@/lib/carCatalog";
import { fileToDataUrl } from "@/lib/photo";
import { MAX_PHOTOS_PER_SAVE, addSpotPhotos, listSpots } from "@/lib/spots.functions";

export const Route = createFileRoute("/_authenticated/add-photos/$slug")({
  head: () => ({
    meta: [
      { title: "Add Photos to a Card — Cardex" },
      {
        name: "description",
        content:
          "Take more photos of a car you already caught, or pick them from your camera roll, and add them to the same card.",
      },
      { property: "og:title", content: "Add Photos to a Card — Cardex" },
      {
        property: "og:description",
        content: "More shots of the same car, added straight to its existing card.",
      },
    ],
  }),
  component: AddPhotosPage,
});

function AddPhotosPage() {
  const { slug } = Route.useParams();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const cameraRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);
  const [shots, setShots] = useState<string[]>([]);

  const { data: spots = [], isLoading } = useQuery({
    queryKey: ["spots"],
    queryFn: () => listSpots(),
  });
  const spot = spots.find((s) => s.carSlug === slug);

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const room = MAX_PHOTOS_PER_SAVE - shots.length;
    if (room <= 0) {
      toast.error(`That's the max of ${MAX_PHOTOS_PER_SAVE} photos in one go`);
      return;
    }
    const picked = Array.from(files).slice(0, room);
    try {
      const urls = await Promise.all(picked.map((file) => fileToDataUrl(file)));
      setShots((prev) => [...prev, ...urls]);
      if (files.length > picked.length) {
        toast.error(`Only ${MAX_PHOTOS_PER_SAVE} photos can be added at a time`);
      }
    } catch {
      toast.error("Couldn't read those photos");
    }
  }

  const upload = useMutation({
    mutationFn: () => addSpotPhotos({ spotId: spot!.id, photos: shots }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["spots"] });
      toast.success(
        result.added === 1
          ? "Photo added to this card"
          : `${result.added} photos added to this card`,
        { duration: 2000 },
      );
      navigate({ to: "/car/$slug", params: { slug } });
    },
    onError: () => toast.error("Could not add those photos"),
  });

  const back = (
    <Link
      to="/car/$slug"
      params={{ slug }}
      className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-muted-foreground"
    >
      <ArrowLeft className="size-3.5" aria-hidden="true" /> Card
    </Link>
  );

  if (!spot) {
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
    <main className="px-4 pt-7 pb-28">
      {back}

      <p className="mt-5 font-data text-[0.6rem] font-bold uppercase text-accent">Add photos</p>
      <h1 className="mt-1 font-display text-3xl leading-tight font-bold uppercase">
        {carLabel(spot.car)}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        These go straight onto this card. The car is not identified again, so nothing new is
        created.
      </p>

      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(event) => {
          void handleFiles(event.target.files);
          event.target.value = "";
        }}
      />
      <input
        ref={libraryRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(event) => {
          void handleFiles(event.target.files);
          event.target.value = "";
        }}
      />

      <div className="mt-6 grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => cameraRef.current?.click()}
          className="tech-panel flex flex-col items-center gap-2 py-6 font-display text-[0.7rem] font-bold uppercase tracking-[0.16em]"
        >
          <Camera className="size-7 text-primary" aria-hidden="true" />
          Take a photo
        </button>
        <button
          type="button"
          onClick={() => libraryRef.current?.click()}
          className="tech-panel flex flex-col items-center gap-2 py-6 font-display text-[0.7rem] font-bold uppercase tracking-[0.16em]"
        >
          <Images className="size-7 text-accent" aria-hidden="true" />
          Camera roll
        </button>
      </div>

      <section className="mt-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-sm font-bold uppercase tracking-[0.16em]">
            Ready to add
          </h2>
          <span className="font-data text-xs text-muted-foreground">
            {shots.length}/{MAX_PHOTOS_PER_SAVE}
          </span>
        </div>
        {shots.length > 0 ? (
          <ul className="mt-3 grid grid-cols-3 gap-2">
            {shots.map((shot, index) => (
              <li key={`${index}-${shot.slice(-12)}`} className="relative">
                <div className="aspect-square overflow-hidden rounded-xl border border-border bg-background">
                  <img
                    src={shot}
                    alt={`New photo ${index + 1}`}
                    className="size-full object-cover"
                  />
                </div>
                <button
                  type="button"
                  aria-label={`Remove photo ${index + 1}`}
                  onClick={() => setShots((prev) => prev.filter((_, i) => i !== index))}
                  className="absolute -top-1.5 -right-1.5 rounded-full border border-border bg-background p-1.5"
                >
                  <Trash2 className="size-3.5 text-destructive" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-xs text-muted-foreground">
            Nothing picked yet — take a photo or choose some from your camera roll.
          </p>
        )}
      </section>

      <button
        type="button"
        disabled={shots.length === 0 || upload.isPending}
        onClick={() => upload.mutate()}
        className="tech-button mt-6 w-full bg-primary py-4 font-display text-sm font-bold uppercase tracking-[0.18em] text-primary-foreground disabled:opacity-50"
      >
        {upload.isPending
          ? "Adding…"
          : shots.length > 1
            ? `Add ${shots.length} photos to this card`
            : "Add to this card"}
      </button>
      <p className="mt-3 text-center font-data text-[0.55rem] uppercase text-muted-foreground">
        {spot.photos.length} already on this card
      </p>
    </main>
  );
}
