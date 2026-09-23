import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>) => ({
    mode: search["mode"] === "signup" ? ("signup" as const) : ("signin" as const),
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
  const { mode: initialMode } = Route.useSearch();
  const [mode, setMode] = useState<"signin" | "signup">(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && (event === "SIGNED_IN" || event === "INITIAL_SESSION")) {
        navigate({ to: "/scan" });
      }
    });
    return () => data.subscription.unsubscribe();
  }, [navigate]);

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
            emailRedirectTo: window.location.origin,
            data: { display_name: name },
          },
        });
        if (error) throw error;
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
      <main className="screen-noise tech-grid mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6">
        <p className="font-data text-[0.65rem] font-bold uppercase text-accent">
          Transmission sent
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold uppercase">
          Check your email<span className="text-primary">.</span>
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          We sent a confirmation link to {email}. Tap it and you're in.
        </p>
        <Link to="/" className="mt-6 text-sm text-primary underline">
          Back to start
        </Link>
      </main>
    );
  }

  return (
    <main className="screen-noise tech-grid mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-12">
      <p className="font-data text-[0.65rem] font-bold uppercase text-accent">
        ApexGarage // Secure access
      </p>
      <h1 className="mt-3 font-display text-4xl font-bold uppercase italic">
        {mode === "signin" ? "Welcome back" : "Start your garage"}
        <span className="text-primary">.</span>
      </h1>

      <form onSubmit={handleSubmit} className="mt-8 space-y-3">
        {mode === "signup" && (
          <label className="block">
            <span className="font-data text-[0.62rem] font-bold uppercase text-muted-foreground">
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
              className="mt-1 w-full rounded-md border border-input bg-surface px-4 py-3 font-data text-sm outline-none focus:border-primary"
            />
          </label>
        )}
        <label className="block">
          <span className="font-data text-[0.62rem] font-bold uppercase text-muted-foreground">
            Email
          </span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-md border border-input bg-surface px-4 py-3 font-data text-sm outline-none focus:border-primary"
          />
        </label>
        <label className="block">
          <span className="font-data text-[0.62rem] font-bold uppercase text-muted-foreground">
            Password
          </span>
          <input
            type="password"
            required
            minLength={6}
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-md border border-input bg-surface px-4 py-3 font-data text-sm outline-none focus:border-primary"
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="tech-button w-full bg-primary px-5 py-4 text-sm text-primary-foreground shadow-[0_0_24px_-9px_var(--primary)] disabled:opacity-60"
        >
          {mode === "signin" ? "Sign in" : "Create account"}
        </button>
      </form>

      <button
        type="button"
        onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
        className="mt-6 text-center text-sm text-muted-foreground underline"
      >
        {mode === "signin" ? "No account yet? Sign up" : "Already have an account? Sign in"}
      </button>
    </main>
  );
}
