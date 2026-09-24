import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Capacitor } from "@capacitor/core";
import {
  ArrowLeft,
  Bell,
  BellRing,
  Camera,
  Check,
  Crown,
  Handshake,
  Trophy,
  UserPlus,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { useNotifications } from "@/hooks/useNotifications";
import {
  dismissNotification,
  enablePopups,
  markAllRead,
  popupState,
  syncSeenNow,
  type PermissionState,
} from "@/lib/notifications";
import { nativePushPermissionState } from "@/lib/pushNotifications";
import { goBack } from "@/lib/smartBack";
import { cn } from "@/lib/utils";

const IS_NATIVE = Capacitor.isNativePlatform();

export const Route = createFileRoute("/_authenticated/alerts")({
  head: () => ({
    meta: [
      { title: "Alerts — ApexGarage" },
      {
        name: "description",
        content:
          "Friend requests, trade offers and the daily Car of the Day pick, all in one place.",
      },
      { property: "og:title", content: "Alerts — ApexGarage" },
      {
        property: "og:description",
        content: "Friend requests, trade offers and the daily Car of the Day pick.",
      },
    ],
  }),
  component: AlertsPage,
});

const icons: Record<string, typeof Bell> = {
  friend_request: UserPlus,
  friend_accepted: UserPlus,
  trade_offer: Handshake,
  trade_accepted: Handshake,
  trade_declined: Handshake,
  car_of_the_day: Trophy,
  friend_catch: Camera,
  crown_taken: Crown,
};

const CHIP_STYLES = {
  primary: "border-primary bg-primary/15 text-primary",
  accent: "border-accent bg-accent/15 text-accent",
  legendary: "border-rarity-legendary bg-rarity-legendary/15 text-rarity-legendary",
  uncommon: "border-rarity-uncommon bg-rarity-uncommon/15 text-rarity-uncommon",
} as const;

const kindChip: Record<string, keyof typeof CHIP_STYLES> = {
  friend_request: "uncommon",
  friend_accepted: "uncommon",
  trade_offer: "primary",
  trade_accepted: "primary",
  trade_declined: "primary",
  car_of_the_day: "primary",
  friend_catch: "accent",
  crown_taken: "legendary",
};

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function AlertsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { items, isLoading } = useNotifications();
  const [permission, setPermission] = useState<PermissionState>("default");
  const [nativePush, setNativePush] = useState<"granted" | "denied" | "prompt" | null>(null);

  useEffect(() => {
    if (IS_NATIVE) {
      void nativePushPermissionState().then(setNativePush);
    } else {
      setPermission(popupState());
    }
  }, []);

  // opening this screen counts as seeing everything
  useEffect(() => {
    if (!items.length) return;
    syncSeenNow(items);
    if (items.some((n) => !n.readAt)) {
      void markAllRead().then(() => queryClient.invalidateQueries({ queryKey: ["notifications"] }));
    }
  }, [items, queryClient]);

  const askForPopups = async () => {
    const result = await enablePopups();
    setPermission(result);
    if (result === "granted")
      toast.success("Pop-ups on", { description: "You'll get a pop-up when something happens." });
    else if (result === "denied")
      toast.error("Pop-ups blocked", {
        description: "Turn notifications back on for this site in your browser settings.",
      });
    else if (result === "in-iframe")
      toast("Open the app in its own tab", {
        description:
          "Pop-ups only work outside the preview window — add ApexGarage to your home screen for the best result.",
      });
    else if (result === "unsupported")
      toast("Not supported here", {
        description: "This browser can't show pop-ups. Alerts still show up on this screen.",
      });
  };

  const remove = async (id: string) => {
    await dismissNotification(id);
    void queryClient.invalidateQueries({ queryKey: ["notifications"] });
  };

  return (
    <main className="px-4 pt-7 pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
      <button
        type="button"
        onClick={() => goBack(router, () => router.navigate({ to: "/feed" }))}
        className="inline-flex items-center gap-2 font-data text-[0.65rem] font-bold uppercase text-accent"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Back
      </button>
      <h1 className="mt-4 font-bebas text-4xl uppercase leading-none">Alerts</h1>

      {IS_NATIVE ? (
        nativePush === "denied" ? (
          <p className="tech-panel mt-5 flex items-start gap-3 border-primary px-4 py-3 shadow-[0_0_14px_-4px_var(--primary)]">
            <BellRing className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
            <span className="flex-1">
              <span className="block font-bebas text-base uppercase leading-none">
                Push notifications are off
              </span>
              <span className="mt-1 block font-data text-[0.65rem] text-muted-foreground">
                Turn them on in iPhone Settings → Notifications → ApexGarage to get alerts when the
                app isn't open.
              </span>
            </span>
          </p>
        ) : nativePush === "granted" ? (
          <p className="mt-5 flex items-center gap-2 font-data text-[0.65rem] uppercase text-accent">
            <Check className="size-4" aria-hidden="true" /> Push notifications are on
          </p>
        ) : null
      ) : permission !== "granted" ? (
        <button
          type="button"
          onClick={() => void askForPopups()}
          className="tech-panel mt-5 flex w-full items-center gap-3 border-primary px-4 py-3 text-left shadow-[0_0_14px_-4px_var(--primary)]"
        >
          <BellRing className="size-5 text-primary" aria-hidden="true" />
          <span className="flex-1">
            <span className="block font-bebas text-base uppercase leading-none">
              Turn on pop-ups
            </span>
            <span className="block font-data text-[0.65rem] text-muted-foreground">
              Get a pop-up on your phone for friend requests, trades and the daily pick.
            </span>
          </span>
        </button>
      ) : (
        <p className="mt-5 flex items-center gap-2 font-data text-[0.65rem] uppercase text-accent">
          <Check className="size-4" aria-hidden="true" /> Pop-ups are on
        </p>
      )}

      <section className="mt-6 space-y-3">
        {isLoading && items.length === 0 ? (
          <p className="font-data text-[0.7rem] text-muted-foreground">Loading your alerts…</p>
        ) : items.length === 0 ? (
          <div className="tech-panel px-4 py-8 text-center">
            <Bell className="mx-auto size-6 text-muted-foreground" aria-hidden="true" />
            <p className="mt-3 font-display text-sm font-bold uppercase">Nothing yet</p>
            <p className="mt-1 font-data text-[0.65rem] text-muted-foreground">
              Friend requests, trade offers and the daily Car of the Day will show up here.
            </p>
          </div>
        ) : (
          items.map((item) => {
            const Icon = icons[item.kind] ?? Bell;
            const chip = CHIP_STYLES[kindChip[item.kind] ?? "primary"];
            const body = (
              <span className="flex flex-1 items-start gap-3">
                <span
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-lg border",
                    chip,
                    item.readAt && "opacity-50",
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span className="flex-1">
                  <span className="block text-[0.8rem] leading-tight font-bold">{item.title}</span>
                  {item.body ? (
                    <span className="mt-0.5 block font-data text-[0.65rem] text-muted-foreground">
                      {item.body}
                    </span>
                  ) : null}
                  <span className="mt-1 block font-data text-[0.55rem] uppercase text-muted-foreground">
                    {timeAgo(item.createdAt)}
                  </span>
                </span>
              </span>
            );
            return (
              <div key={item.id} className="tech-panel flex items-start gap-2 px-4 py-3">
                {item.link ? (
                  <Link to={item.link} preload="intent" className="flex flex-1">
                    {body}
                  </Link>
                ) : (
                  body
                )}
                <button
                  type="button"
                  onClick={() => void remove(item.id)}
                  aria-label="Dismiss alert"
                  className="mt-0.5 text-muted-foreground transition-colors duration-200 hover:text-primary"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
            );
          })
        )}
      </section>
    </main>
  );
}
