import { describe, expect, it } from "vitest";
import { ALL_PRODUCTS, CHECKOUT_DISCLAIMER, MIN_CARD_CHARGE_CENTS, PLATINUM_CREATOR, PLATINUM_PASS, SPOTLIGHT_TIERS, SUPPORTER_ITEMS, SURPRISE_PACK, MATCH_REVEAL, hintUnlockMode, productPrice } from "@/lib/pricing";
import { perksFor } from "@/lib/entitlements";
import { HINT_TIERS, hintTierLabel, isTeaserHint } from "@/lib/campus-pins";

describe("payment safety", () => {
  it("never charges a card less than $0.99", () => {
    expect(MIN_CARD_CHARGE_CENTS).toBe(99);
    expect(ALL_PRODUCTS.filter((product) => product.cents < 99)).toEqual([]);
  });
  it("makes $0.10, $0.25 and $0.50 pin hints free teasers and $0.99 a paid unlock", () => {
    expect(HINT_TIERS.map(isTeaserHint)).toEqual([true, true, true, false]);
    expect(hintTierLabel(25)).toBe("$0.25 · Free teaser");
    expect(hintTierLabel(99)).toBe("$0.99 · Paid");
    expect(hintUnlockMode(50)).toBe("teaser");
    expect(hintUnlockMode(99)).toBe("paid");
  });
  it("uses the fixed prices and safe names", () => {
    expect(productPrice(PLATINUM_PASS)).toBe("$19.99/mo");
    expect(productPrice(PLATINUM_CREATOR)).toBe("$49.99/mo");
    expect(`${SURPRISE_PACK.name} · ${productPrice(SURPRISE_PACK)}`).toBe("Surprise Vibe Pack · $1.99");
    expect(productPrice(MATCH_REVEAL)).toBe("$4.99");
    expect(SPOTLIGHT_TIERS.map(productPrice)).toEqual(["$49/day", "$99/day", "$199/day"]);
    expect(SUPPORTER_ITEMS.map((item) => `${item.name} (${productPrice(item)})`)).toEqual(["Support VYZUN Badge ($49)", "Campus Supporter Pass ($199)", "VYZUN Patron Crest ($499)"]);
  });
  it("shows the full checkout disclaimer", () => {
    expect(CHECKOUT_DISCLAIMER).toBe("Digital access activates after verified confirmation. Subscriptions can be canceled anytime before renewal; one-time unlocks are non-refundable once delivered except for billing errors. Support: support@vyzun.app");
  });
});

describe("plan perks", () => {
  it("gives no perks without a plan", () => {
    expect(perksFor(null)).toEqual({ halo: false, skipTeaser: false, adFree: false, verifiedBadge: false, pinHours: 24, pinLimit: 1, spotlightCredit: false, analytics: false, frame: false });
  });
  it("gives Platinum Pass the halo, teaser skip, 48h pins and badge only", () => {
    expect(perksFor("prime")).toEqual({ halo: true, skipTeaser: true, adFree: true, verifiedBadge: true, pinHours: 48, pinLimit: 1, spotlightCredit: false, analytics: false, frame: false });
  });
  it("gives Platinum Creator everything in Pass plus spotlight, analytics, 3 pins and a frame", () => {
    expect(perksFor("prime_creator")).toEqual({ halo: true, skipTeaser: true, adFree: true, verifiedBadge: true, pinHours: 48, pinLimit: 3, spotlightCredit: true, analytics: true, frame: true });
  });
});
