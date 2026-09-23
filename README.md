# ApexGarage iOS

A self-contained native iOS build of ApexGarage, split out from the [web app's
repo](https://github.com/skrb04/auto-dex-go) so it can live and version independently. It
shares ApexGarage's design and features but talks to its own dedicated Supabase project instead
of the web app's server.

## How this differs from the web app

|                                   | Web app                                                          | This repo                                                                                                                                                                                                                       |
| --------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework                        | TanStack Start (SSR + server functions)                        | Plain Vite + React + TanStack Router (client-only SPA)                                                                                                                                                                        |
| Backend logic                    | Runs server-side on the deployed Nitro server                  | Runs directly in the client against Supabase (auth, database, storage, RLS)                                                                                                                                                   |
| AI car identification / research | Server function calls Lovable's AI gateway with a secret key   | Two Supabase **Edge Functions** (`car-ai`, `shared-spot`) hold the secret and are called via `supabase.functions.invoke(...)`, using OpenAI directly                                                                          |
| Native shell                     | Capacitor WebView loads `https://auto-dex-go.lovable.app` live | Capacitor bundles this build's own `dist/` locally — launches instantly, works without a bespoke server                                                                                                                       |
| Sign-in                          | Email/password + Google (via a Lovable-hosted OAuth proxy)     | Email/password only — the Google button depended on Lovable's platform-specific OAuth proxy, which has no equivalent outside Lovable. Native Google Sign-In would need a real native SDK integration as a separate follow-up. |
| Supabase project                 | The web app's original project                                 | Its own dedicated project (`gfjvesnfgjgioimlqqxt`) — separate users, separate data                                                                                                                                             |

It still needs an internet connection to use social features (feed, trade, clan) and to
scan/identify cars — same as any app like this — but there is no bespoke backend server
to keep running. It talks only to Supabase.

## One-time setup

```bash
bun install   # or npm install

# .env is already included, pointing at this repo's own Supabase project
# (VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY — safe to commit)

# Deploy the two Edge Functions this build depends on (see supabase/functions/README.md
# for their exact request/response shapes)
npx supabase login
npx supabase link --project-ref gfjvesnfgjgioimlqqxt
npx supabase secrets set OPENAI_API_KEY=sk-...   # required by car-ai's identify/research/resolveVehicle actions
npx supabase functions deploy car-ai
npx supabase functions deploy shared-spot

bun run build      # builds the SPA into dist/
bunx cap sync ios  # copies dist/ into the native project
```

## Open and run (needs a Mac with Xcode)

```bash
bunx cap open ios
```

Build/run from Xcode. An Apple Developer account ($99/year) is required to submit to the
App Store, same as any iOS app.

## After changing app code

```bash
bun run build && bunx cap sync ios
```

## After changing capacitor.config.ts or native plugins

```bash
bunx cap sync ios
```

## Pointing at a local dev server instead of the bundled build

```bash
CAP_SERVER_URL=http://192.168.1.50:5173 bunx cap sync ios
```

Use your machine's LAN IP (not `localhost`) so the phone/simulator can reach it.

## Icons and splash screen

`public/icons/icon-512.png` is included, but for best results supply a 1024x1024 source
image and run:

```bash
npx @capacitor/assets generate
```

## Native camera

`@capacitor/camera` is installed and `NSCameraUsageDescription` /
`NSPhotoLibraryAddUsageDescription` are already set in `ios/App/App/Info.plist`.
