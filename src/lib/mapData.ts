"use client";

import { getWorkspaceId } from "./settings";

export interface MapPoint {
  layer: string;
  kind: "premise" | "chamber" | "pole" | "blockage" | "permit" | "other";
  lat: number;
  lon: number;
  label?: string;
  status?: string;
  props?: Record<string, string | number>;
}

export interface MapLine {
  layer: string;
  kind: "cable" | "duct" | "other";
  coords: [number, number][];
  label?: string;
}

export interface MapPolygon {
  layer: string;
  kind: "boundary" | "other";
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
  const tryWrite = (payload: MapData) => {
    localStorage.setItem(mapKey(), JSON.stringify(payload));
    window.dispatchEvent(new Event("storage"));
  };
  try {
    tryWrite(data);
    return { ok: true, message: "Map data saved" };
  } catch {
    const trimmed: MapData = {
      ...data,
      points: data.points.slice(0, 1500),
      lines: data.lines.slice(0, 200),
      polygons: data.polygons.slice(0, 30),
    };
    try {
      tryWrite(trimmed);
      return {
        ok: true,
        message: "Map data trimmed to fit browser storage (1500 points, 200 lines, 30 polygons).",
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
    window.dispatchEvent(new Event("storage"));
  } catch {}
}