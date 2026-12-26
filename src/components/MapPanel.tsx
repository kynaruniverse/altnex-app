"use client";
import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { loadStore } from "@/lib/store";
import { loadMapData, MapData, EMPTY_MAP_DATA, MapPoint } from "@/lib/mapData";

interface ThpPremise {
  id: string;
  lat: number;
  lon: number;
  street: string;
  polygon: string;
}

interface Toggles {
  thp: boolean;
  premises: boolean;
  chambers: boolean;
  cable: boolean;
  ducts: boolean;
  blockages: boolean;
  permits: boolean;
  boundaries: boolean;
  survey: boolean;
  wayleave: boolean;
  splicing: boolean;
  pia: boolean;
}

const DEFAULT_TOGGLES: Toggles = {
  thp: true,
  premises: true,
  chambers: true,
  cable: true,
  ducts: true,
  blockages: true,
  permits: true,
  boundaries: true,
  survey: true,
  wayleave: true,
  splicing: true,
  pia: true,
};

const LAYER_META: Array<{ key: keyof Toggles; label: string; color: string }> = [
  { key: "thp", label: "THP premises", color: "#D4A24E" },
  { key: "premises", label: "Premises", color: "#22c55e" },
  { key: "chambers", label: "Chambers / poles", color: "#e2e8f0" },
  { key: "cable", label: "Fibre cable", color: "#facc15" },
  { key: "ducts", label: "Ducts", color: "#60a5fa" },
  { key: "blockages", label: "Blockages", color: "#ef4444" },
  { key: "permits", label: "Permits", color: "#fb923c" },
  { key: "boundaries", label: "Boundaries", color: "#a78bfa" },
  { key: "survey", label: "Survey", color: "#14b8a6" },
  { key: "wayleave", label: "Wayleave", color: "#f472b6" },
  { key: "splicing", label: "Splicing", color: "#a3e635" },
  { key: "pia", label: "PIA", color: "#94a3b8" },
];

const KIND_LABELS: Record<string, string> = {
  premise: "Premise",
  chamber: "Chamber",
  pole: "Pole",
  blockage: "Blockage",
  permit: "Permit",
  survey: "Survey item",
  wayleave: "Wayleave item",
  splicing: "Splicing item",
  pia: "PIA item",
  other: "Item",
};

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function premiseColor(status?: string): string {
  const s = (status || "").toLowerCase();
  if (
    s.includes("as built") ||
    s.includes("as-built") ||
    s.includes("in use") ||
    s.includes("ready") ||
    s.includes("rfs") ||
    s === "334130" ||
    s === "14601"
  ) {
    return "#22c55e";
  }
  if (s.includes("build") || s === "334150") return "#f59e0b";
  if (s.includes("plan") || s === "14621") return "#3b82f6";
  return "#94a3b8";
}

function popupHtml(p: MapPoint): string {
  const lines: string[] = [];

  const heading = p.label || KIND_LABELS[p.kind] || p.layer;
  lines.push(`<div style="font-weight:600">${esc(heading)}</div>`);
  if (p.status) lines.push(`<div>Status: ${esc(p.status)}</div>`);

  if (p.kind === "premise" && p.props) {
    const thp = Number(p.props.THP_ON_FAT_COUNT ?? 0);
    const premType = String(p.props.PREM_TYPE_DESCRIPTION ?? "").trim();
    const premTypeLower = premType.toLowerCase();
    const typeLooksMdu =
      premTypeLower.includes("mdu") ||
      premTypeLower.includes("multi") ||
      premTypeLower.includes("flat");

    if (thp > 1) {
      lines.push(
        `<div style="display:inline-block;margin-top:4px;padding:2px 6px;border-radius:4px;background:#D4A24E;color:#1a1a1a;font-size:10px;font-weight:600">MDU · ${thp} dwellings${premType ? ` · ${esc(premType)}` : ""}</div>`
      );
    } else if (typeLooksMdu) {
      lines.push(
        `<div style="display:inline-block;margin-top:4px;padding:2px 6px;border-radius:4px;background:#D4A24E;color:#1a1a1a;font-size:10px;font-weight:600">MDU · ${esc(premType)}</div>`
      );
    } else if (thp === 1) {
      lines.push(`<div style="font-size:11px;color:#a3a3a3">THP: 1 dwelling</div>`);
    }
  }

  let propsShown = 0;
  if (p.props) {
    for (const [k, v] of Object.entries(p.props)) {
      if (k === "ASSET_ADDRESS") continue;
      if (
        p.kind === "premise" &&
        (k === "THP_ON_FAT_COUNT" || k === "PREM_TYPE_DESCRIPTION" || k === "PREM_TYPE")
      ) {
        continue;
      }
      if (v === "" || v === null || v === undefined) continue;
      lines.push(`<div style="font-size:11px;color:#a3a3a3">${esc(k)}: ${esc(String(v))}</div>`);
      propsShown++;
    }
  }

  if (!p.label && propsShown === 0 && p.kind !== "premise") {
    lines.push(
      `<div style="font-size:11px;color:#737373;margin-top:4px">No extra metadata in this export.</div>`
    );
  }

  return lines.join("");
}

export default function MapPanel({ heightClass = "h-72" }: { heightClass?: string }) {
  const [mapData, setMapData] = useState<MapData>(EMPTY_MAP_DATA);
  const [premises, setPremises] = useState<ThpPremise[]>([]);
  const [toggles, setToggles] = useState<Toggles>(DEFAULT_TOGGLES);
  const [leafletReady, setLeafletReady] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const layerRef = useRef<any>(null);
  const LRef = useRef<any>(null);
  const lastFitRef = useRef<string>("");

  useEffect(() => {
    function loadAll() {
      try {
        setPremises(((loadStore().thp?.premises ?? []) as ThpPremise[]).slice(0, 2000));
      } catch {
        setPremises([]);
      }
      setMapData(loadMapData());
    }
    loadAll();
    const onStorage = (e: StorageEvent) => {
      if (!e.key) return;
      if (e.key.includes(".map.")) {
        setMapData(loadMapData());
      } else if (e.key.includes(".thp.")) {
        try {
          setPremises(((loadStore().thp?.premises ?? []) as ThpPremise[]).slice(0, 2000));
        } catch {
          setPremises([]);
        }
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const counts = useMemo(() => {
    const c: Record<keyof Toggles, number> = {
      thp: premises.length,
      premises: 0,
      chambers: 0,
      cable: 0,
      ducts: 0,
      blockages: 0,
      permits: 0,
      boundaries: 0,
      survey: 0,
      wayleave: 0,
      splicing: 0,
      pia: 0,
    };

    for (const p of mapData.points) {
      if (p.kind === "premise") c.premises++;
      else if (p.kind === "chamber" || p.kind === "pole") c.chambers++;
      else if (p.kind === "blockage") c.blockages++;
      else if (p.kind === "permit") c.permits++;
      else if (p.kind === "survey") c.survey++;
      else if (p.kind === "wayleave") c.wayleave++;
      else if (p.kind === "splicing") c.splicing++;
      else if (p.kind === "pia") c.pia++;
    }

    for (const l of mapData.lines) {
      if (l.kind === "cable") c.cable++;
      else if (l.kind === "duct") c.ducts++;
      else if (l.kind === "pia") c.pia++;
      else if (l.kind === "survey") c.survey++;
      else if (l.kind === "wayleave") c.wayleave++;
    }

    c.boundaries = mapData.polygons.filter((poly) => poly.kind === "boundary").length;
    c.wayleave += mapData.polygons.filter((poly) => poly.kind === "wayleave").length;
    c.survey += mapData.polygons.filter((poly) => poly.kind === "survey").length;

    return c;
  }, [mapData, premises]);

  const premiseLegend = useMemo(() => {
    const map = new Map<string, { label: string; color: string; count: number }>();
    for (const p of mapData.points) {
      if (p.kind !== "premise") continue;
      const color = premiseColor(p.status);
      const label =
        color === "#22c55e"
          ? "AS BUILT / IN USE"
          : color === "#f59e0b"
          ? "IN BUILD"
          : color === "#3b82f6"
          ? "PLANNED"
          : "Other";
      const existing = map.get(color);
      if (existing) existing.count++;
      else map.set(color, { label, color, count: 1 });
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [mapData]);

  const hasGeo = Object.values(counts).reduce((s, v) => s + v, 0) > 0;

  useEffect(() => {
    if (!hasGeo || mapRef.current) return;
    let cancelled = false;

    (async () => {
      const mod: any = await import("leaflet");
      const L: any = mod.default ?? mod;
      if (cancelled || !containerRef.current || mapRef.current) return;

      const map = L.map(containerRef.current, {
        zoomControl: true,
        scrollWheelZoom: false,
        attributionControl: true,
        maxZoom: 20,
      });

      L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
        {
          attribution: "Tiles &copy; Esri. Sources: Esri, DeLorme, NAVTEQ",
          maxNativeZoom: 16,
          maxZoom: 20,
        }
      ).addTo(map);

      map.setView([52.2, -0.1], 6);
      mapRef.current = map;
      LRef.current = L;
      layerRef.current = L.layerGroup().addTo(map);
      setLeafletReady(true);

      setTimeout(() => {
        try {
          map.invalidateSize();
        } catch {}
      }, 50);
    })();

    return () => {
      cancelled = true;
    };
  }, [hasGeo]);

  useEffect(() => {
    if (!leafletReady || !mapRef.current || !layerRef.current || !LRef.current) return;
    const L = LRef.current;
    const group = layerRef.current;
    group.clearLayers();
    const bounds = L.latLngBounds([]);

    const isTouch = Boolean((L as any).Browser?.touch);
    const haloRadius = isTouch ? 9 : 6;

    function addMarker(
      lat: number,
      lon: number,
      style: { radius: number; color: string; fillColor: string; fillOpacity?: number },
      popup: string,
      tooltip?: string,
      zOffset?: number
    ) {
      const z = zOffset ?? 0;
      const visible = L.circleMarker([lat, lon], {
        radius: style.radius,
        color: style.color,
        fillColor: style.fillColor,
        fillOpacity: style.fillOpacity ?? 0.9,
        weight: 1.5,
        interactive: false,
        zIndexOffset: z,
      });
      visible.addTo(group);

      const halo = L.circleMarker([lat, lon], {
        radius: haloRadius,
        stroke: false,
        fill: true,
        fillColor: "#000000",
        fillOpacity: 0.001,
        zIndexOffset: z + 1,
      });
      halo.bindPopup(popup, { autoPan: true, autoPanPadding: [24, 24], maxWidth: 300 });
      if (tooltip) {
        halo.bindTooltip(tooltip, { direction: "top", offset: [0, -4], opacity: 0.9 });
      }
      halo.addTo(group);
      bounds.extend([lat, lon]);
    }

    if (toggles.thp) {
      for (const p of premises) {
        addMarker(
          p.lat,
          p.lon,
          { radius: 5, color: "#D4A24E", fillColor: "#D4A24E", fillOpacity: 0.9 },
          `<div style="font-weight:600">${esc(p.street || p.id || "Premise")}</div><div style="font-size:11px;color:#a3a3a3">THP premise${p.polygon ? ` · ${esc(p.polygon)}` : ""}</div>`,
          p.street || p.id || "THP premise",
          100
        );
      }
    }

    for (const p of mapData.points) {
      if (p.kind === "premise") {
        if (!toggles.premises) continue;
        addMarker(
          p.lat,
          p.lon,
          { radius: 5, color: premiseColor(p.status), fillColor: premiseColor(p.status), fillOpacity: 0.9 },
          popupHtml(p),
          p.label,
          0
        );
      } else if (p.kind === "chamber" || p.kind === "pole") {
        if (!toggles.chambers) continue;
        addMarker(
          p.lat,
          p.lon,
          { radius: 4, color: "#e2e8f0", fillColor: "#cbd5e1", fillOpacity: 0.85 },
          popupHtml(p),
          undefined,
          -100
        );
      } else if (p.kind === "blockage") {
        if (!toggles.blockages) continue;
        addMarker(
          p.lat,
          p.lon,
          { radius: 6, color: "#ef4444", fillColor: "#ef4444", fillOpacity: 0.85 },
          popupHtml(p),
          undefined,
          1000
        );
      } else if (p.kind === "permit") {
        if (!toggles.permits) continue;
        addMarker(
          p.lat,
          p.lon,
          { radius: 5, color: "#fb923c", fillColor: "#fb923c", fillOpacity: 0.9 },
          popupHtml(p),
          undefined,
          500
        );
      } else if (p.kind === "survey") {
        if (!toggles.survey) continue;
        addMarker(
          p.lat,
          p.lon,
          { radius: 4, color: "#14b8a6", fillColor: "#14b8a6", fillOpacity: 0.8 },
          popupHtml(p),
          undefined,
          -200
        );
      } else if (p.kind === "wayleave") {
        if (!toggles.wayleave) continue;
        addMarker(
          p.lat,
          p.lon,
          { radius: 4, color: "#f472b6", fillColor: "#f472b6", fillOpacity: 0.8 },
          popupHtml(p),
          undefined,
          -200
        );
      } else if (p.kind === "splicing") {
        if (!toggles.splicing) continue;
        addMarker(
          p.lat,
          p.lon,
          { radius: 4, color: "#a3e635", fillColor: "#a3e635", fillOpacity: 0.8 },
          popupHtml(p),
          undefined,
          300
        );
      } else if (p.kind === "pia") {
        if (!toggles.pia) continue;
        addMarker(
          p.lat,
          p.lon,
          { radius: 3, color: "#94a3b8", fillColor: "#94a3b8", fillOpacity: 0.6 },
          popupHtml(p),
          undefined,
          -300
        );
      }
    }

    if (toggles.cable) {
      for (const l of mapData.lines) {
        if (l.kind !== "cable" || l.coords.length < 2) continue;
        const line = L.polyline(l.coords, { color: "#facc15", weight: 2, opacity: 0.8 });
        if (l.label) line.bindPopup(esc(l.label));
        line.addTo(group);
        bounds.extend(l.coords);
      }
    }

    if (toggles.ducts) {
      for (const l of mapData.lines) {
        if (l.kind !== "duct" || l.coords.length < 2) continue;
        const line = L.polyline(l.coords, { color: "#60a5fa", weight: 1, opacity: 0.55 });
        if (l.label) line.bindPopup(esc(l.label));
        line.addTo(group);
        bounds.extend(l.coords);
      }
    }

    if (toggles.pia) {
      for (const l of mapData.lines) {
        if (l.kind !== "pia" || l.coords.length < 2) continue;
        const line = L.polyline(l.coords, { color: "#94a3b8", weight: 1, opacity: 0.5, dashArray: "4 4" });
        if (l.label) line.bindPopup(esc(l.label));
        line.addTo(group);
        bounds.extend(l.coords);
      }
    }

    if (toggles.survey) {
      for (const l of mapData.lines) {
        if (l.kind !== "survey" || l.coords.length < 2) continue;
        const line = L.polyline(l.coords, { color: "#14b8a6", weight: 1, opacity: 0.55, dashArray: "2 4" });
        if (l.label) line.bindPopup(esc(l.label));
        line.addTo(group);
        bounds.extend(l.coords);
      }
    }

    if (toggles.wayleave) {
      for (const l of mapData.lines) {
        if (l.kind !== "wayleave" || l.coords.length < 2) continue;
        const line = L.polyline(l.coords, { color: "#f472b6", weight: 1, opacity: 0.55 });
        if (l.label) line.bindPopup(esc(l.label));
        line.addTo(group);
        bounds.extend(l.coords);
      }
    }

    if (toggles.boundaries) {
      for (const poly of mapData.polygons) {
        if (poly.kind !== "boundary" || poly.rings.length === 0) continue;
        const shape = L.polygon(poly.rings, {
          color: "#a78bfa",
          weight: 1,
          fillColor: "#a78bfa",
          fillOpacity: 0.05,
        });
        if (poly.label) shape.bindPopup(esc(poly.label));
        shape.addTo(group);
        bounds.extend(poly.rings.flat());
      }
    }

    if (toggles.wayleave) {
      for (const poly of mapData.polygons) {
        if (poly.kind !== "wayleave" || poly.rings.length === 0) continue;
        const shape = L.polygon(poly.rings, {
          color: "#f472b6",
          weight: 1,
          fillColor: "#f472b6",
          fillOpacity: 0.05,
        });
        if (poly.label) shape.bindPopup(esc(poly.label));
        shape.addTo(group);
        bounds.extend(poly.rings.flat());
      }
    }

    if (toggles.survey) {
      for (const poly of mapData.polygons) {
        if (poly.kind !== "survey" || poly.rings.length === 0) continue;
        const shape = L.polygon(poly.rings, {
          color: "#14b8a6",
          weight: 1,
          fillColor: "#14b8a6",
          fillOpacity: 0.05,
        });
        if (poly.label) shape.bindPopup(esc(poly.label));
        shape.addTo(group);
        bounds.extend(poly.rings.flat());
      }
    }

    const fitKey = `${mapData.imported_at}|${premises.length}`;
    if (bounds.isValid() && lastFitRef.current !== fitKey) {
      lastFitRef.current = fitKey;
      try {
        mapRef.current.fitBounds(bounds.pad(0.08), { maxZoom: 17 });
      } catch {}
    }
  }, [leafletReady, mapData, premises, toggles]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        try {
          mapRef.current.remove();
        } catch {}
        mapRef.current = null;
        layerRef.current = null;
        LRef.current = null;
      }
    };
  }, []);

  if (!hasGeo) {
    return (
      <div
        className={`bg-neutral-950 border border-neutral-800 rounded-lg flex flex-col items-center justify-center text-center p-4 ${heightClass}`}
      >
        <div className="text-2xl mb-1">🗺️</div>
        <div className="text-sm font-medium text-neutral-300">No map geometry loaded yet</div>
        <p className="text-xs text-neutral-500 mt-1 max-w-md">
          Upload QGIS on THP Progress for premises, or import a GeoPackage on{" "}
          <Link href="/build-plan" className="text-gold underline">
            Build Plan
          </Link>{" "}
          (premises, chambers, fibre cable, blockages).
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {LAYER_META.map((m) => {
          const c = counts[m.key];
          if (!c) return null;
          const active = toggles[m.key];
          const dotColor =
            m.key === "premises" && premiseLegend.length > 0 ? premiseLegend[0].color : m.color;
          return (
            <button
              key={m.key}
              type="button"
              onClick={() => setToggles((prev) => ({ ...prev, [m.key]: !prev[m.key] }))}
              className={`flex items-center gap-1.5 text-[11px] px-2 py-0.5 rounded border ${
                active
                  ? "bg-neutral-800 border-neutral-700 text-neutral-200"
                  : "bg-neutral-950 border-neutral-800 text-neutral-500"
              }`}
            >
              <span
                className="inline-block w-2 h-2 rounded-full"
                style={{ background: dotColor, opacity: active ? 1 : 0.35 }}
              />
              {m.label} ({c})
            </button>
          );
        })}
      </div>

      {toggles.premises && premiseLegend.length > 0 && (
        <div className="flex flex-wrap gap-1.5 text-[10px] text-neutral-400">
          {premiseLegend.map((l) => (
            <span
              key={l.color}
              className="inline-flex items-center gap-1 bg-neutral-950 border border-neutral-800 rounded px-1.5 py-0.5"
            >
              <span className="inline-block w-2 h-2 rounded-full" style={{ background: l.color }} />
              {l.label} ({l.count})
            </span>
          ))}
        </div>
      )}

      <div
        className={`relative isolate z-0 rounded-lg overflow-hidden border border-neutral-800 bg-neutral-950 ${heightClass}`}
      >
        <div ref={containerRef} className="absolute inset-0" />
      </div>

      {mapData.source && (
        <div className="text-[10px] text-neutral-500">
          Source: {mapData.source} · imported {new Date(mapData.imported_at).toLocaleString("en-GB")}
        </div>
      )}
    </div>
  );
}