import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Camera, Images, Repeat, Trash2, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { carLabel } from "@/lib/carCatalog";
import { fileToDataUrl } from "@/lib/photo";
import { goBack } from "@/lib/smartBack";
import {
  MAX_PHOTOS_PER_SAVE,
  addSpotPhotos,
  listSpots,
  replaceSpotPhoto,
  type SpotPhoto,
} from "@/lib/spots.functions";

export const Route = createFileRoute("/_authenticated/add-photos/$slug")({
  head: () => ({
    meta: [
      { title: "Add Photos to a Card — ApexGarage" },
      {
        name: "description",
        content:
          "Take more photos of a car you already caught, or pick them from your camera roll, and add them to the same card.",
      },
      { property: "og:title", content: "Add Photos to a Card — ApexGarage" },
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
  const router = useRouter();

  const cameraRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);
  const [shots, setShots] = useState<string[]>([]);
  const [showMaxModal, setShowMaxModal] = useState(false);
  const [replaceTarget, setReplaceTarget] = useState<SpotPhoto | null>(null);

  const { data: spots = [], isLoading } = useQuery({
    queryKey: ["spots"],
    queryFn: () => listSpots(),
  });
  const spot = spots.find((s) => s.carSlug === slug);
  const existingCount = spot?.photos.length ?? 0;
  const atCap = existingCount + shots.length >= MAX_PHOTOS_PER_SAVE;

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;

    if (replaceTarget) {
      const file = files[0]!;
      try {
        const dataUrl = await fileToDataUrl(file);
        replace.mutate({ oldPhotoId: replaceTarget.id, photo: dataUrl });
      } catch {
        toast.error("Couldn't read that photo");
      }
      return;
    }

    const room = MAX_PHOTOS_PER_SAVE - existingCount - shots.length;
    if (room <= 0) {
      setShowMaxModal(true);
      return;
    }
    const picked = Array.from(files).slice(0, room);
    try {
      const urls = await Promise.all(picked.map((file) => fileToDataUrl(file)));
      setShots((prev) => [...prev, ...urls]);
      if (files.length > picked.length) {
        setShowMaxModal(true);
      }
    } catch {
      toast.error("Couldn't read those photos");
    }
  }

  function requestCapture(ref: React.RefObject<HTMLInputElement | null>) {
    if (atCap && !replaceTarget) {
      setShowMaxModal(true);
      return;
    }
    ref.current?.click();
  }

  const upload = useMutation({
    mutationFn: () => addSpotPhotos({ spotId: spot!.id, photos: shots }),
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["spots"] }),
        queryClient.invalidateQueries({ queryKey: ["feed"] }),
        queryClient.invalidateQueries({ queryKey: ["clan-daily"] }),
      ]);
      toast.success(
        result.added === 1
          ? "Photo added to this card"
          : `${result.added} photos added to this card`,
      );
      navigate({ to: "/car/$slug", params: { slug } });
    },
    onError: () => toast.error("Could not add those photos"),
  });

  const replace = useMutation({
    mutationFn: (input: { oldPhotoId: string; photo: string }) =>
      replaceSpotPhoto({ spotId: spot!.id, oldPhotoId: input.oldPhotoId, photo: input.photo }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["spots"] }),
        queryClient.invalidateQueries({ queryKey: ["feed"] }),
        queryClient.invalidateQueries({ queryKey: ["clan-daily"] }),
      ]);
      toast.success("Photo replaced");
      setReplaceTarget(null);
      navigate({ to: "/car/$slug", params: { slug } });
    },
    onError: () => {
      toast.error("Could not replace that photo");
      setReplaceTarget(null);
    },
  });

  const back = (
    <button
      type="button"
      onClick={() => goBack(router, () => router.navigate({ to: "/car/$slug", params: { slug } }))}
      className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-muted-foreground"
    >
      <ArrowLeft className="size-3.5" aria-hidden="true" /> Back
    </button>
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
        {replaceTarget
          ? "Take or pick the replacement photo — it takes that photo's place on the card."
          : "These go straight onto this card. The car is not identified again, so nothing new is created."}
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
        multiple={!replaceTarget}
        className="hidden"
        onChange={(event) => {
          void handleFiles(event.target.files);
          event.target.value = "";
        }}
      />

      {replaceTarget ? (
        <button
          type="button"
          onClick={() => setReplaceTarget(null)}
          className="mt-4 inline-flex items-center gap-1.5 font-data text-[0.6rem] font-bold uppercase text-muted-foreground"
        >
          <X className="size-3.5" aria-hidden="true" /> Cancel replace
        </button>
      ) : null}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => requestCapture(cameraRef)}
          disabled={replace.isPending}
          className="tech-panel flex flex-col items-center gap-2 py-6 font-display text-[0.7rem] font-bold uppercase tracking-[0.16em] disabled:opacity-50"
        >
          <Camera className="size-7 text-primary" aria-hidden="true" />
          Take a photo
        </button>
        <button
          type="button"
          onClick={() => requestCapture(libraryRef)}
          disabled={replace.isPending}
          className="tech-panel flex flex-col items-center gap-2 py-6 font-display text-[0.7rem] font-bold uppercase tracking-[0.16em] disabled:opacity-50"
        >
          <Images className="size-7 text-accent" aria-hidden="true" />
          Camera roll
        </button>
      </div>

      {!replaceTarget && (
        <section className="mt-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-sm font-bold uppercase tracking-[0.16em]">
              Ready to add
            </h2>
            <span className="font-data text-xs text-muted-foreground">
              {existingCount + shots.length}/{MAX_PHOTOS_PER_SAVE}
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
      )}

      {!replaceTarget && (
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
      )}
      {!replaceTarget && (
        <p className="mt-3 text-center font-data text-[0.55rem] uppercase text-muted-foreground">
          {spot.photos.length} already on this card
        </p>
      )}

      {showMaxModal ? (
        <div className="fixed inset-0 z-50 flex items-end bg-background/80 backdrop-blur-sm">
          <button
            type="button"
            className="absolute inset-0"
            aria-label="Close"
            onClick={() => setShowMaxModal(false)}
          />
          <section className="tech-panel relative mx-auto w-full max-w-lg rounded-b-none p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
            <h2 className="font-display text-lg font-bold uppercase">
              Max photos reached ({MAX_PHOTOS_PER_SAVE})
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              This card already has {MAX_PHOTOS_PER_SAVE} photos. Pick one to replace, or cancel.
            </p>
            <ul className="mt-4 grid grid-cols-3 gap-2">
              {spot.photos.map((photo, index) => (
                <li key={photo.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setShots([]);
                      setReplaceTarget(photo);
                      setShowMaxModal(false);
                    }}
                    className="group relative block aspect-square w-full overflow-hidden rounded-xl border border-border bg-background"
                  >
                    {photo.url ? (
                      <img
                        src={photo.url}
                        alt={`Photo ${index + 1} on this card`}
                        className="size-full object-cover transition-opacity group-hover:opacity-60"
                      />
                    ) : null}
                    <span className="absolute inset-0 flex items-center justify-center bg-background/0 opacity-0 transition-opacity group-hover:bg-background/40 group-hover:opacity-100">
                      <Repeat className="size-5 text-foreground" aria-hidden="true" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setShowMaxModal(false)}
              className="tech-button mt-4 flex w-full items-center justify-center gap-2 border border-border px-3 py-2.5 text-[0.6rem] text-muted-foreground"
            >
              Cancel
            </button>
          </section>
        </div>
      ) : null}
    </main>
  );
}
