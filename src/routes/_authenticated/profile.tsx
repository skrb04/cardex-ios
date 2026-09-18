import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import QRCode from "qrcode";
import {
  Check,
  ChevronDown,
  Copy,
  LogOut,
  Share2,
  Trash2,
  TriangleAlert,
  UserPlus,
  X,
} from "lucide-react";

import { NotificationBell } from "@/components/NotificationBell";
import { listCarSubmissions } from "@/lib/autodex.functions";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "Your Profile — Cardex" },
      {
        name: "description",
        content: "Manage your Cardex account, share your friend code, and add fellow car spotters.",
      },
      { property: "og:title", content: "Your Profile — Cardex" },
      {
        property: "og:description",
        content: "Manage your account and swap friend codes with other car spotters.",
      },
    ],
  }),
  component: ProfilePage,
});

type FriendRow = {
  friend_id: string;
  display_name: string | null;
  friend_code: string;
  status: string;
  direction: string;
  created_at: string;
};

function ProfilePage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const account = useQuery({
    queryKey: ["account"],
    queryFn: async () => {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) throw userError ?? new Error("Not signed in");
      const { data: profile, error } = await supabase
        .from("profiles")
        .select("id, display_name, friend_code")
        .eq("id", userData.user.id)
        .maybeSingle();
      if (error) throw error;
      return {
        email: userData.user.email ?? "",
        displayName: profile?.display_name ?? "",
        friendCode: profile?.friend_code ?? "",
      };
    },
  });

  const friends = useQuery({
    queryKey: ["friends"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("list_friends");
      if (error) throw error;
      return (data ?? []) as FriendRow[];
    },
  });

  const friendCode = account.data?.friendCode ?? "";
  const inviteUrl = useMemo(() => {
    if (!friendCode) return "";
    const origin = typeof window === "undefined" ? "" : window.location.origin;
    return `${origin}/auth?mode=signup&friend=${friendCode}`;
  }, [friendCode]);

  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    if (!inviteUrl) return;
    let alive = true;
    QRCode.toDataURL(inviteUrl, {
      width: 320,
      margin: 1,
      color: { dark: "#0d0f14", light: "#ffffff" },
    })
      .then((url) => {
        if (alive) setQr(url);
      })
      .catch(() => setQr(null));
    return () => {
      alive = false;
    };
  }, [inviteUrl]);

  const accepted = (friends.data ?? []).filter((f) => f.status === "accepted");
  const incoming = (friends.data ?? []).filter(
    (f) => f.status === "pending" && f.direction === "incoming",
  );
  const outgoing = (friends.data ?? []).filter(
    (f) => f.status === "pending" && f.direction === "outgoing",
  );

  return (
    <div className="mx-auto max-w-lg px-4 pb-28 pt-7">
      <header>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-data text-[0.6rem] font-bold uppercase text-accent">
              Spotter network // Online
            </p>
            <h1 className="mt-1 font-display text-3xl font-bold uppercase">Profile</h1>
          </div>
          <NotificationBell className="mt-1 shrink-0" />
        </div>
        <p className="mt-1 font-data text-[0.7rem] text-muted-foreground">
          Your account, your friend code, and the spotters you swap cards with.
        </p>
      </header>

      <AccountSection
        email={account.data?.email ?? ""}
        displayName={account.data?.displayName ?? ""}
        loading={account.isLoading}
        onSaved={() => queryClient.invalidateQueries({ queryKey: ["account"] })}
      />

      <FriendCodeSection code={friendCode} inviteUrl={inviteUrl} qr={qr} />

      <AddFriendSection
        onAdded={() => {
          void queryClient.invalidateQueries({ queryKey: ["friends"] });
        }}
      />

      <section className="mt-6 space-y-4">
        <FriendList
          title="Friend requests"
          rows={incoming}
          empty="No one is waiting on you."
          showActions
          collapsible
        />
        <FriendList
          title="Friends"
          rows={accepted}
          empty="No friends yet — share your code above."
          collapsible
        />
        <FriendList
          title="Requests you sent"
          rows={outgoing}
          empty="No pending invites."
          collapsible
        />
      </section>

      <AutodexReviewLink />

      <button
        type="button"
        onClick={async () => {
          await supabase.auth.signOut();
          queryClient.clear();
          await router.navigate({ to: "/auth", search: { mode: "signin" } });
        }}
        className="tech-button mt-8 flex w-full items-center justify-center gap-2 border border-border py-3 text-[0.65rem] text-muted-foreground"
      >
        <LogOut className="size-4" aria-hidden="true" />
        Sign out
      </button>

      <DeleteAccountSection
        onDeleted={async () => {
          await supabase.auth.signOut();
          queryClient.clear();
          await router.navigate({ to: "/auth", search: { mode: "signin" } });
        }}
      />
    </div>
  );
}

function DeleteAccountSection({ onDeleted }: { onDeleted: () => Promise<void> }) {
  const [confirming, setConfirming] = useState(false);
  const [phrase, setPhrase] = useState("");

  const del = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("delete_my_account" as never);
      if (error) throw new Error(error.message);
      if (data !== "deleted") throw new Error("Couldn't delete the account — try again");
    },
    onSuccess: async () => {
      toast.success("Account deleted — thanks for spotting with us");
      await onDeleted();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-md py-3 font-data text-[0.65rem] uppercase tracking-[0.16em] text-destructive/80"
      >
        <Trash2 className="size-4" aria-hidden="true" />
        Delete account
      </button>
    );
  }

  return (
    <section className="tech-panel mt-4 border-destructive/50 p-4">
      <h2 className="flex items-center gap-2 font-data text-sm font-bold uppercase text-destructive">
        <TriangleAlert className="size-4" aria-hidden="true" />
        Delete account?
      </h2>
      <p className="mt-2 text-xs text-muted-foreground">
        This permanently removes your garage, photos, friends, trades and clan membership. There is
        no undo. Type <span className="font-data font-bold text-destructive">DELETE</span> to
        confirm.
      </p>
      <input
        value={phrase}
        onChange={(event) => setPhrase(event.target.value.toUpperCase())}
        placeholder="Type DELETE"
        autoCapitalize="characters"
        spellCheck={false}
        className="mt-3 w-full rounded-md border border-destructive/50 bg-background px-3 py-2.5 font-data text-sm outline-none focus:border-destructive"
      />
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => {
            setConfirming(false);
            setPhrase("");
          }}
          className="tech-button flex-1 border border-border py-3 text-[0.65rem] text-muted-foreground"
        >
          Keep my account
        </button>
        <button
          type="button"
          disabled={phrase.trim() !== "DELETE" || del.isPending}
          onClick={() => del.mutate()}
          className="tech-button flex flex-1 items-center justify-center gap-2 bg-destructive py-3 text-[0.65rem] text-destructive-foreground disabled:opacity-50"
        >
          <Trash2 className="size-4" aria-hidden="true" />
          {del.isPending ? "Deleting…" : "Delete forever"}
        </button>
      </div>
    </section>
  );
}

function AccountSection({
  email,
  displayName,
  loading,
  onSaved,
}: {
  email: string;
  displayName: string;
  loading: boolean;
  onSaved: () => void;
}) {
  const [name, setName] = useState(displayName);
  const [nextEmail, setNextEmail] = useState(email);
  const [open, setOpen] = useState(false);
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    setName(displayName);
  }, [displayName]);
  useEffect(() => {
    setNextEmail(email);
  }, [email]);

  // When leaving the profile page, collapse the account panel — but only if it was open.
  useEffect(() => {
    return () => {
      if (openRef.current) setOpen(false);
    };
  }, []);

  const save = useMutation({
    mutationFn: async () => {
      const trimmed = name.trim();
      if (trimmed.length < 2) throw new Error("Pick a username with at least 2 characters");
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error("Not signed in");

      if (trimmed.toLowerCase() !== displayName.trim().toLowerCase()) {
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
        .eq("id", userData.user.id);
      if (error) {
        if (error.code === "23505") throw new Error("That username is taken — try another");
        throw error;
      }

      // Keep the auth account's display name in sync so it stays correct everywhere.
      if (trimmed !== displayName.trim()) {
        await supabase.auth.updateUser({ data: { display_name: trimmed } });
      }

      let emailChanged = false;
      if (nextEmail.trim() && nextEmail.trim().toLowerCase() !== email.toLowerCase()) {
        const { error: emailError } = await supabase.auth.updateUser({ email: nextEmail.trim() });
        if (emailError) throw emailError;
        emailChanged = true;
      }
      return { emailChanged };
    },
    onSuccess: ({ emailChanged }) => {
      toast.success(
        emailChanged ? "Saved — check your new inbox to confirm the address" : "Profile saved",
      );
      onSaved();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <section className="tech-panel mt-6 p-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2"
      >
        <h2 className="font-data text-sm font-bold uppercase text-accent">01 // Account</h2>
        <ChevronDown
          className={cn(
            "size-4 text-muted-foreground transition-transform duration-200",
            open && "rotate-180",
          )}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div className="mt-3 space-y-3">
          <label className="block">
            <span className="text-[0.65rem] uppercase tracking-[0.16em] text-muted-foreground">
              Username — change it anytime
            </span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={loading}
              placeholder="Spotter name"
              className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2.5 font-data text-sm outline-none focus:border-primary"
            />
          </label>
          <label className="block">
            <span className="text-[0.65rem] uppercase tracking-[0.16em] text-muted-foreground">
              Email
            </span>
            <input
              value={nextEmail}
              onChange={(event) => setNextEmail(event.target.value)}
              type="email"
              autoComplete="email"
              disabled={loading}
              className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2.5 font-data text-sm outline-none focus:border-primary"
            />
          </label>
          <p className="text-[0.65rem] text-muted-foreground">
            Changing your email sends a confirmation link to the new address.
          </p>
          <button
            type="button"
            onClick={() => save.mutate()}
            disabled={save.isPending || loading}
            className="tech-button w-full bg-primary py-3 text-[0.65rem] text-primary-foreground disabled:opacity-60"
          >
            {save.isPending ? "Saving…" : "Save changes"}
          </button>
        </div>
      )}
    </section>
  );
}

function FriendCodeSection({
  code,
  inviteUrl,
  qr,
}: {
  code: string;
  inviteUrl: string;
  qr: string | null;
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success("Friend code copied");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy — long-press the code instead");
    }
  };

  const share = async () => {
    const message = `Add me on Cardex — my friend code is ${code}. ${inviteUrl}`;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: "Cardex friend code", text: message, url: inviteUrl });
        return;
      } catch {
        // user dismissed the share sheet
      }
    }
    window.location.href = `sms:?&body=${encodeURIComponent(message)}`;
  };

  return (
    <section className="tech-panel mt-6 p-4">
      <h2 className="font-data text-sm font-bold uppercase text-accent">02 // Friend signal</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Share this code or let them scan the square.
      </p>

      <button
        type="button"
        onClick={copy}
        disabled={!code}
        className="mt-3 flex w-full items-center justify-between gap-3 rounded-md border border-primary/40 bg-background px-4 py-3 text-left"
      >
        <span className="font-data text-xl font-bold text-primary">{code || "········"}</span>
        {copied ? (
          <Check className="size-5 text-primary" aria-hidden="true" />
        ) : (
          <Copy className="size-5 text-muted-foreground" aria-hidden="true" />
        )}
        <span className="sr-only">Copy your friend code</span>
      </button>

      <div className="mt-4 flex justify-center">
        {qr ? (
          <img
            src={qr}
            alt="QR code holding your Cardex friend invite link"
            className="size-44 rounded-xl border border-border bg-white p-2"
          />
        ) : (
          <div className="size-44 animate-pulse rounded-xl border border-border bg-secondary" />
        )}
      </div>

      <button
        type="button"
        onClick={share}
        disabled={!code}
        className="tech-button mt-4 flex w-full items-center justify-center gap-2 bg-secondary py-3 text-[0.65rem]"
      >
        <Share2 className="size-4" aria-hidden="true" />
        Share via text or link
      </button>
    </section>
  );
}

function AddFriendSection({ onAdded }: { onAdded: () => void }) {
  const [code, setCode] = useState("");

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
      onAdded();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <section className="tech-panel mt-6 p-4">
      <h2 className="font-data text-sm font-bold uppercase text-accent">03 // Enter friend code</h2>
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
          placeholder="ABCD2345"
          autoCapitalize="characters"
          spellCheck={false}
          className="flex-1 rounded-md border border-border bg-background px-3 py-2.5 font-data text-sm outline-none focus:border-primary"
        />
        <button
          type="submit"
          disabled={add.isPending}
          className="tech-button flex items-center gap-2 bg-primary px-4 text-[0.65rem] text-primary-foreground disabled:opacity-60"
        >
          <UserPlus className="size-4" aria-hidden="true" />
          {add.isPending ? "Adding…" : "Add"}
        </button>
      </form>
    </section>
  );
}

function FriendList({
  title,
  rows,
  empty,
  showActions = false,
  collapsible = false,
}: {
  title: string;
  rows: FriendRow[];
  empty: string;
  showActions?: boolean;
  collapsible?: boolean;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const openRef = useRef(open);
  openRef.current = open;

  // When leaving the profile page, collapse the list — but only if it was open.
  useEffect(() => {
    return () => {
      if (openRef.current) setOpen(false);
    };
  }, []);

  const respond = useMutation({
    mutationFn: async (vars: { friendId: string; accept: boolean }) => {
      const { error } = await supabase.rpc("respond_to_friend_request", {
        _friend_id: vars.friendId,
        _accept: vars.accept,
      });
      if (error) throw new Error(error.message);
      return vars.accept;
    },
    onSuccess: (accepted) => {
      toast.success(accepted ? "Friend added" : "Request removed");
      void queryClient.invalidateQueries({ queryKey: ["friends"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="tech-panel p-4">
      {collapsible ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex w-full items-center justify-between gap-2"
        >
          <h2 className="font-data text-sm font-bold uppercase">
            {title}
            <span className="ml-2 text-[0.65rem] font-bold text-muted-foreground">
              ({rows.length})
            </span>
          </h2>
          <ChevronDown
            className={cn(
              "size-4 text-muted-foreground transition-transform duration-200",
              open && "rotate-180",
            )}
            aria-hidden="true"
          />
        </button>
      ) : (
        <h2 className="font-data text-sm font-bold uppercase">{title}</h2>
      )}
      {collapsible && !open ? null : rows.length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {rows.map((row) => (
            <li
              key={row.friend_id}
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold">
                  {row.display_name || "Spotter"}
                </p>
                <p className="text-[0.65rem] uppercase tracking-[0.14em] text-muted-foreground">
                  {row.friend_code}
                </p>
              </div>
              {showActions && (
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => respond.mutate({ friendId: row.friend_id, accept: true })}
                    className="rounded-lg bg-primary p-2 text-primary-foreground"
                    aria-label={`Accept ${row.display_name || "spotter"}`}
                  >
                    <Check className="size-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => respond.mutate({ friendId: row.friend_id, accept: false })}
                    className={cn("rounded-lg border border-border p-2 text-muted-foreground")}
                    aria-label={`Decline ${row.display_name || "spotter"}`}
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Only reviewers see the AutoDex approval queue. */
function AutodexReviewLink() {
  const submissions = useQuery({
    queryKey: ["car-submissions", "badge"],
    queryFn: () => listCarSubmissions(),
  });
  if (!submissions.data?.isReviewer) return null;
  const pending = submissions.data.items.filter((item) => item.status === "pending").length;

  return (
    <Link
      to="/autodex-review"
      className="tech-panel mt-6 flex items-center justify-between gap-3 p-4"
    >
      <span>
        <span className="block font-display text-sm font-bold uppercase tracking-[0.14em]">
          AutoDex review
        </span>
        <span className="block font-data text-[0.6rem] uppercase text-muted-foreground">
          Approve researched cars before they join the library
        </span>
      </span>
      <span className="font-display text-lg font-bold text-primary">{pending}</span>
    </Link>
  );
}
