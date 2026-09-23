import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  Crown,
  MessageSquare,
  Settings,
  Shield,
  Trophy,
  UserPlus,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { PhotoCarousel } from "@/components/PhotoCarousel";
import { NotificationBell } from "@/components/NotificationBell";
import { ReactionBar } from "@/components/ReactionBar";
import { SpotterProfileSheet } from "@/components/SpotterProfileSheet";
import { RarityBadge } from "@/components/StatCard";
import { supabase } from "@/integrations/supabase/client";
import { useReactions } from "@/lib/reactions";
import { carLabel } from "@/lib/carCatalog";
import { announceCarOfTheDay } from "@/lib/notifications";
import { getClanDaily, getFeed, setCarComment, type FeaturedCar } from "@/lib/feed.functions";
import { CLANS_ENABLED } from "@/lib/featureFlags";
import { useLocalDay } from "@/lib/useLocalDay";

export const Route = createFileRoute("/_authenticated/feed")({
  validateSearch: (search): { tab?: "friends" | "clan" } =>
    CLANS_ENABLED && search["tab"] === "clan" ? { tab: "clan" } : {},
  head: () => ({
    meta: [
      { title: "Friends Feed — ApexGarage" },
      {
        name: "description",
        content:
          "See the cars your friends have caught, the daily Car of the Day pick, and where you sit on the points board.",
      },
      { property: "og:title", content: "Friends Feed — ApexGarage" },
      {
        property: "og:description",
        content: "Your friends' catches, the daily Car of the Day, and the points board.",
      },
    ],
  }),
  component: FeedPage,
});

const RANK_MEDAL_COLORS = ["var(--rarity-legendary)", "#C7CBD1", "#CD7F32"];

/** Gold/silver/bronze trophy for the top 3 leaderboard spots, plain rank number after that. */
function RankBadge({ index }: { index: number }) {
  if (index > 2) {
    return (
      <span className="w-5 shrink-0 text-center font-display text-lg font-bold text-primary">
        {index + 1}
      </span>
    );
  }
  const color = RANK_MEDAL_COLORS[index];
  return (
    <Trophy
      className="size-5 shrink-0"
      style={{ color, filter: `drop-shadow(0 0 4px ${color})` }}
      aria-hidden="true"
    />
  );
}

function FeedPage() {
  const { tab = "friends" } = Route.useSearch();
  // The viewer's own day + time zone drive the daily pick, and the value flips
  // by itself at their local midnight so the card rotates with no refresh.
  const { day, timeZone } = useLocalDay();
  const feedQuery = useQuery({
    queryKey: ["feed", day, timeZone],
    queryFn: () => getFeed({ day, timeZone }),
  });
  // Load the clan panel alongside the friends panel so switching tabs is instant
  // and does not remount the shared Home header.
  const clanQuery = useQuery({
    queryKey: ["clan-daily", day, timeZone],
    queryFn: () => getClanDaily({ day, timeZone }),
    enabled: CLANS_ENABLED,
  });
  const [showAllCatchers, setShowAllCatchers] = useState(false);
  const [showAllCars, setShowAllCars] = useState(false);
  const [showAllSpotters, setShowAllSpotters] = useState(false);
  const [profileTarget, setProfileTarget] = useState<{ id: string; name: string } | null>(null);

  const data = feedQuery.data;
  const clanData = clanQuery.data;
  const friendPick = data?.carOfTheDay ?? null;
  const clanPick = clanData?.carOfTheDay ?? data?.clanCarOfTheDay ?? null;
  const featured = tab === "friends" ? friendPick : clanPick;
  const clanName = clanData?.clanName ?? data?.clanName ?? null;
  const notifyQueryClient = useQueryClient();

  // one Car of the Day alert per day, recorded server-side so it can't repeat
  useEffect(() => {
    if (!friendPick) return;
    void announceCarOfTheDay(
      `Car of the Day: ${carLabel(friendPick.car)}`,
      `${friendPick.ownerName}'s ${friendPick.car.rarity} pick leads your circle today.`,
    ).then((created) => {
      if (created) void notifyQueryClient.invalidateQueries({ queryKey: ["notifications"] });
    });
  }, [friendPick, notifyQueryClient]);

  // Emoji reactions on the Car of the Day card (both tabs).
  const [meId, setMeId] = useState<string | null>(null);
  useEffect(() => {
    void supabase.auth.getUser().then(({ data: user }) => setMeId(user.user?.id ?? null));
  }, []);
  const featuredIds = featured ? [featured.id] : [];
  const reactions = useReactions("spot", featuredIds, meId);

  const loadingFeatured =
    tab === "friends" ? feedQuery.isLoading : clanQuery.isLoading && !clanPick;
  const catchers = clanData?.catchers ?? [];
  const visibleCatchers = showAllCatchers ? catchers : catchers.slice(0, 3);

  return (
    <main className="px-4 pt-7 pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="h-[0.6rem]" aria-hidden="true" />
          <h1 className="mt-1 font-display text-3xl font-bold uppercase">Dashboard</h1>
        </div>
        <div className="mt-1 flex shrink-0 gap-2">
          <NotificationBell />
          <Link
            to="/settings"
            aria-label="Settings"
            className="flex size-11 items-center justify-center rounded-full border border-primary bg-surface/80 text-foreground transition-colors duration-200 active:scale-[0.97]"
          >
            <Settings className="size-5" aria-hidden="true" />
          </Link>
        </div>
      </div>
      <p className="mt-1 font-data text-[0.7rem] text-muted-foreground">
        {tab === "friends"
          ? data
            ? `${data.friendCount} ${data.friendCount === 1 ? "friend" : "friends"} · ${data.friendCars.length} of their cars`
            : "Loading your circle…"
          : clanName
            ? `${clanName} · ${catchers.length} ${catchers.length === 1 ? "catcher" : "catchers"}`
            : clanQuery.isLoading
              ? "Loading your clan…"
              : "No clan joined yet"}
      </p>

      <section className="mt-6">
        <div className="relative px-1">
          <div className="mb-2 flex items-center gap-2">
            <span className="h-0.5 w-8 bg-accent" />
            <span className="font-data text-[0.6rem] font-bold uppercase tracking-[0.2em] text-accent">
              Featured
            </span>
          </div>
          <h2 className="font-bebas text-[clamp(3.25rem,19vw,4.5rem)] leading-[0.85] tracking-tight uppercase text-foreground">
            {tab === "friends" ? (
              <>
                Car of <span className="text-primary">the Day</span>
              </>
            ) : (
              <>
                Clan Car of <span className="text-primary">the Day</span>
              </>
            )}
          </h2>
        </div>

        {CLANS_ENABLED ? (
          <div className="mt-3 flex gap-2" role="tablist" aria-label="Home feed">
            <Link
              to="/feed"
              search={{ tab: "friends" }}
              resetScroll={false}
              role="tab"
              aria-selected={tab === "friends"}
              className={`tech-button flex flex-1 items-center justify-center gap-1.5 border px-4 py-2.5 font-data text-[0.65rem] font-bold uppercase tracking-widest transition-colors ${
                tab === "friends"
                  ? "border-primary bg-primary/15 text-primary"
                  : "border-border text-muted-foreground hover:border-accent/60 hover:bg-secondary"
              }`}
            >
              <Users className="size-3.5" aria-hidden="true" /> Friends
            </Link>
            <Link
              to="/feed"
              search={{ tab: "clan" }}
              resetScroll={false}
              role="tab"
              aria-selected={tab === "clan"}
              className={`tech-button flex flex-1 items-center justify-center gap-1.5 border px-4 py-2.5 font-data text-[0.65rem] font-bold uppercase tracking-widest transition-colors ${
                tab === "clan"
                  ? "border-primary bg-primary/15 text-primary"
                  : "border-border text-muted-foreground hover:border-accent/60 hover:bg-secondary"
              }`}
            >
              <Shield className="size-3.5" aria-hidden="true" /> {clanName ?? "Clan"}
            </Link>
          </div>
        ) : null}

        {loadingFeatured ? (
          <div className="tech-panel mt-4 h-60 animate-pulse rounded-[2rem]" />
        ) : featured ? (
          <Link
            to="/spot/$spotId"
            params={{ spotId: featured.id }}
            className="block transition-transform duration-200 active:scale-[0.99]"
          >
            <FeaturedPanel
              featured={featured}
              badge={tab === "friends" ? "Today's pick" : "Clan pick"}
              ownerCommentEditor={tab === "friends"}
            />
          </Link>
        ) : tab === "friends" ? (
          <div className="tech-panel mt-4 flex min-h-40 flex-col items-center justify-center gap-2 rounded-[2rem] border border-dashed border-border/70 p-6 text-center">
            {data && data.friendCount === 0 ? (
              <>
                <p className="font-display text-2xl tracking-wide text-foreground">
                  nobody to compete with yet
                </p>
                <p className="text-xs text-muted-foreground">
                  Go get a friend so you've got someone to beat for Car of the Day.
                </p>
                <Link
                  to="/settings"
                  className="tech-button mt-3 inline-flex w-full items-center justify-center gap-2 border border-border px-4 py-3 text-sm transition-colors hover:border-accent/60 hover:bg-secondary"
                >
                  <UserPlus className="size-4" aria-hidden="true" /> Add a friend
                </Link>
              </>
            ) : (
              <>
                <p className="font-display text-2xl tracking-wide text-foreground">
                  no car of the day :(
                </p>
                <p className="text-xs text-muted-foreground">
                  Nothing has been caught today. Snap a car and it takes the crown.
                </p>
              </>
            )}
          </div>
        ) : (
          <div className="tech-panel mt-4 flex min-h-40 flex-col items-center justify-center gap-2 rounded-[2rem] border border-dashed border-border/70 p-6 text-center">
            <p className="font-display text-2xl tracking-wide text-foreground">
              no car of the day so far... :(
            </p>
            <p className="text-xs text-muted-foreground">
              {clanName
                ? "Nobody in the clan has caught a car today yet."
                : "You're not in a clan yet. Join or create one and your clan's daily best car shows up here."}
            </p>
            {!clanName ? (
              <Link
                to="/clan-hub"
                className="tech-button mt-3 inline-flex w-full items-center justify-center gap-2 border border-border px-4 py-3 text-sm transition-colors hover:border-accent/60 hover:bg-secondary"
              >
                <Shield className="size-4" aria-hidden="true" /> Join or create a clan
              </Link>
            ) : null}
          </div>
        )}

        {featured ? (
          <ReactionBar
            className="mt-3"
            groups={reactions.groupsFor(featured.id)}
            onToggle={(emoji, mine) => reactions.toggle(featured.id, emoji, mine)}
          />
        ) : null}
      </section>

      {tab === "friends" ? (
        <>
          <section className="mt-8">
            <h2 className="flex items-center gap-1.5 font-data text-[0.65rem] font-bold uppercase text-muted-foreground">
              <Trophy className="size-3.5" aria-hidden="true" /> Points board
            </h2>
            <ul className="mt-2 space-y-2">
              {(showAllSpotters ? (data?.spotters ?? []) : (data?.spotters ?? []).slice(0, 3)).map(
                (spotter, index) => (
                  <li key={spotter.id} className="tech-panel flex items-center gap-3 px-4 py-3">
                    <RankBadge index={index} />
                    <div className="min-w-0 flex-1">
                      {spotter.isMe ? (
                        <p className="truncate font-display text-sm font-bold uppercase">
                          {spotter.name} (you)
                        </p>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setProfileTarget({ id: spotter.id, name: spotter.name })}
                          className="block w-full truncate text-left font-display text-sm font-bold uppercase transition-colors hover:text-accent"
                        >
                          {spotter.name}
                        </button>
                      )}
                      <p className="font-data text-[0.62rem] text-muted-foreground">
                        {spotter.cars} {spotter.cars === 1 ? "car" : "cars"} · {spotter.catches}{" "}
                        {spotter.catches === 1 ? "catch" : "catches"}
                        {spotter.bestRarity ? ` · best ${spotter.bestRarity}` : ""}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className="block font-data text-sm font-bold text-accent">
                        {spotter.points} pts
                      </span>
                    </div>
                  </li>
                ),
              )}
            </ul>
            {(data?.spotters.length ?? 0) > 3 ? (
              <button
                type="button"
                onClick={() => setShowAllSpotters((v) => !v)}
                className="tech-button mt-2 flex w-full items-center justify-center gap-1.5 border border-border px-3 py-2.5 font-data text-[0.62rem] font-bold uppercase tracking-widest text-muted-foreground transition-colors hover:border-accent/60 hover:bg-secondary"
              >
                {showAllSpotters ? (
                  <>
                    <ChevronUp className="size-4" aria-hidden="true" /> Show less
                  </>
                ) : (
                  <>
                    <ChevronDown className="size-4" aria-hidden="true" /> See more (
                    {(data?.spotters.length ?? 0) - 3})
                  </>
                )}
              </button>
            ) : null}
            {data && data.friendCount === 0 ? (
              <Link
                to="/settings"
                className="tech-button mt-3 inline-flex w-full items-center justify-center gap-2 border border-border px-4 py-3 text-sm transition-colors hover:border-accent/60 hover:bg-secondary"
              >
                <UserPlus className="size-4" aria-hidden="true" /> Add a friend
              </Link>
            ) : null}
            <Link
              to="/trade"
              className="tech-button mt-3 inline-flex w-full items-center justify-center gap-2 bg-secondary px-4 py-3.5 text-[0.7rem] transition-colors hover:bg-secondary/80"
            >
              <ArrowLeftRight className="size-4" aria-hidden="true" /> Trades
            </Link>
          </section>

          <section className="mt-8">
            <h2 className="font-data text-[0.65rem] font-bold uppercase text-muted-foreground">
              Friends&apos; catches
            </h2>
            {data && data.friendCars.length === 0 ? (
              <p className="tech-panel mt-2 p-4 text-xs text-muted-foreground">
                Your friends haven&apos;t caught anything yet — their cards land here as soon as
                they do.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {(showAllCars
                  ? (data?.friendCars ?? [])
                  : (data?.friendCars ?? []).slice(0, 3)
                ).map((card) => (
                  <li key={card.id}>
                    <Link
                      to="/spot/$spotId"
                      params={{ spotId: card.id }}
                      className="tech-panel flex items-center gap-3 px-3 py-3 transition-colors hover:border-accent/60"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-data text-[0.58rem] font-bold uppercase text-muted-foreground">
                          {card.car.make}
                        </p>
                        <p className="truncate font-display text-lg font-bold uppercase leading-none">
                          {card.car.model}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <span className="font-data text-[0.62rem] text-muted-foreground">
                            {card.car.year}
                            {card.car.color ? ` · ${card.car.color}` : ""}
                          </span>
                          <RarityBadge rarity={card.car.rarity} />
                        </div>
                        <p className="mt-1.5 font-data text-[0.6rem] uppercase text-accent">
                          Shot by {card.ownerName}
                        </p>
                      </div>
                      <PhotoCarousel
                        photos={card.photoUrls.length > 0 ? card.photoUrls : [card.photoUrl]}
                        alt={`${carLabel(card.car)} spotted by ${card.ownerName}`}
                        className="size-20 shrink-0 aspect-auto rounded-sm"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {(data?.friendCars.length ?? 0) > 3 ? (
              <button
                type="button"
                onClick={() => setShowAllCars((v) => !v)}
                className="tech-button mt-2 flex w-full items-center justify-center gap-1.5 border border-border px-3 py-2.5 font-data text-[0.62rem] font-bold uppercase tracking-widest text-muted-foreground transition-colors hover:border-accent/60 hover:bg-secondary"
              >
                {showAllCars ? (
                  <>
                    <ChevronUp className="size-4" aria-hidden="true" /> Show less
                  </>
                ) : (
                  <>
                    <ChevronDown className="size-4" aria-hidden="true" /> See more (
                    {(data?.friendCars.length ?? 0) - 3})
                  </>
                )}
              </button>
            ) : null}
          </section>
        </>
      ) : (
        <section className="mt-8">
          <h2 className="flex items-center gap-1.5 font-data text-[0.65rem] font-bold uppercase text-muted-foreground">
            <Trophy className="size-3.5" aria-hidden="true" /> Best catchers
          </h2>
          {clanQuery.isLoading ? (
            <div className="mt-2 space-y-2">
              <div className="tech-panel h-14 animate-pulse" />
              <div className="tech-panel h-14 animate-pulse" />
              <div className="tech-panel h-14 animate-pulse" />
            </div>
          ) : catchers.length === 0 ? (
            <p className="tech-panel mt-2 p-4 text-xs text-muted-foreground">
              No catches in the clan yet.
            </p>
          ) : (
            <>
              <ul className="mt-2 space-y-2">
                {visibleCatchers.map((catcher, index) => (
                  <li key={catcher.id} className="tech-panel flex items-center gap-3 px-4 py-3">
                    <RankBadge index={index} />
                    <div className="min-w-0 flex-1">
                      {catcher.isMe ? (
                        <p className="truncate font-display text-sm font-bold uppercase">
                          {catcher.name} (you)
                        </p>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setProfileTarget({ id: catcher.id, name: catcher.name })}
                          className="block w-full truncate text-left font-display text-sm font-bold uppercase transition-colors hover:text-accent"
                        >
                          {catcher.name}
                        </button>
                      )}
                      <p className="font-data text-[0.62rem] text-muted-foreground">
                        {catcher.cars} {catcher.cars === 1 ? "car" : "cars"}
                        {catcher.bestRarity ? ` · best ${catcher.bestRarity}` : ""}
                      </p>
                    </div>
                    <span className="shrink-0 font-data text-sm font-bold text-accent">
                      {catcher.points} pts
                    </span>
                  </li>
                ))}
              </ul>
              {catchers.length > 3 ? (
                <button
                  type="button"
                  onClick={() => setShowAllCatchers((prev) => !prev)}
                  className="tech-button mt-3 inline-flex w-full items-center justify-center gap-2 border border-border px-4 py-3 font-data text-[0.65rem] font-bold uppercase tracking-widest text-muted-foreground transition-colors hover:border-accent/60 hover:text-accent"
                >
                  {showAllCatchers ? (
                    <>
                      <ChevronUp className="size-4" aria-hidden="true" /> Show less
                    </>
                  ) : (
                    <>
                      <ChevronDown className="size-4" aria-hidden="true" /> See more
                    </>
                  )}
                </button>
              ) : null}
            </>
          )}
        </section>
      )}
      {profileTarget ? (
        <SpotterProfileSheet
          userId={profileTarget.id}
          fallbackName={profileTarget.name}
          onClose={() => setProfileTarget(null)}
        />
      ) : null}
    </main>
  );
}

function FeaturedPanel({
  featured,
  badge,
  ownerCommentEditor = false,
}: {
  featured: FeaturedCar;
  badge: string;
  ownerCommentEditor?: boolean;
}) {
  return (
    <article className="tech-panel mt-4 overflow-hidden rounded-[2rem]">
      <div className="relative h-56 w-full">
        <PhotoCarousel
          photos={featured.photoUrls.length > 0 ? featured.photoUrls : [featured.photoUrl]}
          alt={`${carLabel(featured.car)} spotted by ${featured.ownerName}`}
          className="h-full w-full aspect-auto rounded-none border-0"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-background/80 via-transparent to-transparent" />
        <span className="absolute top-4 left-4 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/40 px-3 py-1.5 font-data text-[0.6rem] font-bold uppercase tracking-wider text-foreground backdrop-blur-md">
          <Crown className="size-3 text-primary" aria-hidden="true" /> {badge}
        </span>
      </div>
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="font-data text-[0.6rem] font-bold uppercase tracking-widest text-muted-foreground">
              {featured.car.make}
            </p>
            <h3 className="font-display text-3xl font-bold uppercase leading-none">
              {featured.car.model}
            </h3>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="font-data text-lg font-bold text-foreground">{featured.car.year}</span>
            <RarityBadge rarity={featured.car.rarity} />
          </div>
        </div>
        <p className="mt-4 border-l-2 border-primary pl-3 text-xs text-muted-foreground">
          {featured.reason}
        </p>
        <p className="mt-4 font-data text-[0.65rem] font-bold uppercase">
          Photo by{" "}
          <span className="text-accent">{featured.isMine ? "you" : featured.ownerName}</span>
        </p>
        {ownerCommentEditor ? (
          <OwnerComment
            spotId={featured.id}
            isMine={featured.isMine}
            ownerName={featured.isMine ? "you" : featured.ownerName}
            comment={featured.ownerComment}
          />
        ) : featured.ownerComment ? (
          <p className="mt-2 border-l-2 border-accent pl-3 text-sm italic text-foreground">
            &ldquo;{featured.ownerComment}&rdquo;
          </p>
        ) : null}
      </div>
    </article>
  );
}

/** The owner's short note under their name on the Car of the Day card. */
function OwnerComment({
  spotId,
  isMine,
  ownerName,
  comment,
}: {
  spotId: string;
  isMine: boolean;
  ownerName: string;
  comment: string | null;
}) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(comment ?? "");

  const mutation = useMutation({
    mutationFn: (value: string) => setCarComment({ spotId, comment: value }),
    onSuccess: () => {
      setEditing(false);
      toast.success("Comment saved");
      queryClient.invalidateQueries({ queryKey: ["feed"] });
      queryClient.invalidateQueries({ queryKey: ["clan-daily"] });
    },
    onError: (error: Error) => toast.error(error.message || "Could not save that comment"),
  });

  if (!isMine) {
    if (!comment) return null;
    return (
      <p className="mt-2 border-l-2 border-accent pl-3 text-sm italic text-foreground">
        &ldquo;{comment}&rdquo;
      </p>
    );
  }

  if (editing) {
    return (
      <div className="mt-2">
        <label htmlFor="cotd-comment" className="sr-only">
          Your comment
        </label>
        <textarea
          id="cotd-comment"
          value={text}
          maxLength={240}
          rows={3}
          onChange={(event) => setText(event.target.value)}
          placeholder="Say something about this catch…"
          className="w-full border border-border bg-secondary px-3 py-2 text-sm outline-none focus:border-primary"
        />
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            onClick={() => mutation.mutate(text)}
            disabled={mutation.isPending}
            className="tech-button flex-1 border border-primary bg-primary/15 px-4 py-2.5 font-data text-[0.65rem] font-bold uppercase tracking-widest text-primary disabled:opacity-60"
          >
            {mutation.isPending ? "Saving…" : "Save comment"}
          </button>
          <button
            type="button"
            onClick={() => {
              setText(comment ?? "");
              setEditing(false);
            }}
            className="tech-button border border-border px-4 py-2.5 font-data text-[0.65rem] font-bold uppercase tracking-widest text-muted-foreground"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-2">
      {comment ? (
        <p className="border-l-2 border-primary pl-3 text-sm italic text-foreground">
          &ldquo;{comment}&rdquo;
        </p>
      ) : null}
      <button
        type="button"
        onClick={() => {
          setText(comment ?? "");
          setEditing(true);
        }}
        className="tech-button mt-2 inline-flex items-center gap-1.5 border border-border px-3 py-2 font-data text-[0.6rem] font-bold uppercase tracking-widest text-muted-foreground transition-colors hover:border-primary/60 hover:text-primary"
      >
        <MessageSquare className="size-3.5" aria-hidden="true" />
        {comment ? "Edit your comment" : `Add a comment as ${ownerName}`}
      </button>
    </div>
  );
}
