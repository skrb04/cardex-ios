# Supabase Edge Functions

Two edge functions back the native (iOS) build, which talks to Supabase
directly instead of the web app's custom TanStack Start server. They exist so
the AI provider secret and the storage/profile service-role key never ship
inside the client bundle.

```
supabase/functions/
├── _shared/
│   ├── cors.ts          CORS headers, preflight + JSON-response helpers
│   ├── auth.ts          requireUser() — verifies the caller's Supabase JWT
│   ├── openai.ts        callOpenAIChat() — shared OpenAI Chat Completions caller
│   └── lib/             ported pure-logic modules (see below)
├── car-ai/index.ts      identify / resolveStats / research (AI car flows)
├── shared-spot/index.ts read-only view of a stranger's card via a share link
└── README.md            this file
```

## Required secret

Both AI actions in `car-ai` call **OpenAI's Chat Completions API directly**
(`https://api.openai.com/v1/chat/completions`, model `gpt-4o`), replacing the
web app's Lovable AI gateway — that secret can never ship inside the iOS
bundle. Set it once per project:

```
supabase secrets set OPENAI_API_KEY=sk-...
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are
auto-injected into every edge function by Supabase and need no manual setup.

---

## `car-ai`

```
POST /functions/v1/car-ai
Authorization: Bearer <user's Supabase JWT>   (forwarded automatically by supabase.functions.invoke)
Content-Type: application/json
```

Rejects with `401 { "error": "..." }` when the bearer token is missing,
malformed, or does not belong to a real signed-in user (mirrors
`src/integrations/supabase/auth-middleware.ts`'s `requireSupabaseAuth`, but
confirms the token with `supabase.auth.getUser(token)`).
Rejects with `400 { "error": "Invalid request body", "issues": [...] }` on a
schema mismatch.

### `identify`

Request:
```json
{ "action": "identify", "photoDataUrls": ["data:image/jpeg;base64,...", "..."] }
```
`photoDataUrls`: 1–3 items, each starting with `data:image/`.

Response (`IdentifyResult`, same shape as `src/lib/identify.functions.ts`):
```ts
{
  matched: boolean;
  car: CarSpec | null;
  confidence: number;               // 0-1
  reason: string | null;
  registryVerified?: boolean;       // confirmed against NHTSA vPIC
  statsFromDatabase?: boolean;      // reference spec DB supplied the stats
  noVehicle?: boolean;              // no vehicle in the photo(s)
  screenPhoto?: boolean;            // photo of a screen/print, not a real car
  candidates: CarCandidate[];       // AutoDex + raw-AI suggestions, sorted desc
  topConfidence: number;            // 0-100, best candidate's confidence
}
```
A scan failure throws before responding: `429` → `"Too many scans right now —
try again in a moment."`; any other non-ok OpenAI status → `"Scan failed
(<status>): <body>"` (OpenAI has no Lovable-style 402 "credits used up"
status, so no special case for it — the real status/body is surfaced as-is).

### `resolveStats`

Request:
```json
{ "action": "resolveStats", "make": "BMW", "model": "X5 M", "year": "2021" }
```
`year` may be `null`.

Response (`ResolvedStats | null`, same shape as `src/lib/carStats.server.ts`):
```ts
{
  rarity: "Common" | "Uncommon" | "Rare" | "Exotic" | "Legendary";
  hp: number;
  zeroToSixty: number;
  topSpeed: number;
  engine: string;
  drivetrain: string;
  source: "database" | "research";
} | null
```
`null` when the reference spec database doesn't know the model and OpenAI
either doesn't recognize it or returns figures outside the sanity ranges.

### `research`

Request:
```json
{ "action": "research", "make": "Porsche", "model": "911 Targa 4 GTS", "year": "2023" }
```
`year` may be `null`.

Response (`ResearchedCar | null`, same shape as `src/lib/carResearch.server.ts`):
```ts
{
  make: string;
  model: string;
  generation: string | null;
  trim: string | null;
  year_start: number;
  year_end: number | null;
  body_style: string | null;
  engine: string | null;
  displacement_liters: number | null;
  cylinder_count: number | null;
  aspiration: string | null;       // one of ASPIRATIONS
  horsepower: number | null;
  torque_lb_ft: number | null;
  drivetrain: string | null;
  transmission: string | null;
  fuel_type: string | null;
  country_of_origin: string | null;
  top_speed_mph: number | null;
  zero_to_sixty_seconds: number | null;
  rarity: string | null;           // Common | Uncommon | Rare | Exotic | Legendary
  description: string | null;
  fun_facts: string[];
  source_name: string;
  source_url: string;
} | null
```
`null` when OpenAI isn't confident enough about the exact trim/year (this
function never writes to `public.car_submissions` itself — the caller does
that, same as the web app's `updateSpotCar` today).

---

## `shared-spot`

```
POST /functions/v1/shared-spot
Authorization: Bearer <user's Supabase JWT>
Content-Type: application/json
Body: { "spotId": "3fa2...uuid" }
```

Same auth check as `car-ai` (401 on a missing/invalid/unverified token).
`400` on a schema mismatch (`spotId` must be a UUID).

Calls the existing `public.shared_spot(_spot_id uuid)` RPC (already defined,
`SECURITY DEFINER`, granted to `authenticated` in `supabase/migrations`) using
the caller's own JWT-scoped client. If the RPC returns `null` (not a card the
caller is allowed to see), the function responds with JSON `null`. Otherwise a
separate service-role client signs the owner's storage photo URLs and reads
their `profiles.display_name` — both blocked by normal RLS for a non-friend
viewer — mirroring `buildSharedSpot()` in `src/lib/spots.functions.ts` exactly,
including the "You" / "Spotter" name fallback.

Response (`SharedSpot | null`, same shape as `spots.functions.ts`):
```ts
{
  spot: {
    id: string;
    carSlug: string;
    car: CarSpec;                  // built via buildCarSpec, keepNames: true
    note: string | null;
    timesSpotted: number;
    forTrade: boolean;
    firstSpottedAt: string;
    lastSpottedAt: string;
    photoUrl: string | null;       // first photo's signed URL, or null
    photos: { id: string; url: string | null }[];
  };
  ownerId: string;
  ownerName: string;               // profile display_name, else "You"/"Spotter"
  canEdit: boolean;                // true only when ownerId === caller's id
} | null
```

---

## `_shared/lib/` — ported pure-logic modules

Copied from `src/lib/` for the Deno runtime, with `@/lib/...` path-alias
imports rewritten to plain relative `./`-imports (no import map). Logic is
unchanged except where noted inline in each file's header comment.

| File | Ported from | Notes |
| --- | --- | --- |
| `carCatalog.ts` | `src/lib/carCatalog.ts` | `buildCarSpec`, `CAR_CATALOG`, slug/color/mod helpers — unchanged |
| `vehicleSpecs.ts` | `src/lib/vehicleSpecs.ts` | `lookupSpec` + the full reference spec database — unchanged |
| `wheelSpecs.ts` | `src/lib/wheelSpecs.ts` | wheel/tyre fitment data — unchanged |
| `carFacts.ts` | `src/lib/carFacts.ts` | `carFactToSpec`, `CarCandidate` — unchanged |
| `vehicleRef.ts` | `src/lib/vehicleRef.server.ts` | `verifyVehicle` (NHTSA vPIC) — unchanged |
| `cars.ts` | `src/lib/cars.server.ts` | `createCarsReader`, `CAR_COLUMNS`, `ASPIRATIONS` — trimmed to only what identify/research/stats use; see the file's header comment for the full deviation |
| `carKnowledge.ts` | `src/lib/carKnowledge.server.ts` | `loadKnowledgeHints`, `matchKnownCar`, `findCarCandidates` — unchanged |
| `carResearch.ts` | `src/lib/carResearch.server.ts` | `researchCar` — AI call now via `../openai.ts` (OpenAI, `gpt-4o`) instead of Lovable's gateway |
| `carStats.ts` | `src/lib/carStats.server.ts` | `resolveCarStats` — same change; also unified onto `gpt-4o` (the source used a different model, `google/gemini-3.8-flash`, only reachable through Lovable's multi-provider gateway) |
| `identify.ts` | `src/lib/identify.functions.ts` | `identifyCar` — auth + input validation now live in `car-ai/index.ts`; AI call via `../openai.ts` |

## Known deviations from the spec

- **Model choice for `resolveStats`**: the source called a different model per
  action through Lovable's multi-provider gateway (`openai/gpt-6-astra` for
  identify/research, `google/gemini-3.8-flash` for stats). Calling OpenAI
  directly means only OpenAI models are reachable, so all three actions now
  use `gpt-4o`.
- **`_shared/lib/cars.ts`** ports only `createCarsReader`, `CAR_FACT`,
  `CAR_COLUMNS` and `ASPIRATIONS` from `src/lib/cars.server.ts` — the rest of
  that file (`queryCars`, `loadCarFilterOptions`, `carFactToBrief`,
  `CarFilters`) serves other web-only routes (the car database browser / AI
  Car Guide) that this native build's two functions don't use, and porting
  them would also require the full `CarFact` type to stay in sync with the
  generated `Database` type by hand instead of via `supabase gen types`.
- **402 handling**: the spec noted OpenAI has no Lovable-style 402 "credits
  used up" status; `identify.ts` therefore only special-cases `429` and
  otherwise surfaces OpenAI's real status/body verbatim (no hard-coded 402
  message).
