import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalPage } from "@/components/vyzun/LegalPage";
import { SUPPORT_EMAIL } from "@/lib/vyzun-links";

export const Route = createFileRoute("/refund")({
  head: () => ({
    meta: [
      { title: "Refund Policy — VYZUN" },
      { name: "description", content: "VYZUN's refund policy for digital purchases: one-time unlocks, subscriptions, cancelling before renewal and billing errors." },
      { property: "og:title", content: "Refund Policy — VYZUN" },
      { property: "og:description", content: "How refunds, cancellations and billing errors work for VYZUN's digital purchases." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RefundPage,
});

function RefundPage() {
  return (
    <LegalPage
      title="Refund Policy"
      updated="December 21, 2026"
      intro="Everything sold on VYZUN is a digital feature delivered inside the app. This page explains when a purchase can be refunded and how to cancel a subscription."
      sections={[
        { heading: "Digital delivery", body: <p>Digital access activates after verified confirmation of your payment. A feature counts as delivered once it is switched on for your account, for example when a hint is revealed or a plan's perks appear.</p> },
        { heading: "One-time unlocks", body: <p>One-time unlocks are non-refundable once delivered, except for billing errors. If you paid and the feature was never delivered, contact us and we will deliver it or refund the payment.</p> },
        {
          heading: "Subscriptions",
          body: (
            <ul className="list-disc space-y-1 pl-5">
              <li>Subscriptions renew automatically each billing period at the price shown on the <Link to="/pricing" className="font-semibold text-cyan">Pricing</Link> page.</li>
              <li>You can cancel anytime before renewal. Cancel before the renewal date to avoid the next charge.</li>
              <li>After you cancel, your perks stay active until the end of the period you already paid for. That period is not refunded in part.</li>
            </ul>
          ),
        },
        {
          heading: "Billing errors",
          body: (
            <>
              <p>We refund billing errors in full. These include being charged twice for the same purchase, being charged a different amount from the price shown, a charge after a confirmed cancellation, and a charge for something that was never delivered.</p>
              <p>Email <span className="font-semibold text-foreground">{SUPPORT_EMAIL}</span> with the date, the amount and the feature. Approved refunds go back to the original payment method.</p>
            </>
          ),
        },
        { heading: "Your legal rights", body: <p>Nothing here limits refund or cancellation rights that the law where you live gives you and that cannot be waived.</p> },
        { heading: "Changes", body: <p>If this policy changes in a meaningful way, we will update the date above and tell you in the app.</p> },
      ]}
    />
  );
}
