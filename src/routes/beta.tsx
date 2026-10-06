import { createFileRoute } from "@tanstack/react-router";
import { Camera, Gamepad2, Sparkles, UsersRound } from "lucide-react";

export const Route = createFileRoute("/beta")({
  head: () => ({
    meta: [
      { title: "Join the Beta — ApexGarage" },
      {
        name: "description",
        content:
          "ApexGarage is in iOS beta. Scan cars you spot in person, get them identified, and collect them in your garage. Join free on TestFlight.",
      },
      { property: "og:title", content: "Join the ApexGarage Beta" },
      {
        property: "og:description",
        content: "Scan cars, get them identified, and collect them. iOS beta, free on TestFlight.",
      },
    ],
  }),
  component: BetaPage,
});

const TESTFLIGHT_URL = "https://testflight.apple.com/join/6NSDskHf";

const FEATURES = [
  {
    icon: <Camera className="size-4" aria-hidden="true" />,
    title: "Snap & identify",
    body: "Photo a car you spot in person, AI tells you the make, model and year.",
  },
  {
    icon: <Sparkles className="size-4" aria-hidden="true" />,
    title: "Collect",
    body: "Every catch becomes a stat card in your garage — Common to Legendary.",
  },
  {
    icon: <UsersRound className="size-4" aria-hidden="true" />,
    title: "Friends & clans",
    body: "Add friends, trade cars, and compete on who's spotted the most.",
  },
  {
    icon: <Gamepad2 className="size-4" aria-hidden="true" />,
    title: "Free to play",
    body: "No cost to join the beta. Just an iPhone and the TestFlight app.",
  },
];

function BetaPage() {
  return (
    <main className="screen-noise tech-grid relative mx-auto min-h-screen w-full max-w-lg overflow-hidden px-5 pt-[26px] pb-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[480px]"
        style={{ background: "radial-gradient(circle at 50% 20%, #1b1824, var(--background) 62%)" }}
      />

      <div className="relative flex flex-col gap-4">
        <span className="w-fit rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-[0.625rem] font-bold tracking-[0.1em] text-primary uppercase">
          iOS Beta // Open now
        </span>

        <div>
          <h1 className="font-bebas text-[2.875rem] leading-[0.9] tracking-[0.01em] uppercase">
            ApexGarage
          </h1>
          <h2 className="mt-2 font-bebas text-3xl leading-none tracking-[0.02em] uppercase">
            Catch cars
            <br />
            in the wild
          </h2>
        </div>

        <p className="border-l-2 border-primary pl-[13px] text-[0.78125rem] leading-[1.55] text-[#9C97B5]">
          Spot a car, snap it, and ApexGarage figures out what it is. Every catch becomes a
          collectible stat card in your garage — and the rare stuff glows. We're testing on iOS
          before the full App Store launch, and you can join free right now.
        </p>

        <a
          href={TESTFLIGHT_URL}
          className="tech-panel mt-[2px] flex items-center justify-center gap-2 border-primary bg-primary p-[15px] font-bebas text-[1.125rem] tracking-[0.05em] text-primary-foreground uppercase"
          style={{ boxShadow: "0 0 22px -6px var(--primary)" }}
        >
          Join the beta on TestFlight
        </a>
        <p className="text-center text-[0.5625rem] text-[#5F5A72]">
          Requires an iPhone and Apple's free TestFlight app.
        </p>

        <section className="mt-[6px] grid grid-cols-2 gap-3">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="tech-panel p-4">
              <span className="text-primary">{feature.icon}</span>
              <h3 className="mt-2 font-bebas text-base leading-none tracking-[0.02em] uppercase">
                {feature.title}
              </h3>
              <p className="mt-1.5 text-xs text-muted-foreground">{feature.body}</p>
            </div>
          ))}
        </section>
      </div>

      <p className="relative px-0 pt-6 text-center text-[0.5rem] text-[#4A4558]">
        Card stats are published approximations, not manufacturer-certified figures.
      </p>
    </main>
  );
}
