import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type HintKind = "secret" | "post";
export type HintData = {
  major?: string | null; zodiac?: string | null;
  mutual_count?: number; mutual_names?: string[] | null; instagram?: string | null;
  zone?: string | null; avatar_url?: string | null;
};
/** `previews` lists tiers opened by a video only: they show a teaser, and the full hint still needs the paid unlock. */
export type HintState = { available: boolean; tiers: number[]; previews: number[]; data: HintData };
/** A reward video can unlock a secret or post hint tier, or the free teaser left on a map pin. */
export type RewardKind = HintKind | "pin";

export const REWARD_SECONDS = 15;
export const hintKey = (kind: HintKind, id: string) => ["hints", kind, id] as const;

/** Only the server decides which tiers are unlocked; sender identity never reaches the device. */
export function useHints(kind: HintKind, id: string, enabled: boolean) {
  return useQuery({
    queryKey: hintKey(kind, id), enabled, staleTime: 5 * 60_000,
    queryFn: async (): Promise<HintState> => {
      const { data, error } = await supabase.rpc("reveal_hints", { _kind: kind, _target: id });
      if (error) throw error;
      const raw = (data ?? {}) as Partial<HintState>;
      return { available: !!raw.available, tiers: raw.tiers ?? [], previews: raw.previews ?? [], data: raw.data ?? {} };
    },
  });
}
