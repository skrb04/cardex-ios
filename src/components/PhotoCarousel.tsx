import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Photo viewer for a card. With a single photo it is just an image; with more
 * than one, little arrows step through every photo taken of that car, so other
 * spotters can flick through a friend's whole set.
 */
export function PhotoCarousel({
  photos,
  alt,
  className,
  imageClassName,
  children,
}: {
  photos: (string | null | undefined)[];
  alt: string;
  className?: string;
  imageClassName?: string;
  /** Overlays (badges, counters) rendered on top of the photo. */
  children?: React.ReactNode;
}) {
  const shots = photos.filter((url): url is string => Boolean(url));
  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex((current) => (current < shots.length ? current : 0));
  }, [shots.length]);

  const active = shots[Math.min(index, Math.max(shots.length - 1, 0))];
  const many = shots.length > 1;

  const step = (delta: number) => (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setIndex((current) => (current + delta + shots.length) % shots.length);
  };

  return (
    <div
      className={cn(
        "relative aspect-[4/3] overflow-hidden rounded-md border border-border bg-background",
        className,
      )}
    >
      {active ? (
        <img
          src={active}
          alt={many ? `${alt} (photo ${index + 1} of ${shots.length})` : alt}
          className={cn("size-full object-cover", imageClassName)}
          loading="lazy"
        />
      ) : (
        <div className="flex size-full items-center justify-center font-display text-xs uppercase tracking-widest text-muted-foreground">
          No photo
        </div>
      )}

      {many ? (
        <>
          <button
            type="button"
            aria-label="Previous photo"
            onClick={step(-1)}
            className="absolute top-1/2 left-1.5 -translate-y-1/2 rounded-full border border-border bg-background/80 p-1.5 text-foreground backdrop-blur transition active:scale-95"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Next photo"
            onClick={step(1)}
            className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-full border border-border bg-background/80 p-1.5 text-foreground backdrop-blur transition active:scale-95"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
          <span className="absolute top-2 left-2 rounded-full bg-background/85 px-2 py-0.5 font-data text-[0.6rem] font-bold tracking-widest text-foreground">
            {index + 1}/{shots.length}
          </span>
          <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1">
            {shots.map((url, dot) => (
              <span
                key={url}
                className={cn(
                  "size-1.5 rounded-full",
                  dot === index ? "bg-primary" : "bg-foreground/30",
                )}
              />
            ))}
          </div>
        </>
      ) : null}

      {children}
    </div>
  );
}
