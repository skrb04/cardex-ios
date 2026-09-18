/**
 * Verifies the caller is a real signed-in Supabase user.
 *
 * Mirrors `src/integrations/supabase/auth-middleware.ts`'s `requireSupabaseAuth`:
 * parses the bearer token, checks it has the shape of a JWT, then confirms it
 * against Supabase Auth. Unlike the web app's middleware (which uses
 * `auth.getClaims`), edge functions call `auth.getUser(token)` directly, per
 * the standard Supabase Edge Function auth pattern.
 */
import { createClient } from "npm:@supabase/supabase-js@2";

export class AuthError extends Error {}

export interface AuthedUser {
  id: string;
}

export async function requireUser(req: Request): Promise<AuthedUser> {
  const authHeader = req.headers.get("authorization");
  if (!authHeader) {
    throw new AuthError("Unauthorized: No authorization header provided");
  }
  if (!authHeader.startsWith("Bearer ")) {
    throw new AuthError("Unauthorized: Only Bearer tokens are supported");
  }

  const token = authHeader.replace("Bearer ", "");
  if (!token) {
    throw new AuthError("Unauthorized: No token provided");
  }
  if (token.split(".").length !== 3) {
    throw new AuthError("Unauthorized: Invalid token");
  }

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
  const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY");
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error("Supabase is not configured for this function.");
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) {
    throw new AuthError("Unauthorized: Invalid token");
  }

  return { id: data.user.id };
}
