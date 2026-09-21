import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Trophy, UserPlus, Users, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";

import { ClanCrest } from "@/components/ClanCrest";
import { SpotterProfileSheet } from "@/components/SpotterProfileSheet";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { FeedSpotterSummary } from "@/lib/feed.functions";
import { CLANS_ENABLED } from "@/lib/featureFlags";

export function FriendsSheet({
  friendCode,
  friends,
  onClose,
}: {
  friendCode: string;
  friends: FeedSpotterSummary[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [profileTarget, setProfileTarget] = useState<FeedSpotterSummary | null>(null);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const add = useMutation({
    mutationFn: async (raw: string) => {
      const value = raw.trim().toUpperCase();
      if (value.length < 4) throw new Error("Enter your friend's full code");
      const { data, error } = await supabase.rpc("add_friend_by_code", { _code: value });
      if (error) throw new Error(error.message);
      const row = (data ?? [])[0];
      return { outcome: row?.outcome ?? "requested", name: row?.friend_name ?? "That spotter" };
    },
    onSuccess: ({ outcome, name }) => {
      const messages: Record<string, string> = {
        requested: `Request sent to ${name}`,
        accepted: `You and ${name} are now friends`,
        already_friends: `${name} is already your friend`,
        already_pending: `Still waiting on ${name} to accept`,
      };
      toast.success(messages[outcome] ?? "Request sent");
      setCode("");
      void queryClient.invalidateQueries({ queryKey: ["feed"] });
      void queryClient.invalidateQueries({ queryKey: ["friends"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(friendCode);
      setCopied(true);
      toast.success("Friend code copied");
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Couldn't copy — long-press the code instead");
    }
  };

  return createPortal(
    <>
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 backdrop-blur-sm"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label="Friends"
      >
        <section
          className="tech-panel flex max-h-[calc(100dvh-5rem-env(safe-area-inset-top))] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl"
          onClick={(event) => event.stopPropagation()}
        >
          <header className="relative shrink-0 border-b border-border bg-surface/80 px-5 pb-4 pt-5">
            <p className="font-data text-[0.58rem] font-bold uppercase text-accent">
              Your circle // Live
            </p>
            <h2 className="mt-1 font-display text-3xl font-bold uppercase">
              Friends<span className="text-primary">.</span>
            </h2>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={onClose}
              className="absolute right-4 top-5 size-10 bg-background/80"
              aria-label="Close friends"
            >
              <X aria-hidden="true" />
            </Button>
          </header>

          <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-4">
            <div className="border border-primary/40 bg-primary/10 p-3">
              <p className="font-data text-[0.55rem] font-bold uppercase text-muted-foreground">
                Your friend code
              </p>
              <Button
                type="button"
                variant="ghost"
                onClick={() => void copyCode()}
                disabled={!friendCode}
                className="mt-1 h-auto w-full justify-between px-0 py-1 hover:bg-transparent"
              >
                <span className="font-data text-xl font-bold text-primary">
                  {friendCode || "········"}
                </span>
                {copied ? (
                  <Check className="text-primary" aria-hidden="true" />
                ) : (
                  <Copy aria-hidden="true" />
                )}
              </Button>
            </div>

            <form
              className="mt-3 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                add.mutate(code);
              }}
            >
              <input
                value={code}
                onChange={(event) => setCode(event.target.value.toUpperCase())}
                placeholder="Enter friend code"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                aria-label="Friend code"
                className="min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-3 font-data text-sm uppercase outline-none focus:border-primary"
              />
              <Button
                type="submit"
                disabled={add.isPending || code.trim().length < 4}
                className="h-auto px-4 font-data text-[0.65rem] font-bold uppercase"
              >
                <UserPlus aria-hidden="true" /> {add.isPending ? "Adding…" : "Add"}
              </Button>
            </form>

            <div className="mt-5 flex items-center justify-between">
              <p className="flex items-center gap-1.5 font-data text-[0.62rem] font-bold uppercase text-muted-foreground">
                <Users className="size-3.5" aria-hidden="true" /> Friends
              </p>
              <span className="font-data text-[0.6rem] text-muted-foreground">
                {friends.length}
              </span>
            </div>

            {friends.length === 0 ? (
              <p className="mt-2 border border-dashed border-border p-5 text-center text-xs text-muted-foreground">
                No friends yet — add someone with their code above.
              </p>
            ) : (
              <ol className="mt-3 space-y-2">
                {[...friends]
                  .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
                  .map((friend, index) => (
                    <li key={friend.id}>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => setProfileTarget(friend)}
                        className="h-auto w-full justify-start gap-3 rounded-xl border border-border bg-background px-3 py-2.5 text-left hover:border-primary/40 hover:bg-secondary/60"
                      >
                        <span className="w-6 shrink-0 font-data text-sm font-bold text-accent">
                          {index + 1}
                        </span>
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-surface/80 font-display text-sm font-bold uppercase text-foreground">
                          {(friend.name || "S").trim().charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-display text-sm font-bold text-foreground">
                            {friend.name}
                          </p>
                          {CLANS_ENABLED ? (
                            <div className="mt-0.5 flex min-w-0 items-center gap-1.5">
                              {friend.clanName ? (
                                <ClanCrest
                                  {...(friend.clanCrestKey
                                    ? { crestKey: friend.clanCrestKey }
                                    : {})}
                                  className="size-4 shrink-0 object-contain"
                                />
                              ) : null}
                              <span className="truncate font-data text-[0.52rem] font-bold uppercase text-muted-foreground">
                                {friend.clanName ?? "No clan"}
                              </span>
                            </div>
                          ) : null}
                        </div>
                        <span className="flex shrink-0 items-center gap-1 font-data text-base font-bold text-primary">
                          <Trophy className="size-3.5 text-primary" aria-hidden="true" />{" "}
                          {friend.points.toLocaleString()}
                        </span>
                      </Button>
                    </li>
                  ))}
              </ol>
            )}
          </div>
        </section>
      </div>

      {profileTarget ? (
        <SpotterProfileSheet
          userId={profileTarget.id}
          fallbackName={profileTarget.name}
          onClose={() => setProfileTarget(null)}
        />
      ) : null}
    </>,
    document.body,
  );
}
