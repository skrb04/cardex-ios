import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import { requireUserId } from "@/lib/authUser";
import { buildCarSpec, type CarSpec } from "@/lib/carCatalog";

const PHOTO_BUCKET = "spot-photos";

export interface TradeCard {
  id: string;
  ownerId: string;
  ownerName: string;
  car: CarSpec;
  photoUrl: string | null;
  timesSpotted: number;
}

export interface TradeFriend {
  id: string;
  name: string;
  friendCode: string | null;
  cards: TradeCard[];
}

export interface TradeOffer {
  id: string;
  direction: "incoming" | "outgoing";
  status: string;
  message: string | null;
  createdAt: string;
  partnerId: string;
  partnerName: string;
  /** What the sender is giving away. */
  offered: TradeCard[];
  /** What the sender wants in return (may be empty for a gift). */
  requested: TradeCard[];
}

export interface TradeCenter {
  myCards: TradeCard[];
  friends: TradeFriend[];
  incoming: TradeOffer[];
  outgoing: TradeOffer[];
  history: TradeOffer[];
}

export async function getTradeCenter(): Promise<TradeCenter> {
  const userId = await requireUserId();

  const { data: friendRows } = await supabase.rpc("list_friends");
  const accepted = (friendRows ?? []).filter((row) => row.status === "accepted");

  const { data: myProfile } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", userId)
    .maybeSingle();

  const nameById = new Map<string, string>();
  nameById.set(userId, myProfile?.display_name?.trim() || "You");
  for (const row of accepted) {
    nameById.set(row.friend_id, row.display_name?.trim() || "Spotter");
  }

  const ids = [userId, ...accepted.map((row) => row.friend_id)];

  const { data: spotRows, error: spotError } = await supabase
    .from("spots")
    .select("*")
    .in("user_id", ids)
    .order("last_spotted_at", { ascending: false });
  if (spotError) throw new Error(spotError.message);
  const spots = spotRows ?? [];

  const { data: offerRows, error: offerError } = await supabase
    .from("trade_offers")
    .select("*")
    .order("created_at", { ascending: false });
  if (offerError) throw new Error(offerError.message);
  const offers = offerRows ?? [];

  const { data: itemRows, error: itemError } = await supabase
    .from("trade_offer_items")
    .select("offer_id, spot_id, side")
    .order("created_at", { ascending: true });
  if (itemError) throw new Error(itemError.message);
  const items = itemRows ?? [];

  // Cards referenced by offers may sit outside the friend/self set (for
  // example a friendship that ended), so fetch any strays too.
  const known = new Set(spots.map((s) => s.id));
  const strayIds = [...new Set(items.map((i) => i.spot_id).filter((id) => !known.has(id)))];
  if (strayIds.length > 0) {
    const { data: strays } = await supabase.from("spots").select("*").in("id", strayIds);
    spots.push(...(strays ?? []));
  }

  const paths = spots.map((row) => row.photo_path).filter((p): p is string => Boolean(p));
  const signed = new Map<string, string>();
  if (paths.length > 0) {
    const { data: urls } = await supabase.storage
      .from(PHOTO_BUCKET)
      .createSignedUrls([...new Set(paths)], 60 * 60);
    for (const entry of urls ?? []) {
      if (entry.path && entry.signedUrl) signed.set(entry.path, entry.signedUrl);
    }
  }

  const cardById = new Map<string, TradeCard>();
  for (const row of spots) {
    cardById.set(row.id, {
      id: row.id,
      ownerId: row.user_id,
      ownerName: nameById.get(row.user_id) ?? "Spotter",
      car: buildCarSpec({
        slug: row.car_slug,
        make: row.make,
        model: row.model,
        year: row.year,
        color: row.color,
        mods: row.mods,
        rarity: row.rarity,
        hp: row.hp,
        zeroToSixty: row.zero_to_sixty,
        topSpeed: row.top_speed,
        engine: row.engine,
        drivetrain: row.drivetrain,
        price: row.price_usd,
        previousPrice: row.previous_price_usd,
        keepNames: true,
      }),
      photoUrl: row.photo_path ? (signed.get(row.photo_path) ?? null) : null,
      timesSpotted: row.times_spotted,
    });
  }

  const allCards = [...cardById.values()];
  const mapOffer = (row: (typeof offers)[number]): TradeOffer => {
    const direction = row.from_user_id === userId ? "outgoing" : "incoming";
    const partnerId = direction === "outgoing" ? row.to_user_id : row.from_user_id;
    return {
      id: row.id,
      direction,
      status: row.status,
      message: row.message,
      createdAt: row.created_at,
      partnerId,
      partnerName: nameById.get(partnerId) ?? "Spotter",
      offered: items
        .filter((i) => i.offer_id === row.id && i.side === "offered")
        .map((i) => cardById.get(i.spot_id))
        .filter((c): c is TradeCard => Boolean(c)),
      requested: items
        .filter((i) => i.offer_id === row.id && i.side === "requested")
        .map((i) => cardById.get(i.spot_id))
        .filter((c): c is TradeCard => Boolean(c)),
    };
  };

  const mapped = offers.map(mapOffer);

  return {
    myCards: allCards.filter((card) => card.ownerId === userId),
    friends: accepted.map((row) => ({
      id: row.friend_id,
      name: nameById.get(row.friend_id) ?? "Spotter",
      friendCode: row.friend_code ?? null,
      cards: allCards.filter((card) => card.ownerId === row.friend_id),
    })),
    incoming: mapped.filter((o) => o.direction === "incoming" && o.status === "pending"),
    outgoing: mapped.filter((o) => o.direction === "outgoing" && o.status === "pending"),
    history: mapped.filter((o) => o.status !== "pending").slice(0, 20),
  };
}

const createTradeOfferInput = z
  .object({
    toUserId: z.string().uuid(),
    offeredSpotIds: z.array(z.string().uuid()).max(12),
    requestedSpotIds: z.array(z.string().uuid()).max(12),
    message: z.string().max(280).optional(),
  })
  .refine((value) => value.offeredSpotIds.length + value.requestedSpotIds.length > 0, {
    message: "Pick at least one card for the trade",
  });

export async function createTradeOffer(input: z.infer<typeof createTradeOfferInput>) {
  const data = createTradeOfferInput.parse(input);
  const userId = await requireUserId();

  const offered = [...new Set(data.offeredSpotIds)];
  const requested = [...new Set(data.requestedSpotIds)];

  const { data: created, error } = await supabase
    .from("trade_offers")
    .insert({
      from_user_id: userId,
      to_user_id: data.toUserId,
      message: data.message?.trim() ? data.message.trim() : null,
    })
    .select("id")
    .single();
  if (error || !created) throw new Error(error?.message ?? "Could not start that trade offer");

  const rows = [
    ...offered.map((spotId) => ({ offer_id: created.id, spot_id: spotId, side: "offered" })),
    ...requested.map((spotId) => ({ offer_id: created.id, spot_id: spotId, side: "requested" })),
  ];

  const { error: itemError } = await supabase.from("trade_offer_items").insert(rows);
  if (itemError) {
    await supabase.from("trade_offers").update({ status: "cancelled" }).eq("id", created.id);
    throw new Error("Those cards are no longer available to trade");
  }

  return { ok: true, offerId: created.id };
}

const respondToTradeOfferInput = z.object({ offerId: z.string().uuid(), accept: z.boolean() });

export async function respondToTradeOffer(input: z.infer<typeof respondToTradeOfferInput>) {
  const data = respondToTradeOfferInput.parse(input);
  const { data: outcome, error } = await supabase.rpc("respond_to_trade_offer", {
    _offer_id: data.offerId,
    _accept: data.accept,
  });
  if (error) throw new Error(error.message);
  return { outcome: outcome ?? "" };
}

const cancelTradeOfferInput = z.object({ offerId: z.string().uuid() });

export async function cancelTradeOffer(input: z.infer<typeof cancelTradeOfferInput>) {
  const data = cancelTradeOfferInput.parse(input);
  const { error } = await supabase.rpc("cancel_trade_offer", {
    _offer_id: data.offerId,
  });
  if (error) throw new Error(error.message);
  return { ok: true };
}
