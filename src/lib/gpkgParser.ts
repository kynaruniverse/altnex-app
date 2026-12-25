"use client";

import { osGridToLatLon } from "./osGrid";
import {
  MapData,
  MapPoint,
  MapLine,
  MapPolygon,
  MapLayerSummary,
} from "./mapData";

export type LayerKind =
  | "premise"
  | "chamber"
  | "pole"
  | "blockage"
  | "permit"
  | "cable"
  | "duct"
  | "boundary"
  | "survey"
  | "wayleave"
  | "splicing"
  | "pia"
  | "other";

export interface LayerKindInfo {
  kind: LayerKind;
  label: string;
  defaultSelected: boolean;
  maxRows: number;
}

export interface GpkgLayerInfo {
  tableName: string;
  prefix: string;
  label: string;
  kind: LayerKind;
  geometryColumn: string;
  geometryType: string;
  srsId: number;
  featureCount: number;
  maxRows: number;
  defaultSelected: boolean;
}

export interface WkbGeometry {
  type: "Point" | "LineString" | "Polygon" | "MultiPoint" | "MultiLineString" | "MultiPolygon" | "Unknown";
  coordinates: unknown;
}

const KNOWN_LAYERS: Record<string, LayerKindInfo> = {
  DISTRIBUTION_POINTS_TELECOM_PREMISE: { kind: "premise", label: "Premises (distribution)", defaultSelected: true, maxRows: 3000 },
  CHAMBERS_TELECOM_PREMISE: { kind: "chamber", label: "Chambers", defaultSelected: true, maxRows: 1000 },
  POLES_TELECOM_PREMISE: { kind: "pole", label: "Poles", defaultSelected: true, maxRows: 500 },
  BLOCKAGES: { kind: "blockage", label: "Blockages (A55)", defaultSelected: true, maxRows: 500 },
  PERMITS_TM: { kind: "permit", label: "Permits", defaultSelected: false, maxRows: 500 },
  FIBER_CABLE: { kind: "cable", label: "Fibre cable", defaultSelected: true, maxRows: 400 },
  CONDUITS_DUCTS: { kind: "duct", label: "Conduits / ducts", defaultSelected: false, maxRows: 300 },
  AREA_BUILD_PHASE_BOUNDARIES: { kind: "boundary", label: "Build phase boundaries", defaultSelected: false, maxRows: 60 },
  PLAN_PROJECT_BOUNDARY: { kind: "boundary", label: "Project boundary", defaultSelected: false, maxRows: 20 },
  SERVICE_AREA_BOUNDARIES: { kind: "boundary", label: "Service area boundaries", defaultSelected: false, maxRows: 30 },
  JOB_PACKAGE_BOUNDARY: { kind: "boundary", label: "Job package boundaries", defaultSelected: false, maxRows: 40 },
  // Survey, planning and utilities
  SURVEY_NEW_CHAMBERS: { kind: "survey", label: "Survey: new chambers", defaultSelected: false, maxRows: 500 },
  SURVEY_NEW_CONDUITS_DUCTS: { kind: "survey", label: "Survey: new ducts", defaultSelected: false, maxRows: 500 },
  SURVEY_NEW_POLE: { kind: "survey", label: "Survey: new poles", defaultSelected: false, maxRows: 300 },
  SURVEY_CHANGE_BOUNDARY: { kind: "survey", label: "Survey: change boundary", defaultSelected: false, maxRows: 100 },
  UTILITIES_RISKS: { kind: "survey", label: "Utilities risks", defaultSelected: false, maxRows: 500 },
  BH_BREAK_OUT: { kind: "survey", label: "Break out", defaultSelected: false, maxRows: 300 },
  AREA_WAYLEAVE_BOUNDARIES: { kind: "wayleave", label: "Wayleave boundaries", defaultSelected: false, maxRows: 100 },
  DFE_BOUNDARIES: { kind: "wayleave", label: "DFE boundaries", defaultSelected: false, maxRows: 30 },
  // Splicing and testing
  FAT_SPLICING_TEST_RESULTS: { kind: "splicing", label: "FAT splicing test results", defaultSelected: false, maxRows: 1000 },
  FDN_SPLICING: { kind: "splicing", label: "FDN splicing", defaultSelected: false, maxRows: 1000 },
  CABINET_PORT_ALLOCATION: { kind: "splicing", label: "Cabinet port allocation", defaultSelected: false, maxRows: 500 },
  // PIA infrastructure
  PIA_CHAMBERS_BACKUP: { kind: "pia", label: "PIA chambers (backup)", defaultSelected: false, maxRows: 500 },
  PIA_DUCTS_BACKUP: { kind: "pia", label: "PIA ducts (backup)", defaultSelected: false, maxRows: 300 },
  PIA_POLES_BACKUP: { kind: "pia", label: "PIA poles (backup)", defaultSelected: false, maxRows: 300 },
  GRID_FOR_PIA: { kind: "pia", label: "PIA grid", defaultSelected: false, maxRows: 500 },
  CENTROIDS_FOR_PIA: { kind: "pia", label: "PIA centroids", defaultSelected: false, maxRows: 500 },
  SWEPT_TEE_TOBY_BOX_MANHOLES: { kind: "chamber", label: "Swept tee / Toby box / manholes", defaultSelected: false, maxRows: 500 },  
};

const UUID_SUFFIX = /_[0-9a-f]{8}_[0-9a-f]{4}_[0-9a-f]{4}_[0-9a-f]{4}_[0-9a-f]{12}$/i;

export function stripLayerUuid(name: string): string {
  return name.replace(UUID_SUFFIX, "");
}

export function classifyLayerName(name: string): { info: LayerKindInfo; prefix: string } {
  const prefix = stripLayerUuid(name);
  const direct = KNOWN_LAYERS[prefix];
  if (direct) return { info: direct, prefix };
  const key = Object.keys(KNOWN_LAYERS).find((k) => prefix.startsWith(k));
  if (key) return { info: KNOWN_LAYERS[key], prefix };
  return {
    info: { kind: "other", label: prefix, defaultSelected: false, maxRows: 300 },
    prefix,
  };
}

/* ---------- WKB decoding ---------- */

function readPoint(dv: DataView, offset: number, little: boolean, dims: number): { x: number; y: number; next: number } {
  const x = dv.getFloat64(offset, little);
  const y = dv.getFloat64(offset + 8, little);
  const next = offset + 8 * dims;
  return { x, y, next };
}

export function parseWkbGeometry(bytes: Uint8Array, startOffset: number = 0): { geometry: WkbGeometry; next: number } | null {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return parseWkbInternal(dv, startOffset);
}

function parseWkbInternal(dv: DataView, offset: number): { geometry: WkbGeometry; next: number } | null {
  if (offset + 5 > dv.byteLength) return null;
  const byteOrder = dv.getUint8(offset);
  const little = byteOrder === 1;
  offset += 1;
  let typeRaw = dv.getUint32(offset, little);
  offset += 4;
  let dims = 2;
  if (typeRaw >= 3000 && typeRaw < 4000) { dims = 4; typeRaw -= 3000; }
  else if (typeRaw >= 2000 && typeRaw < 3000) { dims = 3; typeRaw -= 2000; }
  else if (typeRaw >= 1000 && typeRaw < 2000) { dims = 3; typeRaw -= 1000; }

  if (typeRaw === 1) {
    if (offset + 8 * dims > dv.byteLength) return null;
    const p = readPoint(dv, offset, little, dims);
    return { geometry: { type: "Point", coordinates: [p.x, p.y] }, next: p.next };
  }
  if (typeRaw === 2) {
    if (offset + 4 > dv.byteLength) return null;
    const n = dv.getUint32(offset, little); offset += 4;
    const coords: number[][] = [];
    for (let i = 0; i < n; i++) {
      if (offset + 8 * dims > dv.byteLength) break;
      const p = readPoint(dv, offset, little, dims);
      coords.push([p.x, p.y]);
      offset = p.next;
    }
    return { geometry: { type: "LineString", coordinates: coords }, next: offset };
  }
  if (typeRaw === 3) {
    if (offset + 4 > dv.byteLength) return null;
    const rings = dv.getUint32(offset, little); offset += 4;
    const polygons: number[][][] = [];
    for (let r = 0; r < rings; r++) {
      if (offset + 4 > dv.byteLength) break;
      const n = dv.getUint32(offset, little); offset += 4;
      const ring: number[][] = [];
      for (let i = 0; i < n; i++) {
        if (offset + 8 * dims > dv.byteLength) break;
        const p = readPoint(dv, offset, little, dims);
        ring.push([p.x, p.y]);
        offset = p.next;
      }
      polygons.push(ring);
    }
    return { geometry: { type: "Polygon", coordinates: polygons }, next: offset };
  }
  if (typeRaw === 4) {
    const n = dv.getUint32(offset, little); offset += 4;
    const pts: number[][] = [];
    for (let i = 0; i < n; i++) {
      const sub = parseWkbInternal(dv, offset);
      if (!sub) break;
      if (sub.geometry.type === "Point") pts.push(sub.geometry.coordinates as number[]);
      offset = sub.next;
    }
    return { geometry: { type: "MultiPoint", coordinates: pts }, next: offset };
  }
  if (typeRaw === 5) {
    const n = dv.getUint32(offset, little); offset += 4;
    const lines: number[][][] = [];
    for (let i = 0; i < n; i++) {
      const sub = parseWkbInternal(dv, offset);
      if (!sub) break;
      if (sub.geometry.type === "LineString") lines.push(sub.geometry.coordinates as number[][]);
      offset = sub.next;
    }
    return { geometry: { type: "MultiLineString", coordinates: lines }, next: offset };
  }
  if (typeRaw === 6) {
    const n = dv.getUint32(offset, little); offset += 4;
    const polys: number[][][][] = [];
    for (let i = 0; i < n; i++) {
      const sub = parseWkbInternal(dv, offset);
      if (!sub) break;
      if (sub.geometry.type === "Polygon") polys.push(sub.geometry.coordinates as number[][][]);
      offset = sub.next;
    }
    return { geometry: { type: "MultiPolygon", coordinates: polys }, next: offset };
  }
  return { geometry: { type: "Unknown", coordinates: null }, next: offset };
}

export function parseGeoPackageBlob(blob: Uint8Array): { geometry: WkbGeometry; srs_id: number } | null {
  if (blob.length < 8) return null;
  if (blob[0] !== 0x47 || blob[1] !== 0x50) return null;
  const flags = blob[3];
  const littleHeader = (flags & 1) === 1;
  const envIndicator = (flags >> 1) & 0x07;
  const empty = ((flags >> 4) & 1) === 1;
  if (empty) return null;
  const dv = new DataView(blob.buffer, blob.byteOffset, blob.byteLength);
  const srsId = dv.getInt32(4, littleHeader);
  let offset = 8;
  if (envIndicator === 1) offset += 32;
  else if (envIndicator === 2 || envIndicator === 3) offset += 48;
  else if (envIndicator === 4) offset += 64;
  if (offset + 5 > blob.length) return null;
  const res = parseWkbInternal(dv, offset);
  if (!res) return null;
  return { geometry: res.geometry, srs_id: srsId };
}

/* ---------- sql.js loader (CDN, no npm dep) ---------- */

const SQLJS_VERSION = "1.10.3";
const SQLJS_JS_URL = `https://cdn.jsdelivr.net/npm/sql.js@${SQLJS_VERSION}/dist/sql-wasm.js`;
const SQLJS_WASM_URL = `https://cdn.jsdelivr.net/npm/sql.js@${SQLJS_VERSION}/dist/sql-wasm.wasm`;

declare global {
  interface Window {
    initSqlJs?: (config?: { locateFile?: (file: string) => string }) => Promise<any>;
  }
}

let sqlJsPromise: Promise<any> | null = null;

function ensureSqlJs(): Promise<any> {
  if (typeof window === "undefined") return Promise.reject(new Error("Browser only"));
  if (window.initSqlJs) {
    return sqlJsPromise ?? (sqlJsPromise = window.initSqlJs({ locateFile: () => SQLJS_WASM_URL }));
  }
  if (sqlJsPromise) return sqlJsPromise;
  sqlJsPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[data-sqljs="1"]`);
    const start = () => {
      if (!window.initSqlJs) return reject(new Error("sql.js failed to load"));
      window
        .initSqlJs({ locateFile: () => SQLJS_WASM_URL })
        .then(resolve)
        .catch(reject);
    };
    if (existing) {
      existing.addEventListener("load", start);
      existing.addEventListener("error", () => reject(new Error("sql.js script error")));
      return;
    }
    const s = document.createElement("script");
    s.src = SQLJS_JS_URL;
    s.async = true;
    s.dataset.sqljs = "1";
    s.onload = start;
    s.onerror = () => reject(new Error("Could not load sql.js from CDN. Check internet connection."));
    document.head.appendChild(s);
  });
  return sqlJsPromise;
}

function escapeIdent(name: string): string {
  return name.replace(/"/g, '""');
}

export interface OpenGpkgResult {
  db: any;
  layers: GpkgLayerInfo[];
  warnings: string[];
}

export async function openGpkgFile(file: File): Promise<OpenGpkgResult> {
  const SQL = await ensureSqlJs();
  const buf = await file.arrayBuffer();
  const db = new SQL.Database(new Uint8Array(buf));
  const warnings: string[] = [];

  let contents: any[] = [];
  try {
    const res = db.exec("SELECT table_name, data_type, srs_id FROM gpkg_contents WHERE data_type = 'features'");
    contents = res[0]?.values ?? [];
  } catch {
    warnings.push("Could not read gpkg_contents. File may not be a GeoPackage.");
  }

  const layers: GpkgLayerInfo[] = [];
  for (const row of contents) {
    const tableName = String(row[0]);
    const srsId = Number(row[2] ?? 27700);
    const { info, prefix } = classifyLayerName(tableName);
    let featureCount = 0;
    try {
      const cnt = db.exec(`SELECT COUNT(*) FROM "${escapeIdent(tableName)}"`);
      featureCount = Number(cnt[0]?.values?.[0]?.[0] ?? 0);
    } catch {}
    let geometryColumn = "geom";
    let geometryType = "GEOMETRY";
    try {
      const stmt = db.prepare("SELECT column_name, geometry_type_name FROM gpkg_geometry_columns WHERE table_name = ?");
      stmt.bind([tableName]);
      if (stmt.step()) {
        const g = stmt.getAsObject();
        geometryColumn = String(g.column_name ?? "geom");
        geometryType = String(g.geometry_type_name ?? "GEOMETRY");
      }
      stmt.free();
    } catch {}
    layers.push({
      tableName,
      prefix,
      label: info.label,
      kind: info.kind,
      geometryColumn,
      geometryType,
      srsId,
      featureCount,
      maxRows: info.maxRows,
      defaultSelected: info.defaultSelected,
    });
  }

  layers.sort((a, b) => {
    if (a.defaultSelected !== b.defaultSelected) return a.defaultSelected ? -1 : 1;
    return a.prefix.localeCompare(b.prefix);
  });

  if (layers.length === 0) {
    throw new Error("No feature layers found in this GeoPackage.");
  }
  return { db, layers, warnings };
}

/* ---------- Extraction to compact MapData ---------- */

function asUint8(v: unknown): Uint8Array | null {
  if (v instanceof Uint8Array) return v;
  if (v instanceof ArrayBuffer) return new Uint8Array(v);
  if (Array.isArray(v)) return Uint8Array.from(v as number[]);
  return null;
}

function gridToLatLon(x: number, y: number, srsId: number): [number, number] {
  if (srsId === 4326) return [y, x];
  const [lat, lon] = osGridToLatLon(x, y);
  return [lat, lon];
}

function simplifyLine(coords: [number, number][], maxPoints = 200): [number, number][] {
  if (coords.length <= maxPoints) return coords;
  const step = Math.ceil(coords.length / maxPoints);
  const out: [number, number][] = [];
  for (let i = 0; i < coords.length; i += step) out.push(coords[i]);
  if (out[out.length - 1] !== coords[coords.length - 1]) out.push(coords[coords.length - 1]);
  return out;
}

function rowGet(row: Record<string, unknown>, candidates: string[]): unknown {
  const normalize = (s: string) => s.toLowerCase().replace(/[\s\-_]/g, "");
  const lower: Record<string, unknown> = {};
  const normalized: Record<string, unknown> = {};
  for (const k of Object.keys(row)) {
    lower[k.toLowerCase()] = row[k];
    normalized[normalize(k)] = row[k];
  }
  for (const c of candidates) {
    const v = lower[c.toLowerCase()];
    if (v !== undefined && v !== null && v !== "") return v;
    const nv = normalized[normalize(c)];
    if (nv !== undefined && nv !== null && nv !== "") return nv;
  }
  return undefined;
}

function pickProps(kind: LayerKind, row: Record<string, unknown>): Record<string, string | number> {
  const fields: Record<LayerKind, string[]> = {
    premise: ["PREM_STATE", "PREM_STATE_DESCRIPTION", "PREM_TYPE", "PREM_TYPE_DESCRIPTION", "THP_ON_FAT_COUNT", "ASSET_ADDRESS", "PROJECT_NAME", "BUILD_PHASE", "BUILD_TEAM", "AS_BUILT_APPROVAL"],
    chamber: ["CHAMBER_ID", "ASSET_ID", "FDN_NAME", "PLANT_STRUCTURE_NAME", "NAME", "PROJECT_NAME", "BUILD_PHASE"],
    pole: ["POLE_ID", "ASSET_ID", "PLANT_STRUCTURE_NAME", "NAME", "PROJECT_NAME"],
    blockage: [
      "BLOCKAGE_REF", "BLOCKAGE_REFERENCE", "BLOCKAGE_REF_NO",
      "A55_REF", "A55_REFERENCE", "A55_REF_NO",
      "STATUS", "BLOCKAGE_STATUS",
      "REPORTED_DATE", "DATE_REPORTED",
      "REPAIR_COMPLETED", "REPAIR_DATE", "REPAIR_COMPLETED_DATE",
      "NOTES", "COMMENTS", "DESCRIPTION",
      "USRN", "STREET_NAME", "ROAD_STREET",
    ],    
    permit: ["PERMIT_REFERENCE", "PERMIT_REF", "STATUS", "ROAD_STREET", "STREET", "WORKS_STATUS", "PROPOSED_END_DATE"],
    cable: ["CABLE_NAME", "PLANT_CBL_NAME", "FDN_NAME", "PROJECT_NAME", "LENGTH", "CABLE_TYPE"],
    duct: ["DUCT_NAME", "CONDUIT_ID", "PLANT_STRUCTURE_NAME", "PROJECT_NAME"],
    boundary: ["NAME", "BUILD_PHASE", "PHASE", "AREA", "VILLAGE", "PROJECT_NAME"],
    survey: ["SURVEY_TYPE", "TYPE", "STATUS", "NOTES", "PROJECT_NAME", "BUILD_PHASE"],
    wayleave: ["NAME", "WAYLEAVE_TYPE", "STATUS", "PROJECT_NAME", "VILLAGE"],
    splicing: ["FAT_ID", "FDN_NAME", "CABLE_NAME", "STATUS", "PASS_FAIL", "TEST_DATE", "PROJECT_NAME"],
    pia: ["PIA_ID", "ASSET_ID", "NAME", "PROJECT_NAME", "STATUS"],
    other: [],
  };
  const out: Record<string, string | number> = {};
  const list = fields[kind];
  if (list.length === 0) {
    let count = 0;
    for (const k of Object.keys(row)) {
      const v = row[k];
      if (typeof v === "string" || typeof v === "number") {
        out[k] = typeof v === "string" ? v.slice(0, 80) : v;
        count++;
        if (count >= 4) break;
      }
    }
    return out;
  }
  for (const f of list) {
    const v = rowGet(row, [f]);
    if (typeof v === "string") out[f] = v.slice(0, 80);
    else if (typeof v === "number") out[f] = v;
  }
  return out;
}

function labelFor(kind: LayerKind, props: Record<string, string | number>): string | undefined {
  if (kind === "premise") return String(props.ASSET_ADDRESS ?? props.PREM_STATE_DESCRIPTION ?? "") || undefined;
  if (kind === "chamber" || kind === "pole") return String(props.CHAMBER_ID ?? props.ASSET_ID ?? props.FDN_NAME ?? props.NAME ?? "") || undefined;
  if (kind === "blockage") return String(props.BLOCKAGE_REF ?? props.BLOCKAGE_REFERENCE ?? props.A55_REF ?? "") || undefined;
  if (kind === "permit") return String(props.PERMIT_REFERENCE ?? props.PERMIT_REF ?? "") || undefined;
  if (kind === "cable") return String(props.CABLE_NAME ?? props.PLANT_CBL_NAME ?? props.FDN_NAME ?? "") || undefined;
  if (kind === "duct") return String(props.DUCT_NAME ?? props.CONDUIT_ID ?? "") || undefined;
  if (kind === "boundary") return String(props.NAME ?? props.AREA ?? props.VILLAGE ?? "") || undefined;
  if (kind === "survey") return String(props.SURVEY_TYPE ?? props.TYPE ?? props.NOTES ?? "") || undefined;
  if (kind === "wayleave") return String(props.NAME ?? props.WAYLEAVE_TYPE ?? "") || undefined;
  if (kind === "splicing") return String(props.FAT_ID ?? props.FDN_NAME ?? props.CABLE_NAME ?? "") || undefined;
  if (kind === "pia") return String(props.PIA_ID ?? props.ASSET_ID ?? props.NAME ?? "") || undefined;
  return undefined;
}

function premiseStatus(props: Record<string, string | number>): string {
  const desc = String(props.PREM_STATE_DESCRIPTION ?? "").trim();
  const code = String(props.PREM_STATE ?? "").trim();
  if (desc) return desc;
  if (code === "334130") return "AS BUILT";
  if (code === "14601") return "IN USE";
  if (code === "334150") return "IN BUILD";
  if (code === "14621") return "PLANNED";
  return code;
}

export interface ExtractResult {
  mapData: MapData;
  warnings: string[];
}

function pointKind(kind: LayerKind): MapPoint["kind"] {
  if (
    kind === "premise" ||
    kind === "chamber" ||
    kind === "pole" ||
    kind === "blockage" ||
    kind === "permit" ||
    kind === "survey" ||
    kind === "wayleave" ||
    kind === "splicing" ||
    kind === "pia"
  ) {
    return kind;
  }
  return "other";
}

export function extractMapDataFromDb(
  db: any,
  layers: GpkgLayerInfo[],
  selectedTables: string[],
  sourceName: string
): ExtractResult {
  const points: MapPoint[] = [];
  const lines: MapLine[] = [];
  const polygons: MapPolygon[] = [];
  const layerSummaries: MapLayerSummary[] = [];
  const warnings: string[] = [];

  const selectedSet = new Set(selectedTables);
  for (const layer of layers) {
    if (!selectedSet.has(layer.tableName)) continue;
    let extracted = 0;
    try {
      const stmt = db.prepare(`SELECT * FROM "${escapeIdent(layer.tableName)}" LIMIT ${layer.maxRows}`);
      while (stmt.step()) {
        const row = stmt.getAsObject() as Record<string, unknown>;
        let geomVal: unknown = row[layer.geometryColumn];
        if (!geomVal) {
          for (const v of Object.values(row)) {
            if (v instanceof Uint8Array) { geomVal = v; break; }
          }
        }
        const blob = asUint8(geomVal);
        if (!blob) continue;
        const parsed = parseGeoPackageBlob(blob);
        if (!parsed) continue;
        const props = pickProps(layer.kind, row);
        const label = labelFor(layer.kind, props);
        const g = parsed.geometry;

        if (g.type === "Point") {
          const [x, y] = g.coordinates as number[];
          const [lat, lon] = gridToLatLon(x, y, parsed.srs_id || layer.srsId);
          const status = layer.kind === "premise" ? premiseStatus(props) : undefined;
          points.push({
            layer: layer.prefix,
            kind: pointKind(layer.kind),
            lat,
            lon,
            label,
            status,
            props,
          });
          extracted++;
        } else if (g.type === "MultiPoint") {
          for (const c of g.coordinates as number[][]) {
            const [lat, lon] = gridToLatLon(c[0], c[1], parsed.srs_id || layer.srsId);
            points.push({
              layer: layer.prefix,
              kind: pointKind(layer.kind),
              lat,
              lon,
              label,
              status: layer.kind === "premise" ? premiseStatus(props) : undefined,
              props,
            });
            extracted++;
          }
        } else if (g.type === "LineString") {
          const raw = g.coordinates as number[][];
          const coords = raw.map(([x, y]) => gridToLatLon(x, y, parsed.srs_id || layer.srsId));
          const lineKind: MapLine["kind"] =
            layer.kind === "cable" ? "cable" :
            layer.kind === "duct" ? "duct" :
            layer.kind === "pia" ? "pia" :
            layer.kind === "survey" ? "survey" :
            layer.kind === "wayleave" ? "wayleave" :
            "other";
          lines.push({ layer: layer.prefix, kind: lineKind, coords: simplifyLine(coords), label });
          extracted++;
        } else if (g.type === "MultiLineString") {
          for (const rawLine of g.coordinates as number[][][]) {
            const coords = rawLine.map(([x, y]) => gridToLatLon(x, y, parsed.srs_id || layer.srsId));
            const lineKind: MapLine["kind"] =
              layer.kind === "cable" ? "cable" :
              layer.kind === "duct" ? "duct" :
              layer.kind === "pia" ? "pia" :
              layer.kind === "survey" ? "survey" :
              layer.kind === "wayleave" ? "wayleave" :
              "other";
            lines.push({ layer: layer.prefix, kind: lineKind, coords: simplifyLine(coords), label });
            extracted++;
          }
        } else if (g.type === "Polygon") {
          const rings = (g.coordinates as number[][][]).map((ring) =>
            simplifyLine(ring.map(([x, y]) => gridToLatLon(x, y, parsed.srs_id || layer.srsId)), 150)
          );
          const polyKind: MapPolygon["kind"] =
            layer.kind === "boundary" ? "boundary" :
            layer.kind === "wayleave" ? "wayleave" :
            layer.kind === "survey" ? "survey" :
            "other";
          polygons.push({ layer: layer.prefix, kind: polyKind, rings, label });
          extracted++;
        } else if (g.type === "MultiPolygon") {
          for (const poly of g.coordinates as number[][][][]) {
            const rings = poly.map((ring) =>
              simplifyLine(ring.map(([x, y]) => gridToLatLon(x, y, parsed.srs_id || layer.srsId)), 150)
            );
            const polyKind: MapPolygon["kind"] =
              layer.kind === "boundary" ? "boundary" :
              layer.kind === "wayleave" ? "wayleave" :
              layer.kind === "survey" ? "survey" :
              "other";
            polygons.push({ layer: layer.prefix, kind: polyKind, rings, label });
            extracted++;
          }
        }
      }
      stmt.free();
      layerSummaries.push({ name: layer.tableName, prefix: layer.prefix, label: layer.label, extracted });
    } catch (e) {
      warnings.push(`Layer ${layer.prefix}: ${(e as Error).message}`);
    }
  }

  const mapData: MapData = {
    version: 1,
    source: sourceName,
    imported_at: new Date().toISOString(),
    layers: layerSummaries,
    points,
    lines,
    polygons,
  };
  return { mapData, warnings };
}