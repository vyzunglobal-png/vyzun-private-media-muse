import { Lock, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CHECKOUT_DISCLAIMER, CHECKOUT_LIVE } from "@/lib/pricing";
import { openSupport } from "@/lib/support";
import { ErrorBoundary } from "./ErrorBoundary";

export type PaidAction = {
  title: string;
  price: string;
  description: string;
  /** Why this can't be paid for right now (for example, no verified mutual match). Pay stays locked while set. */
  blocked?: string;
};

/**
 * One shared checkout sheet for every real-money action.
 * Payment is always confirmed by the server; nothing unlocks on the device alone.
 */
export function PaidActionSheet({ action, onClose }: { action: PaidAction | null; onClose: () => void }) {
  if (!action) return null;
  const locked = !!action.blocked || !CHECKOUT_LIVE;
  return (
    <div
      className="fixed inset-0 z-[70] flex items-end vz-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={action.title}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-card vz-modal-surface mx-auto max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-b-none p-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] animate-in slide-in-from-bottom"
      >
        <ErrorBoundary label="Checkout">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-widest text-muted-foreground">Checkout</p>
              <h2 className="mt-1 font-display text-xl font-semibold">{action.title}</h2>
            </div>
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close" className="shrink-0">
              <X className="h-5 w-5" />
            </Button>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">{action.description}</p>
          <p className="mt-5 font-display text-3xl font-bold text-gradient">{action.price}</p>

          {/* The payment provider's hosted checkout is mounted into this slot. */}
          <div id="vyzun-hosted-checkout" data-hosted-checkout aria-label="Hosted checkout" className="mt-5 grid min-h-24 place-items-center rounded-xl border border-dashed border-glass-border px-4 py-5 text-center">
            <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald" />
              {CHECKOUT_LIVE ? "Secure hosted checkout" : "Hosted Checkout — secure card payment opens here once payments are switched on."}
            </p>
          </div>

          {action.blocked && <p role="status" className="mt-3 rounded-xl border border-glass-border px-3 py-2 text-center text-xs font-semibold">{action.blocked}</p>}
          <Button
            disabled={locked}
            className="mt-3 h-auto w-full whitespace-normal rounded-xl bg-gradient-vyzun py-3 font-semibold text-primary-foreground disabled:opacity-60"
          >
            <Lock className="h-4 w-4" /> Pay {action.price}
          </Button>
          <p className="mt-3 text-center text-[11px] leading-relaxed text-muted-foreground">{CHECKOUT_DISCLAIMER}</p>
          <button type="button" onClick={() => openSupport(`Billing question: ${action.title}`)} className="mx-auto mt-2 block text-xs font-semibold text-cyan underline-offset-2 hover:underline">Contact Support</button>
        </ErrorBoundary>
      </div>
    </div>
  );
}
