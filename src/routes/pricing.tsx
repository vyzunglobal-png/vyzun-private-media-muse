import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/vyzun/LegalPage";
import { CAMPUS_TAKEOVER, CHECKOUT_DISCLAIMER, CREATOR_PERKS, ONE_TIME, PASS_PERKS, PLATINUM_CREATOR, PLATINUM_PASS, SPOTLIGHT_TIERS, SUBSCRIPTIONS, SUPPORTER_ITEMS, productPrice, type Product } from "@/lib/pricing";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing — VYZUN" },
      { name: "description", content: "Every VYZUN price in one place: Platinum Pass and Platinum Creator subscriptions, one-time unlocks, Campus Spotlight and supporter items. Fixed prices, no coins or credits." },
      { property: "og:title", content: "Pricing — VYZUN" },
      { property: "og:description", content: "Fixed prices for VYZUN subscriptions and one-time unlocks. No coins, no credits wallet, no bidding." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PricingPage,
});

function PriceList({ items }: { items: Product[] }) {
  return (
    <ul className="grid gap-2">
      {items.map((item) => (
        <li key={item.id} className="glass-card grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 p-3">
          <span className="min-w-0"><span className="block text-sm font-semibold text-foreground">{item.name}</span><span className="block text-xs">{item.blurb}</span></span>
          <span className="shrink-0 font-display text-sm font-bold text-gradient">{productPrice(item)}</span>
        </li>
      ))}
    </ul>
  );
}

function Plan({ product, perks }: { product: Product; perks: readonly string[] }) {
  return (
    <div className="glass-card p-4">
      <p className="font-display text-base font-semibold text-foreground">{product.name}</p>
      <p className="font-display text-2xl font-bold text-gradient">{productPrice(product)}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">{perks.map((perk) => <li key={perk}>{perk}</li>)}</ul>
    </div>
  );
}

function PricingPage() {
  return (
    <LegalPage
      title="Pricing"
      updated="December 21, 2026"
      intro="VYZUN is free to use. These are all the optional paid features. Every price is fixed and shown in US dollars before you pay. There are no coins, no credits wallet and no bidding."
      sections={[
        { heading: "Platinum plans (monthly subscriptions)", body: <div className="grid gap-3 sm:grid-cols-2"><Plan product={PLATINUM_PASS} perks={PASS_PERKS} /><Plan product={PLATINUM_CREATOR} perks={CREATOR_PERKS} /></div> },
        { heading: "Other subscriptions", body: <PriceList items={SUBSCRIPTIONS.filter((item) => item.id !== PLATINUM_PASS.id && item.id !== PLATINUM_CREATOR.id)} /> },
        { heading: "Daily Campus Spotlight", body: <><p>Three fixed daily tiers. Nobody bids; the price is the same for everyone.</p><PriceList items={[...SPOTLIGHT_TIERS, CAMPUS_TAKEOVER]} /></> },
        { heading: "One-time unlocks", body: <><p>Nothing is charged to a card below $0.99. Smaller hints are free teasers that unlock with a short video.</p><PriceList items={ONE_TIME} /></> },
        { heading: "Supporter items", body: <><p>Non-transferable digital supporter items. They have no cash value and cannot be paid out or withdrawn.</p><PriceList items={SUPPORTER_ITEMS} /></> },
        {
          heading: "How paying works",
          body: (
            <ul className="list-disc space-y-1 pl-5">
              <li>{CHECKOUT_DISCLAIMER}</li>
              <li>Paid features are app features only. Buying one never creates earnings, payouts or withdrawals for any user.</li>
              <li>Taxes, where they apply, are shown at checkout.</li>
            </ul>
          ),
        },
      ]}
    />
  );
}
