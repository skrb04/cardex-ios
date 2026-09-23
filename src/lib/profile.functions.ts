import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import type { ClanCrestKey } from "@/lib/clanCrests";
import { currentDay } from "@/lib/useLocalDay";

const GetSpotterProfileInput = z.object({ userId: z.string().uuid() });

const PHOTO_BUCKET = "spot-photos";

export interface SpotterProfile {
  id: string;
  displayName: string;
  friendCode: string | null;
  points: number;
  carsCaught: number;
  /** Distinct days this spotter's own car has won the friends Car of the Day. */
  trophies: number;
  clanName: string | null;
  clanCrestKey: ClanCrestKey | null;
  bestCar: {
    spotId: string | null;
    make: string | null;
    model: string | null;
    year: string | null;
    rarity: string;
    hp: number | null;
    zeroToSixty: number | null;
    topSpeed: number | null;
    photoUrl: string | null;
  } | null;
}

/**
 * Public-ish profile card for any spotter: name, friend code, points, clan and
 * their single best car. Reads go through the SECURITY DEFINER RPC so it works
 * even when the viewer isn't friends with the spotter yet.
 */
export async function getSpotterProfile(
  input: z.infer<typeof GetSpotterProfileInput>,
): Promise<SpotterProfile | null> {
  const data = GetSpotterProfileInput.parse(input);

  const { data: row, error } = await supabase.rpc("spotter_profile", {
    _user_id: data.userId,
    _today: currentDay(),
  });
  if (error) throw error;
  if (!row) return null;

  const raw = row as {
    id: string;
    displayName: string;
    friendCode: string | null;
    points: number;
    carsCaught: number;
    trophies: number;
    clanName: string | null;
    clanCrestKey: ClanCrestKey | null;
    bestCar: {
      spotId: string | null;
      make: string | null;
      model: string | null;
      year: string | null;
      rarity: string;
      hp: number | null;
      zeroToSixty: number | null;
      topSpeed: number | null;
      photoPath: string | null;
    } | null;
  };

  let photoUrl: string | null = null;
  if (raw.bestCar?.photoPath) {
    const { data: signed } = await supabase.storage
      .from(PHOTO_BUCKET)
      .createSignedUrl(raw.bestCar.photoPath, 60 * 60);
    photoUrl = signed?.signedUrl ?? null;
  }

  return {
    id: raw.id,
    displayName: raw.displayName,
    friendCode: raw.friendCode,
    points: raw.points,
    carsCaught: raw.carsCaught ?? 0,
    trophies: raw.trophies ?? 0,
    clanName: raw.clanName,
    clanCrestKey: raw.clanCrestKey ?? null,
    bestCar: raw.bestCar
      ? {
          spotId: raw.bestCar.spotId,
          make: raw.bestCar.make,
          model: raw.bestCar.model,
          year: raw.bestCar.year,
          rarity: raw.bestCar.rarity,
          hp: raw.bestCar.hp,
          zeroToSixty: raw.bestCar.zeroToSixty,
          topSpeed: raw.bestCar.topSpeed,
          photoUrl,
        }
      : null,
  };
}
