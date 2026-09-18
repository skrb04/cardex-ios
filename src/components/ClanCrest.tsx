import { useEffect, useState } from "react";

import {
  coloredCrestDataUrl,
  crestSource,
  isClanCrestKey,
  type ClanCrestKey,
} from "@/lib/clanCrests";
import { DEFAULT_CLAN_COLORS, isHexColor, useClanTheme } from "@/lib/clanTheme";

export function ClanCrest({
  alt = "",
  className,
  crestKey,
}: {
  alt?: string;
  className?: string;
  crestKey?: ClanCrestKey;
}) {
  const theme = useClanTheme();
  const primary = theme.data?.primaryColor;
  const accent = theme.data?.accentColor;
  const selectedKey =
    crestKey ?? (isClanCrestKey(theme.data?.crestKey) ? theme.data.crestKey : "supercar");
  const [source, setSource] = useState(() => crestSource(selectedKey));

  useEffect(() => {
    const validColors = primary && isHexColor(primary) && accent && isHexColor(accent);
    if (!validColors) {
      setSource(crestSource(selectedKey));
      return;
    }

    let active = true;
    void coloredCrestDataUrl(selectedKey, primary, accent).then((result) => {
      if (active) setSource(result);
    });
    return () => {
      active = false;
    };
  }, [primary, accent, selectedKey]);

  const primaryColor = primary ?? DEFAULT_CLAN_COLORS.primary;
  const accentColor = accent ?? DEFAULT_CLAN_COLORS.accent;

  return (
    <img
      src={source}
      alt={alt}
      width={816}
      height={816}
      className={className}
      loading="lazy"
      style={{
        filter: `drop-shadow(0 0 14px color-mix(in srgb, ${primaryColor} 55%, ${accentColor}))`,
      }}
    />
  );
}
