import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { RefreshCw } from "lucide-react";

import { cn } from "@/lib/utils";

const THRESHOLD = 72;
const MAX_PULL = 110;

type Props = {
  onRefresh: () => Promise<unknown> | unknown;
  children: ReactNode;
  className?: string;
};

/** Pull down at the top of the screen to refresh, with a springy indicator. */
export function PullToRefresh({ onRefresh, children, className }: Props) {
  const startY = useRef<number | null>(null);
  const pulling = useRef(false);
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [settling, setSettling] = useState(false);

  const run = useCallback(async () => {
    setBusy(true);
    setSettling(true);
    setOffset(THRESHOLD * 0.6);
    try {
      await onRefresh();
    } finally {
      setBusy(false);
      setOffset(0);
      window.setTimeout(() => setSettling(false), 320);
    }
  }, [onRefresh]);

  useEffect(() => {
    const atTop = () => (window.scrollY || document.documentElement.scrollTop || 0) <= 2;

    const onStart = (event: TouchEvent) => {
      if (busy || !atTop() || event.touches.length !== 1) return;
      startY.current = event.touches[0]!.clientY;
      pulling.current = true;
      setSettling(false);
    };

    const onMove = (event: TouchEvent) => {
      if (!pulling.current || startY.current === null) return;
      const delta = event.touches[0]!.clientY - startY.current;
      if (delta <= 0 || !atTop()) {
        setOffset(0);
        return;
      }
      // resistance curve so the pull feels elastic
      setOffset(Math.min(MAX_PULL, delta * 0.5));
    };

    const onEnd = () => {
      if (!pulling.current) return;
      pulling.current = false;
      startY.current = null;
      setSettling(true);
      if (offset >= THRESHOLD * 0.75) {
        void run();
      } else {
        setOffset(0);
        window.setTimeout(() => setSettling(false), 320);
      }
    };

    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    window.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [busy, offset, run]);

  const ready = offset >= THRESHOLD * 0.75;

  return (
    <div className={cn("relative", className)}>
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-30 flex justify-center"
        style={{
          height: Math.max(offset, busy ? THRESHOLD * 0.6 : 0),
          opacity: offset > 4 ? 1 : 0,
        }}
      >
        <span
          className="mt-2 flex size-9 items-center justify-center rounded-full border border-border bg-surface/90 backdrop-blur-md"
          style={{ transform: `scale(${Math.min(1, 0.6 + offset / THRESHOLD)})` }}
        >
          <RefreshCw
            className={cn(
              "size-4",
              ready || busy ? "text-primary" : "text-muted-foreground",
              busy && "animate-spin",
            )}
            style={{ transform: busy ? undefined : `rotate(${offset * 3}deg)` }}
            aria-hidden="true"
          />
        </span>
      </div>
      <div
        style={offset > 0 ? { transform: `translate3d(0, ${offset}px, 0)` } : undefined}
        className={cn(settling && "transition-transform duration-300 ease-out")}
      >
        {children}
      </div>
    </div>
  );
}
