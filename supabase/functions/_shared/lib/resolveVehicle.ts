/**
 * Shared vehicle-identity resolution chain: registry verification, AutoDex
 * match, fresh AI research, then spec-database/AI fallback, plus a
 * year-specific price estimate. Used by car-ai's `resolveVehicle` action (a
 * spotter's manual rename) and by admin-fix-spot-identity (a one-off
 * correction to a spot whose make/model were entered wrong by hand).
 *
 * Factored out of car-ai/index.ts so a second caller doesn't have to import
 * that file directly -- it calls `Deno.serve()` at module scope, so pulling
 * it in anywhere else would start a second server in the same isolate.
 */
import { resolveCarStats } from "./carStats.ts";
import { researchCar, type ResearchedCar } from "./carResearch.ts";
import { verifyVehicle } from "./vehicleRef.ts";
import { matchKnownCar } from "./carKnowledge.ts";
import { estimateCarPrice } from "./priceEstimate.ts";

export interface ResolveVehicleStats {
  rarity: string | null;
  hp: number | null;
  zeroToSixty: number | null;
  topSpeed: number | null;
  engine: string | null;
  drivetrain: string | null;
  price: number | null;
}

export async function resolveVehicle(
  make: string,
  model: string,
  year: string,
): Promise<{ stats: ResolveVehicleStats; researched: ResearchedCar | null }> {
  const verified = await verifyVehicle({ make, model, year });

  // Does the AutoDex already know this exact model? A verified record beats
  // every other source, so it is checked first. If it is missing, research the
  // car so the record can be reviewed and added — then every later scan matches.
  const yearNumber = /^\d{4}$/.test(year) ? Number(year) : null;
  const known = await matchKnownCar(make, model, yearNumber);
  let researched: ResearchedCar | null = null;
  if (!known) {
    researched = await researchCar(make, model, year || null);
  }

  // Only fall back to the static catalog / gateway lookup when neither the
  // AutoDex nor fresh research knows the model — those generic matches can
  // land on a base trim ("911" for a "911 Targa 4 GTS").
  const resolved =
    known || researched
      ? null
      : ((await resolveCarStats(make, model, year)) ??
        (verified.verified ? await resolveCarStats(verified.make, verified.model, year) : null));

  // A rename replaces the card outright: the new identity is authoritative, so
  // no figure from the previous vehicle is ever inherited. Anything the new
  // source does not know is cleared rather than left behind.
  const baseStats: Omit<ResolveVehicleStats, "price"> = known
    ? {
        rarity: known.rarity ?? null,
        hp: known.hp ?? null,
        zeroToSixty: known.zeroToSixty ?? null,
        topSpeed: known.topSpeed ?? null,
        engine: known.engine ?? null,
        drivetrain: known.drivetrain ?? null,
      }
    : researched
      ? {
          rarity: researched.rarity ?? null,
          hp: researched.horsepower ?? null,
          zeroToSixty: researched.zero_to_sixty_seconds ?? null,
          topSpeed: researched.top_speed_mph ?? null,
          engine: researched.engine ?? null,
          drivetrain: researched.drivetrain ?? null,
        }
      : {
          rarity: resolved?.rarity ?? null,
          hp: resolved?.hp ?? null,
          zeroToSixty: resolved?.zeroToSixty ?? null,
          topSpeed: resolved?.topSpeed ?? null,
          engine: resolved?.engine ?? null,
          drivetrain: resolved?.drivetrain ?? null,
        };

  // The AutoDex only ever prices a model once, for its whole generation --
  // a rename always gives one specific year, so it gets its own fresh,
  // year-specific estimate rather than inheriting that one static figure
  // (or, for a model outside the AutoDex, being left unpriced entirely).
  const price =
    (await estimateCarPrice({
      make,
      model,
      year,
      rarity: baseStats.rarity,
      hp: baseStats.hp,
    })) ?? known?.price ?? null;

  return { stats: { ...baseStats, price }, researched };
}
