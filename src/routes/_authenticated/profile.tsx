import { useEffect, useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Check, Copy, Pencil, Trophy } from "lucide-react";

import { getSpotterProfile } from "@/lib/profile.functions";
import { requireUserId } from "@/lib/authUser";
import { supabase } from "@/integrations/supabase/client";
import { goBack } from "@/lib/smartBack";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "Your Profile — ApexGarage" },
      {
        name: "description",
        content: "Your spotter card: name, friend code, Car of the Day trophies and best catch.",
      },
      { property: "og:title", content: "Your Profile — ApexGarage" },
      {
        property: "og:description",
        content: "Your name, friend code, trophies and best car, at a glance.",
      },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const queryClient = useQueryClient();
  const router = useRouter();

  const me = useQuery({
    queryKey: ["profile", "me"],
    queryFn: async () => {
      const userId = await requireUserId();
      const profile = await getSpotterProfile({ userId });
      return { userId, profile };
    },
  });

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  useEffect(() => {
    if (me.data?.profile) setName(me.data.profile.displayName);
  }, [me.data?.profile]);

  const save = useMutation({
    mutationFn: async () => {
      const trimmed = name.trim();
      if (trimmed.length < 2) throw new Error("Pick a username with at least 2 characters");
      if (!me.data) throw new Error("Not signed in");

      if (trimmed.toLowerCase() !== me.data.profile?.displayName.trim().toLowerCase()) {
        const { data: available, error: checkError } = await supabase.rpc(
          "is_username_available" as never,
          { _name: trimmed } as never,
        );
        if (checkError) throw checkError;
        if (!available) throw new Error("That username is taken — try another");
      }

      const { error } = await supabase
        .from("profiles")
        .update({ display_name: trimmed })
        .eq("id", me.data.userId);
      if (error) {
        if (error.code === "23505") throw new Error("That username is taken — try another");
        throw error;
      }
      await supabase.auth.updateUser({ data: { display_name: trimmed } });
    },
    onSuccess: () => {
      toast.success("Name updated");
      setEditing(false);
      void queryClient.invalidateQueries({ queryKey: ["profile", "me"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const [copied, setCopied] = useState(false);
  const copyCode = async () => {
    const code = me.data?.profile?.friendCode;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success("Friend code copied");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy — long-press the code instead");
    }
  };

  const profile = me.data?.profile;

  return (
    <main className="px-4 pt-7 pb-28">
      <button
        type="button"
        onClick={() => goBack(router, () => router.navigate({ to: "/feed" }))}
        className="inline-flex items-center gap-1.5 font-data text-xs font-bold uppercase tracking-widest text-accent"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" /> Back
      </button>

      {me.isLoading ? (
        <div className="tech-panel mt-5 h-40 animate-pulse" />
      ) : !profile ? (
        <p className="mt-5 text-sm text-muted-foreground">Couldn't load your profile.</p>
      ) : (
        <>
          <section className="tech-panel foil mt-5 p-7 shadow-[0_0_28px_-6px_var(--primary)]">
            <span className="foil-sheen" aria-hidden="true" />
            <div
              className="pointer-events-none absolute -top-12 -right-12 size-44 rounded-full blur-2xl"
              style={{
                background:
                  "radial-gradient(circle, color-mix(in oklab, var(--accent) 35%, transparent), transparent 70%)",
              }}
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -bottom-14 -left-10 size-40 rounded-full blur-2xl"
              style={{
                background:
                  "radial-gradient(circle, color-mix(in oklab, var(--primary) 30%, transparent), transparent 70%)",
              }}
              aria-hidden="true"
            />

            <div className="relative flex items-start justify-between gap-4">
              <div className="min-w-0">
                {editing ? (
                  <div className="flex items-center gap-2">
                    <input
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      autoFocus
                      className="min-w-0 flex-1 rounded-md border border-primary bg-background px-2.5 py-1.5 font-bebas text-3xl uppercase outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => save.mutate()}
                      disabled={save.isPending}
                      aria-label="Save name"
                      className="tech-button shrink-0 bg-primary px-3 py-2 text-primary-foreground disabled:opacity-60"
                    >
                      <Check className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <h1 className="truncate font-bebas text-6xl uppercase leading-none">
                      {profile.displayName}
                    </h1>
                    <button
                      type="button"
                      onClick={() => setEditing(true)}
                      aria-label="Edit name"
                      className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => void copyCode()}
                  disabled={!profile.friendCode}
                  className="mt-4 flex items-center gap-2 font-data text-2xl font-bold text-accent drop-shadow-[0_0_8px_var(--accent)]"
                >
                  {profile.friendCode ?? "········"}
                  {copied ? (
                    <Check className="size-4 text-accent" aria-hidden="true" />
                  ) : (
                    <Copy className="size-4 text-muted-foreground" aria-hidden="true" />
                  )}
                </button>
              </div>

              <div className="h-24 w-px shrink-0 self-center bg-border" aria-hidden="true" />

              <div className="flex shrink-0 flex-col items-end gap-3">
                <div className="flex items-center gap-2">
                  <Trophy
                    className="size-9 text-rarity-legendary drop-shadow-[0_0_6px_var(--rarity-legendary)]"
                    aria-hidden="true"
                  />
                  <span className="font-bebas text-5xl leading-none text-rarity-legendary drop-shadow-[0_0_6px_var(--rarity-legendary)]">
                    {profile.trophies}
                  </span>
                </div>
                <span className="font-data text-base font-bold">
                  {profile.points.toLocaleString()}{" "}
                  <span className="text-muted-foreground">pts</span>
                </span>
              </div>
            </div>
          </section>

          {profile.bestCar ? (
            <Link
              to="/spot/$spotId"
              params={{ spotId: profile.bestCar.spotId ?? "" }}
              className="tech-panel mt-4 block overflow-hidden transition-colors hover:border-accent/60"
            >
              <div className="relative h-64 w-full">
                {profile.bestCar.photoUrl ? (
                  <img src={profile.bestCar.photoUrl} alt="" className="size-full object-cover" />
                ) : (
                  <div className="flex size-full items-center justify-center bg-surface text-xs text-muted-foreground">
                    No photo yet
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-background/90 via-background/10 to-transparent" />
                <span className="absolute top-4 left-4 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/40 px-3 py-1.5 font-data text-[0.6rem] font-bold uppercase tracking-wider text-foreground backdrop-blur-md">
                  <Trophy className="size-3 text-rarity-legendary" aria-hidden="true" /> Best car
                </span>
                <div className="absolute inset-x-0 bottom-0 p-5">
                  <p className="font-bebas text-4xl leading-none uppercase drop-shadow-lg">
                    {profile.bestCar.year} {profile.bestCar.make} {profile.bestCar.model}
                  </p>
                </div>
              </div>
            </Link>
          ) : (
            <p className="tech-panel mt-4 p-4 text-xs text-muted-foreground">
              Catch your first car and it shows up here.
            </p>
          )}
        </>
      )}
    </main>
  );
}
