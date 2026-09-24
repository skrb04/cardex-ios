import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Mail } from "lucide-react";

import { goBack } from "@/lib/smartBack";

export const Route = createFileRoute("/support")({
  head: () => ({
    meta: [
      { title: "Support — ApexGarage" },
      {
        name: "description",
        content: "Get help with ApexGarage — questions, bugs, or anything else.",
      },
    ],
  }),
  component: SupportPage,
});

const FAQ = [
  {
    q: "How does scanning a car work?",
    a: "Snap one photo of the car — any angle. Our AI identifies the make, model and year, and turns it into a collectible card in your garage.",
  },
  {
    q: "Can I delete my account?",
    a: "Yes — open Settings in the app and choose Delete Account. This permanently removes your account and everything tied to it.",
  },
  {
    q: "A car was identified wrong, or the app is misbehaving. What do I do?",
    a: "Email us with what happened (a screenshot helps) and we'll look into it.",
  },
];

function SupportPage() {
  const router = useRouter();

  return (
    <main className="screen-noise tech-grid relative mx-auto min-h-screen w-full max-w-lg overflow-hidden px-5 pt-[26px] pb-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px]"
        style={{ background: "radial-gradient(circle at 50% 20%, #1b1824, var(--background) 62%)" }}
      />

      <div className="relative">
        <button
          type="button"
          onClick={() => goBack(router, () => router.navigate({ to: "/", replace: true }))}
          className="font-data text-[0.65rem] font-bold uppercase tracking-[0.1em] text-accent"
        >
          &larr; Back
        </button>

        <h1 className="mt-4 font-bebas text-4xl leading-none tracking-[0.01em] uppercase">
          Support
        </h1>
        <p className="mt-3 text-[0.85rem] leading-[1.6] text-[#9C97B5]">
          Need help with ApexGarage? Send us an email and we'll get back to you.
        </p>

        <a
          href="mailto:apexgarage.support@gmail.com"
          className="tech-panel mt-5 flex items-center justify-center gap-2 border-primary bg-primary p-[13px] font-bebas text-[1.0625rem] tracking-[0.05em] text-primary-foreground uppercase"
          style={{ boxShadow: "0 0 22px -6px var(--primary)" }}
        >
          <Mail className="size-[15px]" aria-hidden="true" />
          apexgarage.support@gmail.com
        </a>

        <section className="mt-8">
          <h2 className="font-bebas text-xl leading-none tracking-[0.02em] uppercase">
            Common questions
          </h2>
          <div className="mt-3 flex flex-col gap-3">
            {FAQ.map((item) => (
              <div key={item.q} className="tech-panel p-4">
                <h3 className="font-bebas text-base leading-none tracking-[0.01em] uppercase">
                  {item.q}
                </h3>
                <p className="mt-1.5 text-[0.8rem] leading-[1.6] text-[#9C97B5]">{item.a}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
