/**
 * Clans are disabled app-wide — the feature's chat/roles/moderation surface
 * kept producing bugs from the database fork silently dropping grants and
 * constraints that existed in the original project. Every clan file (routes,
 * components, lib functions, migrations) is left on disk untouched; this
 * flag just removes every entry point a user could reach it from, so it can
 * be turned back on later by flipping this back to true and re-adding the
 * nav entries that check it.
 */
export const CLANS_ENABLED = false;
