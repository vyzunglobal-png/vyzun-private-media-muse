import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useVyzunSession } from "@/hooks/use-vyzun-session";

/** `prime` is Platinum Pass, `prime_creator` is Platinum Creator. Only server-side payment code starts a plan. */
export type Plan = "prime" | "prime_creator" | null;
export const FRAMES = ["aurora", "gold", "neon"] as const;
export type Frame = (typeof FRAMES)[number];
export type Entitlements = { plan: Plan; periodEnd: string | null; cancelAtPeriodEnd: boolean; frame: Frame | null; spotlightUsed: boolean };
export type PublicPerk = { plan: Exclude<Plan, null>; frame: Frame | null };
export const NO_ENTITLEMENTS: Entitlements = { plan: null, periodEnd: null, cancelAtPeriodEnd: false, frame: null, spotlightUsed: false };

const asPlan = (value: unknown): Plan => (value === "prime" || value === "prime_creator" ? value : null);
const asFrame = (value: unknown): Frame | null => (FRAMES as readonly unknown[]).includes(value) ? (value as Frame) : null;

/** Exactly what each plan switches on. Screens gate every perk through this, never through their own checks. */
export function perksFor(plan: Plan) {
  const creator = plan === "prime_creator";
  return { halo: plan !== null, skipTeaser: plan !== null, adFree: plan !== null, verifiedBadge: plan !== null, pinHours: plan ? 48 : 24, pinLimit: creator ? 3 : 1, spotlightCredit: creator, analytics: creator, frame: creator };
}
export type Perks = ReturnType<typeof perksFor>;

export const entitlementsKey = (userId?: string) => ["entitlements", userId ?? null] as const;

/** The signed-in person's active plan, read from the server and cached per account for a minute. */
export function useEntitlements() {
  const { session } = useVyzunSession();
  const userId = session?.user.id;
  const query = useQuery({
    queryKey: entitlementsKey(userId), enabled: !!userId, staleTime: 60_000,
    queryFn: async (): Promise<Entitlements> => {
      const { data, error } = await supabase.rpc("my_entitlements");
      if (error) throw error;
      const raw = (data ?? {}) as Record<string, unknown>;
      const plan = asPlan(raw["plan"]);
      return { plan, periodEnd: typeof raw["period_end"] === "string" ? raw["period_end"] : null, cancelAtPeriodEnd: raw["cancel_at_period_end"] === true, frame: plan === "prime_creator" ? asFrame(raw["frame"]) : null, spotlightUsed: raw["spotlight_used"] === true };
    },
  });
  const entitlements = userId ? (query.data ?? NO_ENTITLEMENTS) : NO_ENTITLEMENTS;
  return { ...entitlements, perks: perksFor(entitlements.plan), loading: !!userId && query.isLoading, refetch: query.refetch };
}

/** Plan badges and frames other people can see, for up to 200 accounts in one request. */
export function usePublicPerks(userIds: readonly string[]) {
  const ids = [...new Set(userIds)].sort().slice(0, 200);
  return useQuery({
    queryKey: ["public-perks", ids.join(",")], enabled: ids.length > 0, staleTime: 5 * 60_000,
    queryFn: async (): Promise<Record<string, PublicPerk>> => {
      const { data, error } = await supabase.rpc("public_perks", { _ids: ids });
      if (error) throw error;
      const out: Record<string, PublicPerk> = {};
      for (const row of data ?? []) { const plan = asPlan(row.plan); if (plan) out[row.user_id] = { plan, frame: asFrame(row.frame) }; }
      return out;
    },
  });
}
