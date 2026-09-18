import { supabase } from "@/integrations/supabase/client";

export type AppNotification = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
};

type Row = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

export async function listNotifications(): Promise<AppNotification[]> {
  const { data, error } = await supabase.rpc("list_notifications", { _limit: 40 });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Row[]).map((row) => ({
    id: row.id,
    kind: row.kind,
    title: row.title,
    body: row.body,
    link: row.link,
    readAt: row.read_at,
    createdAt: row.created_at,
  }));
}

export async function markAllRead(): Promise<void> {
  const { error } = await supabase.rpc("mark_notifications_read", {});
  if (error) throw new Error(error.message);
}

export async function dismissNotification(id: string): Promise<void> {
  const { error } = await supabase.from("notifications").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/** Records today's Car of the Day alert once per day for the signed-in spotter. */
export async function announceCarOfTheDay(title: string, body: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("notify_car_of_the_day", {
    _title: title,
    _body: body,
  });
  if (error) return false;
  return data === true;
}

/* ---------------------------------- pop-ups --------------------------------- */

export type PermissionState = "unsupported" | "in-iframe" | "default" | "granted" | "denied";

export function popupState(): PermissionState {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  try {
    if (window.self !== window.top) return "in-iframe";
  } catch {
    return "in-iframe";
  }
  return Notification.permission as "default" | "granted" | "denied";
}

/** Must be called from a tap: browsers ignore permission requests without a gesture. */
export async function enablePopups(): Promise<PermissionState> {
  const state = popupState();
  if (state !== "default") return state;
  const result = await Notification.requestPermission();
  return result as PermissionState;
}

const SEEN_KEY = "cardex:last-alert-seen";

function lastSeen(): number {
  if (typeof window === "undefined") return Date.now();
  const raw = window.localStorage.getItem(SEEN_KEY);
  const parsed = raw ? Number(raw) : NaN;
  return Number.isFinite(parsed) ? parsed : Date.now();
}

function rememberSeen(at: number) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SEEN_KEY, String(at));
}

/** Shows a phone/desktop pop-up for alerts that arrived since the last check. */
export function popupForNew(notifications: AppNotification[]) {
  if (popupState() !== "granted") return;
  const since = lastSeen();
  let newest = since;
  const fresh = notifications.filter((n) => {
    const at = new Date(n.createdAt).getTime();
    if (at > newest) newest = at;
    return at > since;
  });
  if (newest > since) rememberSeen(newest);
  for (const item of fresh.slice(0, 3)) {
    try {
      const popup = new Notification(item.title, {
        ...(item.body ? { body: item.body } : {}),
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        tag: item.id,
      });
      popup.onclick = () => {
        window.focus();
        if (item.link) window.location.assign(item.link);
        popup.close();
      };
    } catch {
      // some browsers only allow pop-ups from a service worker; skip quietly
    }
  }
}

export function syncSeenNow(notifications: AppNotification[]) {
  const newest = notifications.reduce(
    (max, n) => Math.max(max, new Date(n.createdAt).getTime()),
    0,
  );
  if (newest > 0) rememberSeen(newest);
}
