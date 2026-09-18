import React, { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { ShieldCheck, X } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { PrivacyToggle } from "@/components/clan/PrivacyToggle";
import {
  CLAN_CREST_OPTIONS,
  coloredCrestDataUrl,
  crestSource,
  isClanCrestKey,
  type ClanCrestKey,
} from "@/lib/clanCrests";
import { CLAN_COLOR_PRESETS, DEFAULT_CLAN_COLORS, isHexColor } from "@/lib/clanTheme";
import { cn } from "@/lib/utils";
import type { ClanOverview } from "@/lib/clanTypes";

type ClanSettingsClan = NonNullable<ClanOverview["clan"]>;

export function ClanSettingsPanel({
  clan,
  isLeader,
  onClose,
  onSaved,
}: {
  clan: ClanSettingsClan;
  isLeader: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(clan.name);
  const [description, setDescription] = useState(clan.description ?? "");
  const [isPrivate, setIsPrivate] = useState(clan.isPrivate);
  const [primary, setPrimary] = useState(
    clan.primaryColor && isHexColor(clan.primaryColor)
      ? clan.primaryColor
      : DEFAULT_CLAN_COLORS.primary,
  );
  const [accent, setAccent] = useState(
    clan.accentColor && isHexColor(clan.accentColor)
      ? clan.accentColor
      : DEFAULT_CLAN_COLORS.accent,
  );
  const [crest, setCrest] = useState<ClanCrestKey>(
    isClanCrestKey(clan.crestKey) ? clan.crestKey : "supercar",
  );
  const [crestPreview, setCrestPreview] = useState<string>(crestSource(crest));

  useEffect(() => {
    let cancelled = false;
    coloredCrestDataUrl(crest, primary, accent)
      .then((url) => {
        if (!cancelled) setCrestPreview(url);
      })
      .catch(() => {
        if (!cancelled) setCrestPreview(crestSource(crest));
      });
    return () => {
      cancelled = true;
    };
  }, [crest, primary, accent]);

  const save = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("update_clan", {
        _name: name.trim(),
        _description: description,
        _is_private: isPrivate,
        _primary_color: primary,
        _accent_color: accent,
        _crest_key: crest,
      });
      if (error) throw new Error(error.message);
      const outcome = typeof data === "string" ? data : "unknown";
      if (outcome === "forbidden") throw new Error("Only the clan leader can change settings");
      if (outcome === "invalid_name") throw new Error("Clan names are 3–24 characters");
      if (outcome === "name_taken") throw new Error("That clan name is taken");
      if (outcome === "invalid_color") throw new Error("Pick a valid colour");
      if (outcome !== "ok" && outcome !== "updated") throw new Error("Couldn't save — try again");
    },
    onSuccess: () => {
      toast.success("Clan settings saved");
      onSaved();
      onClose();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-background/80 backdrop-blur-sm">
      <button
        type="button"
        className="absolute inset-0"
        aria-label="Close clan settings"
        onClick={onClose}
      />
      <section className="tech-panel relative mx-auto max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-b-none p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-data text-[0.55rem] font-bold uppercase text-accent">Crew setup</p>
            <h2 className="truncate font-display text-xl font-bold uppercase">Clan settings</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg border border-border p-2 text-muted-foreground"
            aria-label="Close clan settings"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div
          className="mt-4 flex items-center gap-3 rounded-md border border-border bg-background px-3 py-3"
          style={{ borderColor: `${primary}55` }}
        >
          <span
            className="flex size-14 shrink-0 items-center justify-center rounded-full border-2"
            style={{
              borderColor: primary,
              background: `radial-gradient(circle at 50% 35%, ${accent}26, transparent 70%)`,
              boxShadow: `0 0 14px ${primary}44`,
            }}
          >
            <img src={crestPreview} alt="" className="size-11 object-contain" />
          </span>
          <div className="min-w-0">
            <p
              className="truncate font-display text-sm font-bold uppercase tracking-wide"
              style={{ color: accent }}
            >
              {name.trim() || "Your clan"}
            </p>
            <p className="font-data text-[0.55rem] uppercase tracking-[0.16em] text-muted-foreground">
              Live preview — colours update as you pick
            </p>
          </div>
        </div>

        {!isLeader ? (
          <p className="mt-3 rounded-md border border-border bg-background px-3 py-2.5 text-xs text-muted-foreground">
            Only the clan leader can change these settings — here's the current setup.
          </p>
        ) : null}

        <fieldset disabled={!isLeader || save.isPending} className="mt-4 space-y-4">
          <label className="block">
            <span className="text-[0.65rem] uppercase tracking-[0.16em] text-muted-foreground">
              Clan name
            </span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={24}
              className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2.5 font-data text-sm outline-none transition-colors focus:border-[var(--clan-primary)]"
              style={{ "--clan-primary": primary } as React.CSSProperties}
            />
          </label>

          <label className="block">
            <span className="text-[0.65rem] uppercase tracking-[0.16em] text-muted-foreground">
              Motto / description
            </span>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={2}
              maxLength={140}
              placeholder="Fueled by bad decisions and premium gas."
              className="mt-1 w-full resize-none rounded-md border border-border bg-background px-3 py-2.5 font-data text-sm outline-none transition-colors focus:border-[var(--clan-primary)]"
              style={{ "--clan-primary": primary } as React.CSSProperties}
            />
          </label>

          <div>
            <p className="mb-1.5 text-[0.65rem] uppercase tracking-[0.16em] text-muted-foreground">
              Privacy
            </p>
            <PrivacyToggle
              isPrivate={isPrivate}
              onChange={setIsPrivate}
              primaryColor={primary}
              accentColor={accent}
            />
          </div>

          <div>
            <p className="mb-1.5 text-[0.65rem] uppercase tracking-[0.16em] text-muted-foreground">
              Crew colours
            </p>
            <div className="grid grid-cols-4 gap-2">
              {CLAN_COLOR_PRESETS.map((preset) => {
                const active = preset.primary === primary && preset.accent === accent;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setPrimary(preset.primary);
                      setAccent(preset.accent);
                    }}
                    className={cn(
                      "rounded-md border px-2 py-2 transition-colors",
                      active
                        ? "bg-[var(--clan-primary)]/10 text-[var(--clan-accent)]"
                        : "border-border bg-background text-muted-foreground",
                    )}
                    style={
                      {
                        "--clan-primary": primary,
                        "--clan-accent": accent,
                        borderColor: active ? primary : undefined,
                      } as React.CSSProperties
                    }
                  >
                    <span className="mx-auto flex h-4 w-10 overflow-hidden rounded-full border border-border">
                      <span className="h-full flex-1" style={{ backgroundColor: preset.primary }} />
                      <span className="h-full flex-1" style={{ backgroundColor: preset.accent }} />
                    </span>
                    <span className="mt-1 block text-center font-data text-[0.55rem] uppercase">
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex gap-2">
              {(
                [
                  ["Primary", primary, setPrimary],
                  ["Accent", accent, setAccent],
                ] as const
              ).map(([label, value, setter]) => {
                const isPrimary = label === "Primary";
                return (
                  <label
                    key={label}
                    className={cn(
                      "flex flex-1 items-center gap-2 rounded-md border bg-background px-3 py-2 transition-colors",
                      isPrimary ? "border-[var(--clan-primary)]" : "border-[var(--clan-accent)]",
                    )}
                    style={
                      { "--clan-primary": primary, "--clan-accent": accent } as React.CSSProperties
                    }
                  >
                    <input
                      type="color"
                      value={value}
                      onChange={(event) => setter(event.target.value)}
                      className="size-7 shrink-0 cursor-pointer appearance-none rounded border-none bg-transparent p-0"
                      aria-label={`${label} colour`}
                    />
                    <span
                      className="font-data text-[0.6rem] uppercase"
                      style={{ color: isPrimary ? primary : accent }}
                    >
                      {label} {value}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-[0.65rem] uppercase tracking-[0.16em] text-muted-foreground">
              Crest
            </p>
            <div className="grid grid-cols-5 gap-2">
              {CLAN_CREST_OPTIONS.map((option) => {
                const selected = crest === option.key;
                return (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => setCrest(option.key)}
                    aria-label={`${option.label} crest`}
                    className={cn(
                      "rounded-md border p-1.5 transition-colors",
                      selected ? "bg-[var(--clan-primary)]/10" : "border-border bg-background",
                    )}
                    style={
                      {
                        "--clan-primary": primary,
                        borderColor: selected ? primary : undefined,
                      } as React.CSSProperties
                    }
                  >
                    <img src={option.source} alt="" className="mx-auto size-10 object-contain" />
                    <span
                      className={cn(
                        "mt-1 block text-center font-data text-[0.5rem] uppercase",
                        selected ? "text-[var(--clan-accent)]" : "text-muted-foreground",
                      )}
                      style={{ "--clan-accent": accent } as React.CSSProperties}
                    >
                      {option.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </fieldset>

        {isLeader ? (
          <button
            type="button"
            onClick={() => save.mutate()}
            disabled={save.isPending || name.trim().length < 3}
            className="tech-button mt-4 flex w-full items-center justify-center gap-2 bg-primary py-3 text-[0.65rem] text-primary-foreground disabled:opacity-60"
          >
            <ShieldCheck className="size-4" aria-hidden="true" />
            {save.isPending ? "Saving…" : "Save clan settings"}
          </button>
        ) : null}
      </section>
    </div>
  );
}

export default ClanSettingsPanel;
