import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";

export type ReactionTarget = "clan_message" | "spot";

export type ReactionRow = {
  target_id: string;
  user_id: string;
  emoji: string;
};

/** The quick-pick set, Discord style. */
export const REACTION_EMOJIS = ["🔥", "👍", "😂", "😍", "🤯", "👀", "💯", "🏆"] as const;

export type ReactionGroup = { emoji: string; count: number; mine: boolean };

/** Reactions for a set of targets, grouped per target and per emoji. */
export function useReactions(targetType: ReactionTarget, ids: string[], meId: string | null) {
  const queryClient = useQueryClient();
  const key = useMemo(() => [...ids].sort().join(","), [ids]);

  const query = useQuery({
    queryKey: ["reactions", targetType, key],
    enabled: ids.length > 0,
    refetchInterval: 15000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reactions")
        .select("target_id, user_id, emoji")
        .eq("target_type", targetType)
        .in("target_id", ids);
      if (error) throw new Error(error.message);
      return (data ?? []) as ReactionRow[];
    },
  });

  const byTarget = useMemo(() => {
    const map = new Map<string, ReactionGroup[]>();
    for (const row of query.data ?? []) {
      const groups = map.get(row.target_id) ?? [];
      const existing = groups.find((group) => group.emoji === row.emoji);
      if (existing) {
        existing.count += 1;
        existing.mine = existing.mine || row.user_id === meId;
      } else {
        groups.push({ emoji: row.emoji, count: 1, mine: row.user_id === meId });
      }
      map.set(row.target_id, groups);
    }
    for (const groups of map.values()) groups.sort((a, b) => b.count - a.count);
    return map;
  }, [query.data, meId]);

  const toggle = useMutation({
    mutationFn: async (input: { targetId: string; emoji: string; mine: boolean }) => {
      if (!meId) throw new Error("Sign in to react");
      if (input.mine) {
        const { error } = await supabase
          .from("reactions")
          .delete()
          .eq("target_type", targetType)
          .eq("target_id", input.targetId)
          .eq("user_id", meId)
          .eq("emoji", input.emoji);
        if (error) throw new Error(error.message);
        return;
      }
      const { error } = await supabase.from("reactions").insert({
        target_type: targetType,
        target_id: input.targetId,
        user_id: meId,
        emoji: input.emoji,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["reactions", targetType] });
    },
    onError: (error: Error) => toast.error(error.message || "Couldn't save that reaction"),
  });

  return {
    groupsFor: (id: string) => byTarget.get(id) ?? [],
    toggle: (targetId: string, emoji: string, mine: boolean) =>
      toggle.mutate({ targetId, emoji, mine }),
    isPending: toggle.isPending,
  };
}
