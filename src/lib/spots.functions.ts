import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import { requireUserId } from "@/lib/authUser";
import {
  buildCarSpec,
  colorFamily,
  RARITY_ORDER,
  vehicleSlugFrom,
  type CarSpec,
} from "@/lib/carCatalog";

/** A card carries at most this many photos, ever — taking or adding past the
 * cap means replacing one of the existing photos instead of stacking more. */
export const MAX_PHOTOS_PER_SAVE = 3;

export interface SpotPhoto {
  id: string;
  url: string | null;
}

export interface SpotRecord {
  id: string;
  carSlug: string;
  car: CarSpec;
  note: string | null;
  timesSpotted: number;
  forTrade: boolean;
  firstSpottedAt: string;
  lastSpottedAt: string;
  photoUrl: string | null;
  photos: SpotPhoto[];
}

const PHOTO_BUCKET = "spot-photos";

function decodeDataUrl(dataUrl: string) {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl);
  if (!match) throw new Error("Photo must be a base64 image");
  const contentType = match[1]!;
  const binary = atob(match[2]!);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return { contentType, bytes };
}

export async function listSpots(): Promise<SpotRecord[]> {
  const userId = await requireUserId();

  const { data, error } = await supabase
    .from("spots")
    .select("*")
    .eq("user_id", userId)
    .order("last_spotted_at", { ascending: false });
  if (error) throw new Error(error.message);
  const rows = data ?? [];

  const { data: photoRows } = await supabase
    .from("spot_photos")
    .select("id, spot_id, photo_path, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });

  const paths = [
    ...rows.map((row) => row.photo_path),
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

  return rows.map((row) => {
    // Newest photo first: mine is fetched oldest-first, and a replace gives
    // its new photo a fresh created_at rather than reusing the old slot, so
    // the most recently taken or replaced photo is always the one that just
    // sorted to the end — not necessarily the first one ever uploaded.
    const mine = (photoRows ?? []).filter((p) => p.spot_id === row.id).reverse();
    let photos: SpotPhoto[] = mine.map((p) => ({
      id: p.id,
      url: signed.get(p.photo_path) ?? null,
    }));
    // Older catches kept a single photo on the spot row itself.
    if (photos.length === 0 && row.photo_path) {
      photos = [{ id: row.id, url: signed.get(row.photo_path) ?? null }];
    }
    const cover = photos[0]?.url ?? (row.photo_path ? (signed.get(row.photo_path) ?? null) : null);
    return {
      id: row.id,
      carSlug: row.car_slug,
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
      note: row.note,
      timesSpotted: row.times_spotted,
      forTrade: row.for_trade,
      firstSpottedAt: row.first_spotted_at,
      lastSpottedAt: row.last_spotted_at,
      photoUrl: cover,
      photos,
    };
  });
}

const CarInput = z.object({
  slug: z.string().min(1).max(80),
  make: z.string().min(1).max(60),
  model: z.string().min(1).max(80),
  year: z.string().max(20),
  color: z.string().max(40).optional(),
  mods: z.string().max(120).optional(),
  rarity: z.enum(RARITY_ORDER as [string, ...string[]]),
  hp: z.number(),
  zeroToSixty: z.number(),
  topSpeed: z.number(),
  engine: z.string().max(120),
  drivetrain: z.string().max(40),
  price: z.number().nullable().optional(),
});

const SaveSpotInput = z.object({
  car: CarInput,
  note: z.string().max(280).optional(),
  photos: z.array(z.string().startsWith("data:image/")).max(MAX_PHOTOS_PER_SAVE).optional(),
  /** Opaque hash of a confidently-read license plate from this scan, if any
   * (see identify.functions.ts) -- used only to tell apart two different
   * physical cars that would otherwise look like the same card. */
  plateFingerprint: z.string().nullable().optional(),
});

export async function saveSpot(input: z.infer<typeof SaveSpotInput>) {
  const data = SaveSpotInput.parse(input);
  const userId = await requireUserId();
  const car = buildCarSpec(data.car);
  const photos = data.photos ?? [];

  const uploaded: { path: string }[] = [];
  for (const [index, dataUrl] of photos.entries()) {
    const { contentType, bytes } = decodeDataUrl(dataUrl);
    const ext = contentType.split("/")[1]?.replace("jpeg", "jpg") ?? "jpg";
    const path = `${userId}/${car.slug}-${Date.now()}-${index}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from(PHOTO_BUCKET)
      .upload(path, bytes, { contentType, upsert: true });
    if (uploadError) throw new Error(uploadError.message);
    uploaded.push({ path });
  }
  const coverPath = uploaded[0]?.path ?? null;

  const carColumns = {
    make: car.make,
    model: car.model,
    year: car.year,
    color: car.color ?? null,
    mods: car.mods ?? null,
    rarity: car.rarity,
    hp: car.hp,
    zero_to_sixty: car.zeroToSixty,
    top_speed: car.topSpeed,
    engine: car.engine,
    drivetrain: car.drivetrain,
  };

  // The scanner reads a re-photographed car's colour, model year and mods
  // inconsistently between shots (a WRX's tinted windows were caught on one
  // scan and missed entirely on the next), so none of those gate the match —
  // matching on make + model alone is far more reliable than trusting the AI
  // to describe the same physical car identically twice. The most recently
  // spotted card wins when more than one exists.
  //
  // Common is the exception to the exception: everything Uncommon and up is
  // rare enough that a different color really is a different car worth its
  // own card, so those still match on a coarse color family (robust to
  // wording — "matte black" vs "black" both bucket the same) rather than
  // ignoring color.
  //
  // colorFamily("") is "" for every car with no detected color, so two
  // different-colored cars that both happened to come back colorless (a
  // close-up of a wheel, say) would otherwise compare equal and silently
  // merge. When color is what's supposed to gate the match, an unknown
  // color can never be trusted to match anything — including the exact
  // car_slug, which folds the same empty color segment into itself — so it
  // always lands on a new card instead of guessing.
  const carColorFamily = colorFamily(car.color);
  const colorGatesMatch = car.rarity !== "Common";
  const colorUnknown = colorGatesMatch && !carColorFamily;

  type ExistingRow = {
    id: string;
    times_spotted: number;
    first_spotted_at: string;
    last_spotted_at: string;
    color: string | null;
    color_history: string[] | null;
    plate_fingerprint: string | null;
    price_usd: number | null;
  };

  // A confidently-read plate on this scan is the only signal precise enough
  // to tell two different cars of the same make/model/color apart, so it
  // always wins when it clearly picks one candidate out from the rest. A row
  // whose plate has never been read yet is still a perfectly plausible match
  // (most catches never get a legible plate) — only a candidate with a
  // *different*, equally confidently-read plate gets ruled out. When this
  // scan itself has no legible plate, there's nothing new to disambiguate
  // with, so the most-recently-spotted candidate wins, same as before plates
  // existed at all.
  function pickByPlate(rows: ExistingRow[]): ExistingRow | null {
    if (rows.length === 0) return null;
    if (!data.plateFingerprint) return rows[0]!;
    const plated = rows.find((row) => row.plate_fingerprint === data.plateFingerprint);
    if (plated) return plated;
    return rows.find((row) => !row.plate_fingerprint) ?? null;
  }

  let existing: ExistingRow | null = null;

  if (!colorUnknown) {
    const { data: exactRows } = await supabase
      .from("spots")
      .select(
        "id, times_spotted, first_spotted_at, last_spotted_at, color, color_history, plate_fingerprint, price_usd",
      )
      .eq("user_id", userId)
      .eq("car_slug", car.slug)
      .order("last_spotted_at", { ascending: false });
    existing = pickByPlate(exactRows ?? []);

    if (!existing) {
      const { data: sameModel } = await supabase
        .from("spots")
        .select(
          "id, times_spotted, first_spotted_at, last_spotted_at, color, color_history, plate_fingerprint, price_usd",
        )
        .eq("user_id", userId)
        .eq("make", car.make)
        .eq("model", car.model)
        .order("last_spotted_at", { ascending: false })
        .limit(20);

      const rows = sameModel ?? [];
      existing = pickByPlate(
        colorGatesMatch ? rows.filter((row) => colorFamily(row.color) === carColorFamily) : rows,
      );
    }
  }

  let spotId: string;
  let isNew: boolean;
  let timesSpotted: number;
  let firstSpottedAt: string;
  let lastSpottedAt: string;

  if (existing) {
    const columns = { ...carColumns } as Record<string, unknown>;
    lastSpottedAt = new Date().toISOString();
    // The color field only ever shows the latest catch — stash the color it's
    // about to overwrite so a later trade of one of these duplicates has a
    // real past color to hand over instead of just cloning the current one.
    const colorHistory = existing.color
      ? [...(existing.color_history ?? []), existing.color]
      : (existing.color_history ?? []);
    const { error } = await supabase
      .from("spots")
      .update({
        ...columns,
        times_spotted: existing.times_spotted + 1,
        last_spotted_at: lastSpottedAt,
        color_history: colorHistory,
        // A blurry rescan with no legible plate never erases a fingerprint
        // an earlier, clearer catch of this same card already recorded.
        plate_fingerprint: data.plateFingerprint ?? existing.plate_fingerprint,
        // Same reasoning as the plate above: a rescan that didn't yield a
        // price (AI gave no usable estimate this time) keeps the old one
        // rather than blanking out a real figure. When it DOES change, the
        // price_usd trigger on this table shifts the old value into
        // previous_price_usd on its own, so the card's trend arrow updates
        // without any extra code here.
        price_usd: car.price ?? existing.price_usd,
        ...(coverPath ? { photo_path: coverPath } : {}),
        ...(data.note ? { note: data.note } : {}),
      })
      .eq("id", existing.id);
    if (error) throw new Error(error.message);
    spotId = existing.id;
    isNew = false;
    timesSpotted = existing.times_spotted + 1;
    firstSpottedAt = existing.first_spotted_at;
  } else {
    const { data: inserted, error } = await supabase
      .from("spots")
      .insert({
        user_id: userId,
        car_slug: car.slug,
        photo_path: coverPath,
        note: data.note ?? null,
        plate_fingerprint: data.plateFingerprint ?? null,
        price_usd: car.price ?? null,
        ...carColumns,
      })
      .select("id, first_spotted_at, last_spotted_at")
      .single();
    if (error) throw new Error(error.message);
    spotId = inserted.id;
    isNew = true;
    timesSpotted = 1;
    firstSpottedAt = inserted.first_spotted_at;
    lastSpottedAt = inserted.last_spotted_at;
  }

  // A card never carries more than MAX_PHOTOS_PER_SAVE photos — a rescan that
  // finds a match just tops the card up to the cap rather than stacking on
  // top of it. Anything beyond that is dropped; nothing already saved is
  // ever removed here (that only happens through the explicit replace flow).
  let toInsert = uploaded;
  if (existing) {
    const { count: existingCount } = await supabase
      .from("spot_photos")
      .select("id", { count: "exact", head: true })
      .eq("spot_id", spotId);
    const room = Math.max(0, MAX_PHOTOS_PER_SAVE - (existingCount ?? 0));
    toInsert = uploaded.slice(0, room);
  }

  if (toInsert.length > 0) {
    const { error } = await supabase.from("spot_photos").insert(
      toInsert.map((photo) => ({
        spot_id: spotId,
        user_id: userId,
        photo_path: photo.path,
      })),
    );
    if (error) throw new Error(error.message);
  }

  const { count } = await supabase
    .from("spot_photos")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("spot_id", spotId);

  return {
    isNew,
    timesSpotted,
    firstSpottedAt,
    lastSpottedAt,
    photoCount: count ?? uploaded.length,
  };
}

const AddSpotPhotosInput = z.object({
  spotId: z.string().uuid(),
  photos: z.array(z.string().startsWith("data:image/")).min(1).max(MAX_PHOTOS_PER_SAVE),
});

/** Adds photos to a card that already exists — no re-identification. */
export async function addSpotPhotos(input: z.infer<typeof AddSpotPhotosInput>) {
  const data = AddSpotPhotosInput.parse(input);
  const userId = await requireUserId();

  const { data: spot } = await supabase
    .from("spots")
    .select("id, car_slug, photo_path")
    .eq("user_id", userId)
    .eq("id", data.spotId)
    .maybeSingle();
  if (!spot) throw new Error("That card is no longer in your garage");

  const { count: existingCount } = await supabase
    .from("spot_photos")
    .select("id", { count: "exact", head: true })
    .eq("spot_id", spot.id);
  if ((existingCount ?? 0) + data.photos.length > MAX_PHOTOS_PER_SAVE) {
    throw new Error(
      `This card already has ${MAX_PHOTOS_PER_SAVE} photos — replace one instead of adding more.`,
    );
  }

  const uploaded: string[] = [];
  for (const [index, dataUrl] of data.photos.entries()) {
    const { contentType, bytes } = decodeDataUrl(dataUrl);
    const ext = contentType.split("/")[1]?.replace("jpeg", "jpg") ?? "jpg";
    const path = `${userId}/${spot.car_slug}-${Date.now()}-${index}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from(PHOTO_BUCKET)
      .upload(path, bytes, { contentType, upsert: true });
    if (uploadError) throw new Error(uploadError.message);
    uploaded.push(path);
  }

  const { error } = await supabase
    .from("spot_photos")
    .insert(uploaded.map((path) => ({ spot_id: spot.id, user_id: userId, photo_path: path })));
  if (error) throw new Error(error.message);

  if (!spot.photo_path && uploaded[0]) {
    await supabase.from("spots").update({ photo_path: uploaded[0] }).eq("id", spot.id);
  }

  const { count } = await supabase
    .from("spot_photos")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("spot_id", spot.id);

  return { added: uploaded.length, photoCount: count ?? uploaded.length };
}

const ReplaceSpotPhotoInput = z.object({
  spotId: z.string().uuid(),
  /** The spot_photos row to remove — or the spot's own id, for a legacy card
   * whose only photo still lives on spots.photo_path with no spot_photos row. */
  oldPhotoId: z.string().uuid(),
  photo: z.string().startsWith("data:image/"),
});

/**
 * Swaps one photo already on a card for a new one — used once a card has hit
 * MAX_PHOTOS_PER_SAVE and the spotter picks which existing shot to give up.
 * The old photo is removed from storage for good, not just unlinked.
 */
export async function replaceSpotPhoto(input: z.infer<typeof ReplaceSpotPhotoInput>) {
  const data = ReplaceSpotPhotoInput.parse(input);
  const userId = await requireUserId();

  const { data: spot } = await supabase
    .from("spots")
    .select("id, car_slug, photo_path")
    .eq("user_id", userId)
    .eq("id", data.spotId)
    .maybeSingle();
  if (!spot) throw new Error("That card is no longer in your garage");

  const { data: oldRow } = await supabase
    .from("spot_photos")
    .select("id, photo_path")
    .eq("id", data.oldPhotoId)
    .eq("spot_id", spot.id)
    .eq("user_id", userId)
    .maybeSingle();

  const legacyPath = !oldRow && data.oldPhotoId === spot.id ? spot.photo_path : null;
  if (!oldRow && !legacyPath) throw new Error("That photo is no longer on this card");
  const oldPath = oldRow?.photo_path ?? legacyPath!;

  const { contentType, bytes } = decodeDataUrl(data.photo);
  const ext = contentType.split("/")[1]?.replace("jpeg", "jpg") ?? "jpg";
  const newPath = `${userId}/${spot.car_slug}-${Date.now()}.${ext}`;
  const { error: uploadError } = await supabase.storage
    .from(PHOTO_BUCKET)
    .upload(newPath, bytes, { contentType, upsert: true });
  if (uploadError) throw new Error(uploadError.message);

  const { error: insertError } = await supabase
    .from("spot_photos")
    .insert({ spot_id: spot.id, user_id: userId, photo_path: newPath });
  if (insertError) throw new Error(insertError.message);

  // The new photo is safely in place before the old one is torn down, so a
  // failure here never leaves the card with one fewer photo than it had.
  // Storage's own delete policy checks that a spot_photos row (or the legacy
  // spots.photo_path) still names this object, so the storage object has to
  // go first — deleting the database row first would revoke that proof of
  // ownership and make the object undeletable.
  await supabase.storage.from(PHOTO_BUCKET).remove([oldPath]);
  if (oldRow) await supabase.from("spot_photos").delete().eq("id", oldRow.id);

  if (spot.photo_path === oldPath) {
    await supabase.from("spots").update({ photo_path: newPath }).eq("id", spot.id);
  }

  return { ok: true };
}

const SetForTradeInput = z.object({ spotId: z.string().uuid(), forTrade: z.boolean() });

export async function setForTrade(input: z.infer<typeof SetForTradeInput>) {
  const data = SetForTradeInput.parse(input);
  const userId = await requireUserId();
  const { error } = await supabase
    .from("spots")
    .update({ for_trade: data.forTrade })
    .eq("user_id", userId)
    .eq("id", data.spotId);
  if (error) throw new Error(error.message);
  return { ok: true };
}

const DeleteSpotInput = z.object({ spotId: z.string().uuid() });

export async function deleteSpot(input: z.infer<typeof DeleteSpotInput>) {
  const data = DeleteSpotInput.parse(input);
  const userId = await requireUserId();

  const { data: spot } = await supabase
    .from("spots")
    .select("id, photo_path")
    .eq("user_id", userId)
    .eq("id", data.spotId)
    .maybeSingle();
  if (!spot) throw new Error("That card is no longer in your garage");

  const { data: photoRows } = await supabase
    .from("spot_photos")
    .select("photo_path")
    .eq("user_id", userId)
    .eq("spot_id", data.spotId);

  const paths = [spot.photo_path, ...(photoRows ?? []).map((row) => row.photo_path)].filter(
    (p): p is string => Boolean(p),
  );
  if (paths.length > 0) {
    await supabase.storage.from(PHOTO_BUCKET).remove([...new Set(paths)]);
  }

  // spot_photos rows cascade with the spot row.
  const { error } = await supabase
    .from("spots")
    .delete()
    .eq("user_id", userId)
    .eq("id", data.spotId);
  if (error) throw new Error(error.message);
  return { ok: true };
}

const EditableCar = z.object({
  spotId: z.string().uuid(),
  make: z.string().min(1).max(60),
  model: z.string().min(1).max(80),
  year: z.string().regex(/^(19|20)\d{2}$/, "Choose a four-digit model year"),
});

/** Shape returned by the `car-ai` Edge Function's `resolveVehicle` action. */
interface ResolveVehicleResult {
  stats: {
    rarity: string | null;
    hp: number | null;
    zeroToSixty: number | null;
    topSpeed: number | null;
    engine: string | null;
    drivetrain: string | null;
    price: number | null;
  };
  researched: Record<string, unknown> | null;
}

/**
 * Replaces a card's vehicle identity. The selected year + make + model/trim is
 * authoritative: every vehicle-derived field is replaced from that record.
 * Personal fields (notes, modifications, captured photos and history) remain.
 *
 * The identity-matching/AI-research chain (registry verification, AutoDex
 * match, AI research, spec-database/AI fallback) lives in the `car-ai` Edge
 * Function's `resolveVehicle` action — it needs the AI gateway secret, which
 * can never ship in this client.
 */
export async function updateSpotCar(input: z.infer<typeof EditableCar>) {
  const data = EditableCar.parse(input);
  const userId = await requireUserId();

  const { data: spot } = await supabase
    .from("spots")
    .select("id")
    .eq("user_id", userId)
    .eq("id", data.spotId)
    .maybeSingle();
  if (!spot) throw new Error("That card is no longer in your garage");

  const make = data.make.trim();
  const model = data.model.trim();
  const year = data.year.trim();

  const { data: resolved, error: fnError } = await supabase.functions.invoke<ResolveVehicleResult>(
    "car-ai",
    { body: { action: "resolveVehicle", make, model, year } },
  );
  if (fnError) throw new Error(fnError.message);
  const stats = resolved?.stats ?? {
    rarity: null,
    hp: null,
    zeroToSixty: null,
    topSpeed: null,
    engine: null,
    drivetrain: null,
    price: null,
  };
  const researched = resolved?.researched ?? null;

  const carSlug = vehicleSlugFrom({ make, model, year });

  const { error } = await supabase
    .from("spots")
    .update({
      car_slug: carSlug,
      make,
      model,
      year,
      rarity: stats.rarity,
      hp: stats.hp,
      zero_to_sixty: stats.zeroToSixty,
      top_speed: stats.topSpeed,
      engine: stats.engine,
      drivetrain: stats.drivetrain,
      price_usd: stats.price,
    })
    .eq("user_id", userId)
    .eq("id", spot.id);
  if (error) throw new Error(error.message);

  // File the researched record for review. A duplicate pending record is
  // rejected by the database, which is fine — never fail the edit over it.
  let queuedForAutodex = false;
  if (researched) {
    const { error: submitError } = await supabase.from("car_submissions").insert({
      ...researched,
      submitted_by: userId,
      source_spot_id: spot.id,
      status: "pending",
    } as never);
    queuedForAutodex = !submitError;
  }

  return {
    ok: true,
    statsUpdated: Object.values(stats).some((value) => value !== null),
    carSlug,
    queuedForAutodex,
  };
}

export interface SharedSpot {
  spot: SpotRecord;
  ownerId: string;
  ownerName: string;
  /** Only the owner of a card can change or delete it. */
  canEdit: boolean;
}

const GetSharedSpotInput = z.object({ spotId: z.string().uuid() });

/**
 * A friend's card, read-only. RLS already limits this to the caller's own
 * cards and cards belonging to accepted friends. Cards belonging to a
 * stranger (shared via a link) fall back to the `shared-spot` Edge Function,
 * which needs the service-role key to sign that stranger's photos and read
 * their display name — both of which RLS blocks for non-friends.
 */
export async function getSharedSpot(
  input: z.infer<typeof GetSharedSpotInput>,
): Promise<SharedSpot | null> {
  const data = GetSharedSpotInput.parse(input);
  const userId = await requireUserId();

  const { data: row } = await supabase
    .from("spots")
    .select("*")
    .eq("id", data.spotId)
    .maybeSingle();

  if (!row) {
    const { data: shared, error } = await supabase.functions.invoke<SharedSpot | null>(
      "shared-spot",
      { body: { spotId: data.spotId } },
    );
    if (error) throw new Error(error.message);
    return shared ?? null;
  }

  const { data: photoRows } = await supabase
    .from("spot_photos")
    .select("id, photo_path, created_at")
    .eq("spot_id", row.id)
    .order("created_at", { ascending: true });

  const paths = [row.photo_path, ...(photoRows ?? []).map((p) => p.photo_path)].filter(
    (p): p is string => Boolean(p),
  );
  const signed = new Map<string, string>();
  if (paths.length > 0) {
    const { data: urls } = await supabase.storage
      .from(PHOTO_BUCKET)
      .createSignedUrls([...new Set(paths)], 60 * 60);
    for (const entry of urls ?? []) {
      if (entry.path && entry.signedUrl) signed.set(entry.path, entry.signedUrl);
    }
  }

  // Newest first — see listSpots() for why the oldest photo isn't a safe
  // stand-in for "current".
  let photos: SpotPhoto[] = [...(photoRows ?? [])].reverse().map((p) => ({
    id: p.id,
    url: signed.get(p.photo_path) ?? null,
  }));
  if (photos.length === 0 && row.photo_path) {
    photos = [{ id: row.id, url: signed.get(row.photo_path) ?? null }];
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", row.user_id)
    .maybeSingle();

  return {
    ownerId: row.user_id,
    ownerName: profile?.display_name?.trim() || (row.user_id === userId ? "You" : "Spotter"),
    canEdit: row.user_id === userId,
    spot: {
      id: row.id,
      carSlug: row.car_slug,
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
      note: row.note,
      timesSpotted: row.times_spotted,
      forTrade: row.for_trade,
      firstSpottedAt: row.first_spotted_at,
      lastSpottedAt: row.last_spotted_at,
      photoUrl: photos[0]?.url ?? null,
      photos,
    },
  };
}
