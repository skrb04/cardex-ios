import React from "react";
import { cn } from "@/lib/utils";

export function PrivacyToggle({
  isPrivate,
  onChange,
  primaryColor,
  accentColor,
}: {
  isPrivate: boolean;
  onChange: (value: boolean) => void;
  primaryColor?: string;
  accentColor?: string;
}) {
  const primary = primaryColor ?? "var(--primary)";
  const accent = accentColor ?? "var(--accent)";
  return (
    <div className="flex gap-2">
      {[
        { value: false, label: "Public", hint: "Anyone can join" },
        { value: true, label: "Private", hint: "Approve requests" },
      ].map((option) => {
        const selected = isPrivate === option.value;
        return (
          <button
            key={option.label}
            type="button"
            onClick={() => onChange(option.value)}
            className={cn(
              "flex-1 rounded-md border px-3 py-2.5 text-left transition-colors",
              selected ? "bg-[var(--clan-primary)]/10" : "border-border bg-background",
            )}
            style={
              {
                "--clan-primary": primary,
                "--clan-accent": accent,
                borderColor: selected ? primary : undefined,
              } as React.CSSProperties
            }
          >
            <span
              className={cn(
                "block font-display text-sm font-bold uppercase",
                selected ? "text-[var(--clan-accent)]" : "text-foreground",
              )}
            >
              {option.label}
            </span>
            <span
              className={cn(
                "font-data text-[0.6rem] uppercase",
                selected ? "text-[var(--clan-accent)]/80" : "text-muted-foreground",
              )}
            >
              {option.hint}
            </span>
          </button>
        );
      })}
    </div>
  );
}
