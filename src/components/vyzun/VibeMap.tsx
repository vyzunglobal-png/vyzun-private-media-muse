import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import "leaflet/dist/leaflet.css";
import { Button } from "@/components/ui/button";
import { HOME_VIEW, framePlace, isSpotLive, type CampusPin, type LatLng, type PlaceResult, type SponsoredSpot } from "@/lib/campus-pins";
import type { Frame, PublicPerk } from "@/lib/entitlements";

export type VibeMapHandle = {
  zoomIn: () => void;
  zoomOut: () => void;
  /** Returns to the last searched place, or to the campus the map opens on when nothing has been searched. */
  reset: () => void;
  /** A found place is framed by its type and outline; a bare point flies to the given zoom. */
  flyTo: (target: PlaceResult | (LatLng & { zoom: number })) => void;
  /** Shows a marker on a searched place (not a user pin), or clears it with null. */
  markPlace: (place: (LatLng & { name: string }) | null) => void;
};

type Props = {
  pins: CampusPin[]; spots: SponsoredSpot[]; myId?: string | undefined; placing: boolean;
  /** Plan perks other people can see (halo, frame), keyed by user id, and the pins with an active spotlight. */
  perks: Record<string, PublicPerk>; spotlights: ReadonlySet<string>;
  onPick: (spot: LatLng) => void; onSelect: (pin: CampusPin) => void; onSpot: (spot: SponsoredSpot) => void;
  /** Pins from other people that just came into view, for the owner's analytics. */
  onSeen: (pinIds: string[]) => void;
};
type Look = { halo: boolean; frame: Frame | null; spotlight: boolean };

/** The map zooms past the sharpest street tiles (`native`) by enlarging them, so villages and streets can be inspected closely. */
const MAX_ZOOM = 21;
/** One street view everywhere: OpenStreetMap's standard map, with roads, buildings, parks and place names worldwide. */
const STREET = { url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", native: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors' };
const TILE_RETRIES = 2;
/** Below this zoom, pins that would overlap are drawn as one counted cluster. */
const CLUSTER_UNTIL_ZOOM = 17;
const CLUSTER_PX = 56;

function calm() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Marker body is built with DOM nodes (never HTML strings) so user text can't inject markup. */
function pinElement(pin: CampusPin, mine: boolean, look: Look) {
  const root = document.createElement("div");
  root.className = `relative flex flex-col items-center ${pin.pending ? "opacity-70" : ""}`;
  if (look.spotlight) {
    const tag = document.createElement("span");
    tag.className = "absolute -top-4 whitespace-nowrap rounded-full bg-gold px-1.5 text-[9px] font-bold text-background";
    tag.textContent = "★ Spotlight";
    root.append(tag);
  }
  const face = document.createElement("span");
  face.className = `grid h-11 w-11 place-items-center overflow-hidden rounded-[30%] border-2 bg-background text-xl shadow-[var(--glow-neon)] ${look.frame ? `vz-frame-${look.frame}` : mine ? "border-gold" : "border-cyan"} ${look.halo || look.spotlight ? "vz-pin-glow" : ""}`;
  if (pin.avatar_url) {
    const img = document.createElement("img");
    img.src = pin.avatar_url; img.alt = ""; img.className = "h-full w-full object-cover";
    img.onerror = () => { img.remove(); face.textContent = pin.emoji; };
    face.append(img);
  } else face.textContent = pin.emoji;
  root.append(face);
  if (pin.avatar_url) {
    const badge = document.createElement("span");
    badge.className = "-mt-3 text-base"; badge.textContent = pin.emoji;
    root.append(badge);
  }
  const stem = document.createElement("span");
  stem.className = "h-2 w-0.5 bg-cyan";
  root.append(stem);
  return root;
}

/** Several nearby pins drawn as one counted bubble; tapping it zooms in until they separate. */
function clusterElement(count: number) {
  const root = document.createElement("span");
  root.className = "grid h-11 w-11 place-items-center rounded-full border-2 border-cyan bg-background text-sm font-bold text-foreground shadow-[var(--glow-neon)]";
  root.textContent = count > 99 ? "99+" : String(count);
  return root;
}

/** Marker for a searched place: a magenta drop with the place name, clearly different from user pins. */
function placeElement(name: string) {
  const root = document.createElement("div");
  root.className = "flex w-40 flex-col items-center";
  const drop = document.createElement("span");
  drop.className = "mt-1.5 block h-6 w-6 rotate-45 rounded-[50%_50%_0_50%] border-2 border-background bg-magenta shadow-lg";
  const label = document.createElement("span");
  label.className = "mt-2 max-w-full truncate rounded-full border border-glass-border bg-background px-2 py-0.5 text-[10px] font-semibold text-foreground";
  label.textContent = name;
  root.append(drop, label);
  return root;
}

/** Marker for a sponsored café / spot: a glowing gold badge with its name. */
function spotElement(spot: SponsoredSpot) {
  const root = document.createElement("div");
  root.className = "flex w-40 flex-col items-center";
  const face = document.createElement("span");
  face.className = "vz-pin-glow grid h-11 w-11 place-items-center rounded-full border-2 border-gold bg-background text-xl";
  face.textContent = "☕";
  const label = document.createElement("span");
  label.className = "mt-1.5 max-w-full truncate rounded-full border border-gold bg-background px-2 py-0.5 text-[10px] font-bold text-foreground";
  label.textContent = isSpotLive(spot) ? spot.name : `${spot.name} · Preview`;
  root.append(face, label);
  return root;
}

const signature = (pin: CampusPin, mine: boolean, look: Look) => [pin.lat, pin.lng, pin.emoji, pin.avatar_url, pin.pending, pin.username, pin.note, mine, look.halo, look.frame, look.spotlight].join("|");

/** Real zoomable world map. Pins are drawn imperatively so dragging and zooming never re-render React. */
export const VibeMap = forwardRef<VibeMapHandle, Props>(function VibeMap({ pins, spots, myId, placing, perks, spotlights, onPick, onSelect, onSpot, onSeen }, ref) {
  const box = useRef<HTMLDivElement>(null);
  const lib = useRef<typeof Leaflet | null>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const markers = useRef(new Map<string, { marker: Leaflet.Marker; sig: string }>());
  const spotMarkers = useRef(new Map<string, { marker: Leaflet.Marker; sig: string }>());
  const live = useRef({ pins, spots, myId, placing, perks, spotlights, onPick, onSelect, onSpot, onSeen });
  live.current = { pins, spots, myId, placing, perks, spotlights, onPick, onSelect, onSpot, onSeen };
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [trouble, setTrouble] = useState(false);
  const busy = useRef<HTMLParagraphElement>(null);
  const home = useRef<(LatLng & { zoom: number }) | null>(null);
  const [attempt, setAttempt] = useState(0);
  const tiles = useRef<Leaflet.TileLayer | null>(null);
  const place = useRef<{ target: (LatLng & { name: string }) | null; marker: Leaflet.Marker | null }>({ target: null, marker: null });

  // Leaflet ignores zoom taps while a zoom is animating, so quick taps on + / − are queued here and applied in turn.
  const wanted = useRef<number | null>(null);
  function stepZoom(delta: number) {
    const m = map.current;
    if (!m) return;
    wanted.current = Math.min(m.getMaxZoom(), Math.max(m.getMinZoom(), Math.round(wanted.current ?? m.getZoom()) + delta));
    m.setZoom(wanted.current);
  }

  /** The "Loading…" chip is switched directly on the element, so panning (which loads tiles) never re-renders React. */
  function setLoading(on: boolean) {
    if (busy.current) busy.current.hidden = !on;
  }

  function drawLayer() {
    const L = lib.current, m = map.current;
    if (!L || !m) return;
    tiles.current?.remove();
    setLoading(false);
    let loaded = 0, failed = 0;
    const tries = new WeakMap<object, number>();
    const tile = L.tileLayer(STREET.url, { maxZoom: MAX_ZOOM, maxNativeZoom: STREET.native, attribution: STREET.attribution, crossOrigin: true, keepBuffer: 3 });
    tile.on("loading", () => setLoading(true));
    tile.on("load", () => setLoading(false));
    tile.on("tileload", () => { loaded += 1; failed = 0; setTrouble(false); });
    tile.on("tileerror", (event: Leaflet.TileErrorEvent) => {
      // A failed image is asked for again twice before it counts as a failure.
      const img = event.tile, count = tries.get(img) ?? 0;
      if (count < TILE_RETRIES && img.src) {
        tries.set(img, count + 1);
        const src = img.src;
        setTimeout(() => { if (tiles.current === tile) img.src = src; }, 700 * (count + 1));
        return;
      }
      failed += 1;
      if (failed >= 4 || loaded === 0) setTrouble(true);
    });
    tiles.current = tile.addTo(m);
    setTrouble(false);
  }

  function drawPlace() {
    const L = lib.current, m = map.current;
    place.current.marker?.remove();
    place.current.marker = null;
    const target = place.current.target;
    if (!L || !m || !target) return;
    place.current.marker = L.marker([target.lat, target.lng], {
      icon: L.divIcon({ html: placeElement(target.name), className: "vz-pin", iconSize: [160, 60], iconAnchor: [80, 35] }),
      interactive: false, keyboard: false, alt: `Searched place: ${target.name}`, zIndexOffset: -100,
    }).addTo(m);
  }

  /** Draws only the pins inside the visible area (plus a margin), merging overlapping ones into clusters. Runs after every pan and zoom. */
  function syncMarkers() {
    const L = lib.current, m = map.current;
    if (!L || !m) return;
    const { pins: list, myId: me, perks: perkOf, spotlights: lit } = live.current;
    const zoom = m.getZoom(), level = Math.round(zoom);
    const area = m.getBounds().pad(0.25);
    const groups = new Map<string, CampusPin[]>();
    for (const pin of list) {
      if (!area.contains([pin.lat, pin.lng])) continue;
      const point = m.project([pin.lat, pin.lng], level);
      const alone = zoom >= CLUSTER_UNTIL_ZOOM || pin.user_id === me || lit.has(pin.id);
      const key = alone ? pin.id : `c:${level}:${Math.floor(point.x / CLUSTER_PX)}:${Math.floor(point.y / CLUSTER_PX)}`;
      const group = groups.get(key);
      if (group) group.push(pin); else groups.set(key, [pin]);
    }
    const drawn = new Set<string>();
    const fresh: string[] = [];
    for (const [key, group] of groups) {
      const pin = group[0];
      if (!pin) continue;
      if (group.length > 1) {
        const lat = group.reduce((sum, item) => sum + item.lat, 0) / group.length, lng = group.reduce((sum, item) => sum + item.lng, 0) / group.length;
        const id = `${key}:${group.length}`;
        drawn.add(id);
        if (markers.current.has(id)) continue;
        const label = `${group.length} pins here. Zoom in to see them.`;
        const marker = L.marker([lat, lng], { icon: L.divIcon({ html: clusterElement(group.length), className: "vz-pin", iconSize: [44, 44], iconAnchor: [22, 22] }), title: label, alt: label, keyboard: true });
        marker.on("click", () => { if (!live.current.placing) m.flyTo([lat, lng], Math.min(MAX_ZOOM, m.getZoom() + 2), { animate: !calm() }); });
        marker.addTo(m);
        markers.current.set(id, { marker, sig: id });
        continue;
      }
      drawn.add(pin.id);
      const mine = pin.user_id === me;
      const perk = perkOf[pin.user_id];
      const look: Look = { halo: !!pin.glow || !!perk, frame: perk?.frame ?? null, spotlight: lit.has(pin.id) };
      const sig = signature(pin, mine, look);
      const existing = markers.current.get(pin.id);
      if (existing?.sig === sig) continue;
      if (!existing && !mine && !pin.pending) fresh.push(pin.id);
      existing?.marker.remove();
      const label = `Pin by @${pin.username ?? "viber"}${pin.note ? `: ${pin.note}` : ""}`;
      const marker = L.marker([pin.lat, pin.lng], {
        icon: L.divIcon({ html: pinElement(pin, mine, look), className: "vz-pin", iconSize: [44, 56], iconAnchor: [22, 56] }),
        title: label, alt: label, keyboard: true, riseOnHover: true, zIndexOffset: look.spotlight ? 750 : look.halo ? 500 : mine ? 250 : 0,
      });
      marker.on("click", () => {
        if (live.current.placing) return;
        const current = live.current.pins.find(p => p.id === pin.id);
        if (current) live.current.onSelect(current);
      });
      marker.addTo(m);
      markers.current.set(pin.id, { marker, sig });
    }
    for (const [id, entry] of markers.current) if (!drawn.has(id)) { entry.marker.remove(); markers.current.delete(id); }
    if (fresh.length) live.current.onSeen(fresh);
  }

  function syncSpots() {
    const L = lib.current, m = map.current;
    if (!L || !m) return;
    const seen = new Set<string>();
    for (const spot of live.current.spots) {
      seen.add(spot.id);
      const sig = [spot.lat, spot.lng, spot.name, isSpotLive(spot)].join("|");
      const existing = spotMarkers.current.get(spot.id);
      if (existing?.sig === sig) continue;
      existing?.marker.remove();
      const label = `Sponsored spot: ${spot.name}`;
      const marker = L.marker([spot.lat, spot.lng], {
        icon: L.divIcon({ html: spotElement(spot), className: "vz-pin vz-spot", iconSize: [160, 68], iconAnchor: [80, 22] }),
        title: label, alt: label, keyboard: true, riseOnHover: true, zIndexOffset: 400,
      });
      marker.on("click", () => {
        if (live.current.placing) return;
        const current = live.current.spots.find(item => item.id === spot.id);
        if (current) live.current.onSpot(current);
      });
      marker.addTo(m);
      spotMarkers.current.set(spot.id, { marker, sig });
    }
    for (const [id, entry] of spotMarkers.current) if (!seen.has(id)) { entry.marker.remove(); spotMarkers.current.delete(id); }
  }

  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | undefined;
    setStatus("loading");
    setTrouble(false);
    void (async () => {
      try {
        const mod = await import("leaflet");
        const L = (mod as { default?: typeof Leaflet }).default ?? mod;
        const el = box.current;
        if (cancelled || !el) return;
        // Pinch-to-zoom, scroll zoom and drag-to-pan stay on at all times.
        const m = L.map(el, { center: [HOME_VIEW.lat, HOME_VIEW.lng], zoom: HOME_VIEW.zoom, minZoom: 2, maxZoom: MAX_ZOOM, zoomControl: false, worldCopyJump: true, dragging: true, touchZoom: true, scrollWheelZoom: true, doubleClickZoom: true });
        m.attributionControl.setPrefix(false);
        m.on("click", (e: Leaflet.LeafletMouseEvent) => { if (live.current.placing) live.current.onPick({ lat: e.latlng.lat, lng: e.latlng.lng }); });
        m.on("zoomend", () => {
          const goal = wanted.current;
          if (goal === null) return;
          if (Math.abs(m.getZoom() - goal) < 0.01) wanted.current = null; else m.setZoom(goal);
        });
        m.on("moveend", () => syncMarkers());
        // A pinch, drag or scroll on the map itself takes over from queued button taps.
        const release = () => { wanted.current = null; };
        el.addEventListener("pointerdown", release);
        el.addEventListener("wheel", release, { passive: true });
        observer = new ResizeObserver(() => m.invalidateSize());
        observer.observe(el);
        lib.current = L; map.current = m;
        drawLayer();
        drawPlace();
        syncMarkers();
        syncSpots();
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
      observer?.disconnect();
      markers.current.clear();
      spotMarkers.current.clear();
      try { map.current?.remove(); } catch { /* already gone */ }
      map.current = null; tiles.current = null; place.current.marker = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  useEffect(() => { syncMarkers(); syncSpots(); });

  useImperativeHandle(ref, () => ({
    zoomIn: () => stepZoom(1),
    zoomOut: () => stepZoom(-1),
    reset: () => {
      const view = home.current ?? HOME_VIEW;
      wanted.current = null;
      map.current?.flyTo([view.lat, view.lng], view.zoom, { animate: !calm(), duration: 1 });
    },
    flyTo: (target) => {
      const m = map.current, L = lib.current;
      if (!m || !L) return;
      wanted.current = null;
      let view: LatLng & { zoom: number } = { lat: target.lat, lng: target.lng, zoom: "zoom" in target ? target.zoom : 16 };
      if ("type" in target) {
        view = framePlace(target, m.getBoundsZoom(target.bounds, false, L.point(24, 24)));
        home.current = view;
      }
      m.flyTo([view.lat, view.lng], view.zoom, { animate: !calm(), duration: 1.4 });
    },
    markPlace: (target) => { place.current.target = target; if (!target) home.current = null; drawPlace(); },
  }), []);

  return (
    <>
      {/* Leaflet owns the inner element's classes, so the changing ones sit on this wrapper. */}
      <div className={`vz-map absolute inset-0 z-0 ${placing ? "vz-map-placing" : ""}`}>
        <div ref={box} className="absolute inset-0" role="application" aria-label="Vibe Map" />
      </div>
      {status === "loading" && <p role="status" className="pointer-events-none absolute inset-0 z-[1] grid place-items-center bg-background text-sm text-muted-foreground">Loading map…</p>}
      {status === "error" && (
        <div role="alert" className="absolute inset-0 z-[1] grid place-content-center gap-3 bg-background p-6 text-center">
          <p className="text-sm font-semibold">The map couldn't load.</p>
          <p className="text-xs text-muted-foreground">Check your connection and try again. Everything else keeps working.</p>
          <Button variant="outline" onClick={() => setAttempt(a => a + 1)}>Try again</Button>
        </div>
      )}
      <p ref={busy} hidden role="status" className="pointer-events-none absolute bottom-16 right-3 z-[2] rounded-full bg-background px-2.5 py-1 text-[10px] font-semibold text-muted-foreground">Loading map…</p>
      {status === "ready" && trouble && (
        <p role="alert" className="absolute inset-x-6 top-1/2 z-[2] -translate-y-1/2 rounded-xl border border-glass-border bg-background px-3 py-2 text-center text-xs font-semibold text-foreground">
          The map isn't loading right now. Pins still work.{" "}
          <button className="text-cyan underline" onClick={() => drawLayer()}>Retry</button>
        </p>
      )}
    </>
  );
});
