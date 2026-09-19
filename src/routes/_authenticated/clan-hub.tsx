import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeftRight,
  Bell,
  Camera,
  Check,
  Copy,
  Crown,
  Lock,
  MessageSquare,
  Send,
  Settings,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Trophy,
  UserMinus,
  UserPlus,
  X,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { PhotoCarousel } from "@/components/PhotoCarousel";
import { SpotterProfileSheet } from "@/components/SpotterProfileSheet";
import { ReactionBar } from "@/components/ReactionBar";
import { useReactions } from "@/lib/reactions";
import { cancelTradeOffer, createTradeOffer, respondToTradeOffer } from "@/lib/trade.functions";
import { hasBannedLanguage } from "@/lib/moderation";
import { getSharedSpot } from "@/lib/spots.functions";
import { ClanCrest } from "@/components/ClanCrest";
import { cn } from "@/lib/utils";
import type { ClanOverview, ClanRequest } from "@/lib/clanTypes";

const NoClanPanel = lazy(() =>
  import("@/components/clan/NoClanPanel").then((m) => ({ default: m.NoClanPanel })),
);
const ClanSettingsPanel = lazy(() =>
  import("@/components/clan/ClanSettingsPanel").then((m) => ({ default: m.ClanSettingsPanel })),
);

export const Route = createFileRoute("/_authenticated/clan-hub")({
  head: () => ({
    meta: [
      { title: "Clan Chat & Feed — Cardex" },
      {
        name: "description",
        content: "Chat with your Cardex clan and watch every car the crew catches land in the log.",
      },
      { property: "og:title", content: "Clan Chat & Feed — Cardex" },
      {
        property: "og:description",
        content: "One live log for clan chat, fresh catches and the crew leaderboard.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ClanHubPage,
});

type MessageRow = {
  id: string;
  user_id: string;
  author_name: string | null;
  role: string | null;
  body: string;
  created_at: string;
};

type ClanCarRow = {
  id: string;
  user_id: string;
  owner_name: string | null;
  make: string | null;
  model: string | null;
  year: string | null;
  rarity: string | null;
  hp: number | null;
  last_spotted_at: string;
};

const RARITY_POINTS: Record<string, number> = {
  common: 10,
  uncommon: 25,
  rare: 60,
  exotic: 120,
  legendary: 250,
};

function pointsFor(rarity: string | null) {
  return RARITY_POINTS[(rarity ?? "common").toLowerCase()] ?? 10;
}

/** leader > coleader > admin > member — used to gate who can delete whose chat messages. */
const CLAN_ROLE_RANK: Record<string, number> = { leader: 4, coleader: 3, admin: 2, member: 1 };
function clanRoleRank(role: string | null | undefined): number {
  return role ? (CLAN_ROLE_RANK[role] ?? 0) : 0;
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function formatTime12Hour(iso: string) {
  const date = new Date(iso);
  let hours = date.getHours();
  const minutes = date.getMinutes();
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${hours}:${minutes.toString().padStart(2, "0")} ${ampm}`;
}

function localDateKey(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function formatDateDivider(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const fmt = (x: Date) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
  const ds = fmt(d);
  if (ds === fmt(today)) return "Today";
  if (ds === fmt(yesterday)) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

const TRADE_TAG = /^\[\[trade:([0-9a-f-]{36})\]\]\s*/i;

function HeaderContent({
  clan,
  onOpenBoard,
  unread = 0,
  onOpenChat,
}: {
  clan: { name: string };
  onOpenBoard: () => void;
  unread?: number;
  onOpenChat?: () => void;
}) {
  return (
    <>
      <ClanCrest
        alt=""
        className="size-11 shrink-0 object-contain drop-shadow-[0_0_14px_var(--clan-primary-glow,rgba(255,0,200,0.35))]"
      />
      <div className="min-w-0 flex-1">
        <p className="font-data text-[0.55rem] font-bold uppercase text-accent">
          Crew channel // Live
        </p>
        <h1 className="truncate font-display text-xl font-bold uppercase">{clan.name}</h1>
      </div>
      {onOpenChat ? (
        <button
          type="button"
          onClick={onOpenChat}
          aria-label={
            unread > 0
              ? `${unread} unread clan messages — jump to the chat`
              : "Jump to the latest chat"
          }
          className="relative flex size-11 shrink-0 items-center justify-center rounded-lg border border-border bg-surface/80 text-foreground transition-colors duration-200 active:scale-[0.97]"
        >
          <Bell className="size-5" aria-hidden="true" />
          {unread > 0 ? (
            <span className="absolute -right-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-primary px-1 font-data text-[0.6rem] font-bold text-primary-foreground shadow-[0_0_10px_var(--primary)]">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </button>
      ) : null}
      <button
        type="button"
        onClick={onOpenBoard}
        className="tech-button flex shrink-0 items-center gap-1.5 bg-primary px-3 py-2.5 text-[0.6rem] text-primary-foreground"
      >
        <Trophy className="size-4" aria-hidden="true" />
        Board
      </button>
    </>
  );
}

function ClanHubPage() {
  const queryClient = useQueryClient();
  const [showBoard, setShowBoard] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [draft, setDraft] = useState("");
  const [meId, setMeId] = useState<string | null>(null);
  const [showTrade, setShowTrade] = useState(false);
  const [tradeWith, setTradeWith] = useState<string | null>(null);
  const [giveIds, setGiveIds] = useState<string[]>([]);
  const [getIds, setGetIds] = useState<string[]>([]);
  const [person, setPerson] = useState<{ id: string; name: string } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{
    id: string;
    author: string;
    body: string;
  } | null>(null);
  const [peekSpotId, setPeekSpotId] = useState<string | null>(null);

  const [memberAction, setMemberAction] = useState<{
    userId: string;
    name: string;
    role: string;
  } | null>(null);
  const [confirmKick, setConfirmKick] = useState(false);
  const [blockReason, setBlockReason] = useState("");
  const logEnd = useRef<HTMLDivElement | null>(null);

  const openPerson = (id: string, name: string) => {
    setConfirmRemove(false);
    setPerson({ id, name });
  };

  const friends = useQuery({
    queryKey: ["friends"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("list_friends");
      if (error) throw error;
      return (data ?? []) as { friend_id: string; status: string; direction: string }[];
    },
  });

  const friendLink = useMemo(() => {
    const map = new Map<string, { status: string; direction: string }>();
    for (const row of friends.data ?? []) {
      map.set(row.friend_id, { status: row.status, direction: row.direction });
    }
    return map;
  }, [friends.data]);

  const addFriend = useMutation({
    mutationFn: async (userId: string) => {
      const { data, error } = await supabase.rpc("add_friend_by_id", { _user_id: userId });
      if (error) throw new Error(error.message);
      const row = (data ?? [])[0] as { outcome?: string } | undefined;
      return row?.outcome ?? "requested";
    },
    onSuccess: (outcome) => {
      const name = person?.name ?? "That spotter";
      toast.success(
        outcome === "accepted"
          ? `You and ${name} are now friends`
          : outcome === "already_friends"
            ? `${name} is already your friend`
            : outcome === "already_pending"
              ? `You already asked ${name}`
              : `Friend request sent to ${name}`,
      );
      setPerson(null);
      void queryClient.invalidateQueries({ queryKey: ["friends"] });
      void queryClient.invalidateQueries({ queryKey: ["feed"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const removeFriend = useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.rpc("respond_to_friend_request", {
        _friend_id: userId,
        _accept: false,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success(`${person?.name ?? "That spotter"} is no longer your friend`);
      setPerson(null);
      setConfirmRemove(false);
      void queryClient.invalidateQueries({ queryKey: ["friends"] });
      void queryClient.invalidateQueries({ queryKey: ["feed"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const acceptFriend = useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.rpc("respond_to_friend_request", {
        _friend_id: userId,
        _accept: true,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success(`You and ${person?.name ?? "that spotter"} are now friends`);
      setPerson(null);
      void queryClient.invalidateQueries({ queryKey: ["friends"] });
      void queryClient.invalidateQueries({ queryKey: ["feed"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const copyCode = (code: string) => {
    void navigator.clipboard
      .writeText(code)
      .then(() => {
        setCopied(true);
        toast.success("Clan code copied");
        setTimeout(() => setCopied(false), 1600);
      })
      .catch(() => toast.error("Couldn't copy the code"));
  };

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => setMeId(data.user?.id ?? null));
  }, []);

  const overview = useQuery({
    queryKey: ["clan"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_clan_overview");
      if (error) throw error;
      return (data ?? { clan: null }) as unknown as ClanOverview;
    },
  });

  const clan = overview.data?.clan ?? null;
  const myRole = overview.data?.myRole;
  const canModerate = myRole === "leader" || myRole === "coleader" || myRole === "admin";

  // Muted members: everyone can read the list, only moderators can change it.
  const blocks = useQuery({
    queryKey: ["clan-blocks"],
    enabled: Boolean(clan),
    queryFn: async () => {
      const { data, error } = await supabase.rpc("list_clan_blocks");
      if (error) throw error;
      return data ?? [];
    },
  });

  const blockedIds = useMemo(
    () => new Set((blocks.data ?? []).map((row) => row.user_id)),
    [blocks.data],
  );
  const iAmBlocked = Boolean(meId && blockedIds.has(meId));

  const messages = useQuery({
    queryKey: ["clan-messages"],
    enabled: Boolean(clan),
    refetchInterval: 10000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("list_clan_messages", { _limit: 120 });
      if (error) throw error;
      return (data ?? []) as unknown as MessageRow[];
    },
  });

  // Emoji reactions on every chat message in the log.
  const messageIds = useMemo(() => (messages.data ?? []).map((row) => row.id), [messages.data]);
  const reactions = useReactions("clan_message", messageIds, meId);

  // Unread tracking: remembered per clan on this device. The bell badge counts
  // other members' messages that arrived after the last time the chat was read.
  const clanReadKey = clan ? `cardex:clan-chat-read:${clan.id}` : null;
  const [lastRead, setLastRead] = useState(0);

  useEffect(() => {
    if (!clanReadKey || typeof window === "undefined") return;
    const raw = window.localStorage.getItem(clanReadKey);
    const parsed = raw ? Number(raw) : NaN;
    // First visit starts "caught up" so old history doesn't show as unread.
    setLastRead(Number.isFinite(parsed) ? parsed : Date.now());
  }, [clanReadKey]);

  const persistRead = (at: number) => {
    setLastRead(at);
    if (clanReadKey && typeof window !== "undefined") {
      window.localStorage.setItem(clanReadKey, String(at));
    }
  };

  const unreadCount = useMemo(() => {
    if (!meId || lastRead === 0) return 0;
    return (messages.data ?? []).filter(
      (row) => row.user_id !== meId && new Date(row.created_at).getTime() > lastRead,
    ).length;
  }, [messages.data, meId, lastRead]);

  // Tapping the bell jumps to the newest message and clears the badge.
  const jumpToChat = () => {
    persistRead(Date.now());
    requestAnimationFrame(() => {
      logEnd.current?.scrollIntoView({ block: "end" });
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" });
    });
  };

  const cars = useQuery({
    queryKey: ["clan-feed"],
    enabled: Boolean(clan),
    refetchInterval: 20000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("clan_cars");
      if (error) throw error;
      return (data ?? []) as unknown as ClanCarRow[];
    },
  });

  // Quick-look popup: full card for whichever caught car was tapped.
  const peek = useQuery({
    queryKey: ["clan-peek", peekSpotId],
    enabled: Boolean(peekSpotId),
    queryFn: () => getSharedSpot({ spotId: peekSpotId! }),
  });

  // Only the two spotters involved in an offer can read it (row-level rules),
  // so this comes back empty for everyone else in the clan.
  const offers = useQuery({
    queryKey: ["clan-trade-offers"],
    enabled: Boolean(clan),
    refetchInterval: 15000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("trade_offers")
        .select("id, from_user_id, to_user_id, status, message");
      if (error) throw error;
      const { data: itemRows } = await supabase
        .from("trade_offer_items")
        .select("offer_id, spot_id, side");
      return { offers: data ?? [], items: itemRows ?? [] };
    },
  });

  const offerById = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        fromUserId: string;
        toUserId: string;
        status: string;
        message: string | null;
        offered: string[];
        requested: string[];
      }
    >();
    for (const row of offers.data?.offers ?? []) {
      map.set(row.id, {
        id: row.id,
        fromUserId: row.from_user_id,
        toUserId: row.to_user_id,
        status: row.status,
        message: row.message,
        offered: [],
        requested: [],
      });
    }
    for (const item of offers.data?.items ?? []) {
      const offer = map.get(item.offer_id);
      if (!offer) continue;
      (item.side === "offered" ? offer.offered : offer.requested).push(item.spot_id);
    }
    return map;
  }, [offers.data]);

  const carLabel = useMemo(() => {
    const map = new Map<string, string>();
    for (const car of cars.data ?? []) {
      map.set(car.id, [car.year, car.make, car.model].filter(Boolean).join(" ") || "A card");
    }
    return map;
  }, [cars.data]);

  const memberName = useMemo(() => {
    const map = new Map<string, string>();
    for (const member of overview.data?.members ?? []) {
      map.set(member.userId, member.displayName || "Spotter");
    }
    return map;
  }, [overview.data?.members]);

  const proposeTrade = useMutation({
    mutationFn: async () => {
      if (!clan || !meId || !tradeWith) throw new Error("Pick a clanmate first");
      if (giveIds.length === 0 && getIds.length === 0) {
        throw new Error("Pick at least one card");
      }
      const result = await createTradeOffer({
        toUserId: tradeWith,
        offeredSpotIds: giveIds,
        requestedSpotIds: getIds,
      });
      const offerId = (result as { offerId?: string }).offerId;
      const partner = memberName.get(tradeWith) ?? "a clanmate";
      const tag = offerId ? `[[trade:${offerId}]] ` : "";
      await supabase.from("clan_messages").insert({
        clan_id: clan.id,
        user_id: meId,
        body: `${tag}Trade offer for ${partner}`,
      });
    },
    onSuccess: () => {
      toast.success("Trade offer sent");
      setShowTrade(false);
      setTradeWith(null);
      setGiveIds([]);
      setGetIds([]);
      void queryClient.invalidateQueries({ queryKey: ["clan-messages"] });
      void queryClient.invalidateQueries({ queryKey: ["clan-trade-offers"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const answerTrade = useMutation({
    mutationFn: async (input: { offerId: string; action: "accept" | "decline" | "cancel" }) => {
      if (input.action === "cancel") {
        await cancelTradeOffer({ offerId: input.offerId });
        return "cancelled";
      }
      await respondToTradeOffer({ offerId: input.offerId, accept: input.action === "accept" });
      return input.action === "accept" ? "accepted" : "declined";
    },
    onSuccess: (outcome) => {
      toast.success(`Trade ${outcome}`);
      void queryClient.invalidateQueries({ queryKey: ["clan-trade-offers"] });
      void queryClient.invalidateQueries({ queryKey: ["clan-feed"] });
      void queryClient.invalidateQueries({ queryKey: ["spots"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const send = useMutation({
    mutationFn: async (body: string) => {
      if (!clan || !meId) throw new Error("Join a clan first");
      if (hasBannedLanguage(body)) throw new Error("That language isn't allowed in chat");
      const { error } = await supabase
        .from("clan_messages")
        .insert({ clan_id: clan.id, user_id: meId, body });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      setDraft("");
      persistRead(Date.now());
      void queryClient.invalidateQueries({ queryKey: ["clan-messages"] });
      setTimeout(() => {
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
      }, 120);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("clan_messages").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Message removed");
      setConfirmDelete(null);
      void queryClient.invalidateQueries({ queryKey: ["clan-messages"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const blockMember = useMutation({
    mutationFn: async (input: { userId: string; reason: string }) => {
      const reason = input.reason.trim();
      const { data, error } = await supabase.rpc(
        "block_clan_member",
        reason ? { _user_id: input.userId, _reason: reason } : { _user_id: input.userId },
      );
      if (error) throw new Error(error.message);
      if (data === "forbidden") throw new Error("You can't mute that member");
      if (data === "not_in_clan") throw new Error("That spotter isn't in the clan");
      if (data === "unauthorized") throw new Error("Sign in again to moderate");
      return data;
    },
    onSuccess: () => {
      toast.success("Member muted in chat");
      setBlockReason("");
      void queryClient.invalidateQueries({ queryKey: ["clan-blocks"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const unblockMember = useMutation({
    mutationFn: async (userId: string) => {
      const { data, error } = await supabase.rpc("unblock_clan_member", { _user_id: userId });
      if (error) throw new Error(error.message);
      if (data === "forbidden") throw new Error("You can't change that");
      return data;
    },
    onSuccess: () => {
      toast.success("Mute lifted");
      void queryClient.invalidateQueries({ queryKey: ["clan-blocks"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const promote = useMutation({
    mutationFn: async (input: { userId: string; role: "admin" | "member" }) => {
      const { data, error } = await supabase.rpc("set_clan_role", {
        _user_id: input.userId,
        _role: input.role,
      });
      if (error) throw new Error(error.message);
      if (data === "forbidden") throw new Error("Only the clan leader can change roles");
      return data;
    },
    onSuccess: () => {
      toast.success("Role updated");
      void queryClient.invalidateQueries({ queryKey: ["clan"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const kickMember = useMutation({
    mutationFn: async (userId: string) => {
      const { data, error } = await supabase.rpc("kick_clan_member", { _user_id: userId });
      if (error) throw new Error(error.message);
      if (data === "forbidden") throw new Error("You can't remove that member");
      return data;
    },
    onSuccess: () => {
      toast.success("Member removed from the clan");
      setMemberAction(null);
      setConfirmKick(false);
      void queryClient.invalidateQueries({ queryKey: ["clan"] });
      void queryClient.invalidateQueries({ queryKey: ["clan-cars"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  // Anyone in the clan can see a pending join request in the chat timeline,
  // but only a promoted member (leader/coleader/admin) can act on it —
  // respond_to_clan_request() enforces that server-side too, this is just
  // the client-side gate for the buttons themselves.
  const canReviewRequests = canModerate;

  const respondRequest = useMutation({
    mutationFn: async (input: { requestId: string; accept: boolean }) => {
      const { data, error } = await supabase.rpc("respond_to_clan_request", {
        _request_id: input.requestId,
        _accept: input.accept,
      });
      if (error) throw new Error(error.message);
      if (data === "forbidden") throw new Error("You don't have permission to do that");
      if (data === "not_found") throw new Error("That request is gone");
      if (data === "already_handled") throw new Error("Already handled");
      if (data === "already_in_clan") throw new Error("That spotter already joined a clan");
      if (data === "clan_full") throw new Error("Clan is full (50 members max)");
      return data as string;
    },
    onSuccess: (outcome) => {
      toast.success(outcome === "accepted" ? "Request accepted" : "Request declined");
      void queryClient.invalidateQueries({ queryKey: ["clan"] });
      void queryClient.invalidateQueries({ queryKey: ["clan-cars"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const timeline = useMemo(() => {
    const chat = (messages.data ?? []).map((row) => ({
      kind: "chat" as const,
      key: `m-${row.id}`,
      at: row.created_at,
      row,
    }));
    const catches = (cars.data ?? []).slice(0, 40).map((row) => ({
      kind: "catch" as const,
      key: `c-${row.id}`,
      at: row.last_spotted_at,
      row,
    }));
    const requests = (overview.data?.requests ?? []).map((row) => ({
      kind: "request" as const,
      key: `r-${row.id}`,
      at: row.createdAt,
      row,
    }));
    return [...chat, ...catches, ...requests].sort(
      (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime(),
    );
  }, [messages.data, cars.data, overview.data?.requests]);

  const timelineWithDividers = useMemo(() => {
    const out: Array<
      | { kind: "day"; key: string; at: string; label: string }
      | { kind: "chat"; key: string; at: string; row: MessageRow }
      | { kind: "catch"; key: string; at: string; row: ClanCarRow }
      | { kind: "request"; key: string; at: string; row: ClanRequest }
    > = [];
    let lastDate = "";
    for (const item of timeline) {
      const dk = localDateKey(item.at);
      if (dk !== lastDate) {
        out.push({ kind: "day", key: `day-${dk}`, at: item.at, label: formatDateDivider(item.at) });
        lastDate = dk;
      }
      out.push(item);
    }
    return out;
  }, [timeline]);

  const board = useMemo(() => {
    const members = overview.data?.members ?? [];
    const totals = new Map<string, { points: number; cars: number }>();
    for (const car of cars.data ?? []) {
      const entry = totals.get(car.user_id) ?? { points: 0, cars: 0 };
      entry.points += pointsFor(car.rarity);
      entry.cars += 1;
      totals.set(car.user_id, entry);
    }
    return members
      .map((member) => {
        const entry = totals.get(member.userId) ?? { points: 0, cars: 0 };
        return { ...member, points: entry.points, catches: entry.cars };
      })
      .sort((a, b) => b.points - a.points || b.catches - a.catches);
  }, [overview.data?.members, cars.data]);

  const clanTrophies = useMemo(
    () => board.reduce((total, member) => total + member.points, 0),
    [board],
  );

  const sawFirstTimeline = useRef(false);
  useEffect(() => {
    const scrollToBottom = () => {
      if (!logEnd.current) return;
      logEnd.current.scrollIntoView({ block: "end" });
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
    };
    scrollToBottom();
    const timeout = setTimeout(scrollToBottom, 80);
    // New arrivals while the chat is on screen count as read straight away;
    // the first load is left unread so the bell shows what came in while away.
    if (sawFirstTimeline.current && document.visibilityState === "visible") {
      persistRead(Date.now());
    } else {
      sawFirstTimeline.current = true;
    }
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeline.length, clanReadKey]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const keepBottom = () => {
      const layoutHeight = document.documentElement.scrollHeight;
      const visibleBottom = window.scrollY + window.innerHeight;
      if (visibleBottom >= layoutHeight - 120) {
        window.scrollTo({ top: layoutHeight, behavior: "instant" });
      }
    };
    viewport.addEventListener("resize", keepBottom);
    return () => viewport.removeEventListener("resize", keepBottom);
  }, []);

  if (overview.isLoading) {
    return (
      <div className="mx-auto max-w-lg px-4 pb-28 pt-7">
        <div className="tech-panel h-56 animate-pulse" />
      </div>
    );
  }

  if (!clan) {
    return (
      <div className="mx-auto max-w-lg px-4 pb-28 pt-7">
        <section className="tech-panel p-5 text-center">
          <MessageSquare className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
          <h1 className="mt-2 font-display text-xl font-bold uppercase">No clan yet</h1>
          <p className="mx-auto mt-1 max-w-xs text-xs text-muted-foreground">
            Join or create a clan to unlock the crew log. You can only be in one clan at a time.
          </p>
        </section>
        <Suspense fallback={<div className="tech-panel mt-4 h-40 animate-pulse" />}>
          <NoClanPanel
            pending={overview.data?.pendingRequests ?? []}
            onChange={() => void queryClient.invalidateQueries({ queryKey: ["clan"] })}
          />
        </Suspense>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-lg flex-col px-4 pb-40">
      {createPortal(
        <header className="fixed inset-x-0 top-0 z-40 border-b border-border/50 bg-background/95 pb-3 pt-[calc(1.75rem+env(safe-area-inset-top))] backdrop-blur supports-[backdrop-filter]:bg-background/80">
          <div className="mx-auto flex max-w-lg items-center gap-2.5 px-4">
            <HeaderContent
              clan={clan}
              onOpenBoard={() => setShowBoard(true)}

              unread={unreadCount}
              onOpenChat={jumpToChat}
            />
          </div>
        </header>,
        document.body,
      )}

      <header
        className="invisible flex items-center gap-2.5 border-b border-border/50 pb-3 pt-[calc(1.75rem+env(safe-area-inset-top))]"
        aria-hidden="true"
      >
        <HeaderContent clan={clan} onOpenBoard={() => {}} />
      </header>

      <ul className="mt-5 flex flex-1 flex-col justify-end space-y-2.5">
        {timeline.length === 0 ? (
          <li className="tech-panel p-5 text-center text-sm text-muted-foreground">
            Nothing here yet — say hello or go catch a car.
          </li>
        ) : null}

        {timelineWithDividers.map((item) => {
          if (item.kind === "day") {
            return (
              <li key={item.key} className="flex justify-center py-2">
                <span className="rounded-full border border-border bg-background/90 px-3 py-1 text-center text-[0.6rem] font-bold uppercase tracking-wide text-muted-foreground backdrop-blur">
                  {item.label}
                </span>
              </li>
            );
          }

          if (item.kind === "catch") {
            return (
              <li
                key={item.key}
                className="rounded-xl border border-accent/40 bg-accent/5 px-3 py-2.5"
              >
                <p className="flex items-center gap-1.5 font-data text-[0.55rem] uppercase text-accent">
                  <Camera className="size-3" aria-hidden="true" />
                  <NameButton
                    id={item.row.user_id}
                    name={item.row.owner_name || "Spotter"}
                    meId={meId}
                    onOpen={openPerson}
                  />{" "}
                  caught a car · {formatTime12Hour(item.at)}
                </p>
                <button
                  type="button"
                  onClick={() => setPeekSpotId(item.row.id)}
                  className="mt-0.5 block w-full rounded-md text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <p className="truncate font-display text-base font-bold uppercase">
                    {item.row.make} {item.row.model}
                  </p>
                  <p className="mt-0.5 font-data text-[0.6rem] uppercase text-muted-foreground">
                    {item.row.year || "—"} · {item.row.rarity || "Common"} · +
                    {pointsFor(item.row.rarity)} pts
                  </p>
                  <p className="mt-1 font-data text-[0.55rem] uppercase tracking-wide text-accent/80">
                    Tap to peek
                  </p>
                </button>
              </li>
            );
          }

          if (item.kind === "request") {
            return (
              <li
                key={item.key}
                className="rounded-xl border border-primary/50 bg-primary/10 px-3 py-2.5"
              >
                <p className="flex items-center gap-1.5 font-data text-[0.55rem] uppercase text-primary">
                  <UserPlus className="size-3" aria-hidden="true" />
                  Join request · {formatTime12Hour(item.at)}
                </p>
                <p className="mt-1 text-sm">
                  <NameButton
                    id={item.row.userId}
                    name={item.row.displayName || "A spotter"}
                    meId={meId}
                    onOpen={openPerson}
                  />{" "}
                  wants to join the clan
                </p>
                {canReviewRequests ? (
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      disabled={respondRequest.isPending}
                      onClick={() =>
                        respondRequest.mutate({ requestId: item.row.id, accept: true })
                      }
                      className="tech-button flex-1 bg-primary px-3 py-2 text-[0.6rem] text-primary-foreground disabled:opacity-50"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      disabled={respondRequest.isPending}
                      onClick={() =>
                        respondRequest.mutate({ requestId: item.row.id, accept: false })
                      }
                      className="tech-button flex-1 border border-border px-3 py-2 text-[0.6rem] text-muted-foreground disabled:opacity-50"
                    >
                      Decline
                    </button>
                  </div>
                ) : (
                  <p className="mt-1 font-data text-[0.55rem] uppercase tracking-wide text-muted-foreground">
                    Waiting on a clan leader to respond
                  </p>
                )}
              </li>
            );
          }

          const tag = TRADE_TAG.exec(item.row.body);
          if (tag) {
            const offer = offerById.get(tag[1]!);
            const author = item.row.author_name || "Spotter";
            if (!offer) {
              return (
                <li
                  key={item.key}
                  className="rounded-xl border border-border bg-background/60 px-3 py-2.5"
                >
                  <p className="flex items-center gap-1.5 font-data text-[0.55rem] uppercase text-muted-foreground">
                    <Lock className="size-3" aria-hidden="true" />
                    Private trade · {formatTime12Hour(item.at)}
                  </p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {author} started a trade. Only the two spotters in it can open it.
                  </p>
                </li>
              );
            }
            const iAmSender = offer.fromUserId === meId;
            const partner =
              memberName.get(iAmSender ? offer.toUserId : offer.fromUserId) ?? "Spotter";
            const label = (ids: string[]) =>
              ids.length === 0
                ? "Nothing"
                : ids.map((id) => carLabel.get(id) ?? "A card").join(", ");
            return (
              <li
                key={item.key}
                className="rounded-xl border border-primary/50 bg-primary/10 px-3 py-2.5"
              >
                <p className="flex items-center gap-1.5 font-data text-[0.55rem] uppercase text-primary">
                  <ArrowLeftRight className="size-3" aria-hidden="true" />
                  Trade with {partner} · {formatTime12Hour(item.at)}
                </p>
                <p className="mt-1 text-sm">
                  <span className="font-data text-[0.55rem] uppercase text-muted-foreground">
                    {iAmSender ? "You give" : `${partner} gives`}:{" "}
                  </span>
                  {label(offer.offered)}
                </p>
                <p className="mt-0.5 text-sm">
                  <span className="font-data text-[0.55rem] uppercase text-muted-foreground">
                    {iAmSender ? "You get" : "You give"}:{" "}
                  </span>
                  {label(offer.requested)}
                </p>
                {offer.status === "pending" ? (
                  <div className="mt-2.5 flex gap-2">
                    {iAmSender ? (
                      <button
                        type="button"
                        disabled={answerTrade.isPending}
                        onClick={() => answerTrade.mutate({ offerId: offer.id, action: "cancel" })}
                        className="tech-button flex-1 border border-border px-3 py-2 text-[0.6rem] text-muted-foreground"
                      >
                        Cancel offer
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={answerTrade.isPending}
                          onClick={() =>
                            answerTrade.mutate({ offerId: offer.id, action: "accept" })
                          }
                          className="tech-button flex-1 bg-primary px-3 py-2 text-[0.6rem] text-primary-foreground"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          disabled={answerTrade.isPending}
                          onClick={() =>
                            answerTrade.mutate({ offerId: offer.id, action: "decline" })
                          }
                          className="tech-button flex-1 border border-border px-3 py-2 text-[0.6rem] text-muted-foreground"
                        >
                          Decline
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <p className="mt-1.5 font-data text-[0.55rem] uppercase text-muted-foreground">
                    {offer.status}
                  </p>
                )}
              </li>
            );
          }

          return (
            <li
              key={item.key}
              className={cn(
                "flex max-w-[85%] flex-col",
                item.row.user_id === meId ? "ml-auto items-end" : "mr-auto items-start",
              )}
            >
              <div
                className={cn(
                  "rounded-2xl border px-3 py-2.5",
                  item.row.user_id === meId
                    ? "rounded-br-sm border-primary/50 bg-primary/15"
                    : "rounded-bl-sm border-border bg-background",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-data text-[0.55rem] uppercase text-muted-foreground">
                    <NameButton
                      id={item.row.user_id}
                      name={item.row.author_name || "Spotter"}
                      meId={meId}
                      onOpen={openPerson}
                    />
                    {item.row.role && item.row.role !== "member" ? ` · ${item.row.role}` : ""} ·{" "}
                    {formatTime12Hour(item.at)}
                  </p>
                  {canModerate &&
                  (item.row.user_id === meId || clanRoleRank(myRole) > clanRoleRank(item.row.role)) ? (
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDelete({
                          id: item.row.id,
                          author: item.row.author_name || "Spotter",
                          body: item.row.body,
                        })
                      }
                      className="shrink-0 text-muted-foreground"
                      aria-label="Delete this message"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm">{item.row.body}</p>
              </div>
              <ReactionBar
                className="mt-1.5"
                align={item.row.user_id === meId ? "right" : "left"}
                groups={reactions.groupsFor(item.row.id)}
                onToggle={(emoji, mine) => reactions.toggle(item.row.id, emoji, mine)}
              />
            </li>
          );
        })}
        <div ref={logEnd} />
      </ul>

      {iAmBlocked
        ? createPortal(
            <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-lg items-center gap-2 border-t border-border bg-background/95 px-4 py-3 backdrop-blur">
              <ShieldOff className="size-4 shrink-0 text-primary" aria-hidden="true" />
              <p className="text-xs text-muted-foreground">
                A clan moderator muted you in chat. You can still watch the log and catches.
              </p>
            </div>,
            document.body,
          )
        : createPortal(
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const body = draft.trim();
                if (!body) return;
                send.mutate(body.slice(0, 400));
              }}
              className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-lg items-end gap-2 border-t border-border bg-background/95 px-4 py-2.5 backdrop-blur"
            >
              <button
                type="button"
                onClick={() => setShowTrade(true)}
                className="tech-button flex size-11 shrink-0 items-center justify-center border border-primary/60 text-primary"
                aria-label="Request a trade"
              >
                <ArrowLeftRight className="size-4" aria-hidden="true" />
              </button>
              <textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
                rows={1}
                placeholder="Talk cars, trades, builds…"
                className="min-h-11 flex-1 resize-none rounded-md border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
              />
              <button
                type="submit"
                disabled={send.isPending || !draft.trim()}
                className="tech-button flex size-11 shrink-0 items-center justify-center bg-primary text-primary-foreground disabled:opacity-50"
                aria-label="Send message"
              >
                <Send className="size-4" aria-hidden="true" />
              </button>
            </form>,
            document.body,
          )}

      {memberAction && canModerate
        ? createPortal(
            (() => {
              const target = memberAction;
              const muted = blockedIds.has(target.userId);
              const targetIsMod =
                target.role === "leader" || target.role === "coleader" || target.role === "admin";
              const canMute = myRole === "leader" || (!targetIsMod && canModerate);
              const canSetRole = myRole === "leader" && target.role !== "leader";
              const canKick =
                target.role !== "leader" && (myRole === "leader" || (!targetIsMod && canModerate));
              const close = () => {
                setMemberAction(null);
                setConfirmKick(false);
              };
              return (
                <div className="fixed inset-0 z-50 flex items-end bg-background/80 backdrop-blur-sm">
                  <button
                    type="button"
                    className="absolute inset-0"
                    aria-label="Close member options"
                    onClick={close}
                  />
                  <section className="tech-panel relative mx-auto w-full max-w-lg rounded-b-none p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-data text-[0.55rem] font-bold uppercase text-accent">
                          {target.role === "leader"
                            ? "Leader"
                            : target.role === "coleader"
                              ? "Co-leader"
                              : target.role === "admin"
                                ? "Admin"
                                : "Member"}
                          {muted ? " · muted" : ""}
                        </p>
                        <h2 className="truncate font-display text-xl font-bold uppercase">
                          {target.name}
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={close}
                        className="shrink-0 rounded-lg border border-border p-2 text-muted-foreground"
                        aria-label="Close member options"
                      >
                        <X className="size-4" aria-hidden="true" />
                      </button>
                    </div>

                    {confirmKick ? (
                      <div className="mt-4">
                        <p className="text-sm text-muted-foreground">
                          Remove {target.name} from the clan? They lose the crew log and can only
                          rejoin with the code.
                        </p>
                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            disabled={kickMember.isPending}
                            onClick={() => kickMember.mutate(target.userId)}
                            className="tech-button flex-1 bg-destructive px-3 py-2.5 text-[0.6rem] text-destructive-foreground disabled:opacity-50"
                          >
                            Yes, remove
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmKick(false)}
                            className="tech-button flex-1 border border-border px-3 py-2.5 text-[0.6rem] text-muted-foreground"
                          >
                            Keep in clan
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            close();
                            setShowBoard(false);
                            openPerson(target.userId, target.name);
                          }}
                          className="tech-button mt-4 flex w-full items-center justify-center gap-2 border border-border px-3 py-2.5 text-[0.6rem] text-muted-foreground"
                        >
                          <Trophy className="size-4" aria-hidden="true" />
                          View profile
                        </button>

                        {canMute && !muted ? (
                          <label className="mt-3 block font-data text-[0.55rem] uppercase text-muted-foreground">
                            Mute reason (optional — shown to them)
                            <input
                              value={blockReason}
                              onChange={(event) => setBlockReason(event.target.value)}
                              maxLength={120}
                              placeholder="Spamming the log"
                              className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm normal-case outline-none focus:border-primary"
                            />
                          </label>
                        ) : null}

                        {canMute ? (
                          <button
                            type="button"
                            disabled={blockMember.isPending || unblockMember.isPending}
                            onClick={() =>
                              muted
                                ? unblockMember.mutate(target.userId)
                                : blockMember.mutate({ userId: target.userId, reason: blockReason })
                            }
                            className={cn(
                              "tech-button mt-2 flex w-full items-center justify-center gap-2 border px-3 py-2.5 text-[0.6rem] disabled:opacity-50",
                              muted
                                ? "border-accent/50 text-accent"
                                : "border-primary/60 text-primary",
                            )}
                          >
                            <ShieldOff className="size-4" aria-hidden="true" />
                            {muted ? "Unmute in chat" : "Mute in chat"}
                          </button>
                        ) : null}

                        {canSetRole ? (
                          <button
                            type="button"
                            disabled={promote.isPending}
                            onClick={() =>
                              promote.mutate({
                                userId: target.userId,
                                role: target.role === "member" ? "admin" : "member",
                              })
                            }
                            className="tech-button mt-2 flex w-full items-center justify-center gap-2 border border-border px-3 py-2.5 text-[0.6rem] text-muted-foreground disabled:opacity-50"
                          >
                            <ShieldCheck className="size-4" aria-hidden="true" />
                            {target.role === "member" ? "Promote to admin" : "Demote to member"}
                          </button>
                        ) : null}

                        {canKick ? (
                          <button
                            type="button"
                            onClick={() => setConfirmKick(true)}
                            className="tech-button mt-2 flex w-full items-center justify-center gap-2 border border-destructive/60 px-3 py-2.5 text-[0.6rem] text-destructive"
                          >
                            <UserMinus className="size-4" aria-hidden="true" />
                            Kick from clan
                          </button>
                        ) : null}

                        {!canMute && !canSetRole && !canKick ? (
                          <p className="mt-3 text-[0.7rem] text-muted-foreground">
                            You don't have permission to moderate this member.
                          </p>
                        ) : null}
                      </>
                    )}
                  </section>
                </div>
              );
            })(),
            document.body,
          )
        : null}

      {peekSpotId
        ? createPortal(
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/85 p-4 backdrop-blur-sm">
              <button
                type="button"
                className="absolute inset-0"
                aria-label="Close quick look"
                onClick={() => setPeekSpotId(null)}
              />
              <section className="tech-panel relative w-full max-w-sm overflow-hidden">
                <button
                  type="button"
                  onClick={() => setPeekSpotId(null)}
                  className="absolute right-3 top-3 z-10 rounded-lg border border-border bg-background/80 p-2 text-muted-foreground backdrop-blur"
                  aria-label="Close quick look"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
                {peek.isLoading ? (
                  <div className="h-72 animate-pulse" />
                ) : !peek.data ? (
                  <p className="p-6 text-center text-sm text-muted-foreground">
                    Couldn't load this card.
                  </p>
                ) : (
                  (() => {
                    const car = peek.data.spot.car;
                    const photos = peek.data.spot.photos.filter((p) => p.url);
                    return (
                      <div>
                        <PhotoCarousel
                          photos={photos.map((p) => p.url)}
                          alt={`${car.make} ${car.model}`}
                          className="h-52 w-full aspect-auto rounded-none border-0"
                        />
                        <div className="p-4">
                          <p className="font-data text-[0.55rem] uppercase text-accent">
                            Caught by {peek.data.ownerName}
                          </p>
                          <h2 className="mt-0.5 font-display text-xl font-bold uppercase leading-tight">
                            {car.make} {car.model}
                          </h2>
                          <p className="mt-0.5 font-data text-[0.6rem] uppercase text-muted-foreground">
                            {car.year || "—"} · {car.rarity} · +{pointsFor(car.rarity)} pts
                            {car.color ? ` · ${car.color}` : ""}
                          </p>
                          {car.mods ? (
                            <p className="mt-1 font-data text-[0.6rem] uppercase text-muted-foreground">
                              Mods: {car.mods}
                            </p>
                          ) : null}
                          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                            <div className="rounded-lg border border-border p-2">
                              <p className="font-data text-[0.5rem] uppercase text-muted-foreground">
                                HP
                              </p>
                              <p className="font-display text-sm font-bold">{car.hp || "—"}</p>
                            </div>
                            <div className="rounded-lg border border-border p-2">
                              <p className="font-data text-[0.5rem] uppercase text-muted-foreground">
                                0-60
                              </p>
                              <p className="font-display text-sm font-bold">
                                {car.zeroToSixty ? `${car.zeroToSixty}s` : "—"}
                              </p>
                            </div>
                            <div className="rounded-lg border border-border p-2">
                              <p className="font-data text-[0.5rem] uppercase text-muted-foreground">
                                Top
                              </p>
                              <p className="font-display text-sm font-bold">
                                {car.topSpeed ? `${car.topSpeed}` : "—"}
                              </p>
                            </div>
                          </div>
                          {photos.length > 1 ? (
                            <div className="mt-3 flex gap-2 overflow-x-auto">
                              {photos.slice(1).map((photo) => (
                                <img
                                  key={photo.id}
                                  src={photo.url!}
                                  alt="Extra catch photo"
                                  className="h-16 w-16 shrink-0 rounded-lg border border-border object-cover"
                                />
                              ))}
                            </div>
                          ) : null}
                          <Link
                            to="/spot/$spotId"
                            params={{ spotId: peekSpotId }}
                            className="tech-button mt-3 block bg-primary px-3 py-2 text-center text-[0.6rem] text-primary-foreground"
                          >
                            Open full card
                          </Link>
                        </div>
                      </div>
                    );
                  })()
                )}
              </section>
            </div>,
            document.body,
          )
        : null}

      {showTrade
        ? createPortal(
            <div className="fixed inset-0 z-50 flex items-end bg-background/85 backdrop-blur-sm">
              <button
                type="button"
                className="absolute inset-0"
                aria-label="Close trade request"
                onClick={() => setShowTrade(false)}
              />
              <section className="tech-panel relative mx-auto w-full max-w-lg rounded-b-none p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase">
                    <ArrowLeftRight className="size-4 text-primary" aria-hidden="true" />
                    Request a trade
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowTrade(false)}
                    className="shrink-0 rounded-lg border border-border p-2 text-muted-foreground"
                    aria-label="Close trade request"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="mt-3 max-h-[62vh] space-y-3 overflow-y-auto">
                  <div>
                    <p className="font-data text-[0.55rem] font-bold uppercase text-accent">
                      Trade with
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {(overview.data?.members ?? [])
                        .filter((member) => member.userId !== meId)
                        .map((member) => (
                          <button
                            key={member.userId}
                            type="button"
                            onClick={() => {
                              setTradeWith(member.userId);
                              setGetIds([]);
                            }}
                            className={cn(
                              "rounded-full border px-3 py-1.5 text-xs",
                              tradeWith === member.userId
                                ? "border-primary bg-primary/20 text-foreground"
                                : "border-border text-muted-foreground",
                            )}
                          >
                            {member.displayName || "Spotter"}
                          </button>
                        ))}
                      {(overview.data?.members ?? []).filter((m) => m.userId !== meId).length ===
                      0 ? (
                        <p className="text-xs text-muted-foreground">
                          You are the only one in this clan right now.
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div>
                    <p className="font-data text-[0.55rem] font-bold uppercase text-accent">
                      Cards you give
                    </p>
                    <CardPicker
                      cars={(cars.data ?? []).filter((car) => car.user_id === meId)}
                      selected={giveIds}
                      onToggle={(id) =>
                        setGiveIds((prev) =>
                          prev.includes(id)
                            ? prev.filter((x) => x !== id)
                            : [...prev, id].slice(0, 12),
                        )
                      }
                      empty="No cards in your garage yet."
                    />
                  </div>

                  <div>
                    <p className="font-data text-[0.55rem] font-bold uppercase text-accent">
                      Cards you want
                    </p>
                    <CardPicker
                      cars={(cars.data ?? []).filter(
                        (car) => tradeWith && car.user_id === tradeWith,
                      )}
                      selected={getIds}
                      onToggle={(id) =>
                        setGetIds((prev) =>
                          prev.includes(id)
                            ? prev.filter((x) => x !== id)
                            : [...prev, id].slice(0, 12),
                        )
                      }
                      empty={tradeWith ? "They have no cards yet." : "Pick a clanmate first."}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  disabled={
                    proposeTrade.isPending ||
                    !tradeWith ||
                    (giveIds.length === 0 && getIds.length === 0)
                  }
                  onClick={() => proposeTrade.mutate()}
                  className="tech-button mt-3 flex w-full items-center justify-center gap-2 bg-primary px-4 py-3 text-[0.65rem] text-primary-foreground disabled:opacity-50"
                >
                  <Send className="size-4" aria-hidden="true" />
                  {getIds.length === 0 && giveIds.length > 0 ? "Send as gift" : "Send trade offer"}
                </button>
                <p className="mt-2 text-[0.65rem] text-muted-foreground">
                  The offer lands in the clan log, but only you and{" "}
                  {tradeWith ? (memberName.get(tradeWith) ?? "your clanmate") : "your clanmate"} can
                  open it.
                </p>
              </section>
            </div>,
            document.body,
          )
        : null}

      {showBoard
        ? createPortal(
            <div className="fixed inset-0 z-50 flex items-end bg-background/80 backdrop-blur-sm">
              <button
                type="button"
                className="absolute inset-0"
                aria-label="Close leaderboard"
                onClick={() => setShowBoard(false)}
              />
              <section className="tech-panel relative mx-auto mb-0 w-full max-w-lg overflow-hidden rounded-b-none p-0 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
                <div className="relative border-b border-border bg-surface/70 px-4 pb-4 pt-5">
                  <button
                    type="button"
                    onClick={() => setShowBoard(false)}
                    className="absolute right-4 top-4 z-10 shrink-0 rounded-lg border border-border bg-background/80 p-2 text-muted-foreground"
                    aria-label="Close leaderboard"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>

                  <div className="flex items-center gap-4 pr-10">
                    <ClanCrest
                      alt={`${clan.name} clan crest`}
                      className="size-24 shrink-0 object-contain drop-shadow-[0_0_18px_var(--primary)]"
                    />
                    <div className="min-w-0 flex-1 text-center">
                      <h2 className="font-display text-2xl font-bold uppercase leading-none">
                        {clan.name}
                      </h2>
                      <p className="mt-2 line-clamp-2 text-xs italic text-primary">
                        {clan.description?.trim() || "Fueled by bad decisions and premium gas."}
                      </p>
                      <button
                        type="button"
                        onClick={() => copyCode(clan.code)}
                        className="mt-2 inline-flex items-center gap-1.5 font-data text-[0.6rem] font-bold uppercase text-muted-foreground"
                      >
                        #{clan.code}
                        {copied ? (
                          <Check className="size-3 text-primary" aria-hidden="true" />
                        ) : (
                          <Copy className="size-3" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 divide-x divide-border border-y border-border bg-background/60 py-3">
                    <div className="flex items-center justify-center gap-2 px-3">
                      <Trophy className="size-5 text-primary" aria-hidden="true" />
                      <div>
                        <p className="font-data text-lg font-bold leading-none text-primary">
                          {clanTrophies.toLocaleString()}
                        </p>
                        <p className="mt-1 font-data text-[0.5rem] uppercase text-muted-foreground">
                          Total trophies
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-center gap-2 px-3">
                      <span className="text-2xl" role="img" aria-label="United States flag">
                        🇺🇸
                      </span>
                      <div>
                        <p className="font-data text-sm font-bold leading-none">United States</p>
                        <p className="mt-1 font-data text-[0.5rem] uppercase text-muted-foreground">
                          Location
                        </p>
                      </div>
                    </div>
                  </div>

                  {myRole === "leader" ? (
                    <button
                      type="button"
                      onClick={() => {
                        setShowBoard(false);
                        setSettingsOpen(true);
                      }}
                      className="tech-button mt-3 flex w-full items-center justify-center gap-2 border border-border px-3 py-2.5 text-[0.6rem] text-muted-foreground"
                    >
                      <Settings className="size-4" aria-hidden="true" />
                      Clan settings
                    </button>
                  ) : null}
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 px-4">
                  <p className="flex items-center gap-1.5 font-data text-[0.6rem] font-bold uppercase text-accent">
                    <Trophy className="size-3.5" aria-hidden="true" />
                    Members
                  </p>
                  <p className="font-data text-[0.55rem] uppercase text-muted-foreground">
                    {board.length} / 50 in clan
                  </p>
                </div>
                <p className="mt-1 px-4 text-[0.65rem] text-muted-foreground">
                  Points come from every card caught — rarer cars are worth more.
                  {canModerate ? " Tap a member for moderation options." : ""}
                </p>
                <ol className="mt-3 max-h-[45vh] space-y-2 overflow-y-auto px-4">
                  {board.map((member, index) => {
                    const isMe = member.userId === meId;
                    const muted = blockedIds.has(member.userId);
                    const roleLabel =
                      member.role === "leader"
                        ? "Leader"
                        : member.role === "coleader"
                          ? "Co-leader"
                          : member.role === "admin"
                            ? "Admin"
                            : "Member";
                    const rowBody = (
                      <>
                        <span className="w-6 shrink-0 font-data text-sm font-bold text-accent">
                          {index + 1}
                        </span>
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-surface/80 font-display text-sm font-bold uppercase">
                          {(member.displayName || "S").trim().charAt(0).toUpperCase()}
                        </span>
                        <span className="min-w-0 flex-1 text-left">
                          <span className="flex items-center gap-1.5 truncate font-display text-sm font-bold">
                            {member.displayName || "Spotter"}
                            {member.role === "leader" ? (
                              <Crown className="size-3 shrink-0 text-primary" aria-hidden="true" />
                            ) : null}
                            {muted ? (
                              <ShieldOff
                                className="size-3 shrink-0 text-destructive"
                                aria-hidden="true"
                              />
                            ) : null}
                          </span>
                          <span className="block font-data text-[0.55rem] uppercase text-muted-foreground">
                            {roleLabel} · {member.catches} card{member.catches === 1 ? "" : "s"}
                            {muted ? " · muted" : ""}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1">
                          <Trophy className="size-3.5 text-primary" aria-hidden="true" />
                          <span className="font-data text-base font-bold text-primary">
                            {member.points}
                          </span>
                        </span>
                      </>
                    );
                    const rowClass = cn(
                      "flex w-full items-center gap-3 rounded-xl border px-3 py-2.5",
                      isMe ? "border-primary/50 bg-primary/10" : "border-border bg-background",
                    );
                    return (
                      <li key={member.userId}>
                        {isMe ? (
                          <div className={rowClass}>{rowBody}</div>
                        ) : (
                          <button
                            type="button"
                            className={rowClass}
                            onClick={() => {
                              if (canModerate) {
                                setConfirmKick(false);
                                setBlockReason("");
                                setMemberAction({
                                  userId: member.userId,
                                  name: member.displayName || "Spotter",
                                  role: member.role,
                                });
                                return;
                              }
                              setShowBoard(false);
                              openPerson(member.userId, member.displayName || "Spotter");
                            }}
                          >
                            {rowBody}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </section>
            </div>,
            document.body,
          )
        : null}

      {confirmDelete
        ? createPortal(
            <div className="fixed inset-0 z-50 flex items-end bg-background/80 p-4 backdrop-blur-sm">
              <section className="tech-panel mx-auto w-full max-w-lg p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-data text-[0.55rem] font-bold uppercase text-destructive">
                      Delete message
                    </p>
                    <h2 className="truncate font-display text-xl font-bold uppercase">
                      {confirmDelete.author}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(null)}
                    className="shrink-0 text-muted-foreground"
                    aria-label="Close"
                  >
                    <X className="size-5" aria-hidden="true" />
                  </button>
                </div>
                <p className="mt-3 line-clamp-3 whitespace-pre-wrap break-words text-sm text-muted-foreground">
                  {confirmDelete.body}
                </p>
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(confirmDelete.id)}
                    className="tech-button flex-1 bg-destructive px-3 py-2.5 text-[0.6rem] text-destructive-foreground"
                  >
                    Yes, delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(null)}
                    className="tech-button flex-1 border border-border px-3 py-2.5 text-[0.6rem] text-muted-foreground"
                  >
                    Keep message
                  </button>
                </div>
              </section>
            </div>,
            document.body,
          )
        : null}

      {person ? (
        <SpotterProfileSheet
          userId={person.id}
          fallbackName={person.name}
          onClose={() => {
            setPerson(null);
            setConfirmRemove(false);
          }}
        >
          {(() => {
            const link = friendLink.get(person.id);
            if (link?.status === "accepted") {
              return confirmRemove ? (
                <div className="mt-4">
                  <p className="text-sm text-muted-foreground">
                    Remove {person.name} as a friend? Their cards leave your home board.
                  </p>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      disabled={removeFriend.isPending}
                      onClick={() => removeFriend.mutate(person.id)}
                      className="tech-button flex-1 bg-destructive px-3 py-2.5 text-[0.6rem] text-destructive-foreground"
                    >
                      Yes, remove
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRemove(false)}
                      className="tech-button flex-1 border border-border px-3 py-2.5 text-[0.6rem] text-muted-foreground"
                    >
                      Keep friend
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmRemove(true)}
                  className="tech-button mt-4 flex w-full items-center justify-center gap-2 border border-destructive/60 px-3 py-2.5 text-[0.6rem] text-destructive"
                >
                  <UserMinus className="size-4" aria-hidden="true" />
                  Remove friend
                </button>
              );
            }
            if (link?.status === "pending" && link.direction === "incoming") {
              return (
                <button
                  type="button"
                  disabled={acceptFriend.isPending}
                  onClick={() => acceptFriend.mutate(person.id)}
                  className="tech-button mt-4 flex w-full items-center justify-center gap-2 bg-primary px-3 py-2.5 text-[0.6rem] text-primary-foreground"
                >
                  <UserPlus className="size-4" aria-hidden="true" />
                  Accept friend request
                </button>
              );
            }
            if (link?.status === "pending") {
              return (
                <p className="mt-4 text-sm text-muted-foreground">
                  Friend request sent — waiting for {person.name} to accept.
                </p>
              );
            }
            return (
              <button
                type="button"
                disabled={addFriend.isPending}
                onClick={() => addFriend.mutate(person.id)}
                className="tech-button mt-4 flex w-full items-center justify-center gap-2 bg-primary px-3 py-2.5 text-[0.6rem] text-primary-foreground"
              >
                <UserPlus className="size-4" aria-hidden="true" />
                Add friend
              </button>
            );
          })()}
        </SpotterProfileSheet>
      ) : null}

      {settingsOpen && clan
        ? createPortal(
            <Suspense fallback={null}>
              <ClanSettingsPanel
                clan={clan}
                isLeader={myRole === "leader"}
                onClose={() => setSettingsOpen(false)}
                onSaved={() => {
                  void queryClient.invalidateQueries({ queryKey: ["clan"] });
                  void queryClient.invalidateQueries({ queryKey: ["clan-theme"] });
                }}
              />
            </Suspense>,
            document.body,
          )
        : null}
    </div>
  );
}

function NameButton({
  id,
  name,
  meId,
  onOpen,
  className,
}: {
  id: string;
  name: string;
  meId: string | null;
  onOpen: (id: string, name: string) => void;
  className?: string;
}) {
  if (!id || id === meId) {
    return <span className={className}>{name}</span>;
  }
  return (
    <button
      type="button"
      onClick={() => onOpen(id, name)}
      className={cn("underline decoration-dotted underline-offset-2", className)}
    >
      {name}
    </button>
  );
}

function CardPicker({
  cars,
  selected,
  onToggle,
  empty,
}: {
  cars: ClanCarRow[];
  selected: string[];
  onToggle: (id: string) => void;
  empty: string;
}) {
  if (cars.length === 0) {
    return <p className="mt-1.5 text-xs text-muted-foreground">{empty}</p>;
  }
  return (
    <ul className="mt-1.5 space-y-1.5">
      {cars.map((car) => {
        const active = selected.includes(car.id);
        return (
          <li key={car.id}>
            <button
              type="button"
              onClick={() => onToggle(car.id)}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left",
                active ? "border-primary bg-primary/15" : "border-border bg-background",
              )}
            >
              <span className="min-w-0">
                <span className="block truncate font-display text-sm font-bold uppercase">
                  {car.make} {car.model}
                </span>
                <span className="block font-data text-[0.55rem] uppercase text-muted-foreground">
                  {car.year || "—"} · {car.rarity || "Common"}
                </span>
              </span>
              {active ? (
                <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />
              ) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
