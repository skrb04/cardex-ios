import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, type ReactNode } from "react";

import { CLANS_ENABLED } from "@/lib/featureFlags";

/** Same order as the bottom nav — swiping moves one step along this list. */
const ORDER = [
  "/feed",
  "/scan",
  "/garage",
  ...(CLANS_ENABLED ? (["/clan-hub"] as const) : []),
  "/profile",
] as const;

const START_SLOP = 8; // px before we decide the gesture's direction
const COMMIT_DISTANCE = 70; // px of travel that commits the change
const COMMIT_VELOCITY = 0.45; // px/ms flick that commits regardless of distance
const EDGE_RESIST = 0.16; // rubber-band factor at the first/last tab

function currentIndex(pathname: string) {
  return ORDER.findIndex((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Horizontal swipe between the bottom-nav screens.
 * The content tracks the finger 1:1, springs back if the gesture is too small,
 * and is blocked at both ends (no left on Home, no right on Profile).
 */
export function SwipeNav({
  children,
  animate = true,
}: {
  children: ReactNode;
  /** Off for fixed/full-screen views (the scanner) where a transform breaks layout. */
  animate?: boolean;
}) {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const hostRef = useRef<HTMLDivElement | null>(null);
  const indexRef = useRef(currentIndex(pathname));
  indexRef.current = currentIndex(pathname);
  const animateRef = useRef(animate);
  animateRef.current = animate;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let lastX = 0;
    let lastTime = 0;
    let axis: "none" | "x" | "y" = "none";
    let active = false;
    let dx = 0;
    let frame = 0;

    const paint = (value: number, withTransition: boolean) => {
      if (!animateRef.current) return;
      host.style.transition = withTransition
        ? "transform 240ms cubic-bezier(0.22,0.8,0.24,1)"
        : "none";
      host.style.transform = value === 0 ? "" : `translate3d(${value}px, 0, 0)`;
      // only hint the compositor mid-gesture; a permanent will-change would make
      // this element a containing block for fixed children
      host.style.willChange = value === 0 ? "" : "transform";
    };

    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        paint(dx, false);
      });
    };

    const release = (value: number) => {
      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
      paint(value, true);
    };

    const blocked = (target: EventTarget | null) => {
      const el = target instanceof Element ? target : null;
      if (!el) return false;
      if (
        el.closest(
          "[data-no-swipe], input, textarea, select, [contenteditable='true'], [role='dialog'], [role='slider'], [role='tablist']",
        )
      ) {
        return true;
      }
      // ignore touches inside overlays, sheets, the pinned header and the nav bar
      // (skipped on full-screen views like the scanner, whose whole UI is fixed)
      if (animateRef.current) {
        for (let node: Element | null = el; node; node = node.parentElement) {
          if (getComputedStyle(node).position === "fixed") return true;
        }
      }
      // ignore horizontally scrollable regions (photo strips, card rails)
      for (let node: Element | null = el; node && node !== host; node = node.parentElement) {
        if (node.scrollWidth - node.clientWidth > 8) {
          const overflow = getComputedStyle(node).overflowX;
          if (overflow === "auto" || overflow === "scroll") return true;
        }
      }
      return false;
    };

    const onStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) {
        active = false;
        return;
      }
      if (indexRef.current < 0 || blocked(event.target)) {
        active = false;
        return;
      }
      const t = event.touches[0]!;
      startX = lastX = t.clientX;
      startY = t.clientY;
      startTime = lastTime = event.timeStamp;
      axis = "none";
      active = true;
      dx = 0;
      host.style.transition = "none";
    };

    const onMove = (event: TouchEvent) => {
      if (!active || event.touches.length !== 1) return;
      const t = event.touches[0]!;
      const rawX = t.clientX - startX;
      const rawY = t.clientY - startY;

      if (axis === "none") {
        if (Math.abs(rawX) < START_SLOP && Math.abs(rawY) < START_SLOP) return;
        // a clearly horizontal start owns the gesture; anything else is a scroll
        axis = Math.abs(rawX) > Math.abs(rawY) ? "x" : "y";
        if (axis === "y") {
          active = false;
          return;
        }
        // re-base so the content doesn't jump by the slop amount
        startX = t.clientX;
        startTime = event.timeStamp;
        lastX = t.clientX;
        lastTime = event.timeStamp;
        return;
      }
      if (axis !== "x") return;

      // own the gesture: stop the page from scrolling underneath the swipe
      if (event.cancelable) event.preventDefault();

      const travel = t.clientX - startX;
      const atEdge = travel < 0 ? indexRef.current >= ORDER.length - 1 : indexRef.current <= 0;
      dx = atEdge ? travel * EDGE_RESIST : travel;
      lastX = t.clientX;
      lastTime = event.timeStamp;
      schedule();
    };

    const onEnd = (event: TouchEvent) => {
      if (!active) return;
      active = false;
      if (axis !== "x") {
        release(0);
        return;
      }

      const travel = dx;
      const elapsed = Math.max(1, (event.timeStamp || lastTime) - startTime);
      const velocity = Math.abs(lastX - startX) / elapsed;
      const commit =
        Math.abs(travel) > COMMIT_DISTANCE || (velocity > COMMIT_VELOCITY && Math.abs(travel) > 24);

      const next = travel < 0 ? indexRef.current + 1 : indexRef.current - 1;
      if (!commit || next < 0 || next > ORDER.length - 1) {
        release(0);
        return;
      }

      // glide the current screen out, then let the new route's enter animation take over
      release(travel < 0 ? -window.innerWidth * 0.32 : window.innerWidth * 0.32);
      void navigate({ to: ORDER[next]! });
    };

    host.addEventListener("touchstart", onStart, { passive: true });
    host.addEventListener("touchmove", onMove, { passive: false });
    host.addEventListener("touchend", onEnd, { passive: true });
    host.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      if (frame) cancelAnimationFrame(frame);
      host.removeEventListener("touchstart", onStart);
      host.removeEventListener("touchmove", onMove);
      host.removeEventListener("touchend", onEnd);
      host.removeEventListener("touchcancel", onEnd);
    };
  }, [navigate]);

  // new screen starts clean
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    host.style.transition = "none";
    host.style.transform = "";
  }, [pathname]);

  return (
    // `contents` on full-screen views: no box at all, so the scanner's fixed
    // camera layout still measures against the viewport.
    <div ref={hostRef} className={animate ? "touch-pan-y" : "contents"}>
      {children}
    </div>
  );
}
