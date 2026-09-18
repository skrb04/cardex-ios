import { useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";

/** Re-mounts on every route change so each screen slides/fades in consistently. */
export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <div key={pathname} className="page-enter">
      {children}
    </div>
  );
}
