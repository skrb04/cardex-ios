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
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/90 px-3 pb-[max(0.6rem,env(safe-area-inset-bottom))] pt-2.5 backdrop-blur-xl">
      <ul className="mx-auto flex max-w-lg items-stretch justify-around">
        {items.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <Link
              to={to}
              preload="intent"
              className="group flex flex-col items-center gap-1.5 active:scale-[0.97]"
              activeProps={{ className: "is-active" }}
            >
              <span className="flex size-[38px] items-center justify-center rounded-xl border border-border bg-surface/80 transition-colors duration-200 group-[.is-active]:border-primary group-[.is-active]:bg-primary/15 group-[.is-active]:shadow-[0_0_10px_-1px_var(--primary)]">
                {Icon ? (
                  <Icon
                    className="size-4 text-muted-foreground group-[.is-active]:text-primary"
                    aria-hidden="true"
                  />
                ) : (
                  <ClanCrest alt="" className="size-4 object-contain" />
                )}
              </span>
              <span className="font-data text-[0.58rem] font-bold uppercase text-muted-foreground group-[.is-active]:text-primary">
                {label}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
