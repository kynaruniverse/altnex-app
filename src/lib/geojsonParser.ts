import { PremiseFeature } from "@/types";

export function parseGeoJSON(content: string): PremiseFeature[] {
  let data: any;
  try {
    data = JSON.parse(content.replace(/^\uFEFF/, ""));
  } catch (e) {
    throw new Error("Invalid JSON: " + (e as Error).message);
  }
  const features = data.features || [];
  return features.map((f: any) => {
    const p = f.properties || {};
    return {
      premise_id: p.premise_id ?? p.id ?? "",
      postcode: p.postcode ?? "",
      street_name: p.street_name ?? p.street ?? "",
      polygon_id: p.polygon_id ?? p.polygon ?? "",
      status: p.status ?? "",
      completion_date: p.completion_date ?? p.completed ?? "",
      fat_id: p.fat_id,
      olt_id: p.olt_id,
      geometry: f.geometry,
    };
  });
}

export function parseCSV(content: string): PremiseFeature[] {
  const lines = content.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
  return lines.slice(1).map((line) => {
    const values = splitCSVLine(line);
    const row: Record<string, string> = {};
    headers.forEach((h, i) => (row[h] = values[i] ?? ""));
    return {
      premise_id: row.premise_id ?? row.id ?? "",
      postcode: row.postcode ?? "",
      street_name: row.street_name ?? row.street ?? "",
      polygon_id: row.polygon_id ?? row.polygon ?? "",
      status: row.status ?? "",
      completion_date: row.completion_date ?? row.completed ?? "",
      fat_id: row.fat_id,
      olt_id: row.olt_id,
    };
  });
}

function splitCSVLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (const ch of line) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === "," && !inQuotes) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((v) => v.trim());
}

export function parseFile(fileName: string, content: string): PremiseFeature[] {
  const trimmed = content.replace(/^\uFEFF/, "").trim();

  // Sniff content first: extension is unreliable on mobile
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    return parseGeoJSON(trimmed);
  }

  const lower = fileName.toLowerCase();
  if (lower.endsWith(".geojson") || lower.endsWith(".json")) return parseGeoJSON(trimmed);
  if (lower.endsWith(".csv")) return parseCSV(trimmed);

  // Last resort: looks like CSV?
  if (trimmed.split(/\r?\n/).length >= 2 && trimmed.includes(",")) return parseCSV(trimmed);

  throw new Error("Unsupported format. Use .geojson, .json, .csv, or .txt");
}

const NEGATIVE_STATUS = /\b(not|no|pre|awaiting|pending|planned|survey|design|cancel|fail)\b/;

/**
 * THP counting per Liam Q18 (22 Dec):
 * THP = AS BUILT + IN USE. PLANNED is the target / denominator.
 * PREM_STATE enums from QGIS value map:
 *   334130 = AS BUILT (counts)
 *   14601  = IN USE (counts)
 *   14621  = PLANNED (does not count)
 *   334150 = IN BUILD (does not count)
 */
export function isRFS(f: PremiseFeature): boolean {
  const raw = (f.status || "").trim();
  const s = raw.toLowerCase();
  if (!s) return false;

  if (s === "334130" || s === "14601") return true;
  if (s === "14621" || s === "334150") return false;

  if (NEGATIVE_STATUS.test(s)) return false;

  if (s.includes("ready for service")) return true;
  if (/\brfs\b/.test(s)) return true;
  if (s.includes("as built") || s.includes("as-built") || s.includes("asbuilt")) return true;
  if (s.includes("in use") || s.includes("in-use") || s.includes("inuse")) return true;

  return false;
}

export const isThpPremise = isRFS;

export function countPlanned(features: PremiseFeature[]): number {
  return features.filter((f) => {
    const s = (f.status || "").trim().toLowerCase();
    if (!s) return false;
    if (s === "14621" || s === "334150") return true;
    return s.includes("planned") || s.includes("plan") || s.includes("in build");
  }).length;
}

export function samplePremises(): PremiseFeature[] {
  return [
    {
      premise_id: "P1", postcode: "CB1 2JD", street_name: "High Street",
      polygon_id: "B2", status: "AS BUILT", completion_date: "2026-12-16",
      geometry: { type: "Point", coordinates: [545200, 258300] },
    },
    {
      premise_id: "P2", postcode: "CB1 2JD", street_name: "High Street",
      polygon_id: "B2", status: "IN USE", completion_date: "2026-12-16",
      geometry: { type: "Point", coordinates: [545201, 258301] },
    },
    {
      premise_id: "P3", postcode: "CB1 2JE", street_name: "Mill Road",
      polygon_id: "B2", status: "Ready For Service", completion_date: "2026-12-17",
      geometry: { type: "Point", coordinates: [545205, 258305] },
    },
  ];
}