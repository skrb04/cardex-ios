import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, ArrowRight, Check, X } from "lucide-react";
import { toast } from "sonner";

import { RarityBadge } from "@/components/StatCard";
import { rarityPoints } from "@/lib/carCatalog";
import {
  cancelTradeOffer,
  createTradeOffer,
  getTradeCenter,
  respondToTradeOffer,
  type TradeCard,
  type TradeOffer,
} from "@/lib/trade.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/trade")({
  validateSearch: (search: Record<string, unknown>): { with?: string } =>
    typeof search["with"] === "string" && search["with"] ? { with: search["with"] as string } : {},
  head: () => ({
    meta: [
      { title: "Trades — ApexGarage" },
      {
        name: "description",
        content: "Offer one of your car cards for a friend's card and swap once they accept.",
      },
      { property: "og:title", content: "Trades — ApexGarage" },
      {
        property: "og:description",
        content: "Send a friend a trade offer: pick the card you want and the card you'll give.",
      },
    ],
  }),
  component: TradePage,
});

function errorText(error: unknown) {
  const raw = error instanceof Error ? error.message : "Something went wrong";
  return raw.replace(/^.*?:\s*/, "").slice(0, 160) || "Something went wrong";
}

function CardChip({
  card,
  selected,
  onSelect,
}: {
  card: TradeCard;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "tech-panel flex w-full items-center gap-3 p-2.5 text-left transition-colors",
        selected ? "border-primary bg-primary/10" : "border-border",
      )}
    >
      <div className="size-12 shrink-0 overflow-hidden rounded-md bg-background">
        {card.photoUrl ? (
          <img
            src={card.photoUrl}
            alt={`${card.car.make} ${card.car.model}`}
            className="size-full object-cover"
            loading="lazy"
          />
        ) : null}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-sm font-bold">{card.car.model}</p>
        <p className="truncate text-xs text-muted-foreground">
          {card.car.make} · {card.car.year} · {rarityPoints(card.car.rarity)} pts
        </p>
      </div>
      <RarityBadge rarity={card.car.rarity} />
    </button>
  );
}

function OfferCardSummary({ label, cards }: { label: string; cards: TradeCard[] }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="font-data text-[0.55rem] font-bold uppercase text-muted-foreground">{label}</p>
      {cards.length === 0 ? (
        <p className="mt-1 text-xs text-muted-foreground">Nothing</p>
      ) : (
        <ul className="space-y-1.5">
          {cards.map((card) => (
            <li key={card.id}>
              <p className="truncate font-display text-sm font-bold">{card.car.model}</p>
              <p className="truncate text-[0.7rem] text-muted-foreground">
                {card.car.make} · {card.car.year}
              </p>
              <RarityBadge rarity={card.car.rarity} className="mt-1" />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function cardNames(cards: TradeCard[]) {
  return cards.length === 0 ? "nothing" : cards.map((card) => card.car.model).join(" + ");
}

function TradePage() {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["trade-center"],
    queryFn: () => getTradeCenter(),
  });

  const { with: preselect } = Route.useSearch();
  const [friendId, setFriendId] = useState<string | null>(null);
  const [wantIds, setWantIds] = useState<string[]>([]);
  const [giveIds, setGiveIds] = useState<string[]>([]);
  const [note, setNote] = useState("");

  const friends = data?.friends ?? [];
  const myCards = data?.myCards ?? [];

  useEffect(() => {
    if (friendId || friends.length === 0) return;
    const wanted = preselect ? friends.find((f) => f.id === preselect) : null;
    setFriendId((wanted ?? friends[0]!).id);
  }, [friendId, friends, preselect]);

  const activeFriend = useMemo(
    () => friends.find((f) => f.id === friendId) ?? null,
    [friendId, friends],
  );

  const toggle = (setter: React.Dispatch<React.SetStateAction<string[]>>, id: string) =>
    setter((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["trade-center"] });
    queryClient.invalidateQueries({ queryKey: ["spots"] });
    queryClient.invalidateQueries({ queryKey: ["feed"] });
  };

  const offerMutation = useMutation({
    mutationFn: () =>
      createTradeOffer({
        toUserId: friendId!,
        offeredSpotIds: giveIds,
        requestedSpotIds: wantIds,
        ...(note.trim() ? { message: note.trim() } : {}),
      }),
    onSuccess: () => {
      toast.success(`Offer sent to ${activeFriend?.name ?? "your friend"}`, { duration: 2500 });
      setWantIds([]);
      setGiveIds([]);
      setNote("");
      refresh();
    },
    onError: (error) => toast.error(errorText(error)),
  });

  const respondMutation = useMutation({
    mutationFn: (vars: { offerId: string; accept: boolean }) => respondToTradeOffer(vars),
    onSuccess: (result) => {
      toast.success(
        result.outcome === "accepted" ? "Trade complete — cards swapped" : "Offer declined",
        {
          duration: 2500,
        },
      );
      refresh();
    },
    onError: (error) => toast.error(errorText(error)),
  });

  const cancelMutation = useMutation({
    mutationFn: (offerId: string) => cancelTradeOffer({ offerId }),
    onSuccess: () => {
      toast.success("Offer withdrawn", { duration: 2000 });
      refresh();
    },
    onError: (error) => toast.error(errorText(error)),
  });

  const busy = respondMutation.isPending || cancelMutation.isPending || offerMutation.isPending;
  const canSend = Boolean(friendId) && giveIds.length + wantIds.length > 0 && !busy;

  return (
    <main className="px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-7">
      <p className="font-data text-[0.6rem] font-bold uppercase text-accent">Exchange // Friends</p>
      <h1 className="mt-1 font-display text-3xl font-bold uppercase">Trades</h1>
      <p className="mt-1 font-data text-[0.7rem] text-muted-foreground">
        Pick any number of cards on each side. You can also gift cards and ask for nothing back.
      </p>

      {isLoading ? (
        <p className="mt-10 text-center text-sm text-muted-foreground">Loading your trades…</p>
      ) : (
        <>
          {/* Offers waiting on you */}
          <section className="mt-7">
            <h2 className="font-display text-lg font-bold uppercase">
              Incoming offers{" "}
              <span className="font-data text-xs text-muted-foreground">
                {data?.incoming.length ?? 0}
              </span>
            </h2>
            {(data?.incoming.length ?? 0) === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">
                Nobody has asked you for a trade yet.
              </p>
            ) : (
              <ul className="mt-3 space-y-3">
                {data!.incoming.map((offer) => (
                  <li key={offer.id} className="tech-panel p-3">
                    <p className="font-data text-[0.6rem] font-bold uppercase text-accent">
                      {offer.partnerName} wants to trade
                    </p>
                    <div className="mt-2 flex items-start gap-2">
                      <OfferCardSummary label="You get" cards={offer.offered} />
                      <ArrowLeftRight className="mt-4 size-4 shrink-0 text-primary" aria-hidden />
                      <OfferCardSummary label="You give" cards={offer.requested} />
                    </div>
                    {offer.message ? (
                      <p className="mt-2 text-xs text-muted-foreground">“{offer.message}”</p>
                    ) : null}
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => respondMutation.mutate({ offerId: offer.id, accept: true })}
                        className="tech-button flex flex-1 items-center justify-center gap-1 border border-primary bg-primary/15 px-3 py-2.5 text-[0.6rem] text-primary"
                      >
                        <Check className="size-4" aria-hidden /> Accept
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => respondMutation.mutate({ offerId: offer.id, accept: false })}
                        className="tech-button flex flex-1 items-center justify-center gap-1 border border-border px-3 py-2.5 text-[0.6rem] text-muted-foreground"
                      >
                        <X className="size-4" aria-hidden /> Decline
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Offers you sent */}
          {(data?.outgoing.length ?? 0) > 0 ? (
            <section className="mt-8">
              <h2 className="font-display text-lg font-bold uppercase">Waiting on them</h2>
              <ul className="mt-3 space-y-3">
                {data!.outgoing.map((offer) => (
                  <li key={offer.id} className="tech-panel p-3">
                    <p className="font-data text-[0.6rem] font-bold uppercase text-muted-foreground">
                      Sent to {offer.partnerName}
                    </p>
                    <div className="mt-2 flex items-start gap-2">
                      <OfferCardSummary label="You give" cards={offer.offered} />
                      <ArrowLeftRight className="mt-4 size-4 shrink-0 text-primary" aria-hidden />
                      <OfferCardSummary label="You get" cards={offer.requested} />
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => cancelMutation.mutate(offer.id)}
                      className="tech-button mt-3 w-full border border-border px-3 py-2 text-[0.6rem] text-muted-foreground"
                    >
                      Withdraw offer
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {/* Build a new offer */}
          <section className="mt-9">
            <h2 className="font-display text-lg font-bold uppercase">Start a trade</h2>
            {friends.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">
                Add a friend on your Profile first — trades happen between friends.
              </p>
            ) : myCards.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">
                Catch a car first so you have something to offer.
              </p>
            ) : (
              <>
                <div className="mt-3 flex flex-wrap gap-2">
                  {friends.map((friend) => (
                    <button
                      key={friend.id}
                      type="button"
                      onClick={() => {
                        setFriendId(friend.id);
                        setWantIds([]);
                      }}
                      className={cn(
                        "tech-button border px-3 py-2 text-[0.6rem]",
                        friend.id === friendId
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-border text-muted-foreground",
                      )}
                    >
                      {friend.name} · {friend.cards.length}
                    </button>
                  ))}
                </div>

                <p className="mt-5 font-data text-[0.6rem] font-bold uppercase text-accent">
                  1 // Cards you want from {activeFriend?.name ?? "them"} (optional)
                </p>
                {(activeFriend?.cards.length ?? 0) === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">
                    {activeFriend?.name ?? "They"} hasn't caught any cars yet.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {activeFriend!.cards.map((card) => (
                      <li key={card.id}>
                        <CardChip
                          card={card}
                          selected={wantIds.includes(card.id)}
                          onSelect={() => toggle(setWantIds, card.id)}
                        />
                      </li>
                    ))}
                  </ul>
                )}

                <p className="mt-6 font-data text-[0.6rem] font-bold uppercase text-accent">
                  2 // Cards you'll give (optional)
                </p>
                <ul className="mt-2 space-y-2">
                  {myCards.map((card) => (
                    <li key={card.id}>
                      <CardChip
                        card={card}
                        selected={giveIds.includes(card.id)}
                        onSelect={() => toggle(setGiveIds, card.id)}
                      />
                    </li>
                  ))}
                </ul>

                <label className="mt-6 block font-data text-[0.6rem] font-bold uppercase text-accent">
                  3 // Note (optional)
                  <input
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    maxLength={280}
                    placeholder="Straight swap?"
                    className="mt-2 w-full rounded-lg border border-border bg-surface px-3 py-3 font-sans text-sm normal-case text-foreground placeholder:text-muted-foreground"
                  />
                </label>

                <button
                  type="button"
                  disabled={!canSend}
                  onClick={() => offerMutation.mutate()}
                  className="tech-button mt-5 flex w-full items-center justify-center gap-2 border border-primary bg-primary/15 px-4 py-4 text-xs text-primary disabled:opacity-40"
                >
                  {offerMutation.isPending
                    ? "Sending…"
                    : wantIds.length === 0
                      ? `Send gift (${giveIds.length} card${giveIds.length === 1 ? "" : "s"})`
                      : "Send trade offer"}
                  <ArrowRight className="size-4" aria-hidden />
                </button>
              </>
            )}
          </section>

          {/* Past offers */}
          {(data?.history.length ?? 0) > 0 ? (
            <section className="mt-9">
              <h2 className="font-display text-lg font-bold uppercase">Recent activity</h2>
              <ul className="mt-3 space-y-2">
                {data!.history.map((offer: TradeOffer) => (
                  <li key={offer.id} className="tech-panel p-3 text-xs text-muted-foreground">
                    <span className="font-data font-bold uppercase text-foreground">
                      {offer.status}
                    </span>{" "}
                    · {offer.direction === "outgoing" ? "to" : "from"} {offer.partnerName} ·{" "}
                    {cardNames(offer.offered)} for {cardNames(offer.requested)}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </main>
  );
}
