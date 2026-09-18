/**
 * POST /functions/v1/car-ai
 *
 * A single edge function handling the three AI car flows the native (iOS)
 * build needs, via a JSON body discriminator, so they share one auth check
 * and one CORS / OpenAI-call boilerplate:
 *
 *   { "action": "identify",     "photoDataUrls": string[] }               -> IdentifyResult
 *   { "action": "resolveStats", "make": string, "model": string, "year": string | null } -> ResolvedStats | null
 *   { "action": "research",     "make": string, "model": string, "year": string | null } -> ResearchedCar | null
 *
 * Ports the logic of:
 *   - src/lib/identify.functions.ts (`identifyCar`)
 *   - src/lib/carStats.server.ts (`resolveCarStats`)
 *   - src/lib/carResearch.server.ts (`researchCar`)
 *
 * The AI provider is switched from the web app's Lovable AI gateway to
 * OpenAI's Chat Completions API directly (see ../_shared/openai.ts), since
 * the OPENAI_API_KEY secret can only live safely in this edge function, never
 * inside the iOS app bundle.
 *
 * Requires the `OPENAI_API_KEY` secret:
 *   supabase secrets set OPENAI_API_KEY=sk-...
 */
import { z } from "npm:zod@3";

import { handlePreflight, jsonResponse } from "../_shared/cors.ts";
import { AuthError, requireUser } from "../_shared/auth.ts";
import { OpenAIError } from "../_shared/openai.ts";
import { identifyCar } from "../_shared/lib/identify.ts";
import { resolveCarStats } from "../_shared/lib/carStats.ts";
import { researchCar } from "../_shared/lib/carResearch.ts";

const IdentifyBody = z.object({
  action: z.literal("identify"),
  photoDataUrls: z.array(z.string().startsWith("data:image/")).min(1).max(3),
});

const ResolveStatsBody = z.object({
  action: z.literal("resolveStats"),
  make: z.string().min(1).max(60),
  model: z.string().min(1).max(80),
  year: z.string().max(20).nullable(),
});

const ResearchBody = z.object({
  action: z.literal("research"),
  make: z.string().min(1).max(60),
  model: z.string().min(1).max(80),
  year: z.string().max(20).nullable(),
});

const RequestBody = z.discriminatedUnion("action", [
  IdentifyBody,
  ResolveStatsBody,
  ResearchBody,
]);

Deno.serve(async (req) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, { status: 405 });
  }

  try {
    // Verify the caller is a real signed-in user before doing anything.
    await requireUser(req);

    const rawBody: unknown = await req.json().catch(() => null);
    const parsed = RequestBody.safeParse(rawBody);
    if (!parsed.success) {
      return jsonResponse(
        { error: "Invalid request body", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const body = parsed.data;

    if (body.action === "identify") {
      const result = await identifyCar(body.photoDataUrls);
      return jsonResponse(result);
    }

    if (body.action === "resolveStats") {
      const result = await resolveCarStats(body.make, body.model, body.year);
      return jsonResponse(result);
    }

    // body.action === "research"
    const result = await researchCar(body.make, body.model, body.year);
    return jsonResponse(result);
  } catch (err) {
    if (err instanceof AuthError) {
      return jsonResponse({ error: err.message }, { status: 401 });
    }
    if (err instanceof OpenAIError) {
      return jsonResponse({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : "Unexpected error";
    console.error("[car-ai]", message);
    return jsonResponse({ error: message }, { status: 500 });
  }
});
