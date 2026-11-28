"use client";

import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";
import { useEffect, useRef, useState } from "react";
import { CLUSTER_COLOURS, type LatLng, type Place, type RoutePlan } from "@/lib/logistics";

export type MapVehicle = {
  id: string;
  at: LatLng;
  label: string;
  air: boolean;
  travelled?: LatLng[];
};

type Props = {
  plans: RoutePlan[];
  // Index of the plan drawn in full colour. Others are drawn faint.
  selected?: number;
  places: Place[];
  // Every hospital, drawn as small dots coloured by cluster. Click one to pick it.
  backgroundPlaces?: Place[];
  onPick?: (place: Place) => void;
  vehicles: MapVehicle[];
  // Change this value to refit the map to the routes.
  fitKey: string;
  height?: number;
};

const HK_CENTRE: LatLng = [22.35, 114.12];
const ROAD = "#0c6b66";
const AIR = "#b4540f";

// Leaflet touches `window`, so it is loaded only after the page mounts (the site is a static export).
export function TransportMap({ plans, selected = 0, places, backgroundPlaces = [], onPick, vehicles, fitKey, height = 440 }: Props) {
  const box = useRef<HTMLDivElement | null>(null);
  const leaflet = useRef<typeof Leaflet | null>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const routeLayer = useRef<Leaflet.LayerGroup | null>(null);
  const vehicleLayer = useRef<Leaflet.LayerGroup | null>(null);
  const [ready, setReady] = useState(false);
  const pick = useRef(onPick);
  useEffect(() => {
    pick.current = onPick;
  });

  useEffect(() => {
    let cancelled = false;
    import("leaflet").then((module) => {
      if (cancelled || !box.current || map.current) return;
      const L = (module as unknown as { default?: typeof Leaflet }).default ?? (module as typeof Leaflet);
      leaflet.current = L;
      map.current = L.map(box.current, { zoomControl: true, attributionControl: true }).setView(HK_CENTRE, 11);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · Routing: OSRM',
      }).addTo(map.current);
      routeLayer.current = L.layerGroup().addTo(map.current);
      vehicleLayer.current = L.layerGroup().addTo(map.current);
      setReady(true);
      // The container can settle its size after the map starts.
      window.setTimeout(() => map.current?.invalidateSize(), 0);
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  // Routes and places.
  useEffect(() => {
    const L = leaflet.current;
    const layer = routeLayer.current;
    if (!ready || !L || !layer || !map.current) return;
    layer.clearLayers();
    const bounds: LatLng[] = [];
    // Draw the selected plan last so it sits on top.
    const order = [...plans.keys()].filter((index) => index !== selected).concat(selected < plans.length ? [selected] : []);
    for (const index of order) {
      const plan = plans[index];
      const active = index === selected;
      for (const leg of plan.legs) {
        if (leg.path.length < 2) continue;
        L.polyline(leg.path, {
          color: leg.kind === "air" ? AIR : ROAD,
          weight: active ? 5 : 3,
          opacity: active ? 0.85 : 0.3,
          dashArray: leg.kind === "air" ? "8 8" : undefined,
        })
          .bindTooltip(`${leg.label}: ${leg.from} → ${leg.to}`)
          .addTo(layer);
        bounds.push(...leg.path);
      }
    }
    const main = new Set(places.map((place) => place.id));
    for (const place of backgroundPlaces) {
      if (main.has(place.id)) continue;
      const colour = place.cluster ? CLUSTER_COLOURS[place.cluster] : "#5c6f6d";
      const marker = L.circleMarker(place.at, {
        radius: 5,
        color: colour,
        weight: 2,
        fillColor: place.sector === "private" ? "#fff" : colour,
        fillOpacity: 0.9,
      })
        .bindTooltip(`${place.name}${place.cluster ? ` · ${place.cluster}` : ""}${place.sector === "private" ? " · private" : ""}`)
        .addTo(layer);
      marker.on("click", () => pick.current?.(place));
    }
    for (const place of places) {
      const colour =
        place.kind === "hospital" ? (place.cluster ? CLUSTER_COLOURS[place.cluster] : "#143331") : place.kind === "helipad" ? AIR : "#143331";
      L.circleMarker(place.at, { radius: 9, color: "#143331", weight: 3, fillColor: colour, fillOpacity: 1 })
        .bindTooltip(place.name)
        .addTo(layer);
      bounds.push(place.at);
    }
    if (bounds.length < 2) bounds.push(...backgroundPlaces.map((place) => place.at));
    if (bounds.length > 1) map.current.fitBounds(L.latLngBounds(bounds), { padding: [36, 36] });
    // fitKey decides when to refit; plans and places are redrawn with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, fitKey, selected]);

  // Moving vehicles.
  useEffect(() => {
    const L = leaflet.current;
    const layer = vehicleLayer.current;
    if (!ready || !L || !layer) return;
    layer.clearLayers();
    for (const vehicle of vehicles) {
      if (vehicle.travelled && vehicle.travelled.length > 1) {
        L.polyline(vehicle.travelled, { color: "#143331", weight: 5, opacity: 0.9 }).addTo(layer);
      }
      const icon = L.divIcon({
        className: "",
        iconSize: [30, 30],
        iconAnchor: [15, 15],
        html: `<div style="width:30px;height:30px;border-radius:50%;background:${vehicle.air ? AIR : "#c0262d"};color:#fff;display:flex;align-items:center;justify-content:center;font:600 11px system-ui;border:2px solid #fff;box-shadow:0 0 0 4px ${vehicle.air ? "rgba(180,84,15,.3)" : "rgba(192,38,45,.3)"}">${vehicle.air ? "AIR" : "AMB"}</div>`,
      });
      L.marker(vehicle.at, { icon }).bindTooltip(vehicle.label).addTo(layer);
    }
  }, [ready, vehicles]);

  return <div ref={box} style={{ height }} className="z-0 w-full overflow-hidden rounded-md border border-[#d5e0de]" />;
}

export function ClusterLegend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#3d524f]">
      {(Object.keys(CLUSTER_COLOURS) as (keyof typeof CLUSTER_COLOURS)[]).map((cluster) => (
        <span key={cluster} className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: CLUSTER_COLOURS[cluster] }} />
          {cluster}
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-[#5c6f6d] bg-white" />
        Private hospital
      </span>
    </div>
  );
}
