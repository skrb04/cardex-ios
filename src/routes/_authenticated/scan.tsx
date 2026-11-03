import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Check,
  Download,
  Eye,
  Plus,
  RefreshCw,
  Repeat,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";

import { StatCard } from "@/components/StatCard";
import {
  RARITY_ORDER,
  buildCarSpec,
  carLabel,
  formatPrice,
  type CarSpec,
  type Rarity,
} from "@/lib/carCatalog";
import {
  LOW_CONFIDENCE_MESSAGE,
  carFactModel,
  carFactToSpec,
  carFactYears,
  confidenceLabel,
  confidenceTier,
  type CarCandidate,
  type CarCardFact,
} from "@/lib/carFacts";
import { listCarFilterChoices, searchCarFacts } from "@/lib/cars.functions";
import { SPEC_MODEL_OPTIONS } from "@/lib/vehicleSpecs";
import { useRegistryModels } from "@/hooks/useRegistryModels";
import { fileToDataUrl } from "@/lib/photo";
import { photoFilename, savePhotosToDevice } from "@/lib/savePhoto";
import { identifyCar } from "@/lib/identify.functions";
import { useScanFullScreen } from "@/lib/scanFullScreen";
import { formatResetDate, refundScanUsage } from "@/lib/scanUsage";
import { MAX_PHOTOS_PER_SAVE, saveSpot } from "@/lib/spots.functions";
import { cn } from "@/lib/utils";
import { useScanUsage } from "@/hooks/useScanUsage";

export const Route = createFileRoute("/_authenticated/scan")({
  head: () => ({
    meta: [
      { title: "Scan a Car — ApexGarage" },
      {
        name: "description",
        content:
          "Snap one photo of any part of a car — any angle works — and ApexGarage turns it into a collectible card.",
      },
      { property: "og:title", content: "Scan a Car — ApexGarage" },
      {
        property: "og:description",
        content: "One photo of any part of a car turns it into a collectible stat card.",
      },
    ],
  }),
  component: ScanPage,
});

type Phase = "capture" | "scanning" | "confirm" | "result";

function ScanPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const [phase, setPhase] = useState<Phase>("capture");
  const { setFullScreen } = useScanFullScreen();
  // Only the live camera view needs the fixed, page-scroll-locked layout —
  // confirm/result are normal scrollable pages, same as every other route.
  useLayoutEffect(() => {
    setFullScreen(phase === "capture");
  }, [phase, setFullScreen]);
  const [shots, setShots] = useState<string[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [car, setCar] = useState<CarSpec | null>(null);
  const [confidence, setConfidence] = useState(0);
  const [plateFingerprint, setPlateFingerprint] = useState<string | null>(null);
  const [disambiguationHint, setDisambiguationHint] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<CarCandidate[]>([]);
  const [topConfidence, setTopConfidence] = useState(0);
  const [scanReason, setScanReason] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{
    isNew: boolean;
    timesSpotted: number;
    photoCount: number;
    firstSpottedAt: string;
    lastSpottedAt: string;
  } | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerReason, setPickerReason] = useState<string | null>(null);
  const [showMaxModal, setShowMaxModal] = useState(false);
  const [replaceIndex, setReplaceIndex] = useState<number | null>(null);
  // A successful identify charges a scan server-side regardless of what
  // happens next -- that's when the OpenAI cost lands. This tracks whether
  // that charge is still "owed" a save; refundIfPending hands it back
  // anywhere the spotter backs out without one (retake, leaving the confirm
  // screen, or a rejected non-car photo), so nothing kept never actually
  // costs them a scan.
  const scanChargedRef = useRef(false);

  function refundIfPending() {
    if (!scanChargedRef.current) return;
    scanChargedRef.current = false;
    void refundScanUsage()
      .then(() => queryClient.invalidateQueries({ queryKey: ["scan-usage"] }))
      .catch(() => {
        // best-effort -- worst case this one scan doesn't get credited back
      });
  }

  // Covers leaving the confirm screen some other way (bottom nav, back
  // gesture) without tapping Retake or confirming a card.
  useEffect(() => {
    return () => refundIfPending();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openCamera() {
    if (shots.length >= MAX_PHOTOS_PER_SAVE && replaceIndex === null) {
      setShowMaxModal(true);
      return;
    }
    inputRef.current?.click();
  }

  async function handleFile(file: File) {
    try {
      const dataUrl = await fileToDataUrl(file);
      if (replaceIndex !== null) {
        const index = replaceIndex;
        setShots((prev) => prev.map((shot, i) => (i === index ? dataUrl : shot)));
        setActiveIndex(index);
        setReplaceIndex(null);
        return;
      }
      setShots((prev) => {
        if (prev.length >= MAX_PHOTOS_PER_SAVE) {
          setShowMaxModal(true);
          return prev;
        }
        setActiveIndex(prev.length);
        return [...prev, dataUrl];
      });
    } catch {
      toast.error("Couldn't read that photo");
    }
  }

  function removeShot(index: number) {
    setShots((prev) => prev.filter((_, i) => i !== index));
    setActiveIndex((prev) => (prev > 0 ? prev - 1 : 0));
    setReplaceIndex(null);
  }

  async function saveShotsToPhone(label: string) {
    if (shots.length === 0) return;
    try {
      const { saved: count } = await savePhotosToDevice(
        shots.map((dataUrl, index) => ({
          source: dataUrl,
          filename: photoFilename(label, String(index + 1)),
        })),
      );
      if (count > 0)
        toast.success(
          count === 1 ? "Photo sent to your phone" : `All ${count} photos sent to your phone`,
        );
    } catch {
      toast.error("Could not save those photos");
    }
  }

  const coverShot = shots[0] ?? null;

  async function finishScan() {
    if (shots.length === 0) return;
    setPhase("scanning");
    try {
      const identified = await identifyCar({
        // The model only needs a few looks at the same car.
        photoDataUrls: shots.slice(0, 3),
      });
      setConfidence(identified.confidence);
      setPlateFingerprint(identified.plateFingerprint ?? null);
      setDisambiguationHint(identified.disambiguationHint ?? null);
      // A scan was just spent server-side, win or lose — refresh the counter,
      // and remember it's owed a save until commit() spends it for real.
      scanChargedRef.current = true;
      void queryClient.invalidateQueries({ queryKey: ["scan-usage"] });

      if (identified.screenPhoto) {
        // Photo of a screen or a printed picture — not a real catch.
        resetScanState();
        toast.error("Real cars only", {
          description:
            "That looks like a photo of a screen or a picture. Catches have to be cars you see in person.",
        });
        return;
      }
      if (identified.noVehicle) {
        // Not a car at all — refuse the scan, nothing saved.
        resetScanState();
        toast.error("Not a car", {
          description: "Make sure to scan a car.",
        });
        return;
      }

      // Nothing is ever saved automatically: the spotter picks a card and confirms.
      setCandidates(identified.candidates);
      setTopConfidence(identified.topConfidence);
      setScanReason(identified.reason);
      setPhase("confirm");
    } catch (error) {
      setPhase("capture");
      toast.error(error instanceof Error ? error.message : "Scan failed");
    }
  }

  function resetScanState() {
    refundIfPending();
    setPhase("capture");
    setConfidence(0);
    setPlateFingerprint(null);
    setDisambiguationHint(null);
    setCandidates([]);
    setTopConfidence(0);
    setScanReason(null);
    setPickerOpen(false);
    setPickerReason(null);
    setShowMaxModal(false);
    setReplaceIndex(null);
  }

  async function commit(spec: CarSpec) {
    setSaving(true);
    try {
      const outcome = await saveSpot({ car: spec, photos: shots, plateFingerprint });
      // Saved for real — the scan charged for this identify is spent, not owed back.
      scanChargedRef.current = false;
      setCar(spec);
      setSaved(outcome);
      setPhase("result");
      setPickerOpen(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["spots"] }),
        queryClient.invalidateQueries({ queryKey: ["feed"] }),
        queryClient.invalidateQueries({ queryKey: ["clan-daily"] }),
      ]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save that");
    } finally {
      setSaving(false);
    }
  }

  function reset() {
    refundIfPending();
    setPhase("capture");
    setShots([]);
    setActiveIndex(0);
    setCar(null);
    setSaved(null);
    setConfidence(0);
    setPlateFingerprint(null);
    setDisambiguationHint(null);
    setCandidates([]);
    setTopConfidence(0);
    setScanReason(null);
    setPickerReason(null);
    setShowMaxModal(false);
    setReplaceIndex(null);
  }

  const manualPicker = pickerOpen ? (
    <ManualPicker
      reason={pickerReason}
      onClose={() => setPickerOpen(false)}
      onPick={(spec) => {
        // Chosen by hand — the AI's confidence no longer describes this card.
        setConfidence(0);
        void commit(spec);
      }}
      saving={saving}
    />
  ) : null;

  const maxPhotosModal = showMaxModal ? (
    <MaxPhotosModal
      shots={shots}
      onCancel={() => setShowMaxModal(false)}
      onPickReplace={(index) => {
        setReplaceIndex(index);
        setShowMaxModal(false);
        inputRef.current?.click();
      }}
    />
  ) : null;

  if (phase === "capture") {
    return (
      <>
        <CaptureView
          inputRef={inputRef}
          shots={shots}
          activeIndex={Math.min(activeIndex, Math.max(shots.length - 1, 0))}
          setActiveIndex={setActiveIndex}
          onShutter={openCamera}
          onRemove={removeShot}
          onDone={() => void finishScan()}
          onReset={reset}
          onFile={handleFile}
          onSaveShots={() => void saveShotsToPhone("scan")}
        />
        {manualPicker}
        {maxPhotosModal}
      </>
    );
  }

  if (phase === "confirm") {
    return (
      <>
        <ConfirmView
          candidates={candidates}
          topConfidence={topConfidence}
          reason={scanReason}
          disambiguationHint={disambiguationHint}
          coverShot={coverShot}
          saving={saving}
          hideFooter={pickerOpen}
          onConfirm={(spec) => void commit(spec)}
          onRetake={reset}
          onManual={() => {
            setPickerReason("Search the AutoDex library and pick the exact car.");
            setPickerOpen(true);
          }}
        />
        {manualPicker}
      </>
    );
  }

  return (
    <main className="px-4 pt-7 pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void handleFile(file);
        }}
      />

      {phase === "scanning" && (
        <div className="hologram-stage fixed inset-x-0 top-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 overflow-hidden bg-background pt-[env(safe-area-inset-top)]">
          <div className="identify-resolve absolute inset-0">
            {coverShot && (
              <>
                <img src={coverShot} alt="Your scan" className="size-full object-cover" />
                <img
                  src={coverShot}
                  alt=""
                  className="hologram-ghost hologram-ghost-cyan"
                  aria-hidden="true"
                />
                <img
                  src={coverShot}
                  alt=""
                  className="hologram-ghost hologram-ghost-pink"
                  aria-hidden="true"
                />
              </>
            )}
            <div className="absolute inset-0 bg-background/60" aria-hidden="true" />
          </div>

          <div className="absolute inset-x-0 top-8 z-20 text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-background/60 px-3 py-1.5 backdrop-blur-md">
              <span
                className="size-1.5 animate-pulse rounded-full bg-accent shadow-[0_0_10px_var(--accent)]"
                aria-hidden="true"
              />
              <span className="font-data text-[0.58rem] font-bold uppercase text-accent">
                Hologram link active
              </span>
            </div>
            <h1 className="mt-3 font-display text-2xl font-bold uppercase">
              Identifying <span className="text-accent">vehicle</span>
            </h1>
          </div>

          <div className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
            <div className="hologram-glow" />
            <div className="identify-orbit identify-orbit-wide" />
            <div className="identify-orbit identify-orbit-outer" />
            <div className="identify-orbit identify-orbit-inner" />
            <div className="hologram-reticle">
              <span className="hologram-corner left-0 top-0 border-l border-t" />
              <span className="hologram-corner right-0 top-0 border-r border-t" />
              <span className="hologram-corner bottom-0 left-0 border-b border-l" />
              <span className="hologram-corner bottom-0 right-0 border-b border-r" />
              <div className="identify-core">
                <Zap className="size-8 text-accent" />
              </div>
            </div>
          </div>

          <div className="hologram-tag absolute left-5 top-[38%]" aria-hidden="true">
            <span>Contour lock</span>
            <strong>Tracking</strong>
          </div>
          <div className="hologram-tag absolute right-5 top-[54%] text-right" aria-hidden="true">
            <span>Photo input</span>
            <strong>
              {shots.length} {shots.length === 1 ? "photo" : "photos"}
            </strong>
          </div>

          <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-background via-background/95 to-transparent px-7 pb-8 pt-24">
            <div className="grid grid-cols-2 gap-5 font-data text-[0.6rem] uppercase">
              <div>
                <span className="text-muted-foreground">Processing</span>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-muted">
                  <div className="hologram-progress h-full w-3/4 bg-accent" />
                </div>
              </div>
              <div>
                <span className="text-muted-foreground">Database signal</span>
                <div className="mt-2 flex gap-1" aria-hidden="true">
                  <span className="h-2 w-1.5 bg-accent" />
                  <span className="h-2 w-1.5 bg-accent" />
                  <span className="h-2 w-1.5 bg-accent" />
                  <span className="h-2 w-1.5 bg-accent/25" />
                </div>
              </div>
            </div>
            <p className="mt-6 text-center font-data text-xs text-foreground/80">
              Resolving make · model · year · specs
            </p>
            <div
              className="mx-auto mt-3 flex w-fit items-center gap-2"
              aria-label="Identification in progress"
            >
              <span className="identify-dot" />
              <span className="identify-dot" />
              <span className="identify-dot" />
            </div>
          </div>
        </div>
      )}

      {phase === "result" && car && (
        <div className="mt-8 card-reveal">
          <StatCard
            car={car}
            photoUrl={coverShot}
            timesSpotted={saved?.timesSpotted}
            capturedAt={saved?.firstSpottedAt}
          />
          <p className="mt-4 text-center font-display text-sm font-bold uppercase tracking-[0.16em] text-primary">
            {saved?.isNew
              ? car.price
                ? `New catch! Worth ${formatPrice(car.price)}`
                : "New catch!"
              : `Spotted again — ${saved?.timesSpotted ?? 1} total`}
          </p>
          <p className="mt-1 text-center text-xs text-muted-foreground">
            {carLabel(car)} · {saved?.photoCount ?? shots.length}{" "}
            {(saved?.photoCount ?? shots.length) === 1 ? "photo" : "photos"} on this card
            {confidence > 0 ? ` · ${Math.round(confidence * 100)}% match confidence` : ""}
          </p>
          <Link
            to="/car/$slug"
            params={{ slug: car.slug }}
            className="tech-button mt-4 block border border-border py-3 text-center text-xs"
          >
            View card
          </Link>
          <button
            type="button"
            onClick={() => void saveShotsToPhone(carLabel(car))}
            className="tech-button mt-3 flex w-full items-center justify-center gap-2 border border-border py-3 text-xs"
          >
            <Download className="size-3.5" aria-hidden="true" /> Save photos to my phone
          </button>
          <button
            type="button"
            onClick={reset}
            className="tech-button mt-3 flex w-full items-center justify-center gap-2 bg-accent text-accent-foreground py-3 text-xs"
          >
            <Camera className="size-3.5" aria-hidden="true" /> Take a new photo
          </button>
        </div>
      )}

      {manualPicker}
    </main>
  );
}

function CaptureView({
  inputRef,
  shots,
  activeIndex,
  setActiveIndex,
  onShutter,
  onRemove,
  onDone,
  onReset,
  onFile,
  onSaveShots,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  shots: string[];
  activeIndex: number;
  setActiveIndex: (index: number) => void;
  onShutter: () => void;
  onRemove: (index: number) => void;
  onDone: () => void;
  onReset: () => void;
  onFile: (file: File) => void;
  onSaveShots: () => void;
}) {
  const activeShot = shots[activeIndex];
  const takenCount = shots.length;
  const { data: usage } = useScanUsage();

  return (
    <main className="fixed inset-x-0 top-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 overflow-hidden bg-background pt-[env(safe-area-inset-top)]">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onFile(file);
        }}
      />

      <div className="relative flex h-full flex-col overflow-hidden">
        {/* Background layer */}
        <div className="absolute inset-0" aria-hidden="true">
          {activeShot ? (
            <>
              <img
                src={activeShot}
                alt={`Photo ${activeIndex + 1} of this car`}
                className="absolute inset-0 size-full object-cover"
              />
              <div className="absolute inset-0 bg-background/55" />
            </>
          ) : (
            <div
              className="absolute inset-0"
              style={{
                background: "radial-gradient(circle at 50% 36%, #1b1824, var(--background) 68%)",
              }}
            />
          )}
        </div>

        {/* Foreground content, layered above the background */}
        <div className="relative z-10 flex h-full flex-col">
          {/* Corner guidelines */}
          <span
            className="pointer-events-none absolute top-[5.75rem] left-[1.625rem] size-[1.625rem] border-t-2 border-l-2 border-accent drop-shadow-[0_0_5px_var(--accent)]"
            aria-hidden="true"
          />
          <span
            className="pointer-events-none absolute top-[5.75rem] right-[1.625rem] size-[1.625rem] border-t-2 border-r-2 border-accent drop-shadow-[0_0_5px_var(--accent)]"
            aria-hidden="true"
          />
          <span
            className="pointer-events-none absolute bottom-[13.75rem] left-[1.625rem] size-[1.625rem] border-b-2 border-l-2 border-accent drop-shadow-[0_0_5px_var(--accent)]"
            aria-hidden="true"
          />
          <span
            className="pointer-events-none absolute bottom-[13.75rem] right-[1.625rem] size-[1.625rem] border-r-2 border-b-2 border-accent drop-shadow-[0_0_5px_var(--accent)]"
            aria-hidden="true"
          />

          {usage && (
            <div className="absolute top-[1.75rem] inset-x-0 flex justify-center">
              <div className="tech-panel flex items-center gap-2 border-accent/40 bg-background/70 px-3 py-1.5">
                <span className="font-data text-[0.625rem] font-bold tracking-[0.08em] text-accent uppercase">
                  {usage.remaining}/{usage.limit} scans
                </span>
                <span className="text-muted-foreground/40">·</span>
                <span className="font-data text-[0.55rem] tracking-[0.04em] text-muted-foreground uppercase">
                  Resets {formatResetDate(usage.resetsAt)}
                </span>
              </div>
            </div>
          )}

          <div className="mt-[9.5rem] flex flex-col gap-2 px-10 text-center">
            <p className="font-data text-[0.625rem] font-bold tracking-[0.2em] text-primary uppercase">
              {takenCount === 0 ? "One photo is all it takes" : `${takenCount} saved to this card`}
            </p>
            <h1 className="font-bebas text-[2.875rem] leading-[0.95] text-foreground uppercase">
              {takenCount === 0 ? "Snap it" : "Add more"}
            </h1>
            <p className="font-data text-[0.6875rem] leading-[1.5] text-muted-foreground">
              {takenCount === 0
                ? "Any part of the car works — front, back, side, a wheel or a close crop."
                : "More shots of this same car, if you want — angled and partial shots all count."}
            </p>
          </div>

          <div className="flex-1" />

          {takenCount > 0 && (
            <div className="-mx-1 mb-2 flex gap-2 overflow-x-auto px-[1.125rem] pb-1">
              {shots.map((shot, index) => (
                <div key={index} className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveIndex(index)}
                    aria-label={`View photo ${index + 1}`}
                    className={cn(
                      "block size-16 overflow-hidden rounded-md border transition-colors",
                      index === activeIndex ? "border-primary" : "border-border",
                    )}
                  >
                    <img src={shot} alt="" className="size-full object-cover" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemove(index)}
                    aria-label={`Remove photo ${index + 1}`}
                    className="absolute -top-1.5 -right-1.5 flex size-6 items-center justify-center rounded-full border border-border bg-background text-muted-foreground"
                  >
                    <Trash2 className="size-3" aria-hidden="true" />
                  </button>
                </div>
              ))}
              {takenCount < MAX_PHOTOS_PER_SAVE && (
                <button
                  type="button"
                  onClick={onShutter}
                  aria-label="Add another photo"
                  className="flex size-16 shrink-0 flex-col items-center justify-center gap-1 rounded-md border border-dashed border-border text-muted-foreground"
                >
                  <Plus className="size-4" aria-hidden="true" />
                  <span className="font-data text-[0.5rem] uppercase">Add</span>
                </button>
              )}
            </div>
          )}

          <div className="flex items-center justify-center gap-[1.875rem] pb-[0.625rem]">
            <button
              type="button"
              onClick={onReset}
              aria-label="Start over"
              className="flex size-[2.875rem] items-center justify-center rounded-full border border-border bg-surface"
            >
              <RefreshCw className="size-[1.125rem] text-muted-foreground" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onShutter}
              aria-label={takenCount === 0 ? "Take a photo" : "Take another photo"}
              className="flex size-[4.875rem] items-center justify-center rounded-full border-[3px] border-primary bg-surface shadow-[0_0_20px_-2px_var(--primary)] transition-transform active:scale-95"
            >
              <span className="size-[3.625rem] rounded-full border-2 border-border bg-background" />
            </button>

            <button
              type="button"
              onClick={onDone}
              disabled={takenCount === 0}
              aria-label="Done — identify this car"
              className={cn(
                "flex size-[2.875rem] items-center justify-center rounded-full border bg-surface transition-opacity",
                takenCount > 0 ? "border-accent opacity-100" : "border-border opacity-35",
              )}
            >
              <Zap className="size-[1.125rem] text-accent" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-col gap-2 px-[1.125rem] pb-[0.875rem]">
            <button
              type="button"
              onClick={onDone}
              disabled={takenCount === 0}
              className={cn(
                "tech-panel w-full py-3 text-center font-bebas text-lg tracking-[0.04em] uppercase",
                takenCount > 0
                  ? "border-primary bg-primary/10 text-primary"
                  : "text-muted-foreground/50",
              )}
            >
              Identify this car
            </button>
            <p className="text-center font-data text-[0.59rem] tracking-[0.06em] text-muted-foreground/70 uppercase">
              {takenCount} {takenCount === 1 ? "photo" : "photos"} · extras stack on one card
            </p>
            {takenCount > 0 && (
              <button
                type="button"
                onClick={onSaveShots}
                className="font-data text-[0.6rem] text-muted-foreground/70 underline underline-offset-2"
              >
                Save shots to my photos
              </button>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

function MaxPhotosModal({
  shots,
  onCancel,
  onPickReplace,
}: {
  shots: string[];
  onCancel: () => void;
  onPickReplace: (index: number) => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-background/80 backdrop-blur-sm">
      <button type="button" className="absolute inset-0" aria-label="Close" onClick={onCancel} />
      <section className="tech-panel relative mx-auto w-full max-w-lg rounded-b-none p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <h2 className="font-display text-lg font-bold uppercase">
          Max photos reached ({MAX_PHOTOS_PER_SAVE})
        </h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          This card already has {MAX_PHOTOS_PER_SAVE} photos. Pick one to replace, or cancel.
        </p>
        <ul className="mt-4 grid grid-cols-3 gap-2">
          {shots.map((shot, index) => (
            <li key={index}>
              <button
                type="button"
                onClick={() => onPickReplace(index)}
                className="group relative block aspect-square w-full overflow-hidden rounded-xl border border-border bg-background"
              >
                <img
                  src={shot}
                  alt={`Photo ${index + 1}`}
                  className="size-full object-cover transition-opacity group-hover:opacity-60"
                />
                <span className="absolute inset-0 flex items-center justify-center bg-background/0 opacity-0 transition-opacity group-hover:bg-background/40 group-hover:opacity-100">
                  <Repeat className="size-5 text-foreground" aria-hidden="true" />
                </span>
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={onCancel}
          className="tech-button mt-4 flex w-full items-center justify-center gap-2 border border-border px-3 py-2.5 text-[0.6rem] text-muted-foreground"
        >
          Cancel
        </button>
      </section>
    </div>
  );
}
type PendingPick = { spec: CarSpec; label: string } | null;

function ConfidenceChip({ confidence }: { confidence: number }) {
  const tier = confidenceTier(confidence);
  return (
    <span
      className={cn(
        "shrink-0 rounded-full border px-2 py-1 font-display text-[0.55rem] font-bold uppercase tracking-[0.14em]",
        tier === "strong" && "border-primary/60 bg-primary/15 text-primary",
        tier === "possible" && "border-accent/60 bg-accent/15 text-accent",
        tier === "low" && "border-border bg-background text-muted-foreground",
      )}
    >
      {confidence}% · {confidenceLabel(confidence)}
    </span>
  );
}

function FactLine({ fact, car }: { fact: CarCardFact | null; car: CarSpec }) {
  const bits = [
    fact?.bodyStyle,
    car.engine,
    car.hp ? `${car.hp} hp` : null,
    car.zeroToSixty ? `0-60 ${car.zeroToSixty}s` : null,
    car.drivetrain,
    fact?.country,
    formatPrice(car.price) || null,
  ].filter(Boolean);
  return <span className="block text-xs text-muted-foreground">{bits.join(" · ")}</span>;
}

/** A selectable AutoDex card for one suggestion. */
function CandidateCard({
  candidate,
  selected,
  onSelect,
}: {
  candidate: CarCandidate;
  selected: boolean;
  onSelect: () => void;
}) {
  const { car, fact } = candidate;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "w-full rounded-2xl border bg-background p-3 text-left transition-colors",
        selected ? "border-primary bg-primary/10" : "border-border",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0">
          <span className="block truncate font-display text-base font-bold uppercase">
            {car.make} {car.model}
          </span>
          <span className="block truncate font-data text-[0.6rem] uppercase text-muted-foreground">
            {fact
              ? `${carFactYears(fact)}${fact.generation ? ` · ${fact.generation}` : ""} · AutoDex record`
              : "AI reading · not in AutoDex yet"}
          </span>
        </span>
        <span
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-full border",
            selected ? "border-primary bg-primary text-primary-foreground" : "border-border",
          )}
          aria-hidden="true"
        >
          {selected ? <Check className="size-3.5" /> : null}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <ConfidenceChip confidence={candidate.confidence} />
        <span className="font-display text-[0.55rem] font-bold uppercase tracking-[0.16em] text-muted-foreground">
          {car.rarity} · {car.year}
        </span>
      </div>
      <FactLine fact={fact} car={car} />
      {fact?.sourceUrl ? (
        <span className="mt-1 block truncate font-data text-[0.55rem] uppercase text-muted-foreground">
          Source: {fact.sourceName}
        </span>
      ) : null}
    </button>
  );
}

function ConfirmView({
  candidates,
  topConfidence,
  reason,
  disambiguationHint,
  coverShot,
  saving,
  hideFooter,
  onConfirm,
  onRetake,
  onManual,
}: {
  candidates: CarCandidate[];
  topConfidence: number;
  reason: string | null;
  disambiguationHint: string | null;
  coverShot: string | null;
  saving: boolean;
  hideFooter: boolean;
  onConfirm: (car: CarSpec) => void;
  onRetake: () => void;
  onManual: () => void;
}) {
  const lowConfidence = topConfidence < 65;
  const [selectedKey, setSelectedKey] = useState<string | null>(
    lowConfidence ? null : (candidates[0]?.key ?? null),
  );
  const selected = candidates.find((candidate) => candidate.key === selectedKey) ?? null;

  return (
    <main className="px-4 pt-7 pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
      <p className="text-center font-data text-[0.6rem] font-bold uppercase tracking-[0.2em] text-accent">
        Match · AutoDex library
      </p>
      <h1 className="mt-2 text-center font-display text-3xl font-bold uppercase italic">
        {lowConfidence ? "Not sure yet" : "Confirm the car"}
      </h1>

      {coverShot ? (
        <img
          src={coverShot}
          alt="Your scan"
          className="mt-4 h-44 w-full rounded-2xl border border-border object-cover"
        />
      ) : null}

      {disambiguationHint ? (
        <div className="mt-4 rounded-2xl border border-accent/50 bg-surface p-4">
          <p className="flex items-center gap-1.5 font-display text-[0.6rem] font-bold uppercase tracking-[0.16em] text-accent">
            <Eye className="size-3.5" aria-hidden="true" /> Check this to be sure
          </p>
          <p className="mt-1.5 text-sm text-foreground">{disambiguationHint}</p>
          <button
            type="button"
            onClick={onRetake}
            className="tech-button mt-3 flex w-full items-center justify-center gap-2 border border-accent/60 py-2.5 text-xs text-accent"
          >
            <Camera className="size-3.5" aria-hidden="true" /> Retake with that detail in frame
          </button>
        </div>
      ) : null}

      {lowConfidence ? (
        <div className="mt-4 rounded-2xl border border-accent/50 bg-surface p-4">
          <p className="text-sm text-foreground">{LOW_CONFIDENCE_MESSAGE}</p>
          <div className="mt-4 grid gap-2">
            <button
              type="button"
              onClick={onRetake}
              className="tech-button flex w-full items-center justify-center gap-2 bg-primary py-3 text-xs text-primary-foreground"
            >
              <Camera className="size-3.5" aria-hidden="true" /> Retake the photo
            </button>
            <button
              type="button"
              onClick={onManual}
              className="tech-button flex w-full items-center justify-center gap-2 border border-border py-3 text-xs"
            >
              <Search className="size-3.5" aria-hidden="true" /> Search manually
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-3 text-center text-xs text-muted-foreground">
          Pick the card that matches what you saw, then confirm. Nothing is added to your garage
          until you do.
        </p>
      )}

      {candidates.length > 0 ? (
        <>
          <p className="mt-6 font-display text-[0.6rem] font-bold uppercase tracking-[0.18em] text-muted-foreground">
            {lowConfidence ? "Suggestions only — check before confirming" : "Matches"}
          </p>
          <div className="mt-2 space-y-2">
            {candidates.map((candidate) => (
              <CandidateCard
                key={candidate.key}
                candidate={candidate}
                selected={candidate.key === selectedKey}
                onSelect={() => setSelectedKey(candidate.key)}
              />
            ))}
          </div>
        </>
      ) : null}

      {reason ? <p className="mt-4 text-center text-xs text-muted-foreground">{reason}</p> : null}

      {!lowConfidence && (
        <div className="mt-5 grid gap-2">
          <button
            type="button"
            onClick={onManual}
            className="tech-button flex w-full items-center justify-center gap-2 border border-border py-3 text-xs"
          >
            <Search className="size-3.5" aria-hidden="true" /> None of these — search manually
          </button>
          <button
            type="button"
            onClick={onRetake}
            className="tech-button flex w-full items-center justify-center gap-2 border border-border py-3 text-xs"
          >
            <Camera className="size-3.5" aria-hidden="true" /> Retake the photo
          </button>
        </div>
      )}

      {hideFooter ? null : (
        <div className="fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 border-t border-border bg-background/95 px-4 py-3 backdrop-blur">
          <button
            type="button"
            disabled={!selected || saving}
            onClick={() => selected && onConfirm(selected.car)}
            className="tech-button w-full bg-primary py-4 text-sm text-primary-foreground disabled:opacity-40"
          >
            {saving
              ? "Adding to garage…"
              : selected
                ? `Confirm capture — ${selected.car.make} ${selected.car.model}`
                : "Select a car to confirm"}
          </button>
        </div>
      )}
    </main>
  );
}

/**
 * Manual fallback: search the AutoDex library by make/model, narrow it with
 * filters, pick a vehicle and confirm. Falls back to the local spec list, the
 * vehicle registry, and a typed-in name for cars the library does not hold.
 */
function ManualPicker({
  reason,
  onClose,
  onPick,
  saving,
}: {
  reason: string | null;
  onClose: () => void;
  onPick: (car: CarSpec) => void;
  saving: boolean;
}) {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [make, setMake] = useState("");
  const [bodyStyle, setBodyStyle] = useState("");
  const [drivetrain, setDrivetrain] = useState("");
  const [country, setCountry] = useState("");
  const [yearFrom, setYearFrom] = useState("");
  const [yearTo, setYearTo] = useState("");
  const [rarity, setRarity] = useState<Rarity>("Common");
  const [year, setYear] = useState("");
  const [pending, setPending] = useState<PendingPick>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 350);
    return () => clearTimeout(timer);
  }, [query]);

  const choices = useQuery({
    queryKey: ["car-filter-choices"],
    queryFn: () => listCarFilterChoices(),
    staleTime: 30 * 60 * 1000,
  });

  const filters = useMemo(
    () => ({
      q: debounced || undefined,
      make: make || undefined,
      bodyStyle: bodyStyle || undefined,
      drivetrain: drivetrain || undefined,
      country: country || undefined,
      yearFrom: /^\d{4}$/.test(yearFrom) ? Number(yearFrom) : undefined,
      yearTo: /^\d{4}$/.test(yearTo) ? Number(yearTo) : undefined,
      limit: 30,
    }),
    [debounced, make, bodyStyle, drivetrain, country, yearFrom, yearTo],
  );

  const autodex = useQuery({
    queryKey: ["car-facts", filters],
    queryFn: () => searchCarFacts(filters),
    staleTime: 5 * 60 * 1000,
  });
  const facts = autodex.data ?? [];

  const localMatches = useMemo(() => {
    const q = debounced.toLowerCase();
    if (!q) return [];
    return SPEC_MODEL_OPTIONS.filter((entry) =>
      `${entry.make} ${entry.model}`.toLowerCase().includes(q),
    ).slice(0, 6);
  }, [debounced]);
  const registry = useRegistryModels(query, facts.length + localMatches.length);

  const custom = query.trim();
  const [customMake, ...customRest] = custom.split(/\s+/);
  const customModel = customRest.join(" ");

  const activeFilters = [make, bodyStyle, drivetrain, country, yearFrom, yearTo].filter(
    Boolean,
  ).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search for the car"
      className="fixed inset-0 z-50 flex items-end bg-background/80 backdrop-blur-sm"
    >
      <div className="max-h-[88vh] w-full overflow-y-auto border-t border-primary/50 bg-surface p-5 pb-32 shadow-[0_-12px_40px_-24px_var(--primary)]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold uppercase">Which car is it?</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {reason ?? "Search the AutoDex library, or type the name yourself."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg border border-border p-2 text-muted-foreground"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <label className="mt-4 flex items-center gap-2 rounded-xl border border-input bg-background px-3">
          <Search className="size-4 text-muted-foreground" aria-hidden="true" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search make or model — e.g. Honda Civic Type R"
            className="w-full bg-transparent py-3 text-sm outline-none"
          />
        </label>

        <button
          type="button"
          onClick={() => setFiltersOpen((open) => !open)}
          className="mt-3 flex w-full items-center justify-between rounded-xl border border-border bg-background px-3 py-2.5 text-left"
        >
          <span className="flex items-center gap-2 font-display text-[0.62rem] font-bold uppercase tracking-[0.16em]">
            <SlidersHorizontal className="size-3.5" aria-hidden="true" /> Filters
          </span>
          <span className="font-data text-[0.6rem] uppercase text-muted-foreground">
            {activeFilters > 0 ? `${activeFilters} on` : filtersOpen ? "Hide" : "Show"}
          </span>
        </button>

        {filtersOpen && (
          <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl border border-border bg-background p-3">
            <FilterSelect
              label="Make"
              value={make}
              onChange={setMake}
              options={choices.data?.makes ?? []}
            />
            <FilterSelect
              label="Body style"
              value={bodyStyle}
              onChange={setBodyStyle}
              options={choices.data?.bodyStyles ?? []}
            />
            <FilterSelect
              label="Drivetrain"
              value={drivetrain}
              onChange={setDrivetrain}
              options={choices.data?.drivetrains ?? []}
            />
            <FilterSelect
              label="Country"
              value={country}
              onChange={setCountry}
              options={choices.data?.countries ?? []}
            />
            <label>
              <span className="font-display text-[0.55rem] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                Year from
              </span>
              <input
                value={yearFrom}
                onChange={(e) => setYearFrom(e.target.value)}
                inputMode="numeric"
                placeholder="1990"
                className="mt-1 w-full rounded-lg border border-input bg-surface px-3 py-2 text-sm"
              />
            </label>
            <label>
              <span className="font-display text-[0.55rem] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                Year to
              </span>
              <input
                value={yearTo}
                onChange={(e) => setYearTo(e.target.value)}
                inputMode="numeric"
                placeholder="2026"
                className="mt-1 w-full rounded-lg border border-input bg-surface px-3 py-2 text-sm"
              />
            </label>
            {activeFilters > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMake("");
                  setBodyStyle("");
                  setDrivetrain("");
                  setCountry("");
                  setYearFrom("");
                  setYearTo("");
                }}
                className="col-span-2 rounded-lg border border-border py-2 font-display text-[0.6rem] font-bold uppercase tracking-[0.16em] text-muted-foreground"
              >
                Clear filters
              </button>
            )}
          </div>
        )}

        <label className="mt-3 block">
          <span className="font-display text-[0.55rem] font-bold uppercase tracking-[0.16em] text-muted-foreground">
            Model year of the car you saw (optional)
          </span>
          <input
            value={year}
            onChange={(e) => setYear(e.target.value)}
            inputMode="numeric"
            placeholder="2019"
            className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm"
          />
        </label>

        <p className="mt-4 font-display text-[0.6rem] font-bold uppercase tracking-[0.18em] text-muted-foreground">
          {autodex.isFetching ? "Searching AutoDex…" : `AutoDex library (${facts.length})`}
        </p>
        <ul className="mt-2 space-y-2">
          {facts.map((fact) => {
            const label = `${fact.make} ${carFactModel(fact)}`;
            const isPending = pending?.label === label;
            return (
              <li key={fact.id}>
                <button
                  type="button"
                  onClick={() =>
                    setPending({
                      spec: carFactToSpec(fact, { year: year.trim() || null }),
                      label,
                    })
                  }
                  aria-pressed={isPending}
                  className={cn(
                    "w-full rounded-xl border bg-background px-3 py-3 text-left",
                    isPending ? "border-primary bg-primary/10" : "border-border",
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block truncate font-display text-sm font-bold uppercase">
                        {label}
                      </span>
                      <span className="block truncate font-data text-[0.58rem] uppercase text-muted-foreground">
                        {carFactYears(fact)}
                        {fact.bodyStyle ? ` · ${fact.bodyStyle}` : ""}
                        {fact.drivetrain ? ` · ${fact.drivetrain}` : ""}
                        {fact.country ? ` · ${fact.country}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 font-display text-[0.55rem] font-bold uppercase tracking-[0.16em] text-accent">
                      {fact.rarity ?? "—"}
                    </span>
                  </span>
                  <span className="mt-1 block truncate text-xs text-muted-foreground">
                    {[fact.engine, fact.hp ? `${fact.hp} hp` : null, fact.fuelType]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </button>
              </li>
            );
          })}
          {!autodex.isFetching && facts.length === 0 ? (
            <li className="rounded-xl border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
              Nothing in AutoDex for that yet.
            </li>
          ) : null}
        </ul>

        {localMatches.length > 0 && (
          <>
            <p className="mt-4 font-display text-[0.6rem] font-bold uppercase tracking-[0.18em] text-muted-foreground">
              Spec list
            </p>
            <ul className="mt-2 space-y-2">
              {localMatches.map((entry) => {
                const label = `${entry.make} ${entry.model}`;
                const isPending = pending?.label === label;
                return (
                  <li key={`${entry.make}-${entry.model}-${entry.from ?? "any"}`}>
                    <button
                      type="button"
                      onClick={() =>
                        setPending({
                          spec: buildCarSpec({
                            make: entry.make,
                            model: entry.model,
                            year: year.trim() || (entry.from ? String(entry.from) : null),
                          }),
                          label,
                        })
                      }
                      aria-pressed={isPending}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-xl border bg-background px-3 py-3 text-left",
                        isPending ? "border-primary bg-primary/10" : "border-border",
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-display text-sm font-bold">
                          {entry.model}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {entry.make}
                          {entry.from ? ` · ${entry.from}${entry.to ? `–${entry.to}` : "+"}` : ""}
                        </span>
                      </span>
                      <span className="shrink-0 font-display text-[0.6rem] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                        {entry.rarity}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {registry.searching || registry.results.length > 0 ? (
          <div className="mt-4 rounded-xl border border-accent/40 bg-background p-2">
            <p className="px-1 pb-1 font-display text-[0.6rem] font-bold uppercase tracking-[0.16em] text-muted-foreground">
              {registry.searching ? "Checking the vehicle database…" : "From the vehicle database"}
            </p>
            <ul className="space-y-2">
              {registry.results.map((entry) => {
                const label = `${entry.make} ${entry.model}`;
                const isPending = pending?.label === label;
                return (
                  <li key={`db-${entry.make}-${entry.model}`}>
                    <button
                      type="button"
                      onClick={() =>
                        setPending({
                          spec: buildCarSpec({
                            make: entry.make,
                            model: entry.model,
                            year: year.trim() || null,
                          }),
                          label,
                        })
                      }
                      aria-pressed={isPending}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-xl border bg-surface px-3 py-3 text-left",
                        isPending ? "border-primary bg-primary/10" : "border-border",
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-display text-sm font-bold">
                          {entry.model}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {entry.make}
                        </span>
                      </span>
                      <span className="shrink-0 font-display text-[0.6rem] font-bold uppercase tracking-[0.16em] text-accent">
                        Database
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {customMake && customModel && (
          <div className="mt-4 rounded-xl border border-dashed border-primary/60 bg-background p-3">
            <p className="font-display text-sm font-bold">Add "{custom}" yourself</p>
            <label className="mt-3 block">
              <span className="font-display text-[0.6rem] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                Rarity
              </span>
              <select
                value={rarity}
                onChange={(e) => setRarity(e.target.value as Rarity)}
                className="mt-1 w-full rounded-lg border border-input bg-surface px-3 py-2.5 text-sm"
              >
                {RARITY_ORDER.map((tier) => (
                  <option key={tier} value={tier}>
                    {tier}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() =>
                setPending({
                  spec: buildCarSpec({
                    make: customMake,
                    model: customModel,
                    year,
                    rarity,
                  }),
                  label: custom,
                })
              }
              className="mt-3 w-full rounded-lg border border-primary/60 py-3 font-display text-xs font-bold uppercase tracking-[0.18em] text-primary"
            >
              Use this name
            </button>
          </div>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background/95 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur">
        <button
          type="button"
          disabled={!pending || saving}
          onClick={() => pending && onPick(pending.spec)}
          className="tech-button w-full bg-primary py-4 text-sm text-primary-foreground disabled:opacity-40"
        >
          {saving
            ? "Adding to garage…"
            : pending
              ? `Confirm capture — ${pending.label}`
              : "Select a vehicle to confirm"}
        </button>
      </div>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <label>
      <span className="font-display text-[0.55rem] font-bold uppercase tracking-[0.16em] text-muted-foreground">
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-lg border border-input bg-surface px-2 py-2 text-sm"
      >
        <option value="">Any</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}
