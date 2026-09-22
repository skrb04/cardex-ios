import { Link } from "@tanstack/react-router";
import { Bell } from "lucide-react";

import { useNotifications } from "@/hooks/useNotifications";
import { cn } from "@/lib/utils";

export function NotificationBell({ className }: { className?: string }) {
  const { unread } = useNotifications();

  return (
    <Link
      to="/alerts"
      preload="intent"
      aria-label={unread > 0 ? `Alerts, ${unread} unread` : "Alerts"}
      className={cn(
        "relative flex size-11 items-center justify-center rounded-full border border-accent bg-surface/80 text-foreground transition-colors duration-200 active:scale-[0.97]",
        className,
      )}
    >
      <Bell className="size-5" aria-hidden="true" />
      {unread > 0 ? (
        <span className="absolute -right-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-primary px-1 font-data text-[0.6rem] font-bold text-primary-foreground shadow-[0_0_10px_var(--primary)]">
          {unread > 9 ? "9+" : unread}
        </span>
      ) : null}
    </Link>
  );
}
