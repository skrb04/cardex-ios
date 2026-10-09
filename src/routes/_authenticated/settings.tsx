import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import QRCode from "qrcode";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  HelpCircle,
  KeyRound,
  LogOut,
  Mail,
  Share2,
  Shield,
  Trash2,
  TriangleAlert,
  UserPlus,
  X,
} from "lucide-react";

import { listCarSubmissions } from "@/lib/autodex.functions";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { useOnboardingTour } from "@/components/OnboardingTour";
import { PUBLIC_WEB_ORIGIN } from "@/lib/authDeepLink";
import { goBack } from "@/lib/smartBack";

export const Route = createFileRoute("/_authenticated/settings")({
  validateSearch: (search: Record<string, unknown>): { section?: "requests"; friend?: string } => ({
    ...(search["section"] === "requests" ? { section: "requests" as const } : {}),
    ...(typeof search["friend"] === "string" ? { friend: search["friend"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Settings — ApexGarage" },
      {
        name: "description",
        content:
          "Manage your ApexGarage account, share your friend code, and add fellow car spotters.",
      },
      { property: "og:title", content: "Settings — ApexGarage" },
      {
        property: "og:description",
        content: "Manage your account and swap friend codes with other car spotters.",
      },
    ],
  }),
  component: SettingsPage,
});

type FriendRow = {
  friend_id: string;
  display_name: string | null;
  friend_code: string;
  status: string;
  direction: string;
  created_at: string;
};

function SettingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { start: startTour } = useOnboardingTour();
  const { section, friend: pendingFriendCode } = Route.useSearch();

  const account = useQuery({
    queryKey: ["account"],
    queryFn: async () => {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) throw userError ?? new Error("Not signed in");
      const { data: profile, error } = await supabase
        .from("profiles")
        .select("id, display_name, friend_code, two_factor_enabled")
        .eq("id", userData.user.id)
        .maybeSingle();
      if (error) throw error;
      return {
        userId: userData.user.id,
        email: userData.user.email ?? "",
        displayName: profile?.display_name ?? "",
        friendCode: profile?.friend_code ?? "",
        twoFactorEnabled: profile?.two_factor_enabled ?? false,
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
    // Always the public web origin, never window.location.origin -- inside
    // the native app that's `capacitor://localhost`, a real address only
    // inside this app's own WebView and not something Messages/Mail can
    // open at all. This link is meant for someone else to tap, so it has to
    // be a real address regardless of what device or app sent it.
    return `${PUBLIC_WEB_ORIGIN}/auth?mode=signup&friend=${friendCode}`;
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
      <button
        type="button"
        onClick={() => goBack(router, () => router.navigate({ to: "/feed" }))}
        className="inline-flex items-center gap-1.5 font-data text-[0.625rem] font-bold tracking-[0.08em] text-accent uppercase"
      >
        <ArrowLeft className="size-3.5" strokeWidth={2.4} aria-hidden="true" /> Back
      </button>
      <header className="mt-[10px]">
        <h1 className="font-bebas text-[2.25rem] leading-[0.95] tracking-[0.02em] uppercase">
          Settings
        </h1>
        <p className="mt-1 font-data text-[0.59375rem] text-[#9C97B5]">
          Your account, your friend code, and the spotters you swap cards with.
        </p>
      </header>

      {pendingFriendCode && (
        <PendingFriendInviteBanner
          code={pendingFriendCode}
          onDone={() => {
            void queryClient.invalidateQueries({ queryKey: ["friends"] });
            void router.navigate({
              to: "/settings",
              search: { section: "requests" },
              replace: true,
            });
          }}
        />
      )}

      <EmailSection
        email={account.data?.email ?? ""}
        loading={account.isLoading}
        onSaved={() => queryClient.invalidateQueries({ queryKey: ["account"] })}
      />

      <TwoFactorSection
        userId={account.data?.userId ?? ""}
        enabled={account.data?.twoFactorEnabled ?? false}
        loading={account.isLoading}
        onChanged={() => queryClient.invalidateQueries({ queryKey: ["account"] })}
      />

      <FriendCodeSection code={friendCode} inviteUrl={inviteUrl} qr={qr} />

      <AddFriendSection
        onAdded={() => {
          void queryClient.invalidateQueries({ queryKey: ["friends"] });
        }}
      />

      <section className="mt-[10px] space-y-[10px]">
        <FriendList
          title="Friend requests"
          rows={incoming}
          empty="No one is waiting on you."
          showActions
          collapsible
          defaultOpen={section === "requests"}
        />
        <FriendList
          title="Friends"
          rows={accepted}
          empty="No friends yet — share your code above."
          collapsible
          showRemove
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
        onClick={startTour}
        className="tech-panel mt-[10px] flex w-full items-center gap-[11px] border-accent px-[14px] py-3 text-left"
      >
        <HelpCircle className="size-4 text-accent" aria-hidden="true" />
        <span>
          <span className="block font-bebas text-base leading-none tracking-[0.02em] uppercase">
            How it works
          </span>
          <span className="mt-0.5 block font-data text-[0.5625rem] text-[#9C97B5]">
            Replay the quick tutorial
          </span>
        </span>
      </button>

      <div className="mt-[10px] flex gap-[10px]">
        <Link
          to="/privacy"
          className="flex flex-1 items-center justify-center gap-1.5 rounded-[8px] border border-[#2A2735] py-2.5 font-data text-[0.5625rem] font-bold tracking-[0.06em] text-[#9C97B5] uppercase"
        >
          <Shield className="size-3.5" strokeWidth={2.2} aria-hidden="true" />
          Privacy
        </Link>
        <Link
          to="/support"
          className="flex flex-1 items-center justify-center gap-1.5 rounded-[8px] border border-[#2A2735] py-2.5 font-data text-[0.5625rem] font-bold tracking-[0.06em] text-[#9C97B5] uppercase"
        >
          <Mail className="size-3.5" strokeWidth={2.2} aria-hidden="true" />
          Support
        </Link>
      </div>

      <button
        type="button"
        onClick={async () => {
          await supabase.auth.signOut();
          queryClient.clear();
          await router.navigate({ to: "/auth", search: { mode: "signin" } });
        }}
        className="mt-[10px] flex w-full items-center justify-center gap-2 rounded-[8px] border border-[#2A2735] py-3 font-data text-[0.625rem] font-bold tracking-[0.08em] text-[#9C97B5] uppercase"
      >
        <LogOut className="size-3.5" strokeWidth={2.2} aria-hidden="true" />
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
        className="mt-[10px] flex w-full items-center justify-center gap-2 rounded-[8px] py-3 font-data text-[0.625rem] tracking-[0.14em] text-destructive/80 uppercase"
      >
        <Trash2 className="size-4" aria-hidden="true" />
        Delete account
      </button>
    );
  }

  return (
    <section className="tech-panel mt-[10px] border-destructive/50 px-[14px] py-3">
      <h2 className="flex items-center gap-2 font-bebas text-lg leading-none tracking-[0.02em] text-destructive uppercase">
        <TriangleAlert className="size-4" aria-hidden="true" />
        Delete account?
      </h2>
      <p className="mt-2 font-data text-[0.625rem] text-[#9C97B5]">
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
        className="mt-3 w-full rounded-[8px] border border-destructive/50 bg-[#0B0B0E] px-3 py-2.5 font-data text-sm outline-none focus:border-destructive"
      />
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => {
            setConfirming(false);
            setPhrase("");
          }}
          className="flex-1 rounded-[8px] border border-[#2A2735] py-3 font-data text-[0.625rem] text-[#9C97B5] uppercase"
        >
          Keep my account
        </button>
        <button
          type="button"
          disabled={phrase.trim() !== "DELETE" || del.isPending}
          onClick={() => del.mutate()}
          className="flex flex-1 items-center justify-center gap-2 rounded-[8px] bg-destructive py-3 font-data text-[0.625rem] text-destructive-foreground uppercase disabled:opacity-50"
        >
          <Trash2 className="size-4" aria-hidden="true" />
          {del.isPending ? "Deleting…" : "Delete forever"}
        </button>
      </div>
    </section>
  );
}

/** Name now lives on the Profile tab — this panel is email-only. */
function EmailSection({
  email,
  loading,
  onSaved,
}: {
  email: string;
  loading: boolean;
  onSaved: () => void;
}) {
  const [nextEmail, setNextEmail] = useState(email);
  const [open, setOpen] = useState(false);
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    setNextEmail(email);
  }, [email]);

  useEffect(() => {
    return () => {
      if (openRef.current) setOpen(false);
    };
  }, []);

  const save = useMutation({
    mutationFn: async () => {
      if (!nextEmail.trim() || nextEmail.trim().toLowerCase() === email.toLowerCase()) return;
      const { error } = await supabase.auth.updateUser({ email: nextEmail.trim() });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Check your new inbox to confirm the address");
      onSaved();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <section className="tech-panel mt-[10px] px-[14px] py-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2"
      >
        <h2 className="font-data text-[0.65625rem] font-bold tracking-[0.1em] text-accent uppercase">
          01 // Account
        </h2>
        <ChevronDown
          className={cn(
            "size-3.5 text-[#5F5A72] transition-transform duration-200",
            open && "rotate-180",
          )}
          strokeWidth={2.4}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div className="mt-3 space-y-3">
          <label className="block">
            <span className="font-data text-[0.5625rem] tracking-[0.12em] text-[#7A7590] uppercase">
              Email
            </span>
            <input
              value={nextEmail}
              onChange={(event) => setNextEmail(event.target.value)}
              type="email"
              autoComplete="email"
              disabled={loading}
              className="mt-1 w-full rounded-[8px] border border-[#2A2735] bg-[#0B0B0E] px-3 py-2.5 font-data text-sm outline-none focus:border-primary"
            />
          </label>
          <p className="font-data text-[0.5625rem] text-[#9C97B5]">
            Changing your email sends a confirmation link to the new address.
          </p>
          <button
            type="button"
            onClick={() => save.mutate()}
            disabled={save.isPending || loading}
            className="tech-panel flex w-full items-center justify-center border-primary bg-primary py-3 font-bebas text-base tracking-[0.05em] text-primary-foreground uppercase disabled:opacity-60"
          >
            {save.isPending ? "Saving…" : "Save changes"}
          </button>
        </div>
      )}
    </section>
  );
}

function TwoFactorSection({
  userId,
  enabled,
  loading,
  onChanged,
}: {
  userId: string;
  enabled: boolean;
  loading: boolean;
  onChanged: () => void;
}) {
  const toggle = useMutation({
    mutationFn: async (next: boolean) => {
      const { error } = await supabase
        .from("profiles")
        .update({ two_factor_enabled: next })
        .eq("id", userId);
      if (error) throw new Error(error.message);
      return next;
    },
    onSuccess: (next) => {
      toast.success(next ? "Two-step verification is on" : "Two-step verification is off");
      onChanged();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <section className="tech-panel mt-[10px] px-[14px] py-3">
      <div className="flex items-center gap-2.5">
        <KeyRound className="size-4 shrink-0 text-accent" strokeWidth={2.2} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 className="font-bebas text-base leading-none tracking-[0.02em] uppercase">
            Two-step verification
          </h2>
          <p className="mt-1 font-data text-[0.5625rem] text-[#9C97B5]">
            When on, signing in also needs a one-time code sent to your email.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => toggle.mutate(!enabled)}
        disabled={loading || toggle.isPending || !userId}
        className={cn(
          "mt-3 flex w-full items-center justify-center gap-2 rounded-[8px] py-2.5 font-data text-[0.59375rem] font-bold tracking-[0.06em] uppercase disabled:opacity-60",
          enabled ? "border border-[#2A2735] text-[#9C97B5]" : "bg-primary text-primary-foreground",
        )}
      >
        {toggle.isPending ? "Saving…" : enabled ? "Turn off" : "Turn on"}
      </button>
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
    const message = `Add me on ApexGarage — my friend code is ${code}. ${inviteUrl}`;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        // `message` already has inviteUrl in it -- also passing `url` makes
        // iOS treat it as a second, separate shareable item, which is what
        // was showing up as a duplicate link card under the text bubble.
        await navigator.share({ title: "ApexGarage friend code", text: message });
        return;
      } catch {
        // user dismissed the share sheet
      }
    }
    window.location.href = `sms:?&body=${encodeURIComponent(message)}`;
  };

  return (
    <section className="tech-panel mt-[10px] p-[14px]">
      <h2 className="font-data text-[0.65625rem] font-bold tracking-[0.1em] text-accent uppercase">
        02 // Friend signal
      </h2>
      <p className="mt-1 font-data text-[0.59375rem] text-[#9C97B5]">
        Share this code or let them scan the square.
      </p>

      <button
        type="button"
        onClick={copy}
        disabled={!code}
        className="mt-[11px] flex w-full items-center justify-between gap-3 rounded-[8px] border border-primary/40 bg-[#0B0B0E] px-[14px] py-[11px] text-left"
      >
        <span className="font-bebas text-[1.375rem] tracking-[0.06em] text-primary">
          {code || "········"}
        </span>
        {copied ? (
          <Check className="size-5 text-primary" aria-hidden="true" />
        ) : (
          <Copy className="size-5 text-[#9C97B5]" aria-hidden="true" />
        )}
        <span className="sr-only">Copy your friend code</span>
      </button>

      <div className="mt-[11px] flex justify-center">
        {qr ? (
          <img
            src={qr}
            alt="QR code holding your ApexGarage friend invite link"
            className="size-44 rounded-[8px] border border-[#2A2735] bg-white p-2"
          />
        ) : (
          <div className="size-44 animate-pulse rounded-[8px] border border-[#2A2735] bg-secondary" />
        )}
      </div>

      <button
        type="button"
        onClick={share}
        disabled={!code}
        className="mt-[11px] flex w-full items-center justify-center gap-2 rounded-[8px] bg-[#201D2A] py-3 font-data text-[0.59375rem] font-bold tracking-[0.06em] text-foreground uppercase"
      >
        <Share2 className="size-[13px]" strokeWidth={2.2} aria-hidden="true" />
        Share via text or link
      </button>
    </section>
  );
}

const FRIEND_REQUEST_OUTCOME_MESSAGES: Record<string, string> = {
  requested: "Request sent to",
  accepted: "You and",
  already_friends: "already your friend —",
  already_pending: "Still waiting on",
};

/**
 * Shown when a spotter taps someone else's invite link while already signed
 * in -- that link skips straight past the signup form (see auth.tsx), so
 * this is the one place that still actually confirms before spending the
 * code, rather than silently adding a friend with no acknowledgement at all.
 */
function PendingFriendInviteBanner({ code, onDone }: { code: string; onDone: () => void }) {
  const add = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("add_friend_by_code", { _code: code });
      if (error) throw new Error(error.message);
      const row = (data ?? [])[0];
      return { outcome: row?.outcome ?? "requested", name: row?.friend_name ?? "that spotter" };
    },
    onSuccess: ({ outcome, name }) => {
      const prefix = FRIEND_REQUEST_OUTCOME_MESSAGES[outcome] ?? "Request sent to";
      toast.success(
        outcome === "accepted" ? `${prefix} ${name} are now friends` : `${prefix} ${name}`,
      );
      onDone();
    },
    onError: (error: Error) => {
      toast.error(error.message);
      onDone();
    },
  });

  return (
    <section className="tech-panel mt-[10px] border-primary/50 px-[14px] py-3">
      <h2 className="font-data text-[0.65625rem] font-bold tracking-[0.1em] text-primary uppercase">
        Friend invite
      </h2>
      <p className="mt-1 font-data text-[0.6875rem] text-[#C8C4D9]">
        You followed an invite link with friend code{" "}
        <strong className="text-foreground">{code}</strong>. Add them?
      </p>
      <div className="mt-[9px] flex gap-2">
        <button
          type="button"
          onClick={() => add.mutate()}
          disabled={add.isPending}
          className="flex-1 rounded-[8px] bg-primary py-2.5 font-data text-[0.59375rem] font-bold tracking-[0.06em] text-primary-foreground uppercase disabled:opacity-60"
        >
          {add.isPending ? "Adding…" : "Add friend"}
        </button>
        <button
          type="button"
          onClick={onDone}
          disabled={add.isPending}
          className="flex-1 rounded-[8px] bg-[#201D2A] py-2.5 font-data text-[0.59375rem] font-bold tracking-[0.06em] text-foreground uppercase disabled:opacity-60"
        >
          Not now
        </button>
      </div>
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
    <section className="tech-panel mt-[10px] px-[14px] py-3">
      <h2 className="font-data text-[0.65625rem] font-bold tracking-[0.1em] text-accent uppercase">
        03 // Enter friend code
      </h2>
      <form
        className="mt-[9px] flex gap-2"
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
          className="h-[38px] flex-1 rounded-[8px] border border-[#2A2735] bg-[#0B0B0E] px-3 font-data text-sm outline-none focus:border-primary"
        />
        <button
          type="submit"
          disabled={add.isPending}
          className="flex h-[38px] items-center justify-center gap-2 rounded-[8px] bg-primary px-4 font-data text-[0.59375rem] font-bold text-primary-foreground uppercase disabled:opacity-60"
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
  showRemove = false,
  collapsible = false,
  defaultOpen = false,
}: {
  title: string;
  rows: FriendRow[];
  empty: string;
  showActions?: boolean;
  /** Lets an already-accepted friend be removed, with an inline confirm step. */
  showRemove?: boolean;
  collapsible?: boolean;
  /** Opens (and scrolls into view) on mount — used to deep-link here from a friend-request notification. */
  defaultOpen?: boolean;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(defaultOpen);
  const openRef = useRef(open);
  openRef.current = open;
  const containerRef = useRef<HTMLDivElement>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (openRef.current) setOpen(false);
    };
  }, []);

  useEffect(() => {
    if (defaultOpen) containerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [defaultOpen]);

  const respond = useMutation({
    mutationFn: async (vars: { friendId: string; accept: boolean; removing?: boolean }) => {
      const { error } = await supabase.rpc("respond_to_friend_request", {
        _friend_id: vars.friendId,
        _accept: vars.accept,
      });
      if (error) throw new Error(error.message);
      return vars;
    },
    onSuccess: ({ accept, removing }) => {
      toast.success(accept ? "Friend added" : removing ? "Friend removed" : "Request removed");
      setConfirmRemoveId(null);
      void queryClient.invalidateQueries({ queryKey: ["friends"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div ref={containerRef} className="tech-panel px-[14px] py-3">
      {collapsible ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex w-full items-center justify-between gap-2"
        >
          <h2 className="font-data text-[0.65625rem] font-bold tracking-[0.06em] uppercase">
            {title} <span className="text-[#5F5A72]">({rows.length})</span>
          </h2>
          <ChevronDown
            className={cn(
              "size-3.5 text-[#5F5A72] transition-transform duration-200",
              open && "rotate-180",
            )}
            strokeWidth={2.4}
            aria-hidden="true"
          />
        </button>
      ) : (
        <h2 className="font-data text-[0.65625rem] font-bold tracking-[0.06em] uppercase">
          {title}
        </h2>
      )}
      {collapsible && !open ? null : rows.length === 0 ? (
        <p className="mt-2 font-data text-[0.5625rem] text-[#9C97B5]">{empty}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {rows.map((row) =>
            showRemove && confirmRemoveId === row.friend_id ? (
              <li
                key={row.friend_id}
                className="flex items-center justify-between gap-3 rounded-[8px] border border-destructive/50 bg-[#0B0B0E] px-3 py-2.5"
              >
                <p className="min-w-0 truncate font-data text-[0.6rem] uppercase text-[#9C97B5]">
                  Remove {row.display_name || "this spotter"}?
                </p>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      respond.mutate({ friendId: row.friend_id, accept: false, removing: true })
                    }
                    disabled={respond.isPending}
                    className="rounded-[8px] bg-destructive px-3 py-2 font-data text-[0.6rem] font-bold uppercase text-destructive-foreground disabled:opacity-60"
                  >
                    Remove
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRemoveId(null)}
                    className="rounded-[8px] border border-[#2A2735] px-3 py-2 font-data text-[0.6rem] font-bold uppercase text-[#9C97B5]"
                  >
                    Cancel
                  </button>
                </div>
              </li>
            ) : (
              <li
                key={row.friend_id}
                className="flex items-center justify-between gap-3 rounded-[8px] border border-[#2A2735] bg-[#0B0B0E] px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate font-bebas text-base leading-none tracking-[0.01em] uppercase">
                    {row.display_name || "Spotter"}
                  </p>
                  <p className="mt-1 font-data text-[0.55rem] tracking-[0.1em] text-[#7A7590] uppercase">
                    {row.friend_code}
                  </p>
                </div>
                {showActions && (
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => respond.mutate({ friendId: row.friend_id, accept: true })}
                      className="rounded-[8px] bg-primary p-2 text-primary-foreground"
                      aria-label={`Accept ${row.display_name || "spotter"}`}
                    >
                      <Check className="size-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => respond.mutate({ friendId: row.friend_id, accept: false })}
                      className="rounded-[8px] border border-[#2A2735] p-2 text-[#9C97B5]"
                      aria-label={`Decline ${row.display_name || "spotter"}`}
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                )}
                {showRemove && (
                  <button
                    type="button"
                    onClick={() => setConfirmRemoveId(row.friend_id)}
                    className="shrink-0 rounded-[8px] border border-[#2A2735] p-2 text-[#9C97B5]"
                    aria-label={`Remove ${row.display_name || "spotter"}`}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                )}
              </li>
            ),
          )}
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
      className="tech-panel mt-[10px] flex items-center justify-between gap-3 px-[14px] py-3"
    >
      <span>
        <span className="block font-bebas text-base leading-none tracking-[0.02em] uppercase">
          AutoDex review
        </span>
        <span className="mt-0.5 block font-data text-[0.5625rem] text-[#9C97B5] uppercase">
          Approve researched cars before they join the library
        </span>
      </span>
      <span className="font-bebas text-xl text-primary">{pending}</span>
    </Link>
  );
}
