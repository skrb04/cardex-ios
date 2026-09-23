import { createContext, useContext, useState, type ReactNode } from "react";

interface ScanFullScreenContextValue {
  fullScreen: boolean;
  setFullScreen: (value: boolean) => void;
}

const ScanFullScreenContext = createContext<ScanFullScreenContextValue | null>(null);

/**
 * Whether the scan route's current phase needs the fixed, page-scroll-locked
 * camera layout. Only the live capture view does — the confirm-candidate
 * picker and result screen are normal scrollable pages like every other
 * route, so scan.tsx calls setFullScreen(false) once it leaves capture.
 * Defaults to true so the camera view is locked from first paint.
 */
export function useScanFullScreen(): ScanFullScreenContextValue {
  const ctx = useContext(ScanFullScreenContext);
  if (!ctx) throw new Error("useScanFullScreen must be used within ScanFullScreenProvider");
  return ctx;
}

export function ScanFullScreenProvider({ children }: { children: ReactNode }) {
  const [fullScreen, setFullScreen] = useState(true);
  return (
    <ScanFullScreenContext.Provider value={{ fullScreen, setFullScreen }}>
      {children}
    </ScanFullScreenContext.Provider>
  );
}
