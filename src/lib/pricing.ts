/**
 * Every price VYZUN shows, in one place. Prices are fixed (no bidding), nothing is charged below
 * MIN_CARD_CHARGE_CENTS, and there is no coin or credit wallet and no user payout.
 */
export const MIN_CARD_CHARGE_CENTS = 99;
/** Card checkout is switched on only once a payment provider is connected. */
export const CHECKOUT_LIVE = false;
export const CHECKOUT_DISCLAIMER = "Digital access activates after verified confirmation. Subscriptions can be canceled anytime before renewal; one-time unlocks are non-refundable once delivered except for billing errors. Support: support@vyzun.app";
export const NO_MATCH_REASON = "No verified mutual match is available";

export type Billing = "month" | "day" | "hour" | "once";
export type Product = { id: string; name: string; cents: number; billing: Billing; blurb: string };

const UNIT: Record<Billing, string> = { month: "/mo", day: "/day", hour: "/hr", once: "" };
export function priceLabel(cents: number, billing: Billing = "once") {
  const dollars = cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
  return `$${dollars}${UNIT[billing]}`;
}
export const productPrice = (product: Product) => priceLabel(product.cents, product.billing);
/** A hint priced under the minimum card charge is a free teaser unlocked by a short video; from $0.99 up it is a paid unlock. */
export function hintUnlockMode(cents: number): "teaser" | "paid" {
  return cents < MIN_CARD_CHARGE_CENTS ? "teaser" : "paid";
}

export const PLATINUM_PASS: Product = { id: "prime", name: "Platinum Pass", cents: 1999, billing: "month", blurb: "VIP Halo glow on your pins, skip the teaser video on Tier 1 hints, 48-hour pins and a Platinum verified badge." };
export const PLATINUM_CREATOR: Product = { id: "prime_creator", name: "Platinum Creator", cents: 4999, billing: "month", blurb: "Everything in Platinum Pass, plus one Priority Campus Spotlight credit a month, Campus Analytics, up to 3 active pins and a custom profile and pin frame." };
export const PASS_PERKS = ["VIP Halo glow on your map pins", "Skip the teaser video on Tier 1 hints and free pin teasers, and no sponsored posts in your Vibe Feed", "Pins stay live for 48 hours instead of 24", "Platinum verified badge on your profile"] as const;
export const CREATOR_PERKS = ["Everything in Platinum Pass", "Priority Campus Spotlight credit — spotlight one pin for 24 hours, once a month", "Campus Analytics — pin views, taps and tap rate", "Multi-Pin Boost — up to 3 active pins", "Custom frame on your profile and pins"] as const;

export const SUBSCRIPTIONS: Product[] = [
  PLATINUM_PASS,
  PLATINUM_CREATOR,
  { id: "vip_halo", name: "VIP Halo", cents: 499, billing: "month", blurb: "A glowing highlight around your pin on the Campus Map." },
  { id: "cafe_spot", name: "Advertise Your Café / Spot", cents: 9900, billing: "month", blurb: "A gold café or spot pin with your student offer, visible to everyone on the map." },
];
export const SPOTLIGHT_TIERS: Product[] = [
  { id: "spotlight_standard", name: "Daily Campus Spotlight · Standard", cents: 4900, billing: "day", blurb: "Your pin is highlighted on the Campus Map for one day." },
  { id: "spotlight_pro", name: "Daily Campus Spotlight · Pro", cents: 9900, billing: "day", blurb: "A larger highlight shown ahead of Standard spotlights for one day." },
  { id: "spotlight_takeover", name: "Daily Campus Spotlight · Campus Takeover", cents: 19900, billing: "day", blurb: "The top spotlight position on the Campus Map for one day." },
];
export const CAMPUS_TAKEOVER: Product = { id: "campus_takeover", name: "Campus Takeover", cents: 19900, billing: "hour", blurb: "Replace the campus banner with your own message for one hour." };
export const HINT_UNLOCKS: Product[] = [
  { id: "hint_1", name: "Secret Hint · Tier 1", cents: 99, billing: "once", blurb: "Major and zodiac sign. A short video unlocks it free." },
  { id: "hint_2", name: "Secret Hint · Tier 2", cents: 299, billing: "once", blurb: "Mutual friends and an Instagram teaser. The video shows a preview only." },
  { id: "hint_3", name: "Secret Hint · Tier 3", cents: 999, billing: "once", blurb: "Campus zone and profile photo. The video shows a preview only." },
  { id: "pin_hint", name: "Mystery Hint Boost", cents: 99, billing: "once", blurb: "Unlock the hint left on a map pin. App feature only, no user payouts." },
];
export const SURPRISE_PACK: Product = { id: "surprise_pack", name: "Surprise Vibe Pack", cents: 199, billing: "once", blurb: "A surprise set of animated vibe stickers. What a pack can contain is shown before you pay." };
export const VIBE_BOOST: Product = { id: "vibe_boost", name: "Vibe Boost", cents: 199, billing: "once", blurb: "A bundle of premium vibe drops (flower, flame, crown, crystal) for the Campus Map." };
export const MATCH_REVEAL: Product = { id: "match_reveal", name: "Mutual-match reveal", cents: 499, billing: "once", blurb: "See who it is and open a private chat. Available only after a verified mutual match." };
export const SUPPORTER_ITEMS: Product[] = [
  { id: "supporter_badge", name: "Support VYZUN Badge", cents: 4900, billing: "once", blurb: "A supporter badge for your Trophy Cabinet." },
  { id: "supporter_pass", name: "Campus Supporter Pass", cents: 19900, billing: "once", blurb: "A supporter pass for your Trophy Cabinet." },
  { id: "supporter_crest", name: "VYZUN Patron Crest", cents: 49900, billing: "once", blurb: "The patron crest for your Trophy Cabinet." },
];
export const ONE_TIME: Product[] = [
  ...HINT_UNLOCKS, SURPRISE_PACK, VIBE_BOOST, MATCH_REVEAL,
  { id: "aura_boost", name: "Boost Campus Aura Points", cents: 299, billing: "once", blurb: "Lift today's Aura Card in campus discovery for 24 hours." },
  { id: "battle_pass", name: "Inter-Campus Battle Pass", cents: 199, billing: "once", blurb: "Join an inter-campus Aura event." },
  { id: "mega_blast", name: "Mega Blast", cents: 4999, billing: "once", blurb: "One moderated message to up to 5,000 students who allow campus alerts." },
];
export const ALL_PRODUCTS: Product[] = [...SUBSCRIPTIONS, ...SPOTLIGHT_TIERS, CAMPUS_TAKEOVER, ...ONE_TIME, ...SUPPORTER_ITEMS];
