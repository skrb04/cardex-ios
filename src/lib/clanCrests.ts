import supercarCrest from "@/assets/clan-crest.png";
import classicCrest from "@/assets/clan-crest-classic.png.asset.json";
import muscleCrest from "@/assets/clan-crest-muscle.png.asset.json";
import offroadCrest from "@/assets/clan-crest-offroad.png.asset.json";
import tunerCrest from "@/assets/clan-crest-tuner.png.asset.json";

export const CLAN_CREST_KEYS = ["supercar", "muscle", "tuner", "offroad", "classic"] as const;
export type ClanCrestKey = (typeof CLAN_CREST_KEYS)[number];

export const CLAN_CREST_OPTIONS: { key: ClanCrestKey; label: string; source: string }[] = [
  { key: "supercar", label: "Supercar", source: supercarCrest },
  { key: "muscle", label: "Muscle", source: muscleCrest.url },
  { key: "tuner", label: "Tuner", source: tunerCrest.url },
  { key: "offroad", label: "Off-road", source: offroadCrest.url },
  { key: "classic", label: "Classic", source: classicCrest.url },
];

const recoloredCrests = new Map<string, string>();

export function isClanCrestKey(value: unknown): value is ClanCrestKey {
  return typeof value === "string" && CLAN_CREST_KEYS.includes(value as ClanCrestKey);
}

export function crestSource(key: ClanCrestKey) {
  return CLAN_CREST_OPTIONS.find((option) => option.key === key)?.source ?? supercarCrest;
}

function hueDistance(a: number, b: number) {
  const direct = Math.abs(a - b);
  return Math.min(direct, 1 - direct);
}

function rgbHue(r: number, g: number, b: number) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta === 0) return 0;
  if (max === r) return ((g - b) / delta + (g < b ? 6 : 0)) / 6;
  if (max === g) return ((b - r) / delta + 2) / 6;
  return ((r - g) / delta + 4) / 6;
}

function hexChannels(hex: string) {
  const clean = hex.slice(1);
  return [0, 2, 4].map((index) => Number.parseInt(clean.slice(index, index + 2), 16));
}

export async function coloredCrestDataUrl(key: ClanCrestKey, primary: string, accent: string) {
  const cacheKey = `${key}:${primary}:${accent}`;
  const cached = recoloredCrests.get(cacheKey);
  if (cached) return cached;

  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = crestSource(key);
  await image.decode();

  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return crestSource(key);

  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const primaryRgb = hexChannels(primary);
  const accentRgb = hexChannels(accent);

  for (let index = 0; index < pixels.data.length; index += 4) {
    const r = pixels.data[index] ?? 0;
    const g = pixels.data[index + 1] ?? 0;
    const b = pixels.data[index + 2] ?? 0;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const saturation = max === 0 ? 0 : (max - min) / max;
    if (saturation < 0.22 || max < 35) continue;

    const hue = rgbHue(r, g, b);
    const target = hueDistance(hue, 0.88) <= hueDistance(hue, 0.52) ? primaryRgb : accentRgb;
    const brightness = max / 255;
    const whiteLift = Math.max(0, brightness - 0.78) / 0.22;
    for (let channel = 0; channel < 3; channel += 1) {
      const tinted = (target[channel] ?? 0) * brightness;
      pixels.data[index + channel] = Math.round(tinted + (255 - tinted) * whiteLift * 0.35);
    }
  }

  context.putImageData(pixels, 0, 0);
  const result = canvas.toDataURL("image/png");
  recoloredCrests.set(cacheKey, result);
  return result;
}
