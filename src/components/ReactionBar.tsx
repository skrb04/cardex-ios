import { Suspense, lazy, useState } from "react";
import { SmilePlus, Grid3X3 } from "lucide-react";

import { REACTION_EMOJIS, type ReactionGroup } from "@/lib/reactions";
import { cn } from "@/lib/utils";

// Full picker is client-only and heavy — load it on first open, never during SSR.
const EmojiPicker = lazy(() => import("emoji-picker-react"));

/** Discord-style reaction chips plus quick picks and a full emoji picker. */
export function ReactionBar({
  groups,
  onToggle,
  className,
  align = "left",
}: {
  groups: ReactionGroup[];
  onToggle: (emoji: string, mine: boolean) => void;
  className?: string;
  align?: "left" | "right";
}) {
  const [picking, setPicking] = useState(false);
  const [fullPicker, setFullPicker] = useState(false);

  const pick = (emoji: string) => {
    const mine = groups.some((group) => group.emoji === emoji && group.mine);
    onToggle(emoji, mine);
    setPicking(false);
    setFullPicker(false);
  };

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-1.5",
        align === "right" ? "justify-end" : "justify-start",
        className,
      )}
    >
      {groups.map((group) => (
        <button
          key={group.emoji}
          type="button"
          onClick={() => onToggle(group.emoji, group.mine)}
          aria-pressed={group.mine}
          aria-label={`${group.emoji} ${group.count}`}
          className={cn(
            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-data text-[0.65rem] leading-5 transition-colors",
            group.mine
              ? "border-primary bg-primary/20 text-primary"
              : "border-border bg-secondary/60 text-muted-foreground hover:border-accent/60",
          )}
        >
          <span aria-hidden="true">{group.emoji}</span>
          {group.count}
        </button>
      ))}

      <button
        type="button"
        onClick={() => {
          setPicking((value) => !value);
          setFullPicker(false);
        }}
        className="inline-flex items-center rounded-full border border-border bg-secondary/40 px-1.5 py-0.5 text-muted-foreground transition-colors hover:border-accent/60 hover:text-accent"
        aria-label="Add a reaction"
        aria-expanded={picking}
      >
        <SmilePlus className="size-3.5" aria-hidden="true" />
      </button>

      {picking ? (
        <div className="w-full space-y-1.5">
          <div className="flex w-full flex-wrap items-center gap-1 rounded-xl border border-border bg-background/95 p-1.5">
            {REACTION_EMOJIS.map((emoji) => {
              const mine = groups.some((group) => group.emoji === emoji && group.mine);
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => pick(emoji)}
                  className={cn(
                    "rounded-lg px-1.5 py-1 text-base transition-transform hover:scale-110",
                    mine ? "bg-primary/20" : "hover:bg-secondary",
                  )}
                  aria-label={`React with ${emoji}`}
                >
                  <span aria-hidden="true">{emoji}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setFullPicker((value) => !value)}
              className="ml-auto inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 font-data text-[0.6rem] uppercase tracking-wider text-muted-foreground transition-colors hover:border-accent/60 hover:text-accent"
              aria-expanded={fullPicker}
            >
              <Grid3X3 className="size-3" aria-hidden="true" />
              All emojis
            </button>
          </div>

          {fullPicker ? (
            <div className="overflow-hidden rounded-xl border border-border [&_.EmojiPickerReact]:!w-full [&_.EmojiPickerReact]:!bg-background">
              <Suspense
                fallback={
                  <div className="flex h-[320px] items-center justify-center font-data text-xs text-muted-foreground">
                    Loading emojis…
                  </div>
                }
              >
                <EmojiPicker
                  onEmojiClick={(data) => pick(data.emoji)}
                  width="100%"
                  height={340}
                  theme={"dark" as never}
                  searchPlaceHolder="Search all emojis"
                  previewConfig={{ showPreview: false }}
                  skinTonesDisabled
                  lazyLoadEmojis
                />
              </Suspense>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
