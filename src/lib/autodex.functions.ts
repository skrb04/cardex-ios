import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import { requireUserId } from "@/lib/authUser";

export interface CarSubmission {
  id: string;
  make: string;
  model: string;
  generation: string | null;
  trim: string | null;
  yearStart: number;
  yearEnd: number | null;
  bodyStyle: string | null;
  engine: string | null;
  cylinderCount: number | null;
  aspiration: string | null;
  horsepower: number | null;
  torqueLbFt: number | null;
  drivetrain: string | null;
  transmission: string | null;
  fuelType: string | null;
  country: string | null;
  topSpeedMph: number | null;
  zeroToSixty: number | null;
  rarity: string | null;
  description: string | null;
  funFacts: string[];
  sourceName: string;
  sourceUrl: string;
  status: string;
  reviewNote: string | null;
  createdAt: string;
}

interface SubmissionRow {
  id: string;
  make: string;
  model: string;
  generation: string | null;
  trim: string | null;
  year_start: number;
  year_end: number | null;
  body_style: string | null;
  engine: string | null;
  cylinder_count: number | null;
  aspiration: string | null;
  horsepower: number | null;
  torque_lb_ft: number | null;
  drivetrain: string | null;
  transmission: string | null;
  fuel_type: string | null;
  country_of_origin: string | null;
  top_speed_mph: number | null;
  zero_to_sixty_seconds: number | null;
  rarity: string | null;
  description: string | null;
  fun_facts: string[] | null;
  source_name: string;
  source_url: string;
  status: string;
  review_note: string | null;
  created_at: string;
}

function toSubmission(row: SubmissionRow): CarSubmission {
  return {
    id: row.id,
    make: row.make,
    model: row.model,
    generation: row.generation,
    trim: row.trim,
    yearStart: row.year_start,
    yearEnd: row.year_end,
    bodyStyle: row.body_style,
    engine: row.engine,
    cylinderCount: row.cylinder_count,
    aspiration: row.aspiration,
    horsepower: row.horsepower,
    torqueLbFt: row.torque_lb_ft,
    drivetrain: row.drivetrain,
    transmission: row.transmission,
    fuelType: row.fuel_type,
    country: row.country_of_origin,
    topSpeedMph: row.top_speed_mph,
    zeroToSixty: row.zero_to_sixty_seconds,
    rarity: row.rarity,
    description: row.description,
    funFacts: row.fun_facts ?? [],
    sourceName: row.source_name,
    sourceUrl: row.source_url,
    status: row.status,
    reviewNote: row.review_note,
    createdAt: row.created_at,
  };
}

const SUBMISSION_COLUMNS =
  "id, make, model, generation, trim, year_start, year_end, body_style, engine, cylinder_count, aspiration, horsepower, torque_lb_ft, drivetrain, transmission, fuel_type, country_of_origin, top_speed_mph, zero_to_sixty_seconds, rarity, description, fun_facts, source_name, source_url, status, review_note, created_at";

const ReviewInput = z.object({
  submissionId: z.string().uuid(),
  approve: z.boolean(),
  note: z.string().max(240).optional(),
});

/** Cars researched from title corrections, awaiting review. Admins see all. */
export async function listCarSubmissions(): Promise<{
  isReviewer: boolean;
  items: CarSubmission[];
}> {
  const userId = await requireUserId();

  const { data: roleRows } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin");
  const isReviewer = (roleRows ?? []).length > 0;

  const { data, error } = await supabase
    .from("car_submissions")
    .select(SUBMISSION_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);

  return { isReviewer, items: ((data ?? []) as SubmissionRow[]).map(toSubmission) };
}

/** Approving copies the record into the AutoDex; rejecting files a note. */
export async function reviewCarSubmission(input: z.infer<typeof ReviewInput>) {
  const data = ReviewInput.parse(input);
  await requireUserId();

  const { data: outcome, error } = await supabase.rpc("review_car_submission", {
    _submission_id: data.submissionId,
    _approve: data.approve,
    _note: data.note ?? null,
  } as never);
  if (error) throw new Error(error.message);
  const result = String(outcome ?? "");
  if (result === "not_allowed") throw new Error("Only a reviewer can approve AutoDex records");
  if (result === "not_found") throw new Error("That submission no longer exists");
  return { outcome: result };
}
