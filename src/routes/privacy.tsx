import { createFileRoute, useRouter } from "@tanstack/react-router";

import { goBack } from "@/lib/smartBack";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — ApexGarage" },
      {
        name: "description",
        content: "What ApexGarage collects, why, and how to reach us with privacy questions.",
      },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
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
          Privacy Policy
        </h1>
        <p className="mt-2 font-data text-[0.65rem] text-[#7A7590]">
          Last updated: September 24, 2026
        </p>

        <p className="mt-6 text-[0.85rem] leading-[1.6] text-[#9C97B5]">
          ApexGarage ("we", "us") respects your privacy. This policy explains what we collect and
          why.
        </p>

        <Section title="What we collect">
          <Bullet>
            Account info: your email address and a display name, used to sign you in and identify
            you to friends.
          </Bullet>
          <Bullet>
            Photos you take of cars: sent to OpenAI's API to identify the vehicle, and stored so
            your collection has a picture. We do not use your photos to train any AI model.
          </Bullet>
          <Bullet>
            Car catch data: make, model, stats, and how many times you've caught each car — this is
            the core of the app and is visible to your friends.
          </Bullet>
          <Bullet>
            Friend connections and trade activity between you and people you've added as friends.
          </Bullet>
        </Section>

        <Section title="What we don't do">
          <Bullet>We don't sell your data.</Bullet>
          <Bullet>
            We don't share your photos or catches outside the app except with OpenAI, solely to
            identify the car in the photo.
          </Bullet>
          <Bullet>We don't currently show ads or use third-party ad trackers.</Bullet>
        </Section>

        <Section title="Third parties we use">
          <Bullet>Supabase (database, authentication, and photo storage)</Bullet>
          <Bullet>OpenAI (car identification from your photos)</Bullet>
          <Bullet>Resend (delivers our account emails, like sign-up confirmation)</Bullet>
          <Bullet>
            Apple Push Notification service (delivers alerts to your device, if you enable them)
          </Bullet>
        </Section>

        <Section title="Your choices">
          <Bullet>
            You can delete your account and all associated data at any time from Settings.
          </Bullet>
          <Bullet>
            Contact us at{" "}
            <a href="mailto:apexgarage.support@gmail.com" className="text-accent underline">
              apexgarage.support@gmail.com
            </a>{" "}
            with any privacy questions or requests.
          </Bullet>
        </Section>

        <Section title="Children">
          <p className="text-[0.8rem] leading-[1.6] text-[#9C97B5]">
            ApexGarage is not directed at children under 13, and we don't knowingly collect data
            from them.
          </p>
        </Section>
      </div>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-7">
      <h2 className="font-bebas text-xl leading-none tracking-[0.02em] uppercase">{title}</h2>
      <div className="mt-2.5">{children}</div>
    </section>
  );
}

function Bullet({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-2 border-l-2 border-primary/50 pl-3 text-[0.8rem] leading-[1.6] text-[#9C97B5]">
      {children}
    </p>
  );
}
