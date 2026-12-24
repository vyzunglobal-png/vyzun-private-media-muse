import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, Crown, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useVyzunSession } from "@/hooks/use-vyzun-session";
import { FRAMES, entitlementsKey, useEntitlements, type Frame } from "@/lib/entitlements";
import { CREATOR_PERKS, PASS_PERKS, PLATINUM_CREATOR, PLATINUM_PASS, productPrice } from "@/lib/pricing";
import { PaidActionSheet } from "./PaidActionSheet";

/**
 * Platinum Pass and Platinum Creator. Every perk listed here is live in the app and is switched on
 * by the server from the person's active plan; nothing unlocks on the device alone.
 */
const PLANS = [
  { product: PLATINUM_PASS, perks: PASS_PERKS, note: "Cancel anytime before renewal" },
  { product: PLATINUM_CREATOR, perks: CREATOR_PERKS, note: "Everything in Pass, plus creator perks" },
] as const;
const FRAME_NAMES: Record<Frame, string> = { aurora: "Aurora", gold: "Gold", neon: "Neon" };

/** Platinum Creator only: views, taps and tap rate for my pins. The server refuses anyone without the plan. */
function CampusAnalytics() {
  const stats = useQuery({
    queryKey: ["pin-analytics"], staleTime: 60_000,
    queryFn: async () => { const { data, error } = await supabase.rpc("my_pin_analytics"); if (error) throw error; return data ?? []; },
  });
  return (
    <section className="mt-5">
      <h3 className="text-sm font-semibold">Campus Analytics</h3>
      {stats.isLoading && <p role="status" className="mt-2 text-xs text-muted-foreground">Loading…</p>}
      {stats.isError && <p role="alert" className="mt-2 text-xs text-muted-foreground">Analytics couldn't load. <button className="text-cyan underline" onClick={() => void stats.refetch()}>Retry</button></p>}
      {stats.data?.length === 0 && <p className="mt-2 text-xs text-muted-foreground">Drop a pin on the Campus Map to start counting views and taps.</p>}
      {!!stats.data?.length && (
        <ul className="mt-2 grid gap-2">
          {stats.data.map((row) => (
            <li key={row.pin_id} className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-3 rounded-xl border border-glass-border px-3 py-2 text-xs">
              <span className="truncate font-semibold">{row.emoji} {row.note || "Pin"}</span>
              <span><span className="block font-display text-sm font-bold">{row.views}</span>views</span>
              <span><span className="block font-display text-sm font-bold">{row.taps}</span>taps</span>
              <span><span className="block font-display text-sm font-bold">{row.views ? `${Math.round((row.taps / row.views) * 100)}%` : "—"}</span>CTR</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function FramePicker({ current }: { current: Frame | null }) {
  const { session } = useVyzunSession();
  const cache = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  async function choose(frame: Frame | null) {
    setSaving(true); setError(false);
    const { error: failed } = await supabase.rpc("set_creator_frame", { _frame: frame ?? "" });
    setSaving(false);
    if (failed) { setError(true); return; }
    void cache.invalidateQueries({ queryKey: entitlementsKey(session?.user.id) });
    void cache.invalidateQueries({ queryKey: ["public-perks"] });
  }
  return (
    <section className="mt-5">
      <h3 className="text-sm font-semibold">Profile and pin frame</h3>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Frame">
        <Button size="sm" variant={current === null ? "default" : "outline"} aria-pressed={current === null} disabled={saving} onClick={() => void choose(null)}>None</Button>
        {FRAMES.map((frame) => (
          <Button key={frame} size="sm" variant={current === frame ? "default" : "outline"} aria-pressed={current === frame} disabled={saving} onClick={() => void choose(frame)}>
            <span aria-hidden className={cn("h-4 w-4 rounded-[30%] border-2", `vz-frame-${frame}`)} />{FRAME_NAMES[frame]}
          </Button>
        ))}
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-destructive">Your frame couldn't be saved. Try again.</p>}
    </section>
  );
}

export default function PrimeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const plan = useEntitlements();
  const [selected, setSelected] = useState<string>(PLATINUM_PASS.id);
  const [checkout, setCheckout] = useState(false);

  if (!open) return null;
  const chosen = PLANS.find((p) => p.product.id === selected) ?? PLANS[0];
  const active = PLANS.find((p) => p.product.id === plan.plan);
  const isCurrent = chosen.product.id === plan.plan;
  const isDowngrade = plan.plan === PLATINUM_CREATOR.id && chosen.product.id === PLATINUM_PASS.id;

  return (
    <div role="dialog" aria-modal="true" aria-label="VYZUN Platinum Pass" className="fixed inset-0 z-50 flex items-end vz-modal-backdrop">
      <div className="glass-card vz-modal-surface max-h-[85dvh] w-full overflow-y-auto rounded-b-none p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
            <Crown className="h-5 w-5 text-gold" /> VYZUN Platinum Pass
          </h2>
          <button onClick={onClose} aria-label="Close" className="tap active:tap-active">
            <X className="h-5 w-5" />
          </button>
        </div>

        {active && (
          <p role="status" className="mt-3 rounded-xl border border-gold/50 px-3 py-2 text-xs">
            <span className="font-semibold text-gold">{active.product.name} is active.</span> Your perks are on.
            {plan.periodEnd && ` ${plan.cancelAtPeriodEnd ? "Ends" : "Renews"} ${new Date(plan.periodEnd).toLocaleDateString()}.`}
          </p>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2">
          {PLANS.map((p) => (
            <button
              key={p.product.id}
              onClick={() => setSelected(p.product.id)}
              aria-pressed={selected === p.product.id}
              className={cn(
                "rounded-xl border border-glass-border p-3 text-left tap active:tap-active",
                selected === p.product.id && "bg-gradient-vyzun text-primary-foreground",
              )}
            >
              <span className="block text-[10px] uppercase tracking-wide opacity-80">{p.product.name}{p.product.id === plan.plan && " · Active"}</span>
              <span className="block text-sm font-semibold">{productPrice(p.product).replace("/mo", " / month")}</span>
              <span className="text-[11px] opacity-80">{p.note}</span>
            </button>
          ))}
        </div>

        <section className="mt-5">
          <h3 className="text-sm font-semibold">{chosen.product.name} includes</h3>
          <ul className="mt-2 space-y-1.5 text-sm text-muted-foreground">
            {chosen.perks.map((perk) => (
              <li key={perk} className="flex gap-2">
                <BadgeCheck className={cn("mt-0.5 h-4 w-4 shrink-0", chosen.product.id === PLATINUM_CREATOR.id ? "text-magenta" : "text-cyan")} /> {perk}
              </li>
            ))}
          </ul>
        </section>

        {plan.perks.frame && <FramePicker current={plan.frame} />}
        {plan.perks.analytics && <CampusAnalytics />}

        {!isCurrent && !isDowngrade && (
          <Button
            onClick={() => setCheckout(true)}
            className="mt-5 h-auto w-full rounded-xl bg-gradient-gold py-3 font-semibold text-background"
          >
            {active ? `Upgrade to ${chosen.product.name}` : "Continue to secure checkout"}
          </Button>
        )}
        <p className="mt-2 text-center text-[11px] text-muted-foreground">
          Perks switch on as soon as your payment is confirmed. The Platinum badge shows your plan; it is not an identity check.
        </p>
      </div>
      <PaidActionSheet action={checkout ? { title: chosen.product.name, price: productPrice(chosen.product), description: `${chosen.product.blurb} Monthly subscription.` } : null} onClose={() => setCheckout(false)} />
    </div>
  );
}
