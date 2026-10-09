import { Capacitor } from "@capacitor/core";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { AUTH_CALLBACK_URL } from "@/lib/authDeepLink";
import { markJustSignedUp, markPendingFriendCode } from "@/lib/onboarding";

/** Must mirror the minimum length + character-variety rule set on the
 * Supabase Auth project itself (Authentication -> Sign In / Providers ->
 * Email -> Password requirements) -- kept here too so a weak password gets
 * caught with a clear message before round-tripping to the server, instead
 * of a generic rejection from Auth after passing a weaker client check. */
const PASSWORD_RULE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
const PASSWORD_HINT = "At least 8 characters, with uppercase, lowercase, a number, and a symbol";

/** Must match Authentication -> Sign In / Providers -> Email -> "Email OTP
 * length" on the Supabase project -- the code itself is generated server
 * side, so this is purely about not capping the input shorter than whatever
 * Supabase actually sends. */
const TWO_FACTOR_CODE_LENGTH = 8;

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
  const [twoFactorStep, setTwoFactorStep] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState("");

  // A password sign-in that still needs an email code fires a real SIGNED_IN
  // event the moment signInWithPassword succeeds -- same as any other
  // sign-in -- which would otherwise race the listener below straight past
  // the code-entry screen. This just tells that listener to sit tight while
  // handleSubmit is mid-way through the two-factor check.
  const awaitingTwoFactorRef = useRef(false);

  function goPastAuth() {
    // Already signed in and tapped someone else's invite link -- confirm
    // adding them on Settings instead of silently dropping the code (the
    // signup flow below only ever applies it to a *new* account).
    if (friend) {
      navigate({ to: "/settings", search: { section: "requests", friend } });
      return;
    }
    navigate({ to: "/scan" });
  }

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session || (event !== "SIGNED_IN" && event !== "INITIAL_SESSION")) return;
      if (awaitingTwoFactorRef.current) return;
      goPastAuth();
    });
    return () => data.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
        if (!PASSWORD_RULE.test(password)) {
          toast.error(PASSWORD_HINT);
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
        awaitingTwoFactorRef.current = true;
        const { data: signInData, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) {
          awaitingTwoFactorRef.current = false;
          throw error;
        }
        const userId = signInData.user?.id;
        const { data: profile } = userId
          ? await supabase
              .from("profiles")
              .select("two_factor_enabled")
              .eq("id", userId)
              .maybeSingle()
          : { data: null };
        if (profile?.two_factor_enabled) {
          const { error: otpError } = await supabase.auth.signInWithOtp({
            email,
            options: { shouldCreateUser: false },
          });
          if (otpError) {
            awaitingTwoFactorRef.current = false;
            throw otpError;
          }
          setTwoFactorStep(true);
          return;
        }
        awaitingTwoFactorRef.current = false;
      }
      goPastAuth();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyTwoFactor(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email,
        token: twoFactorCode.trim(),
        type: "email",
      });
      if (error) throw error;
      awaitingTwoFactorRef.current = false;
      goPastAuth();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "That code didn't work");
    } finally {
      setBusy(false);
    }
  }

  function cancelTwoFactor() {
    awaitingTwoFactorRef.current = false;
    setTwoFactorStep(false);
    setTwoFactorCode("");
    void supabase.auth.signOut();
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

  if (twoFactorStep) {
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
          Enter your code
        </h1>
        <p className="relative mt-3 text-sm text-muted-foreground">
          Two-step verification is on for this account. We sent a {TWO_FACTOR_CODE_LENGTH}-digit
          code to {email}.
        </p>
        <p className="relative mt-2 text-[0.6875rem] text-[#7A7590]">
          Don't see it? Check your junk or spam folder.
        </p>
        <form onSubmit={handleVerifyTwoFactor} className="relative mt-[22px] space-y-[15px]">
          <input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            minLength={TWO_FACTOR_CODE_LENGTH}
            maxLength={TWO_FACTOR_CODE_LENGTH}
            placeholder={"0".repeat(TWO_FACTOR_CODE_LENGTH)}
            value={twoFactorCode}
            onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, ""))}
            className="h-[46px] w-full rounded-[10px] border border-[#2A2735] bg-[#131119] px-4 text-center font-data text-lg tracking-[0.3em] outline-none focus:border-primary"
          />
          <button
            type="submit"
            disabled={busy || twoFactorCode.length < TWO_FACTOR_CODE_LENGTH}
            className="tech-panel flex w-full items-center justify-center border-primary bg-primary p-[14px] font-bebas text-lg tracking-[0.06em] text-primary-foreground uppercase shadow-[0_0_24px_-6px_var(--primary)] disabled:opacity-60"
          >
            {busy ? "Verifying…" : "Verify"}
          </button>
        </form>
        <button
          type="button"
          onClick={cancelTwoFactor}
          className="relative mt-4 text-center text-[0.625rem] text-[#7A7590] underline"
        >
          Cancel and sign in again
        </button>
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
            minLength={mode === "signup" ? 8 : 1}
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-[46px] w-full rounded-[10px] border border-[#2A2735] bg-[#131119] px-4 font-data text-sm outline-none focus:border-primary"
          />
          {mode === "signup" && (
            <span className="mt-1.5 block text-[0.5625rem] text-[#7A7590]">{PASSWORD_HINT}</span>
          )}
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
