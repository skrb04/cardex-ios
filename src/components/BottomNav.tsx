import { Link } from "@tanstack/react-router";
import { Camera, Grid3x3, House, User } from "lucide-react";

import { ClanCrest } from "@/components/ClanCrest";
import { CLANS_ENABLED } from "@/lib/featureFlags";

const items = [
  { to: "/feed", label: "Home", icon: House },
  { to: "/scan", label: "Scan", icon: Camera },
  { to: "/garage", label: "Garage", icon: Grid3x3 },
  ...(CLANS_ENABLED ? ([{ to: "/clan-hub", label: "Clan", icon: null }] as const) : []),
  { to: "/profile", label: "Profile", icon: User },
] as const;

export function BottomNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 px-3 pb-[max(0.45rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl">
      <ul className="mx-auto flex max-w-lg items-stretch overflow-hidden rounded-lg border border-border bg-surface/85">
        {items.map(({ to, label, icon: Icon }) => (
          <li key={to} className="flex-1">
            <Link
              to={to}
              preload="intent"
              className="relative flex min-h-14 flex-col items-center justify-center gap-1 font-data text-[0.58rem] font-bold uppercase text-muted-foreground transition-colors duration-200 before:absolute before:inset-x-4 before:top-0 before:h-0.5 before:bg-transparent before:transition-all before:duration-200 active:scale-[0.97]"
              activeProps={{
                className: "text-primary before:bg-primary before:shadow-[0_0_10px_var(--primary)]",
              }}
            >
              {Icon ? (
                <Icon className="size-5" aria-hidden="true" />
              ) : (
                <ClanCrest alt="" className="size-5 object-contain" />
              )}
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
