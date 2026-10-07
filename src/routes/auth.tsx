import { Capacitor } from "@capacitor/core";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { AUTH_CALLBACK_URL } from "@/lib/authDeepLink";
import { markJustSignedUp, markPendingFriendCode } from "@/lib/onboarding";

export const Route = createFileRoute("/auth")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { mode: "signup" | "signin"; friend?: string } => ({
    mode: search["mode"] === "signup" ? "signup" : "signin",
    ...(typeof search["friend"] === "string" ? { friend: search["friend"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Sign in to ApexGarage" },
      {
        name: "description",
        content:
          "Sign in or create an ApexGarage account to save the cars you spot and build your garage.",
      },
      { property: "og:title", content: "Sign in to ApexGarage" },
      {
        property: "og:description",
        content: "Sign in or create an ApexGarage account to save the cars you spot.",
      },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const { mode: initialMode, friend } = Route.useSearch();
  const [mode, setMode] = useState<"signin" | "signup">(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session || (event !== "SIGNED_IN" && event !== "INITIAL_SESSION")) return;
      // Already signed in and tapped someone else's invite link -- confirm
      // adding them on Settings instead of silently dropping the code (the
      // signup flow below only ever applies it to a *new* account).
      if (friend) {
        navigate({ to: "/settings", search: { section: "requests", friend } });
        return;
      }
      navigate({ to: "/scan" });
    });
    return () => data.subscription.unsubscribe();
  }, [navigate, friend]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        const name = username.trim();
        if (name.length < 2) {
          toast.error("Pick a username with at least 2 characters");
          return;
        }
        const { data: available, error: checkError } = await supabase.rpc(
          "is_username_available" as never,
          { _name: name } as never,
        );
        if (checkError) throw checkError;
        if (!available) {
          toast.error("That username is taken — try another");
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            // Native: a custom-scheme link the app itself registers to open,
            // so tapping the confirmation email lands back in the app already
            // signed in (see src/lib/authDeepLink.ts) instead of Safari.
            emailRedirectTo: Capacitor.isNativePlatform()
              ? AUTH_CALLBACK_URL
              : window.location.origin,
            data: { display_name: name },
          },
        });
        if (error) throw error;
        markJustSignedUp();
        if (friend) markPendingFriendCode(friend);
        if (!data.session) {
          setCheckEmail(true);
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      navigate({ to: "/scan" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  if (checkEmail) {
    return (
      <main className="screen-noise tech-grid relative mx-auto flex min-h-screen max-w-lg flex-col justify-center overflow-hidden px-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: "radial-gradient(circle at 50% 30%, #1b1824, var(--background) 62%)",
          }}
        />
        <h1 className="relative font-bebas text-3xl leading-none tracking-[0.02em] uppercase">
          Check your email
        </h1>
        <p className="relative mt-3 text-sm text-muted-foreground">
          We sent a confirmation link to {email}. Tap it and you're in.
        </p>
        <Link to="/" className="relative mt-6 text-sm text-accent underline">
          Back to start
        </Link>
      </main>
    );
  }

  return (
    <main className="screen-noise tech-grid relative mx-auto flex min-h-screen max-w-lg flex-col justify-center overflow-hidden px-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: "radial-gradient(circle at 50% 30%, #1b1824, var(--background) 62%)" }}
      />

      {mode === "signup" ? (
        <h1 className="relative font-bebas text-[2.75rem] leading-[0.92] tracking-[0.02em] uppercase">
          Start your
          <br />
          garage
        </h1>
      ) : (
        <h1 className="relative font-bebas text-[2.75rem] leading-[0.92] tracking-[0.02em] uppercase">
          Welcome back
        </h1>
      )}

      <form onSubmit={handleSubmit} className="relative mt-[30px] space-y-[15px]">
        {mode === "signup" && (
          <label className="block">
            <span className="mb-1.5 block text-[0.5625rem] font-bold tracking-[0.12em] text-[#7A7590] uppercase">
              Username
            </span>
            <input
              type="text"
              required
              minLength={2}
              maxLength={24}
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="h-[46px] w-full rounded-[10px] border border-[#2A2735] bg-[#131119] px-4 font-data text-sm outline-none focus:border-primary"
            />
          </label>
        )}
        <label className="block">
          <span className="mb-1.5 block text-[0.5625rem] font-bold tracking-[0.12em] text-[#7A7590] uppercase">
            Email
          </span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-[46px] w-full rounded-[10px] border border-[#2A2735] bg-[#131119] px-4 font-data text-sm outline-none focus:border-primary"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[0.5625rem] font-bold tracking-[0.12em] text-[#7A7590] uppercase">
            Password
          </span>
          <input
            type="password"
            required
            minLength={6}
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-[46px] w-full rounded-[10px] border border-[#2A2735] bg-[#131119] px-4 font-data text-sm outline-none focus:border-primary"
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="tech-panel flex w-full items-center justify-center border-primary bg-primary p-[14px] font-bebas text-lg tracking-[0.06em] text-primary-foreground uppercase shadow-[0_0_24px_-6px_var(--primary)] disabled:opacity-60"
        >
          {mode === "signin" ? "Sign in" : "Create account"}
        </button>
      </form>

      <button
        type="button"
        onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
        className="relative mt-4 text-center text-[0.625rem] text-[#7A7590]"
      >
        {mode === "signin" ? (
          <>
            No account yet? <span className="text-accent underline">Sign up</span>
          </>
        ) : (
          <>
            Already have an account? <span className="text-accent underline">Sign in</span>
          </>
        )}
      </button>
    </main>
  );
}
