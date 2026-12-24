import { Bell, Crown, Film, Gift, Ghost, LocateFixed, Megaphone, MapPin, Navigation, Radio, Search, SlidersHorizontal, Sparkles, Store, Swords, Minus, Plus, RotateCcw, Unlock, X, Zap } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import type { PaidAction } from "./PaidActionSheet";
import { ActionDialog } from "./ActionDialog";
import { useVyzunSession } from "@/hooks/use-vyzun-session";
import { supabase } from "@/integrations/supabase/client";
import { directionsUrl, isSpotLive, sponsoredSpotsKey, suggestUsernames, useSponsoredSpots, type SponsoredSpot, campusPinsKey, filterPins, findPinByUsername, formatHintPrice, hintTierLabel, isTeaserHint, HINT_TIERS, normalizePinLocation, parseMapSearch, PIN_EMOJIS, SEARCH_DEBOUNCE_MS, searchPlaces, useCampusPins, useFriendIds, useMyPinHints, useSpotlights, type CampusPin, type LatLng, type MapFilter, type PlaceResult } from "@/lib/campus-pins";
import { entitlementsKey, useEntitlements, usePublicPerks } from "@/lib/entitlements";
import { CAMPUS_TAKEOVER, SPOTLIGHT_TIERS, SURPRISE_PACK, VIBE_BOOST, productPrice } from "@/lib/pricing";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { RewardPlayer } from "./SuspenseReveals";
import { ErrorBoundary } from "./ErrorBoundary";
import { VibeMap, type VibeMapHandle } from "./VibeMap";
import { cn } from "@/lib/utils";

function hoursLeft(expires: string) {
  const h = Math.max(0, (new Date(expires).getTime() - Date.now()) / 3_600_000);
  return h >= 1 ? `${Math.floor(h)}h left` : `${Math.max(1, Math.round(h * 60))}m left`;
}

const FILTERS: ReadonlyArray<readonly [MapFilter, string]> = [["all", "All"], ["friends", "Friends"], ["near", "Near Me"]];
const SPOT_PIN: PaidAction = { title: "Sponsored Café / Spot Pin", price: "$99/mo", description: "Make your glowing café or spot pin visible to everyone on the Vibe Map, with your offer for students nearby. It goes live only after a verified payment." };
const field = "w-full rounded-xl border border-glass-border bg-transparent px-3 py-2 text-sm outline-hidden";
const spotWhere = (label: string, at: LatLng) => label || `${at.lat.toFixed(5)}, ${at.lng.toFixed(5)}`;
type CafeForm = { name: string; offer: string; label: string; at: LatLng | null };
const VIP_GLOW: PaidAction = { title: "VIP Halo", price: "$4.99/mo", description: "A glowing VIP highlight around your pin on the Vibe Map. It switches on only after a verified payment." };
const TAKEOVER: PaidAction = { title: CAMPUS_TAKEOVER.name, price: productPrice(CAMPUS_TAKEOVER), description: "Replace the campus banner with your own message for one hour. It runs only after a verified payment." };
const boostRow = "flex w-full items-center gap-3 rounded-2xl border border-glass-border px-4 py-3 text-left tap active:tap-active";
const round = "h-9 w-9 rounded-full bg-background";

export function CampusRadar({ onPay }: { onPay: (a: PaidAction) => void }) {
  const { session, profile } = useVyzunSession();
  const myId = session?.user.id;
  const cache = useQueryClient();
  const pins = useCampusPins();
  const friends = useFriendIds(myId);
  const map = useRef<VibeMapHandle>(null);
  const [filter, setFilter] = useState<MapFilter>("all");
  const [near, setNear] = useState<LatLng | null>(null);
  const [filterNote, setFilterNote] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<PlaceResult[]>([]);
  const [placeNote, setPlaceNote] = useState<string | null>(null);
  const search = useRef<{ timer?: ReturnType<typeof setTimeout>; run?: AbortController; done?: string; chosen?: string }>({});
  const [searchState, setSearchState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [searchNote, setSearchNote] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [placing, setPlacing] = useState<"pin" | "spot" | null>(null);
  // The pin being moved; null while adding a new one.
  const [editing, setEditing] = useState<CampusPin | null>(null);
  const [controls, setControls] = useState(false);
  const controlBox = useRef<HTMLDivElement>(null);
  const [boost, setBoost] = useState(false);
  const [spotlight, setSpotlight] = useState(false);
  const [spotlightNote, setSpotlightNote] = useState<string | null>(null);
  const [watching, setWatching] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const plan = useEntitlements();
  const lit = useSpotlights();
  const [spot, setSpot] = useState<LatLng | null>(null);
  const [emoji, setEmoji] = useState<string>(PIN_EMOJIS[0]);
  const [note, setNote] = useState("");
  const [tier, setTier] = useState<number | null>(null);
  const [hint, setHint] = useState("");
  const [wantGlow, setWantGlow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState<CampusPin | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const spots = useSponsoredSpots(myId);
  const mySpot = spots.data?.find(item => item.owner_id === myId);
  const [cafeOpen, setCafeOpen] = useState(false);
  const [cafe, setCafe] = useState<CafeForm>({ name: "", offer: "", label: "", at: null });
  const [cafeQuery, setCafeQuery] = useState("");
  const [cafePlaces, setCafePlaces] = useState<PlaceResult[]>([]);
  const [cafeSearch, setCafeSearch] = useState<"idle" | "loading" | "done" | "error">("idle");
  const cafeRun = useRef<AbortController | null>(null);
  const [cafeSaving, setCafeSaving] = useState(false);
  const [cafeError, setCafeError] = useState<string | null>(null);
  const [cafeId, setCafeId] = useState<string | null>(null);
  const shownCafe: SponsoredSpot | undefined = cafeId ? spots.data?.find(item => item.id === cafeId) : undefined;
  const all = pins.data;
  const myPins = useMemo(() => (all ?? []).filter(p => p.user_id === myId), [all, myId]);
  const mine = myPins[0];
  const canAddPin = myPins.length < plan.perks.pinLimit;
  const myHints = useMyPinHints(myId);
  const owners = useMemo(() => [...new Set((all ?? []).map(p => p.user_id))], [all]);
  const publicPerks = usePublicPerks(owners);
  const noSpotlights = useMemo(() => new Set<string>(), []);
  const noPerks = useMemo(() => ({}), []);
  // A hint someone else left on the selected pin, shown once this viewer has unlocked it.
  const selectedHint = useQuery({
    queryKey: ["pin-hint", selected?.id, myId], enabled: !!selected && !!myId && selected.user_id !== myId && !!selected.hint_price_cents, staleTime: 60_000,
    queryFn: async () => (await supabase.rpc("reveal_pin_hint", { _pin: selected?.id ?? "" })).data ?? null,
  });

  // Pin views are sent in small batches, once per pin per visit, for the owner's Campus Analytics.
  const seen = useRef({ sent: new Set<string>(), queue: [] as string[], timer: undefined as ReturnType<typeof setTimeout> | undefined });
  const trackSeen = useCallback((ids: string[]) => {
    const state = seen.current;
    for (const id of ids) if (!state.sent.has(id)) { state.sent.add(id); state.queue.push(id); }
    if (!state.queue.length || state.timer) return;
    state.timer = setTimeout(() => {
      state.timer = undefined;
      const batch = state.queue.splice(0, 50);
      if (batch.length) void supabase.rpc("track_pin_events", { _views: batch }).then(() => undefined);
    }, 2000);
  }, []);
  useEffect(() => () => clearTimeout(seen.current.timer), []);
  const selectPin = useCallback((pin: CampusPin) => {
    setSelected(pin);
    if (pin.user_id !== myId && !pin.pending) void supabase.rpc("track_pin_events", { _tap: pin.id }).then(() => undefined);
  }, [myId]);

  // The map tools close again after a tap outside them.
  useEffect(() => {
    if (!controls) return;
    const close = (event: PointerEvent) => { if (!controlBox.current?.contains(event.target as Node)) setControls(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [controls]);
  const mapTool = (run: () => void) => () => { run(); setControls(false); };
  const visible = useMemo(() => filterPins(all ?? [], filter, { ...(friends.data ? { friendIds: friends.data } : {}), near }), [all, filter, friends.data, near]);
  const parsed = useMemo(() => parseMapSearch(query), [query]);
  const placeQuery = parsed?.kind === "place" ? parsed.query : null;
  const typedUser = parsed?.kind === "user" ? parsed.username : null;
  const [userPrefix, setUserPrefix] = useState<string | null>(null);
  useEffect(() => { const timer = setTimeout(() => setUserPrefix(typedUser), SEARCH_DEBOUNCE_MS); return () => clearTimeout(timer); }, [typedUser]);
  const userHits = useQuery({ queryKey: ["map-user-suggest", userPrefix], enabled: !!userPrefix, staleTime: 60_000, queryFn: () => suggestUsernames(userPrefix ?? "") });

  function goToPlace(place: PlaceResult) {
    setOpen(false);
    // The name now in the box is a chosen result, not a new search; Enter again returns to this same place.
    search.current.chosen = place.name; search.current.done = place.name;
    setQuery(place.name); setPlaces([place]); setPlaceNote(null);
    map.current?.flyTo(place);
    map.current?.markPlace(place);
  }

  /** Looks a place up now; `fly` goes straight to the top match (Search button / Enter). */
  function lookUp(text: string, fly: boolean) {
    const state = search.current;
    clearTimeout(state.timer);
    state.run?.abort();
    const controller = new AbortController();
    state.run = controller;
    setSearchState("loading");
    searchPlaces(text, controller.signal)
      .then(found => {
        if (controller.signal.aborted) return;
        state.done = text;
        setPlaces(found.places); setPlaceNote(found.note ?? null); setSearchState("done");
        const top = found.places[0];
        if (fly && top) goToPlace(top);
      })
      .catch(() => { if (!controller.signal.aborted) { setPlaces([]); setPlaceNote(null); setSearchState("error"); } });
  }

  // Debounced worldwide place search; each new keystroke cancels the request before it.
  useEffect(() => {
    const state = search.current;
    if (placeQuery && placeQuery === state.chosen) return;
    delete state.chosen;
    state.run?.abort();
    if (!placeQuery) { setPlaces([]); setPlaceNote(null); setSearchState("idle"); return; }
    setSearchState("loading");
    state.timer = setTimeout(() => lookUp(placeQuery, false), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(state.timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeQuery]);
  useEffect(() => () => search.current.run?.abort(), []);

  async function goToUser(username: string) {
    setOpen(false);
    setSearchNote(null);
    const pin = all?.find(p => p.username?.toLowerCase() === username) ?? await findPinByUsername(username).catch(() => null);
    if (!pin) { setSearchNote(`@${username} isn't sharing a pin right now.`); return; }
    setFilter("all");
    map.current?.flyTo({ lat: pin.lat, lng: pin.lng, zoom: 17 });
    selectPin(pin);
  }

  function submitSearch(e: FormEvent) {
    e.preventDefault();
    if (parsed?.kind === "user") { void goToUser(parsed.username); return; }
    if (!placeQuery) { if (query.trim()) setSearchNote("Type at least 2 letters of a school, village, town or city."); return; }
    setOpen(true);
    const top = places[0];
    if (searchState === "done" && search.current.done === placeQuery) { if (top) goToPlace(top); }
    else lookUp(placeQuery, true);
  }

  function clearSearch() {
    setQuery(""); setOpen(false); setSearchNote(null);
    map.current?.markPlace(null);
  }

  function chooseFilter(next: MapFilter) {
    setFilterNote(null);
    if (next === "friends" && !session) { setFilter("friends"); setFilterNote("Sign in to see pins from people you vibe with."); return; }
    if (next !== "near") { setFilter(next); return; }
    if (typeof navigator === "undefined" || !navigator.geolocation) { setFilterNote("This device can't share its location. Search for your school or town instead."); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        // Rounded to about 1 km and kept on this device only; it is never saved or shown to others.
        const here = { lat: Math.round(pos.coords.latitude * 100) / 100, lng: Math.round(pos.coords.longitude * 100) / 100 };
        setLocating(false); setNear(here); setFilter("near");
        map.current?.flyTo({ ...here, zoom: 13 });
      },
      () => { setLocating(false); setFilter("all"); setFilterNote("Location is off, so Near Me can't center the map. Allow location for this site, or search for your school or town."); },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  }

  /** Starts placing: a new pin when there is room for one, otherwise a move of the given (or latest) pin. */
  function startPinning(move?: CampusPin) {
    if (!session) { setNotice("Sign in to drop your pin on the Campus Map."); return; }
    setEditing(move ?? (canAddPin ? null : mine ?? null));
    setPlacing("pin");
    setNotice(null);
  }

  function pickSpot(at: LatLng) {
    if (placing === "spot") {
      setCafe(form => ({ ...form, at: normalizePinLocation(at.lat, at.lng), label: "" }));
      setPlacing(null); setCafeOpen(true);
      return;
    }
    setSpot(normalizePinLocation(at.lat, at.lng));
    setEmoji(editing?.emoji ?? PIN_EMOJIS[0]);
    setNote(editing?.note ?? "");
    setTier(editing?.hint_price_cents ?? null);
    setHint(editing ? myHints.data?.[editing.id] ?? "" : "");
    setWantGlow(false);
    setPlacing(null);
  }

  async function savePin() {
    if (!session || !spot) return;
    const price = tier && hint.trim() ? tier : null;
    const hasHalo = !!editing?.glow || plan.perks.halo;
    const glowAfter = wantGlow && !hasHalo;
    setSaving(true);
    const previous = cache.getQueryData<CampusPin[]>(campusPinsKey);
    const optimistic: CampusPin = { id: editing?.id ?? crypto.randomUUID(), user_id: session.user.id, emoji, note: note.trim(), lat: spot.lat, lng: spot.lng, hint_price_cents: price, glow: editing?.glow ?? false, expires_at: new Date(Date.now() + plan.perks.pinHours * 3_600_000).toISOString(), username: profile?.username, avatar_url: profile?.avatar_url ?? null, pending: true };
    cache.setQueryData<CampusPin[]>(campusPinsKey, prev => [optimistic, ...(prev ?? []).filter(p => p.id !== optimistic.id && (plan.perks.pinLimit > 1 || p.user_id !== session.user.id))]);
    setSpot(null);
    const { error } = await supabase.rpc("save_campus_pin", { _emoji: emoji, _note: note.trim().slice(0, 80), _lat: spot.lat, _lng: spot.lng, ...(price ? { _hint_price_cents: price, _hint: hint.trim().slice(0, 120) } : {}), ...(editing ? { _pin_id: editing.id } : {}) });
    setSaving(false); setEditing(null);
    if (error) {
      cache.setQueryData(campusPinsKey, previous);
      setNotice(error.message.includes("pin_limit") ? `You already have ${plan.perks.pinLimit} active ${plan.perks.pinLimit === 1 ? "pin" : "pins"}. Move or remove one first.` : "Your pin couldn't be saved. Try again.");
      void cache.invalidateQueries({ queryKey: campusPinsKey });
      return;
    }
    void cache.invalidateQueries({ queryKey: campusPinsKey });
    void cache.invalidateQueries({ queryKey: ["my-pin-hint"] });
    if (glowAfter) onPay(VIP_GLOW);
  }

  /** Platinum Creator perk: spotlight one of my pins for 24 hours, once a month. The server checks the plan and the credit. */
  async function spendSpotlightCredit(pin: CampusPin) {
    setSpotlightNote(null);
    const { error } = await supabase.rpc("use_spotlight_credit", { _pin: pin.id });
    if (error) { setSpotlightNote(error.message.includes("credit_used") ? "This month's Spotlight credit is already used." : "The Spotlight couldn't start. Try again."); return; }
    setSpotlightNote("Your pin is in the Campus Spotlight for 24 hours.");
    void cache.invalidateQueries({ queryKey: ["campus-spotlights"] });
    void cache.invalidateQueries({ queryKey: entitlementsKey(myId) });
  }

  /** Platinum perk: open a free teaser hint without the video. */
  async function skipTeaser(pin: CampusPin) {
    setUnlocking(true);
    const { error } = await supabase.rpc("claim_plan_hint", { _kind: "pin", _target: pin.id });
    setUnlocking(false);
    if (!error) void selectedHint.refetch();
  }

  async function removePin(pin: CampusPin) {
    const previous = cache.getQueryData<CampusPin[]>(campusPinsKey);
    cache.setQueryData<CampusPin[]>(campusPinsKey, prev => (prev ?? []).filter(p => p.id !== pin.id));
    setSelected(null);
    const { error } = await supabase.from("campus_pins").delete().eq("id", pin.id);
    if (error) { cache.setQueryData(campusPinsKey, previous); setNotice("Couldn't remove your pin."); }
  }

  function openCafe() {
    if (!session) { setNotice("Sign in to claim a café or spot pin on the map."); return; }
    setCafe(mySpot ? { name: mySpot.name, offer: mySpot.offer, label: mySpot.place_label, at: { lat: mySpot.lat, lng: mySpot.lng } } : { name: "", offer: "", label: "", at: null });
    setCafeQuery(""); setCafePlaces([]); setCafeSearch("idle"); setCafeError(null); setCafeOpen(true);
  }

  function findCafePlace(e: FormEvent) {
    e.preventDefault(); e.stopPropagation();
    const text = cafeQuery.trim();
    if (text.length < 2) return;
    cafeRun.current?.abort();
    const controller = new AbortController();
    cafeRun.current = controller;
    setCafeSearch("loading");
    searchPlaces(text, controller.signal)
      .then(found => { if (!controller.signal.aborted) { setCafePlaces(found.places.slice(0, 5)); setCafeSearch("done"); } })
      .catch(() => { if (!controller.signal.aborted) { setCafePlaces([]); setCafeSearch("error"); } });
  }

  function chooseCafePlace(place: PlaceResult) {
    setCafe(form => ({ ...form, at: normalizePinLocation(place.lat, place.lng), label: [place.name, place.detail].filter(Boolean).join(", ").slice(0, 160) }));
    setCafePlaces([]); setCafeSearch("idle");
  }

  async function saveCafe() {
    const at = cafe.at, name = cafe.name.trim();
    if (!session || !at || name.length < 2) return;
    setCafeSaving(true); setCafeError(null);
    const { data, error } = await supabase.rpc("save_sponsored_spot", { _name: name.slice(0, 60), _offer: cafe.offer.trim().slice(0, 120), _place_label: cafe.label.slice(0, 160), _lat: at.lat, _lng: at.lng });
    if (error || !data) { setCafeSaving(false); setCafeError("Your café pin couldn't be saved. Try again."); return; }
    await cache.refetchQueries({ queryKey: sponsoredSpotsKey });
    setCafeSaving(false); setCafeOpen(false);
    map.current?.flyTo({ ...at, zoom: 17 });
    setCafeId(data);
  }

  async function removeCafe(spotPin: SponsoredSpot) {
    setCafeId(null);
    const { error } = await supabase.from("sponsored_spots").delete().eq("id", spotPin.id);
    if (error) setNotice("Couldn't remove your café pin.");
    void cache.invalidateQueries({ queryKey: sponsoredSpotsKey });
  }

  function pay(action: PaidAction) {
    setSelected(null);
    onPay(action);
  }

  const showResults = open && (parsed?.kind === "user" || searchState !== "idle");

  return (
    <section className="space-y-3">
      <button
        onClick={() =>
          onPay({
            title: "Inter-Campus Battle Pass",
            price: "$1.99",
            description: "Join an inter-campus Aura event. Participation activates only after verified payment; no global individual leaderboard.",
          })
        }
        className="glass-card flex w-full items-center gap-3 px-4 py-3 text-left tap active:tap-active"
      >
        <Swords className="h-5 w-5 shrink-0 text-magenta" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">Inter-Campus Battle Pass</span>
          <span className="text-xs text-muted-foreground">Join your campus rivalry for $1.99</span>
        </span>
        <span className="rounded-full bg-gradient-vyzun px-2.5 py-1 text-[11px] font-bold text-primary-foreground">JOIN</span>
      </button>

      <button onClick={() => { setSpotlightNote(null); setSpotlight(true); }} className="glass-card flex w-full items-center gap-3 px-4 py-3 text-left tap active:tap-active">
        <Crown className="h-5 w-5 shrink-0 text-gold" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">Daily Campus Spotlight</span>
          <span className="text-xs text-muted-foreground">Fixed prices from $49/day · no bidding</span>
        </span>
        <span className="rounded-full bg-gradient-gold px-2.5 py-1 text-[11px] font-bold text-background">VIEW</span>
      </button>

      <div className="relative z-20">
        <form role="search" onSubmit={submitSearch} className="neon-search flex items-center gap-2 pl-4 pr-1.5">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            value={query}
            onChange={e => { setQuery(e.target.value); setOpen(true); setSearchNote(null); }}
            onFocus={() => setOpen(true)}
            type="search" enterKeyHint="search" autoComplete="off" maxLength={120}
            placeholder="School, village, city or @username"
            aria-label="Search the map"
            className="min-w-0 flex-1 bg-transparent py-2.5 text-sm outline-hidden placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
          />
          {query && <button type="button" aria-label="Clear search" onClick={clearSearch} className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted-foreground"><X className="h-4 w-4" /></button>}
          <button type="submit" className="shrink-0 rounded-full bg-gradient-vyzun px-3.5 py-1.5 text-xs font-bold text-primary-foreground tap active:tap-active">Search</button>
        </form>
        {showResults && (
          <div className="absolute inset-x-0 top-full mt-1 max-h-64 overflow-y-auto rounded-2xl border border-glass-border bg-background p-1 shadow-lg">
            {parsed?.kind === "user" && <button type="button" onClick={() => void goToUser(parsed.username)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold hover:bg-muted"><MapPin className="h-4 w-4 shrink-0 text-cyan" />Jump to @{parsed.username}'s pin</button>}
            {parsed?.kind === "user" && (userHits.data ?? []).filter(name => name.toLowerCase() !== parsed.username).map(name => (
              <button key={name} type="button" onClick={() => { setQuery(`@${name}`); void goToUser(name.toLowerCase()); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-muted"><span className="font-semibold">@{name}</span></button>
            ))}
            {parsed?.kind === "place" && searchState === "loading" && <p role="status" className="px-3 py-2.5 text-sm text-muted-foreground">Searching…</p>}
            {parsed?.kind === "place" && searchState === "error" && (
              <div role="alert" className="space-y-2 px-3 py-2.5 text-sm text-muted-foreground">
                <p>Search isn't reachable right now. Check your connection and try again.</p>
                <Button type="button" size="sm" variant="outline" onClick={() => lookUp(parsed.query, false)}>Try again</Button>
              </div>
            )}
            {parsed?.kind === "place" && searchState === "done" && places.length === 0 && (
              <div role="status" className="space-y-1.5 px-3 py-2.5 text-sm">
                <p className="font-semibold">No place found for "{parsed.query}".</p>
                <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
                  <li>Try another spelling, or the English spelling.</li>
                  <li>Add the city or state, like "Westwood, Los Angeles".</li>
                  <li>For a small school or shop, search its street, village or town, then zoom in.</li>
                </ul>
                <Button type="button" size="sm" variant="outline" onClick={() => lookUp(parsed.query, false)}>Try again</Button>
              </div>
            )}
            {parsed?.kind === "place" && searchState === "done" && placeNote && <p role="status" className="px-3 py-2 text-xs text-muted-foreground">{placeNote}</p>}
            {parsed?.kind === "place" && searchState === "done" && places.map(place => (
              <button key={place.id} type="button" onClick={() => goToPlace(place)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 rounded-xl px-3 py-2 text-left hover:bg-muted">
                <span className="truncate text-sm font-semibold">{place.name}</span>
                <span className="rounded-full border border-glass-border px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">{place.kind}</span>
                {place.detail && <span className="col-span-2 truncate text-xs text-muted-foreground">{place.detail}</span>}
              </button>
            ))}
          </div>
        )}
      </div>
      {searchNote && <p role="status" className="px-1 text-xs text-muted-foreground">{searchNote}</p>}

      <div className="flex gap-2" role="group" aria-label="Filter pins">
        {FILTERS.map(([value, label]) => (
          <button key={value} type="button" aria-pressed={filter === value} disabled={value === "near" && locating} onClick={() => chooseFilter(value)}
            className={cn("glass-surface flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold text-muted-foreground", filter === value && "bg-gradient-vyzun text-primary-foreground")}>
            {value === "near" && <LocateFixed className="h-3.5 w-3.5" />}{value === "near" && locating ? "Locating…" : label}
          </button>
        ))}
      </div>
      {filterNote && <p role="status" className="px-1 text-xs text-muted-foreground">{filterNote}</p>}

      <div className={cn("relative isolate h-[65dvh] min-h-[460px] overflow-hidden rounded-3xl border border-glass-border bg-background", placing && "ring-2 ring-cyan")}>
        <ErrorBoundary label="The map" className="absolute inset-0 z-[1] grid place-content-center gap-3 bg-background p-6 text-center">
          <VibeMap ref={map} pins={visible} spots={spots.data ?? []} perks={publicPerks.data ?? noPerks} spotlights={lit.data ?? noSpotlights} myId={myId} placing={placing !== null} onPick={pickSpot} onSelect={selectPin} onSpot={item => setCafeId(item.id)} onSeen={trackSeen} />
        </ErrorBoundary>

        <Button onClick={() => setBoost(true)} aria-haspopup="dialog" className="absolute left-3 top-3 z-10 h-9 rounded-full bg-gradient-vyzun px-3.5 text-xs font-bold text-primary-foreground"><Zap className="h-4 w-4" />Boost</Button>

        <div ref={controlBox} className="absolute right-3 top-3 z-10 flex flex-col items-end gap-1">
          <Button variant="outline" size="icon" aria-label="Map tools" aria-expanded={controls} onClick={() => setControls(open => !open)} className={round}><SlidersHorizontal className="h-4 w-4" /></Button>
          {controls && <>
            <Button variant="outline" size="icon" aria-label="Zoom in" onClick={mapTool(() => map.current?.zoomIn())} className={round}><Plus className="h-4 w-4" /></Button>
            <Button variant="outline" size="icon" aria-label="Zoom out" onClick={mapTool(() => map.current?.zoomOut())} className={round}><Minus className="h-4 w-4" /></Button>
            <Button variant="outline" size="icon" aria-label="Reset map" onClick={mapTool(() => map.current?.reset())} className={round}><RotateCcw className="h-4 w-4" /></Button>
          </>}
        </div>

        {placing && <p role="status" className="absolute inset-x-6 top-16 z-10 rounded-xl bg-background px-3 py-2 text-center text-xs font-semibold">{placing === "spot" ? "Tap the map where your café or spot is" : editing ? "Tap the new spot for your pin" : "Tap any spot to drop your pin"} · <button className="text-cyan underline" onClick={() => { if (placing === "spot") setCafeOpen(true); setPlacing(null); setEditing(null); }}>Cancel</button></p>}
        {pins.isSuccess && <span className="absolute bottom-16 left-3 z-10 rounded-full bg-background px-2.5 py-1 text-[10px] font-semibold">● Live · {visible.length} {visible.length === 1 ? "pin" : "pins"}</span>}
        {pins.isError && <span role="alert" className="absolute bottom-16 left-3 z-10 rounded-full bg-background px-2.5 py-1 text-[10px] font-semibold">Pins couldn't load · <button className="text-cyan underline" onClick={() => void pins.refetch()}>Retry</button></span>}

        <div className="absolute inset-x-3 bottom-3 z-10 grid grid-cols-2 gap-2">
          <button
            onClick={() => startPinning()}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-vyzun py-2.5 text-sm font-semibold text-primary-foreground tap active:tap-active"
          >
            <MapPin className="h-4 w-4" /> {!mine ? "Pin Yours" : canAddPin ? `Add Pin ${myPins.length + 1}/${plan.perks.pinLimit}` : "Move Pin"} · Free
          </button>
          <button
            onClick={() => onPay({ title: SURPRISE_PACK.name, price: productPrice(SURPRISE_PACK), description: SURPRISE_PACK.blurb })}
            className="flex min-w-0 items-center justify-center gap-1.5 rounded-xl border border-glass-border bg-background px-2 py-2.5 text-sm font-semibold tap active:tap-active"
          >
            <Gift className="h-4 w-4 shrink-0 text-magenta" /> <span className="truncate">Surprise Vibe Pack · {productPrice(SURPRISE_PACK)}</span>
          </button>
        </div>
      </div>
      <ActionDialog title={spot ? (editing ? "Move your pin" : "Drop your pin") : null} description={`Visible to everyone on the Campus Map for ${plan.perks.pinHours} hours.`} onClose={() => { setSpot(null); setEditing(null); }}>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Pin emoji">
          {PIN_EMOJIS.map(e => <Button key={e} type="button" variant={emoji === e ? "default" : "outline"} size="icon" aria-pressed={emoji === e} onClick={() => setEmoji(e)}>{e}</Button>)}
        </div>
        <input value={note} onChange={e => setNote(e.target.value)} maxLength={80} placeholder="Add a short note (optional)" aria-label="Pin note" className="w-full rounded-xl border border-glass-border bg-transparent px-3 py-2 text-sm outline-hidden" />
        <div className="space-y-2">
          <p className="text-xs font-semibold">Paid hint (optional)</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Hint unlock price">
            <Button type="button" size="sm" variant={tier === null ? "default" : "outline"} aria-pressed={tier === null} onClick={() => setTier(null)}>No hint</Button>
            {HINT_TIERS.map(cents => <Button key={cents} type="button" size="sm" variant={tier === cents ? "default" : "outline"} aria-pressed={tier === cents} onClick={() => setTier(cents)}>{hintTierLabel(cents)}</Button>)}
          </div>
          {tier !== null && <input value={hint} onChange={e => setHint(e.target.value)} maxLength={120} placeholder="Secret hint people unlock" aria-label="Secret hint" className="w-full rounded-xl border border-glass-border bg-transparent px-3 py-2 text-sm outline-hidden" />}
          <p className="text-xs text-muted-foreground">Add a Mystery Hint Boost ($0.99) — app feature only, no user payouts.</p>
          {tier !== null && <p className="text-xs text-muted-foreground">{isTeaserHint(tier) ? "Free teaser: others unlock your hint by watching a short video. Nobody is charged." : `Your hint stays hidden until someone unlocks it for ${formatHintPrice(tier)}.`}</p>}
        </div>
        {editing?.glow || plan.perks.halo
          ? <p className="flex items-center gap-1.5 text-xs font-semibold text-gold"><Sparkles className="h-3.5 w-3.5" />VIP Halo is active on your pin</p>
          : <label className="flex items-center gap-2 rounded-xl border border-gold/50 px-3 py-2 text-sm font-semibold"><input type="checkbox" checked={wantGlow} onChange={e => setWantGlow(e.target.checked)} className="h-4 w-4 accent-[var(--vz-gold)]" /><Sparkles className="h-4 w-4 text-gold" />Add VIP Halo · $4.99/mo</label>}
        <Button className="bg-gradient-vyzun" disabled={saving || (tier !== null && !hint.trim())} onClick={() => void savePin()}><MapPin />{saving ? "Pinning…" : "Drop pin"}</Button>
      </ActionDialog>
      <ActionDialog title={selected ? `${selected.emoji} @${selected.username ?? "viber"}` : null} description={selected ? `${selected.note || "Dropped a pin here."} · ${hoursLeft(selected.expires_at)}` : undefined} onClose={() => setSelected(null)}>
        {selected && (selected.user_id === myId
          ? <>
              {selected.hint_price_cents && <p className="text-sm text-muted-foreground">Your hint ({isTeaserHint(selected.hint_price_cents) ? "free teaser" : `${formatHintPrice(selected.hint_price_cents)} to unlock`}): <span className="font-semibold text-foreground">{myHints.data?.[selected.id] || "…"}</span></p>}
              {selected.glow || plan.perks.halo ? <p className="flex items-center gap-1.5 text-xs font-semibold text-gold"><Sparkles className="h-3.5 w-3.5" />VIP Halo is active</p> : <Button variant="outline" className="border-gold/60" onClick={() => pay(VIP_GLOW)}><Sparkles className="text-gold" />Add VIP Halo · $4.99/mo</Button>}
              {plan.perks.spotlightCredit && (lit.data?.has(selected.id)
                ? <p className="flex items-center gap-1.5 text-xs font-semibold text-gold"><Crown className="h-3.5 w-3.5" />In the Campus Spotlight</p>
                : <Button variant="outline" className="border-gold/60" disabled={plan.spotlightUsed} onClick={() => void spendSpotlightCredit(selected)}><Crown className="text-gold" />{plan.spotlightUsed ? "Spotlight credit used this month" : "Use my monthly Spotlight credit"}</Button>)}
              {spotlightNote && <p role="status" className="text-xs text-muted-foreground">{spotlightNote}</p>}
              <div className="grid grid-cols-2 gap-2"><Button variant="outline" onClick={() => { const pin = selected; setSelected(null); startPinning(pin); }}>Move pin</Button><Button variant="outline" className="border-destructive/60 text-destructive" onClick={() => void removePin(selected)}>Remove pin</Button></div>
            </>
          : <>
              {selected.hint_price_cents && (selectedHint.data
                ? <p className="flex items-start gap-2 rounded-xl border border-glass-border px-3 py-2 text-sm"><Unlock className="mt-0.5 h-4 w-4 shrink-0 text-emerald" /><span className="min-w-0 break-words">{selectedHint.data}</span></p>
                : isTeaserHint(selected.hint_price_cents)
                  ? <>
                      {plan.perks.skipTeaser && <Button variant="outline" className="border-gold/60" disabled={unlocking} onClick={() => void skipTeaser(selected)}><Unlock className="text-gold" />{unlocking ? "Unlocking…" : "Skip the video · Platinum"}</Button>}
                      <Button className="h-auto whitespace-normal bg-gradient-vyzun py-2.5" disabled={!session} onClick={() => setWatching(selected.id)}><Film />Watch short video to unlock (Free teaser)</Button>
                      {!session && <p className="text-xs text-muted-foreground">Sign in to unlock hints.</p>}
                    </>
                  : <Button className="bg-gradient-vyzun" onClick={() => pay({ title: "Mystery Hint Boost", price: formatHintPrice(selected.hint_price_cents ?? 0), description: `See the secret hint @${selected.username ?? "viber"} left on this pin. App feature only, no user payouts. It unlocks only after a verified payment.` })}>Mystery Hint Boost · {formatHintPrice(selected.hint_price_cents)}</Button>)}
              {selected.username && <div className="grid grid-cols-2 gap-2"><Button asChild variant="outline"><Link to="/profile" search={{ u: selected.username }}>View profile</Link></Button><Button asChild className="bg-gradient-secret"><Link to="/messages" search={{ to: selected.username }}>Message</Link></Button></div>}
            </>)}
      </ActionDialog>
      {watching && <RewardPlayer kind="pin" id={watching} tier={1} onClose={() => setWatching(null)} onDone={() => { setWatching(null); void selectedHint.refetch(); }} />}
      <ActionDialog title={spotlight ? "Daily Campus Spotlight" : null} description="Your pin is highlighted on the Campus Map for one day. Three fixed prices — nobody bids." onClose={() => setSpotlight(false)}>
        {SPOTLIGHT_TIERS.map(item => (
          <button key={item.id} type="button" className={boostRow} onClick={() => { setSpotlight(false); onPay({ title: item.name, price: productPrice(item), description: `${item.blurb} It starts only after a verified payment.` }); }}>
            <Crown className="h-5 w-5 shrink-0 text-gold" />
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{item.name.replace("Daily Campus Spotlight · ", "")}</span><span className="block text-xs text-muted-foreground">{item.blurb}</span></span>
            <span className="shrink-0 text-sm font-bold">{productPrice(item)}</span>
          </button>
        ))}
        {plan.perks.spotlightCredit && <p className="text-xs text-muted-foreground">Platinum Creator: {plan.spotlightUsed ? "this month's Spotlight credit is used." : "you have one Spotlight credit this month. Tap one of your pins to use it."}</p>}
      </ActionDialog>
      <Sheet open={boost} onOpenChange={setBoost}>
        <SheetContent side="bottom" className="vz-modal-surface mx-auto max-w-lg rounded-t-3xl pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
          <SheetHeader><SheetTitle className="flex items-center gap-2"><Zap className="h-5 w-5 text-cyan" />Boost</SheetTitle><SheetDescription>Stand out on the Campus Map. Each boost starts only after a verified payment.</SheetDescription></SheetHeader>
          <div className="mt-4 grid gap-2">
            <button type="button" className={boostRow} onClick={() => { setBoost(false); onPay(TAKEOVER); }}><Radio className="h-5 w-5 shrink-0 text-magenta" /><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Campus Takeover</span><span className="block text-xs text-muted-foreground">Your message on the campus banner for one hour</span></span><span className="shrink-0 text-sm font-bold">$199/hr</span></button>
            <button type="button" className={boostRow} onClick={() => { setBoost(false); onPay(VIP_GLOW); }}><Sparkles className="h-5 w-5 shrink-0 text-gold" /><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">VIP Halo</span><span className="block text-xs text-muted-foreground">{plan.perks.halo ? "Included in your Platinum plan" : "A glowing highlight around your pin"}</span></span><span className="shrink-0 text-sm font-bold">$4.99/mo</span></button>
            <button type="button" className={boostRow} onClick={() => { setBoost(false); openCafe(); }}><Store className="h-5 w-5 shrink-0 text-emerald" /><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Advertise Your Café / Spot</span><span className="block text-xs text-muted-foreground">A gold pin with your student offer</span></span><span className="shrink-0 text-sm font-bold">$99/mo</span></button>
          </div>
        </SheetContent>
      </Sheet>
      <ActionDialog title={cafeOpen ? "Claim Your Café / Spot Pin ($99/mo)" : null} description="Your pin shows to you as a preview first. It goes live for everyone after the $99/mo payment." onClose={() => setCafeOpen(false)}>
        <input value={cafe.name} onChange={e => setCafe(form => ({ ...form, name: e.target.value }))} maxLength={60} placeholder="Café / Spot name" aria-label="Café or spot name" className={field} />
        <input value={cafe.offer} onChange={e => setCafe(form => ({ ...form, offer: e.target.value }))} maxLength={120} placeholder="Tagline or student offer (optional)" aria-label="Tagline or student offer" className={field} />
        <div className="space-y-2">
          <p className="text-xs font-semibold">Location</p>
          <form onSubmit={findCafePlace} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <input value={cafeQuery} onChange={e => setCafeQuery(e.target.value)} type="search" autoComplete="off" maxLength={120} placeholder="Search street, area or town" aria-label="Search café location" className={field} />
            <Button type="submit" variant="outline" disabled={cafeQuery.trim().length < 2 || cafeSearch === "loading"}>{cafeSearch === "loading" ? "Finding…" : "Find"}</Button>
          </form>
          {cafeSearch === "error" && <p role="alert" className="text-xs text-muted-foreground">Search isn't reachable right now. Tap the spot on the map instead.</p>}
          {cafeSearch === "done" && cafePlaces.length === 0 && <p role="status" className="text-xs text-muted-foreground">No place found. Try another spelling, or tap the spot on the map.</p>}
          {cafePlaces.map(place => (
            <button key={place.id} type="button" onClick={() => chooseCafePlace(place)} className="block w-full rounded-xl border border-glass-border px-3 py-2 text-left hover:bg-muted">
              <span className="block truncate text-sm font-semibold">{place.name}</span>
              {place.detail && <span className="block truncate text-xs text-muted-foreground">{place.detail}</span>}
            </button>
          ))}
          <Button type="button" variant="outline" className="w-full" onClick={() => { setCafeOpen(false); setPlacing("spot"); }}><MapPin />Tap the spot on the map</Button>
          <p role="status" className="text-xs text-muted-foreground">{cafe.at ? <>Pin location: <span className="font-semibold text-foreground">{spotWhere(cafe.label, cafe.at)}</span></> : "No location chosen yet."}</p>
        </div>
        {cafeError && <p role="alert" className="text-xs font-semibold text-destructive">{cafeError}</p>}
        <Button className="bg-gradient-gold text-background" disabled={cafeSaving || !cafe.at || cafe.name.trim().length < 2} onClick={() => void saveCafe()}><Store />{cafeSaving ? "Saving…" : mySpot ? "Update preview pin" : "Place preview pin"}</Button>
      </ActionDialog>
      <ActionDialog title={shownCafe ? `☕ ${shownCafe.name}` : null} description={shownCafe ? (isSpotLive(shownCafe) ? "Sponsored café / spot" : "Preview · not visible to others until the $99/mo payment is made") : undefined} onClose={() => setCafeId(null)}>
        {shownCafe && <>
          {shownCafe.offer && <p className="rounded-xl border border-gold/50 px-3 py-2 text-sm font-semibold">{shownCafe.offer}</p>}
          <p className="flex items-start gap-1.5 text-sm text-muted-foreground"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gold" /><span className="min-w-0 break-words">{spotWhere(shownCafe.place_label, shownCafe)}</span></p>
          <Button asChild className="bg-gradient-gold text-background"><a href={directionsUrl(shownCafe)} target="_blank" rel="noreferrer"><Navigation />Claim Offer / Directions</a></Button>
          {shownCafe.owner_id === myId && <>
            {!isSpotLive(shownCafe) && <Button className="bg-gradient-vyzun" onClick={() => { setCafeId(null); onPay(SPOT_PIN); }}>Activate for everyone · $99/mo</Button>}
            <div className="grid grid-cols-2 gap-2"><Button variant="outline" onClick={() => { setCafeId(null); openCafe(); }}>Edit</Button><Button variant="outline" className="border-destructive/60 text-destructive" onClick={() => void removeCafe(shownCafe)}>Remove</Button></div>
          </>}
        </>}
      </ActionDialog>
      <ActionDialog title={notice ? "Campus Map" : null} description={notice ?? undefined} onClose={() => setNotice(null)} />
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={() => startPinning()} className="h-auto border-magenta/50 py-3"><Ghost className="h-4 w-4 text-magenta" />Free Vibe Drop</Button>
        <Button variant="outline" onClick={() => onPay({ title: VIBE_BOOST.name, price: productPrice(VIBE_BOOST), description: `${VIBE_BOOST.blurb} Delivered only after a verified payment.` })} className="h-auto border-magenta/50 py-3"><Sparkles className="h-4 w-4 text-magenta" />Vibe Boost · {productPrice(VIBE_BOOST)}</Button>
      </div>

      <button
        onClick={() =>
          onPay({
            title: "Mega Blast",
            price: "$49.99",
            description: "Send one moderated message as a notification to up to 5,000 students on your campus who allow campus alerts.",
          })
        }
        className="glass-card flex w-full items-center gap-3 px-4 py-3 text-left tap active:tap-active"
      >
        <Megaphone className="h-5 w-5 shrink-0 text-cyan" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">Mega Blast</span>
          <span className="text-xs text-muted-foreground">Up to 5,000 opted-in campus alerts</span>
        </span>
        <span className="flex items-center gap-1 text-sm font-bold">
          <Bell className="h-3.5 w-3.5" /> $49.99
        </span>
      </button>
    </section>
  );
}
