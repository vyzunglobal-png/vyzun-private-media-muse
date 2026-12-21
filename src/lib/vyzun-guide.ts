/**
 * Built-in VYZUN AI guide answers. These are instant and work for guests;
 * free-form questions go to the signed-in AI guide.
 */
export type GuideAction = "map" | "scan" | "halo" | "reels" | "secrets";

export type GuideAnswer = { text: string; actions: GuideAction[] };

export const GUIDE_STARTERS = ["How to reveal crush?", "What is Aura Score?", "How to pin on Campus Map?"] as const;

export const GUIDE_ANSWERS: Record<(typeof GUIDE_STARTERS)[number], GuideAnswer> = {
  "How to reveal crush?": {
    text: "Open the Scan tab and add your crush in the Double-Blind Crush card. Nobody is told unless they pick you too. When it's mutual, tap \"$4.99 · Reveal Identity & Instant Chat\" to unlock who it is and start chatting.",
    actions: ["scan"],
  },
  "What is Aura Score?": {
    text: "Your Aura Score (40–99) comes from a live face scan. It sets your rarity — up to ULTRA RARE — plus your 4 stat gauges and Aura colour palette on your 3D Aura Card. Share it and dare friends to beat it. It's for fun, not a prediction.",
    actions: ["scan"],
  },
  "How to pin on Campus Map?": {
    text: "Go to Secrets → Campus Map, tap \"Pin Yours\", then tap any spot to drop your glowing pin with an emoji and a short note. It stays live for 24 hours (48 with a Platinum plan) and everyone sees it instantly. Add a VIP Halo ($4.99/mo) to make your pin stand out.",
    actions: ["map", "halo"],
  },
};

/** Facts the AI guide may rely on. Keep prices in sync with the screens that sell them. */
export const GUIDE_FACTS = [
  "Tabs: SCAN, SECRETS, REELS, PROFILE.",
  "Scan: live face scan creates a 3D Aura Card with an Aura Score from 40 to 99, rarity, 4 stat gauges, a 4-colour palette and an AI vibe quote. A $2.99 Boost is offered on the card. The QR button in the Scan header scans friends' VYZUN QR codes or shows your own.",
  "Crush: the Double-Blind Crush card only matches when both people pick each other; '$4.99 · Reveal Identity & Instant Chat' unlocks a mutual match.",
  "Secrets: an Anonymous Inbox with your share link /ask/username; secrets disappear from the inbox after 24 hours; every secret is AI-moderated and can be reported or the sender blocked.",
  "Campus Map: 'Pin Yours' drops one free glowing pin (emoji + short note) for 24 hours, visible live to everyone; the ⚡ Boost button offers Campus Takeover $199/hr, VIP Halo $4.99/mo and a café pin $99/mo; Surprise Vibe Pack $1.99, Vibe Boost $1.99, Daily Campus Spotlight ($49, $99 or $199 a day, fixed prices, no bidding) and an Inter-Campus Battle Pass for $1.99 are paid offers that activate only after verified payment.",
  "Reels: For You, Vibe With and Trending feeds; double-tap to like; the + button opens the Reel Creator Studio with camera, timer, music, filters, text and stickers; privacy can be Public, Secret Drop or Friends Only.",
  "Profile: tap Edit Profile to change your name, username, bio and profile picture; Trophy Cabinet badges; Platinum Pass ($19.99/mo: VIP Halo, skip the teaser video on Tier 1 hints, 48-hour pins, Platinum badge) and Platinum Creator ($49.99/mo: adds a monthly Campus Spotlight credit, Campus Analytics, 3 pins and a custom frame); Creator Dashboard banner. Messages: open someone's profile and tap Message to start a private 1:1 chat that updates live.",
  "Reels: tap the comment bubble to read and post comments instantly.",
  "Sign-in: email and password or Google; guest mode keeps data on the device only.",
  "Safety and help: report or block from any message menu; support email support@vyzun.app (backup vyzun.global@gmail.com); Pricing, Terms, Privacy and Refund pages are linked in the footer. There are no coins or credits and no user payouts.",
].join("\n");
