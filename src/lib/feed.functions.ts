import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import { requireUserId } from "@/lib/authUser";
import { buildCarSpec, rarityPoints, type CarSpec } from "@/lib/carCatalog";
import { rarityRank } from "@/lib/carValue";
import { isClanCrestKey, type ClanCrestKey } from "@/lib/clanCrests";

const PHOTO_BUCKET = "spot-photos";

export interface FeedSpotterSummary {
  id: string;
  name: string;
  friendCode: string | null;
  isMe: boolean;
  cars: number;
  catches: number;
  points: number;
  bestRarity: string | null;
  clanName: string | null;
  clanCrestKey: ClanCrestKey | null;
}

export interface FeedCar {
  id: string;
  ownerId: string;
  ownerName: string;
  isMine: boolean;
  car: CarSpec;
  photoUrl: string | null;
  /** Every photo of this car, in the order they were taken. */
  photoUrls: string[];
  photoCount: number;
  spottedAt: string;
  /** Short note the card's owner wrote under their name. */
  ownerComment: string | null;
}

export type FeaturedCar = FeedCar & { reason: string };

export interface FeedResult {
  day: string;
  carOfTheDay: FeaturedCar | null;
  /** Same idea, but ranked only across the signed-in spotter's clan. */
  clanCarOfTheDay: FeaturedCar | null;
  clanName: string | null;
  clanCarCount: number;
  spotters: FeedSpotterSummary[];
  friendCars: FeedCar[];
  friendCount: number;
}

/**
 * The caller's calendar day. The browser passes its own day and time zone so
 * the pick rotates exactly at the spotter's local midnight, not UTC midnight.
 */
const dayInput = z
  .object({
    day: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    timeZone: z.string().max(64).optional(),
  })
  .optional();

type DayInput = z.infer<typeof dayInput>;

function resolveDay(input: DayInput): { day: string; timeZone: string | undefined } {
  const timeZone = input?.timeZone;
  // When the caller's time zone is known, the server computes the day itself so
  // a stale or skewed client can't log winners against the wrong (or a future)
  // date. The client-supplied day is only a fallback when no zone is known.
  const day = timeZone
    ? localDay(new Date().toISOString(), timeZone)
    : (input?.day ?? localDay(new Date().toISOString(), timeZone));
  return { day, timeZone };
}

/** The calendar date of an instant, in the caller's time zone. */
function localDay(iso: string | null | undefined, timeZone?: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

interface WinnerRow {
  scope: string;
  scope_key: string;
  day: string;
  car_key: string;
  spot_id: string | null;
}

const zeroToSixtyOf = (car: FeedCar["car"]) => {
  const z = car.zeroToSixty;
  return typeof z === "number" && z > 0 ? z : Number.POSITIVE_INFINITY;
};

const norm = (value: unknown) =>
  String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

/** Exact identity of one car record: make, model, year, colour and mods. */
const identityKey = (card: FeedCar) =>
  [
    norm(card.car.make),
    norm(card.car.model),
    norm(card.car.year),
    norm(card.car.color),
    norm(card.car.mods),
  ].join("|");

/**
 * Highest rarity wins. When several cars share the top rarity, the quickest
 * 0-60 time wins; then hp, then id for a deterministic result.
 */
function rankCards(cards: FeedCar[]): FeedCar[] {
  return cards.slice().sort((a, b) => {
    const rarity = rarityRank(b.car.rarity) - rarityRank(a.car.rarity);
    if (rarity !== 0) return rarity;
    const zA = zeroToSixtyOf(a.car);
    const zB = zeroToSixtyOf(b.car);
    if (zA !== zB) return zA - zB;
    if (b.car.hp !== a.car.hp) return b.car.hp - a.car.hp;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Picks today's winner: only cars caught today (in the caller's time zone) are
 * in the running, and the best card in the running always wins — so catching a
 * better car later in the day takes the title over. The day is one cycle that
 * resets at the caller's local midnight. A car record that won on an earlier
 * day is blocked for good — matched on its record id, its card slug and its
 * exact make/model/year/colour/mods identity, so a re-created or re-scanned
 * copy of the same car can't win twice.
 */
function chooseDailyWinner(
  cards: FeedCar[],
  day: string,
  winners: WinnerRow[],
  timeZone?: string,
): { pick: FeedCar | null; others: number; alreadyRecorded: boolean } {
  const eligible = cards.filter((card) => localDay(card.spottedAt, timeZone) === day);

  // Only winners from strictly earlier days block repeats — today's own row is
  // just a record of the current leader and can be replaced by a better car.
  const past = winners.filter((w) => String(w.day).slice(0, 10) < day);
  const used = new Set<string>();
  for (const w of past) {
    used.add(`slug:${norm(w.car_key)}`);
    if (w.spot_id) used.add(`spot:${w.spot_id}`);
  }
  // Any card that matches a past winner by id or slug also blocks every other
  // record sharing its exact identity.
  for (const card of cards) {
    if (used.has(`spot:${card.id}`) || used.has(`slug:${norm(card.car.slug)}`)) {
      used.add(`identity:${identityKey(card)}`);
    }
  }
  const blocked = (card: FeedCar) =>
    used.has(`spot:${card.id}`) ||
    used.has(`slug:${norm(card.car.slug)}`) ||
    used.has(`identity:${identityKey(card)}`);

  const ranked = rankCards(eligible.filter((card) => !blocked(card)));
  const pick = ranked[0] ?? null;
  const today = winners.find((w) => String(w.day).slice(0, 10) === day) ?? null;
  // Re-record only when the leader actually changed.
  const alreadyRecorded = Boolean(
    pick &&
    today &&
    (today.spot_id ? today.spot_id === pick.id : norm(today.car_key) === norm(pick.car.slug)),
  );
  return {
    pick,
    others: Math.max(ranked.length - 1, 0),
    alreadyRecorded,
  };
}

export async function getFeed(input?: DayInput): Promise<FeedResult> {
  const data = dayInput.parse(input);
  const userId = await requireUserId();
  const { day, timeZone } = resolveDay(data);

  const { data: friendRows } = await supabase.rpc("list_friends");
  const accepted = (friendRows ?? []).filter((row) => row.status === "accepted");

  const { data: myProfile } = await supabase
    .from("profiles")
    .select("display_name, friend_code")
    .eq("id", userId)
    .maybeSingle();

  const nameById = new Map<string, string>();
  nameById.set(userId, myProfile?.display_name?.trim() || "You");
  for (const row of accepted) {
    nameById.set(row.friend_id, row.display_name?.trim() || "Spotter");
  }

  const ids = [userId, ...accepted.map((row) => row.friend_id)];

  const friendProfiles = new Map<
    string,
    { clanName?: string | null; clanCrestKey?: string | null }
  >();
  await Promise.all(
    accepted.map(async (friend) => {
      const { data: profile } = await supabase.rpc("spotter_profile", {
        _user_id: friend.friend_id,
      });
      if (profile && typeof profile === "object" && !Array.isArray(profile)) {
        friendProfiles.set(
          friend.friend_id,
          profile as { clanName?: string | null; clanCrestKey?: string | null },
        );
      }
    }),
  );

  const { data: spotRows } = await supabase
    .from("spots")
    .select("*")
    .in("user_id", ids)
    .order("last_spotted_at", { ascending: false });
  const spots = spotRows ?? [];

  const { data: photoRows } = await supabase
    .from("spot_photos")
    .select("id, spot_id, photo_path, created_at")
    .in(
      "spot_id",
      spots.map((row) => row.id),
    )
    .order("created_at", { ascending: true });

  const paths = [
    ...spots.map((row) => row.photo_path),
    ...(photoRows ?? []).map((row) => row.photo_path),
  ].filter((p): p is string => Boolean(p));

  const signed = new Map<string, string>();
  if (paths.length > 0) {
    const { data: urls } = await supabase.storage
      .from(PHOTO_BUCKET)
      .createSignedUrls([...new Set(paths)], 60 * 60);
    for (const entry of urls ?? []) {
      if (entry.path && entry.signedUrl) signed.set(entry.path, entry.signedUrl);
    }
  }

  const cards: FeedCar[] = spots.map((row) => {
    // Newest photo first: photoRows is fetched oldest-first, and a replace
    // gives its new photo a fresh created_at rather than reusing the old
    // slot, so the most recently taken or replaced photo always sorts to
    // the end — not necessarily the first one ever uploaded. row.photo_path
    // only fills in for a legacy card with no spot_photos rows at all.
    const mine = (photoRows ?? []).filter((p) => p.spot_id === row.id).reverse();
    const orderedPaths = mine.map((p) => p.photo_path);
    if (row.photo_path && !orderedPaths.includes(row.photo_path)) {
      orderedPaths.push(row.photo_path);
    }
    const photoUrls = [
      ...new Set(
        orderedPaths.map((p) => signed.get(p)).filter((url): url is string => Boolean(url)),
      ),
    ];
    const car = buildCarSpec({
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
      keepNames: true,
    });
    const priced = row as unknown as {
      cotd_comment?: string | null;
    };
    return {
      id: row.id,
      ownerId: row.user_id,
      ownerName: nameById.get(row.user_id) ?? "Spotter",
      isMine: row.user_id === userId,
      car,
      photoUrl: photoUrls[0] ?? null,
      photoUrls,
      photoCount: mine.length || (row.photo_path ? 1 : 0),
      spottedAt: row.last_spotted_at,
      ownerComment: priced.cotd_comment ?? null,
    };
  });

  // Leaderboard: every spotter in the circle, ranked by points.
  const spotters: FeedSpotterSummary[] = ids.map((id) => {
    const owned = cards.filter((card) => card.ownerId === id);
    const friend = accepted.find((row) => row.friend_id === id);
    const publicProfile = friendProfiles.get(id);
    const best = owned
      .slice()
      .sort((a, b) => rarityRank(b.car.rarity) - rarityRank(a.car.rarity))[0];
    return {
      id,
      name: nameById.get(id) ?? "Spotter",
      friendCode: id === userId ? (myProfile?.friend_code ?? null) : (friend?.friend_code ?? null),
      isMe: id === userId,
      cars: owned.length,
      catches: owned.reduce(
        (sum, card) => sum + (spots.find((s) => s.id === card.id)?.times_spotted ?? 1),
        0,
      ),
      points: owned.reduce((sum, card) => sum + rarityPoints(card.car.rarity), 0),
      bestRarity: best ? best.car.rarity : null,
      clanName: publicProfile?.clanName ?? null,
      clanCrestKey: isClanCrestKey(publicProfile?.clanCrestKey) ? publicProfile.clanCrestKey : null,
    };
  });
  spotters.sort((a, b) => b.points - a.points || b.cars - a.cars);

  // Car of the day: only cars caught today are eligible, so the pick cycles
  // out once the day is over. A car that already won on an earlier day can
  // never win again (matched on its exact identity — same model in another
  // colour or with different mods counts as a different card).
  const { data: winnerRows } = await supabase
    .from("cotd_winners")
    .select("scope, scope_key, day, car_key, spot_id");
  const allWinners = (winnerRows ?? []) as WinnerRow[];

  const friendPick = chooseDailyWinner(
    cards,
    day,
    allWinners.filter((w) => w.scope === "friends" && w.scope_key === userId),
    timeZone,
  );
  const chosen = friendPick.pick;
  let reason = "";
  if (chosen) {
    if (!friendPick.alreadyRecorded) {
      await supabase.rpc("record_cotd_winner", {
        _scope: "friends",
        _scope_key: userId,
        _car_key: chosen.car.slug,
        _spot_id: chosen.id,
        _day: day,
      });
    }
    const owner = chosen.isMine ? "your garage" : `${chosen.ownerName}'s garage`;
    const others = friendPick.others;
    const zt = chosen.car.zeroToSixty;
    const speedText =
      typeof zt === "number" && zt > 0
        ? `${chosen.car.rarity} that hits 0-60 in ${zt}s`
        : `${chosen.car.rarity} with ${chosen.car.hp} hp`;
    reason =
      others > 0
        ? `Top card in your circle today — from ${owner}, a ${speedText}. It out-ranked ${others} other ${others === 1 ? "card" : "cards"} on rarity and 0-60 speed.`
        : `Top card in your circle today — from ${owner}, a ${speedText}.`;
  }

  // Clan car of the day: ranked only across the caller's clan roster,
  // completely separate from the friend circle above.
  const { data: clanRows } = await supabase.rpc("clan_cars");
  const clanList = clanRows ?? [];
  let clanName: string | null = null;
  let clanCarOfTheDay: FeaturedCar | null = null;

  if (clanList.length > 0) {
    clanName = clanList[0]?.clan_name ?? null;

    const { data: clanPhotoRows } = await supabase
      .from("spot_photos")
      .select("spot_id, photo_path, created_at")
      .in(
        "spot_id",
        clanList.map((row) => row.id),
      )
      .order("created_at", { ascending: true });

    const clanPaths = [
      ...clanList.map((row) => row.photo_path),
      ...(clanPhotoRows ?? []).map((row) => row.photo_path),
    ].filter((p): p is string => Boolean(p) && !signed.has(p));
    if (clanPaths.length > 0) {
      const { data: urls } = await supabase.storage
        .from(PHOTO_BUCKET)
        .createSignedUrls([...new Set(clanPaths)], 60 * 60);
      for (const entry of urls ?? []) {
        if (entry.path && entry.signedUrl) signed.set(entry.path, entry.signedUrl);
      }
    }

    const clanCards: FeedCar[] = clanList.map((row) => {
      const car = buildCarSpec({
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
        keepNames: true,
      });
      // Newest photo first — see the friends-side cards above for why
      // row.photo_path alone (the previous approach here) can go stale.
      const mine = (clanPhotoRows ?? [])
        .filter((p) => p.spot_id === row.id)
        .reverse()
        .map((p) => p.photo_path);
      if (row.photo_path && !mine.includes(row.photo_path)) mine.push(row.photo_path);
      const photoUrls = [
        ...new Set(mine.map((p) => signed.get(p)).filter((url): url is string => Boolean(url))),
      ];
      return {
        id: row.id,
        ownerId: row.user_id,
        ownerName: row.user_id === userId ? (nameById.get(userId) ?? "You") : row.owner_name,
        isMine: row.user_id === userId,
        car,
        photoUrl: photoUrls[0] ?? null,
        photoUrls,
        photoCount: Number(row.photo_count ?? 0),
        spottedAt: row.last_spotted_at,
        ownerComment: (row as { cotd_comment?: string | null }).cotd_comment ?? null,
      };
    });

    const clanId = clanList[0]?.clan_id ?? null;
    const clanChoice = chooseDailyWinner(
      clanCards,
      day,
      allWinners.filter((w) => w.scope === "clan" && w.scope_key === clanId),
      timeZone,
    );

    const clanPick = clanChoice.pick;
    if (clanPick) {
      if (!clanChoice.alreadyRecorded && clanId) {
        await supabase.rpc("record_cotd_winner", {
          _scope: "clan",
          _scope_key: clanId,
          _car_key: clanPick.car.slug,
          _spot_id: clanPick.id,
          _day: day,
        });
      }
      const owner = clanPick.isMine ? "your garage" : `${clanPick.ownerName}'s garage`;
      const others = clanChoice.others;
      const label = clanName ? `${clanName}'s` : "your clan's";
      const zt = clanPick.car.zeroToSixty;
      const speedText =
        typeof zt === "number" && zt > 0
          ? `${clanPick.car.rarity} that hits 0-60 in ${zt}s`
          : `${clanPick.car.rarity} with ${clanPick.car.hp} hp`;
      clanCarOfTheDay = {
        ...clanPick,
        reason:
          others > 0
            ? `Top card in ${label} garages today — from ${owner}, a ${speedText}. It out-ranked ${others} other ${others === 1 ? "card" : "cards"} on rarity and 0-60 speed.`
            : `Top card in ${label} garages today — from ${owner}, a ${speedText}.`,
      };
    }
  }

  return {
    day,
    carOfTheDay: chosen ? { ...chosen, reason } : null,
    clanCarOfTheDay,
    clanName,
    clanCarCount: clanList.length,
    spotters,
    friendCars: cards.filter((card) => !card.isMine),
    friendCount: accepted.length,
  };
}

export interface ClanCatcherSummary {
  id: string;
  name: string;
  isMe: boolean;
  cars: number;
  points: number;
  bestRarity: string | null;
}

export interface ClanDailyResult {
  clanName: string | null;
  carOfTheDay: FeaturedCar | null;
  /** Every clan member ranked by rarity points, best first. */
  catchers: ClanCatcherSummary[];
}

/**
 * The clan's own daily page: its Car of the Day plus the clan's catcher
 * leaderboard, ranked by rarity points across every clan member's cars.
 */
export async function getClanDaily(input?: DayInput): Promise<ClanDailyResult> {
  const data = dayInput.parse(input);
  const userId = await requireUserId();
  const { day, timeZone } = resolveDay(data);

  const { data: clanRows } = await supabase.rpc("clan_cars");
  const clanList = clanRows ?? [];
  if (clanList.length === 0) {
    return { clanName: null, carOfTheDay: null, catchers: [] };
  }

  const clanName: string | null = clanList[0]?.clan_name ?? null;

  const { data: clanPhotoRows } = await supabase
    .from("spot_photos")
    .select("spot_id, photo_path, created_at")
    .in(
      "spot_id",
      clanList.map((row) => row.id),
    )
    .order("created_at", { ascending: true });

  const paths = [
    ...clanList.map((row) => row.photo_path),
    ...(clanPhotoRows ?? []).map((row) => row.photo_path),
  ].filter((p): p is string => Boolean(p));
  const signed = new Map<string, string>();
  if (paths.length > 0) {
    const { data: urls } = await supabase.storage
      .from(PHOTO_BUCKET)
      .createSignedUrls([...new Set(paths)], 60 * 60);
    for (const entry of urls ?? []) {
      if (entry.path && entry.signedUrl) signed.set(entry.path, entry.signedUrl);
    }
  }

  const cards: FeedCar[] = clanList.map((row) => {
    // Newest photo first — see getFeed()'s cards for why row.photo_path
    // alone can go stale.
    const mine = (clanPhotoRows ?? [])
      .filter((p) => p.spot_id === row.id)
      .reverse()
      .map((p) => p.photo_path);
    if (row.photo_path && !mine.includes(row.photo_path)) mine.push(row.photo_path);
    const photoUrls = [
      ...new Set(mine.map((p) => signed.get(p)).filter((url): url is string => Boolean(url))),
    ];
    return {
      id: row.id,
      ownerId: row.user_id,
      ownerName: row.user_id === userId ? "You" : row.owner_name?.trim() || "Spotter",
      isMine: row.user_id === userId,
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
        keepNames: true,
      }),
      photoUrl: photoUrls[0] ?? null,
      photoUrls,
      photoCount: Number(row.photo_count ?? 0),
      spottedAt: row.last_spotted_at,
      ownerComment: (row as { cotd_comment?: string | null }).cotd_comment ?? null,
    };
  });

  // Same rules as the friends pick: today's catches only, and no repeat of a
  // car record that already won on an earlier day.
  const clanId = clanList[0]?.clan_id ?? null;
  const { data: winnerRows } = await supabase
    .from("cotd_winners")
    .select("scope, scope_key, day, car_key, spot_id");
  const choice = chooseDailyWinner(
    cards,
    day,
    ((winnerRows ?? []) as WinnerRow[]).filter((w) => w.scope === "clan" && w.scope_key === clanId),
    timeZone,
  );

  const pick = choice.pick;
  let carOfTheDay: FeaturedCar | null = null;
  if (pick) {
    if (!choice.alreadyRecorded && clanId) {
      await supabase.rpc("record_cotd_winner", {
        _scope: "clan",
        _scope_key: clanId,
        _car_key: pick.car.slug,
        _spot_id: pick.id,
        _day: day,
      });
    }
    const owner = pick.isMine ? "your garage" : `${pick.ownerName}'s garage`;
    const others = choice.others;

    const label = clanName ? `${clanName}'s` : "your clan's";
    const zt = pick.car.zeroToSixty;
    const speedText =
      typeof zt === "number" && zt > 0
        ? `${pick.car.rarity} that hits 0-60 in ${zt}s`
        : `${pick.car.rarity} with ${pick.car.hp} hp`;
    carOfTheDay = {
      ...pick,
      reason:
        others > 0
          ? `Top card in ${label} garages today — from ${owner}, a ${speedText}. It out-ranked ${others} other ${others === 1 ? "card" : "cards"} on rarity and 0-60 speed.`
          : `Top card in ${label} garages today — from ${owner}, a ${speedText}.`,
    };
  }

  // Clan leaderboard: rarity points summed across each member's cars.
  const byMember = new Map<string, ClanCatcherSummary & { bestRank: number }>();
  for (const card of cards) {
    const entry = byMember.get(card.ownerId) ?? {
      id: card.ownerId,
      name: card.ownerName,
      isMe: card.isMine,
      cars: 0,
      points: 0,
      bestRarity: null,
      bestRank: -1,
    };
    entry.cars += 1;
    entry.points += rarityPoints(card.car.rarity);
    const rank = rarityRank(card.car.rarity);
    if (rank > entry.bestRank) {
      entry.bestRank = rank;
      entry.bestRarity = card.car.rarity;
    }
    byMember.set(card.ownerId, entry);
  }
  const catchers = [...byMember.values()]
    .map(({ bestRank: _bestRank, ...entry }) => entry)
    .sort((a, b) => b.points - a.points || b.cars - a.cars || a.name.localeCompare(b.name));

  return { clanName, carOfTheDay, catchers };
}

const setCarCommentInput = z.object({ spotId: z.string().uuid(), comment: z.string().max(240) });

/**
 * The owner's short comment shown under their name on their Car of the Day card.
 * Only the card's owner can write it.
 */
export async function setCarComment(input: {
  spotId: string;
  comment: string;
}): Promise<{ ok: true; comment: string | null }> {
  const data = setCarCommentInput.parse(input);
  const userId = await requireUserId();
  const comment = data.comment.trim();
  const { error } = await supabase
    .from("spots")
    .update({ cotd_comment: comment ? comment : null } as never)
    .eq("user_id", userId)
    .eq("id", data.spotId);
  if (error) throw new Error(error.message);
  return { ok: true, comment: comment || null };
}
