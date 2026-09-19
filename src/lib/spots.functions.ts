import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import { requireUserId } from "@/lib/authUser";
import {
  buildCarSpec,
  modTags,
  RARITY_ORDER,
  vehicleSlugFrom,
  type CarSpec,
} from "@/lib/carCatalog";

/** Photos are free-form now: one shot is enough, extras stack on the same card. */
export const MAX_PHOTOS_PER_SAVE = 8;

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
    const mine = (photoRows ?? []).filter((p) => p.spot_id === row.id);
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
});

const SaveSpotInput = z.object({
  car: CarInput,
  note: z.string().max(280).optional(),
  photos: z.array(z.string().startsWith("data:image/")).max(MAX_PHOTOS_PER_SAVE).optional(),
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

  const { data: exact } = await supabase
    .from("spots")
    .select("id, times_spotted, first_spotted_at, last_spotted_at")
    .eq("user_id", userId)
    .eq("car_slug", car.slug)
    .maybeSingle();

  // The scanner can word the same car's colour, mods or model year slightly
  // differently between scans, so fall back to a tolerant match on the same
  // model before deciding this is a new car.
  let existing: {
    id: string;
    times_spotted: number;
    first_spotted_at: string;
    last_spotted_at: string;
  } | null = exact ?? null;
  if (!existing) {
    const { data: sameModel } = await supabase
      .from("spots")
      .select("id, times_spotted, first_spotted_at, last_spotted_at, year, color, mods")
      .eq("user_id", userId)
      .eq("make", car.make)
      .eq("model", car.model);

    const targetTags = modTags(car.mods).join("|");
    const targetYear = Number.parseInt((car.year ?? "").replace(/[^0-9]/g, ""), 10);

    const match = (sameModel ?? []).find((row) => {
      // Colour is deliberately not part of the match: the scanner's read on
      // paint colour (lighting, angle, "gray" vs "black") is far less
      // reliable between two shots of the same physical car than make/model,
      // so treating a colour mismatch as a different car produced duplicates.
      // Mods stay a hard requirement — a widebody kit or wrap is a real,
      // deliberate difference worth its own card.
      if (modTags(row.mods).join("|") !== targetTags) return false;
      const rowYear = Number.parseInt((row.year ?? "").replace(/[^0-9]/g, ""), 10);
      if (!Number.isFinite(rowYear) || !Number.isFinite(targetYear)) return true;
      return Math.abs(rowYear - targetYear) <= 2;
    });
    if (match)
      existing = {
        id: match.id,
        times_spotted: match.times_spotted,
        first_spotted_at: match.first_spotted_at,
        last_spotted_at: match.last_spotted_at,
      };
  }

  let spotId: string;
  let isNew: boolean;
  let timesSpotted: number;
  let firstSpottedAt: string;
  let lastSpottedAt: string;

  if (existing) {
    const columns = { ...carColumns } as Record<string, unknown>;
    lastSpottedAt = new Date().toISOString();
    const { error } = await supabase
      .from("spots")
      .update({
        ...columns,
        times_spotted: existing.times_spotted + 1,
        last_spotted_at: lastSpottedAt,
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

  if (uploaded.length > 0) {
    const { error } = await supabase.from("spot_photos").insert(
      uploaded.map((photo) => ({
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

  let photos: SpotPhoto[] = (photoRows ?? []).map((p) => ({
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
