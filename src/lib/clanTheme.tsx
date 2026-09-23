import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { coloredCrestDataUrl, isClanCrestKey } from "@/lib/clanCrests";

export type ClanTheme = {
  clanId?: string;
  clanName?: string;
  primaryColor?: string | null;
  accentColor?: string | null;
  crestKey?: string | null;
};

/** Default ApexGarage look: fuchsia primary + cyan accent. */
export const DEFAULT_CLAN_COLORS = { primary: "#ff2fbd", accent: "#5fd8f5" };

export const CLAN_COLOR_PRESETS: { label: string; primary: string; accent: string }[] = [
  { label: "Velocity", primary: "#ff2fbd", accent: "#5fd8f5" },
  { label: "Nitro", primary: "#ff6a00", accent: "#ffd23f" },
  { label: "Circuit", primary: "#2f7bff", accent: "#5ff5c8" },
  { label: "Venom", primary: "#8b5cff", accent: "#c8ff3f" },
  { label: "Redline", primary: "#ff2d4b", accent: "#ffb03f" },
  { label: "Forest", primary: "#1fbf6b", accent: "#c9f24d" },
  { label: "Ice", primary: "#00c8d7", accent: "#9ad9ff" },
  { label: "Royal", primary: "#c8a02f", accent: "#f2e6b0" },
];

export function isHexColor(value: string) {
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

function channels(hex: string) {
  const clean = hex.replace("#", "");
  return [0, 2, 4].map((index) => parseInt(clean.slice(index, index + 2), 16));
}

/** Relative luminance, used to pick readable text on top of a colour. */
function luminance(hex: string) {
  const [r = 0, g = 0, b = 0] = channels(hex).map((value) => {
    const channel = value / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function readableOn(hex: string) {
  return luminance(hex) > 0.45 ? "#0b0b10" : "#ffffff";
}

export function rgbaFrom(hex: string, alpha: number) {
  const [r = 0, g = 0, b = 0] = channels(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function applyColors(primary: string, accent: string) {
  const root = document.documentElement;
  const set = (name: string, value: string) => root.style.setProperty(name, value);

  set("--primary", primary);
  set("--primary-foreground", readableOn(primary));
  set("--ring", primary);
  set("--sidebar-primary", primary);
  set("--sidebar-primary-foreground", readableOn(primary));
  set("--sidebar-ring", primary);
  set("--chart-1", primary);
  set("--chart-3", primary);

  set("--accent", accent);
  set("--accent-foreground", readableOn(accent));
  set("--chart-2", accent);

  set("--clan-primary", primary);
  set("--clan-accent", accent);
  set("--clan-primary-glow", rgbaFrom(primary, 0.35));
}

const THEMED_VARS = [
  "--primary",
  "--primary-foreground",
  "--ring",
  "--sidebar-primary",
  "--sidebar-primary-foreground",
  "--sidebar-ring",
  "--chart-1",
  "--chart-3",
  "--accent",
  "--accent-foreground",
  "--chart-2",
  "--clan-primary",
  "--clan-accent",
  "--clan-primary-glow",
];

/** Falls back to the built-in ApexGarage palette. */
function clearColors() {
  const root = document.documentElement;
  for (const name of THEMED_VARS) root.style.removeProperty(name);
}

/** Draws a square app icon from the clan's two colours. */
async function iconDataUrl(
  primary: string,
  accent: string,
  crestKey: ClanTheme["crestKey"],
  size: number,
) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const gradient = ctx.createLinearGradient(0, 0, size, size);
  gradient.addColorStop(0, primary);
  gradient.addColorStop(1, accent);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  const key = isClanCrestKey(crestKey) ? crestKey : "supercar";
  const crest = new Image();
  crest.src = await coloredCrestDataUrl(key, primary, accent);
  await crest.decode();
  const inset = size * 0.08;
  ctx.drawImage(crest, inset, inset, size - inset * 2, size - inset * 2);

  return canvas.toDataURL("image/png");
}

let manifestUrl: string | null = null;

async function applyIcons(primary: string, accent: string, crestKey: ClanTheme["crestKey"]) {
  const [small, large] = await Promise.all([
    iconDataUrl(primary, accent, crestKey, 192),
    iconDataUrl(primary, accent, crestKey, 512),
  ]);
  if (!small || !large) return;

  const setLink = (selector: string, href: string) => {
    const link = document.head.querySelector<HTMLLinkElement>(selector);
    if (link) link.href = href;
  };
  setLink("link[rel='icon']", small);
  setLink("link[rel='apple-touch-icon']", large);

  const themeMeta = document.head.querySelector<HTMLMetaElement>("meta[name='theme-color']");
  if (themeMeta) themeMeta.content = primary;

  const manifest = {
    id: "/",
    name: "ApexGarage — Car Spotting Cards",
    short_name: "ApexGarage",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b0b0e",
    theme_color: primary,
    icons: [
      { src: small, sizes: "192x192", type: "image/png" },
      { src: large, sizes: "512x512", type: "image/png" },
      { src: large, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  const blob = new Blob([JSON.stringify(manifest)], { type: "application/manifest+json" });
  const url = URL.createObjectURL(blob);
  const link = document.head.querySelector<HTMLLinkElement>("link[rel='manifest']");
  if (link) link.href = url;
  if (manifestUrl) URL.revokeObjectURL(manifestUrl);
  manifestUrl = url;
}

export function useClanTheme() {
  return useQuery({
    queryKey: ["clan-theme"],
    staleTime: 60_000,
    queryFn: async () => {
      const { data: session } = await supabase.auth.getSession();
      if (!session.session) return {} as ClanTheme;
      const { data, error } = await supabase.rpc("my_clan_theme");
      if (error) return {} as ClanTheme;
      return (data ?? {}) as ClanTheme;
    },
  });
}

/** Applies the signed-in user's clan colours to the whole app. */
export function ClanThemeProvider() {
  const theme = useClanTheme();
  const primary = theme.data?.primaryColor;
  const accent = theme.data?.accentColor;
  const crestKey = theme.data?.crestKey;

  useEffect(() => {
    const custom = primary && isHexColor(primary) && accent && isHexColor(accent);
    if (!custom) {
      clearColors();
      void applyIcons(DEFAULT_CLAN_COLORS.primary, DEFAULT_CLAN_COLORS.accent, crestKey);
      return;
    }
    applyColors(primary, accent);
    void applyIcons(primary, accent, crestKey);
  }, [primary, accent, crestKey]);

  return null;
}
