import { TrendingDown, TrendingUp } from "lucide-react";

import { PhotoCarousel } from "@/components/PhotoCarousel";
import { cn } from "@/lib/utils";
import {
  RARITY_META,
  carLabel,
  formatPrice,
  priceChangePercent,
  priceTrend,
  type CarSpec,
  type Rarity,
} from "@/lib/carCatalog";

const rarityRing: Record<Rarity, string> = {
  Common: "border-rarity-common/40 shadow-[0_0_0_1px_var(--rarity-common)]",
  Uncommon: "border-rarity-uncommon/50 shadow-[0_0_18px_-6px_var(--rarity-uncommon)]",
  Rare: "border-rarity-rare/60 shadow-[0_0_26px_-6px_var(--rarity-rare)]",
  Exotic: "border-rarity-exotic/70 shadow-[0_0_32px_-4px_var(--rarity-exotic)]",
  Legendary: "border-rarity-legendary shadow-[0_0_40px_-4px_var(--rarity-legendary)]",
};

const rarityText: Record<Rarity, string> = {
  Common: "text-rarity-common",
  Uncommon: "text-rarity-uncommon",
  Rare: "text-rarity-rare",
  Exotic: "text-rarity-exotic",
  Legendary: "text-rarity-legendary",
};

export function RarityBadge({ rarity, className }: { rarity: Rarity; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border border-current/40 bg-background/60 px-2 py-0.5 font-display text-[0.6rem] font-bold uppercase tracking-[0.18em]",
        rarityText[rarity],
        className,
      )}
    >
      {RARITY_META[rarity].label}
    </span>
  );
}

export function StatCard({
  car,
  photoUrl,
  photoUrls,
  timesSpotted,
  capturedAt,
  className,
}: {
  car: CarSpec;
  photoUrl?: string | null | undefined;
  /** Every photo of this car — arrows step through them when there is more than one. */
  photoUrls?: (string | null | undefined)[] | undefined;
  timesSpotted?: number | undefined;
  capturedAt?: string | null | undefined;
  className?: string;
}) {
  const showSheen = car.rarity === "Exotic" || car.rarity === "Legendary";

  return (
    <article className={cn("foil tech-panel p-3", rarityRing[car.rarity], className)}>
      {showSheen && <span className="foil-sheen" aria-hidden="true" />}
      <div className="relative flex items-start justify-between gap-2">
        <div>
          <p className="font-data text-[0.6rem] font-bold uppercase text-muted-foreground">
            {car.make}
          </p>
          <h3 className="font-display text-lg leading-tight font-bold uppercase">{car.model}</h3>
          <p className="font-data text-xs text-muted-foreground">
            {car.year}
            {car.color ? ` · ${car.color}` : ""}
          </p>
          {car.mods ? (
            <p className="mt-0.5 font-data text-[0.55rem] uppercase text-accent">{car.mods}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <RarityBadge rarity={car.rarity} />
          {capturedAt ? (
            <time
              dateTime={capturedAt}
              className="font-data text-[0.55rem] font-bold uppercase tracking-wider text-muted-foreground"
            >
              {new Date(capturedAt).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              })}{" "}
              ·{" "}
              {new Date(capturedAt).toLocaleTimeString(undefined, {
                hour: "numeric",
                minute: "2-digit",
              })}
            </time>
          ) : null}
        </div>
      </div>

      <PhotoCarousel
        className="mt-3"
        photos={photoUrls && photoUrls.length > 0 ? photoUrls : [photoUrl]}
        alt={`Photo of a ${carLabel(car)}`}
      >
        {timesSpotted && timesSpotted > 1 ? (
          <span className="absolute right-2 bottom-2 rounded-full bg-background/85 px-2 py-0.5 font-display text-[0.65rem] font-bold text-primary">
            x{timesSpotted}
          </span>
        ) : null}
      </PhotoCarousel>

      <dl className="relative mt-3 grid grid-cols-4 gap-2 text-center">
        <Stat label="HP" value={String(car.hp)} />
        <Stat label="0-60" value={`${car.zeroToSixty}s`} />
        <Stat label="Top" value={`${car.topSpeed}`} suffix="mph" />
        <Stat label="Wheels" value={car.wheels ? `${car.wheels.diameter}` : "—"} suffix="in" />
      </dl>
      <PriceSection car={car} />
      <p className="relative mt-2 truncate text-center font-data text-[0.65rem] text-muted-foreground">
        {car.engine} · {car.drivetrain}
        {car.wheels ? ` · ${car.wheels.tire}` : ""}
      </p>
      <p className="relative mt-1 text-center font-data text-[0.55rem] uppercase text-muted-foreground">
        {car.statsSource === "database"
          ? "Specs from car database"
          : "Specs estimated — not in database yet"}
      </p>
    </article>
  );
}

function Stat({ label, value, suffix }: { label: string; value: string; suffix?: string }) {
  return (
    <div className="rounded-sm border border-border bg-background/60 py-2">
      <dt className="font-data text-[0.55rem] font-bold uppercase text-muted-foreground">
        {label}
      </dt>
      <dd className="font-data text-base font-bold">
        {value}
        {suffix ? (
          <span className="ml-0.5 text-[0.6rem] text-muted-foreground">{suffix}</span>
        ) : null}
      </dd>
    </div>
  );
}

/**
 * The car's current estimated value, as its own block below the stat grid —
 * with a trend pill once there's a previous price to compare against. No
 * arrow shows at all on a fresh catch (nothing to compare yet) or when the
 * price has never changed since the last catch.
 */
function PriceSection({ car }: { car: CarSpec }) {
  const formatted = formatPrice(car.price);
  if (!formatted) return null;
  const trend = priceTrend(car);
  const changePercent = priceChangePercent(car);

  return (
    <div className="relative mt-2.5 flex items-center justify-between gap-2 rounded-sm border border-border bg-background/55 px-3 py-2">
      <div>
        <p className="font-data text-[0.55rem] font-bold uppercase tracking-[0.14em] text-muted-foreground">
          Value
        </p>
        <p className="font-bebas text-2xl leading-none tracking-wide">{formatted}</p>
      </div>
      {trend === "up" || trend === "down" ? (
        <span
          className={cn(
            "flex items-center gap-1 rounded-full border px-2 py-1 font-data text-xs font-bold",
            trend === "up"
              ? "border-rarity-uncommon/45 bg-rarity-uncommon/15 text-rarity-uncommon"
              : "border-destructive/45 bg-destructive/15 text-destructive",
          )}
        >
          {trend === "up" ? (
            <TrendingUp className="size-3.5" aria-hidden="true" />
          ) : (
            <TrendingDown className="size-3.5" aria-hidden="true" />
          )}
          {changePercent !== null ? `${Math.abs(changePercent).toFixed(1)}%` : null}
        </span>
      ) : null}
    </div>
  );
}

export { rarityText, rarityRing };
