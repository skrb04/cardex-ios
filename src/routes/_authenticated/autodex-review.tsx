import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, ExternalLink, X } from "lucide-react";
import { toast } from "sonner";

import {
  listCarSubmissions,
  reviewCarSubmission,
  type CarSubmission,
} from "@/lib/autodex.functions";
import { goBack } from "@/lib/smartBack";

export const Route = createFileRoute("/_authenticated/autodex-review")({
  head: () => ({
    meta: [
      { title: "AutoDex review — ApexGarage" },
      {
        name: "description",
        content:
          "Approve or reject researched vehicle records before they join the ApexGarage AutoDex reference library.",
      },
      { property: "og:title", content: "AutoDex review — ApexGarage" },
      {
        property: "og:description",
        content: "Review researched vehicle records before they join the AutoDex.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AutodexReviewPage,
});

function Row({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="font-data text-[0.55rem] uppercase tracking-widest text-muted-foreground">
        {label}
      </span>
      <span className="font-data text-xs">{value}</span>
    </div>
  );
}

function SubmissionCard({
  item,
  onReview,
  busy,
}: {
  item: CarSubmission;
  onReview: (approve: boolean) => void;
  busy: boolean;
}) {
  const years = item.yearEnd ? `${item.yearStart}–${item.yearEnd}` : `${item.yearStart}–present`;
  const pending = item.status === "pending";

  return (
    <article className="tech-panel space-y-2 p-4">
      <header className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold uppercase tracking-[0.14em]">
            {[item.make, item.model, item.trim].filter(Boolean).join(" ")}
          </h2>
          <p className="font-data text-[0.6rem] uppercase text-muted-foreground">
            {years}
            {item.generation ? ` · gen ${item.generation}` : ""}
          </p>
        </div>
        <span className="font-data text-[0.55rem] uppercase tracking-widest text-primary">
          {item.status}
        </span>
      </header>

      <div className="space-y-1 rounded-xl border border-border bg-background p-2.5">
        <Row label="Body" value={item.bodyStyle} />
        <Row label="Engine" value={item.engine} />
        <Row label="Power" value={item.horsepower ? `${item.horsepower} hp` : null} />
        <Row label="Torque" value={item.torqueLbFt ? `${item.torqueLbFt} lb-ft` : null} />
        <Row label="0–60" value={item.zeroToSixty ? `${item.zeroToSixty}s` : null} />
        <Row label="Top speed" value={item.topSpeedMph ? `${item.topSpeedMph} mph` : null} />
        <Row label="Drive" value={item.drivetrain} />
        <Row label="Gearbox" value={item.transmission} />
        <Row label="Fuel" value={item.fuelType} />
        <Row label="Country" value={item.country} />
        <Row label="Rarity" value={item.rarity} />
      </div>

      {item.description ? (
        <p className="text-xs text-muted-foreground">{item.description}</p>
      ) : null}
      {item.funFacts.length > 0 ? (
        <ul className="list-disc space-y-0.5 pl-4 text-[0.7rem] text-muted-foreground">
          {item.funFacts.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
      ) : null}

      {item.sourceUrl ? (
        <a
          href={item.sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 font-data text-[0.6rem] uppercase tracking-widest text-accent"
        >
          <ExternalLink className="size-3" aria-hidden="true" />
          {item.sourceName}
        </a>
      ) : (
        <p className="font-data text-[0.6rem] uppercase text-muted-foreground">
          Source: {item.sourceName}
        </p>
      )}

      {pending ? (
        <div className="flex gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => onReview(true)}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary py-2.5 font-display text-[0.65rem] font-bold uppercase tracking-[0.16em] text-primary-foreground disabled:opacity-60"
          >
            <Check className="size-4" aria-hidden="true" />
            Approve
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onReview(false)}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-border py-2.5 font-display text-[0.65rem] font-bold uppercase tracking-[0.16em] text-muted-foreground disabled:opacity-60"
          >
            <X className="size-4" aria-hidden="true" />
            Reject
          </button>
        </div>
      ) : null}
    </article>
  );
}

function AutodexReviewPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const query = useQuery({ queryKey: ["car-submissions"], queryFn: () => listCarSubmissions() });

  const mutation = useMutation({
    mutationFn: (input: { submissionId: string; approve: boolean }) => reviewCarSubmission(input),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["car-submissions"] });
      toast.success(result.outcome === "approved" ? "Added to the AutoDex" : "Submission rejected");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Could not save that review"),
  });

  const items = query.data?.items ?? [];
  const pending = items.filter((item) => item.status === "pending");
  const reviewed = items.filter((item) => item.status !== "pending");

  return (
    <main className="mx-auto w-full max-w-md px-4 pb-28 pt-5">
      <button
        type="button"
        onClick={() => goBack(router, () => router.navigate({ to: "/garage" }))}
        className="inline-flex items-center gap-1.5 font-data text-[0.6rem] uppercase tracking-widest text-muted-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Back
      </button>

      <h1 className="mt-3 font-display text-lg font-bold uppercase tracking-[0.16em]">
        AutoDex review
      </h1>
      <p className="mt-1 text-xs text-muted-foreground">
        Cars researched after someone corrected a card title. Approving one adds it to the AutoDex,
        so future scans recognise it automatically.
      </p>

      {query.isLoading ? (
        <p className="mt-6 font-data text-[0.65rem] uppercase text-muted-foreground">Loading…</p>
      ) : items.length === 0 ? (
        <p className="mt-6 font-data text-[0.65rem] uppercase text-muted-foreground">
          Nothing waiting for review.
        </p>
      ) : (
        <div className="mt-5 space-y-3">
          {pending.map((item) => (
            <SubmissionCard
              key={item.id}
              item={item}
              busy={mutation.isPending}
              onReview={(approve) => mutation.mutate({ submissionId: item.id, approve })}
            />
          ))}
          {reviewed.length > 0 ? (
            <>
              <h2 className="pt-3 font-display text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">
                Already reviewed
              </h2>
              {reviewed.map((item) => (
                <SubmissionCard key={item.id} item={item} busy onReview={() => {}} />
              ))}
            </>
          ) : null}
        </div>
      )}
    </main>
  );
}
