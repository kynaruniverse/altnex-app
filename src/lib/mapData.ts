"use client";

import { getWorkspaceId } from "./settings";
import { markAuxLocalUpdate, pushAuxSnapshot } from "./auxSync";

export interface MapPoint {
  layer: string;
  kind: "premise" | "chamber" | "pole" | "blockage" | "permit" | "survey" | "wayleave" | "splicing" | "pia" | "other";
  lat: number;
  lon: number;
  label?: string;
  status?: string;
  props?: Record<string, string | number>;
}

export interface MapLine {
  layer: string;
  kind: "cable" | "duct" | "pia" | "survey" | "wayleave" | "other";
  coords: [number, number][];
  label?: string;
}

export interface MapPolygon {
  layer: string;
  kind: "boundary" | "wayleave" | "survey" | "other";
  rings: [number, number][][];
  label?: string;
}

export interface MapLayerSummary {
  name: string;
  prefix: string;
  label: string;
  extracted: number;
}

export interface MapData {
  version: number;
  source: string;
  imported_at: string;
  layers: MapLayerSummary[];
  points: MapPoint[];
  lines: MapLine[];
  polygons: MapPolygon[];
}

export const EMPTY_MAP_DATA: MapData = {
  version: 1,
  source: "",
  imported_at: "",
  layers: [],
  points: [],
  lines: [],
  polygons: [],
};

function mapKey(): string {
  let ws = "main";
  try {
    ws = getWorkspaceId();
  } catch {}
  return `altnex.${ws}.map.v1`;
}

export function loadMapData(): MapData {
  if (typeof window === "undefined") return EMPTY_MAP_DATA;
  try {
    const raw = localStorage.getItem(mapKey());
    if (!raw) return EMPTY_MAP_DATA;
    const parsed = JSON.parse(raw) as Partial<MapData>;
    return {
      ...EMPTY_MAP_DATA,
      ...parsed,
      layers: Array.isArray(parsed.layers) ? parsed.layers : [],
      points: Array.isArray(parsed.points) ? parsed.points : [],
      lines: Array.isArray(parsed.lines) ? parsed.lines : [],
      polygons: Array.isArray(parsed.polygons) ? parsed.polygons : [],
    };
  } catch {
    return EMPTY_MAP_DATA;
  }
}

export function saveMapData(data: MapData): { ok: boolean; message: string } {
  if (typeof window === "undefined") return { ok: false, message: "Browser only" };
  const syncCloud = (payload: MapData) => {
    markAuxLocalUpdate("mapdata");
    const size = (() => {
      try {
        return JSON.stringify(payload).length;
      } catch {
        return Infinity;
      }
    })();
    if (size <= 500_000) {
      void pushAuxSnapshot("mapdata", payload);
      return "";
    }
    return " (local only: too large for cloud sync)";
  };
  const tryWrite = (payload: MapData) => {
    localStorage.setItem(mapKey(), JSON.stringify(payload));
    window.dispatchEvent(new Event("storage"));
  };
  try {
    tryWrite(data);
    const suffix = syncCloud(data);
    return { ok: true, message: `Map data saved${suffix}` };
  } catch {
    const trimmed: MapData = {
      ...data,
      points: data.points.slice(0, 1500),
      lines: data.lines.slice(0, 200),
      polygons: data.polygons.slice(0, 30),
    };
    try {
      tryWrite(trimmed);
      const suffix = syncCloud(trimmed);
      return {
        ok: true,
        message: `Map data trimmed to fit browser storage (1500 points, 200 lines, 30 polygons)${suffix}`,
      };
    } catch {
      return { ok: false, message: "Could not save map data: browser storage full." };
    }
  }
}

export function clearMapData() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(mapKey());
    markAuxLocalUpdate("mapdata");
    void pushAuxSnapshot("mapdata", EMPTY_MAP_DATA);
    window.dispatchEvent(new Event("storage"));
  } catch {}
}

/* ---------- Survey & Planning summary from MapData ---------- */

export interface SurveyPlanningSummary {
  hasData: boolean;
  survey_total: number;
  wayleave_total: number;
  pia_total: number;
  utility_risks: number;
  by_layer: Array<{ layer: string; kind: string; count: number }>;
}

export function summariseSurveyPlanning(mapData: MapData): SurveyPlanningSummary {
  let survey_points = 0;
  let survey_lines = 0;
  let survey_polygons = 0;
  let wayleave_points = 0;
  let wayleave_lines = 0;
  let wayleave_polygons = 0;
  let pia_points = 0;
  let pia_lines = 0;
  let pia_polygons = 0;
  let utility_risks = 0;

  const layerCount = new Map<string, { kind: string; count: number }>();

  function bump(layer: string, kind: string) {
    const key = `${layer}|${kind}`;
    const existing = layerCount.get(key);
    if (existing) existing.count++;
    else layerCount.set(key, { kind, count: 1 });
  }

  for (const p of mapData.points) {
    if (p.kind === "survey") {
      survey_points++;
      bump(p.layer, "survey");
      if (p.layer === "UTILITIES_RISKS") utility_risks++;
    } else if (p.kind === "wayleave") {
      wayleave_points++;
      bump(p.layer, "wayleave");
    } else if (p.kind === "pia") {
      pia_points++;
      bump(p.layer, "pia");
    }
  }

  for (const l of mapData.lines) {
    if (l.kind === "survey") {
      survey_lines++;
      bump(l.layer, "survey");
    } else if (l.kind === "wayleave") {
      wayleave_lines++;
      bump(l.layer, "wayleave");
    } else if (l.kind === "pia") {
      pia_lines++;
      bump(l.layer, "pia");
    }
  }

  for (const poly of mapData.polygons) {
    if (poly.kind === "survey") {
      survey_polygons++;
      bump(poly.layer, "survey");
    } else if (poly.kind === "wayleave") {
      wayleave_polygons++;
      bump(poly.layer, "wayleave");
    } else if (poly.kind === "pia") {
      pia_polygons++;
      bump(poly.layer, "pia");
    }
  }

  const by_layer = Array.from(layerCount.entries())
    .map(([k, v]) => {
      const layer = k.split("|")[0];
      return { layer, kind: v.kind, count: v.count };
    })
    .sort((a, b) => b.count - a.count);

  const survey_total = survey_points + survey_lines + survey_polygons;
  const wayleave_total = wayleave_points + wayleave_lines + wayleave_polygons;
  const pia_total = pia_points + pia_lines + pia_polygons;

  return {
    hasData: survey_total + wayleave_total + pia_total > 0,
    survey_total,
    wayleave_total,
    pia_total,
    utility_risks,
    by_layer,
  };
}