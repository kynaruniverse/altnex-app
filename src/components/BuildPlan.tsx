"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import PageIntro from "./PageIntro";
import MapPanel from "./MapPanel";
import {
  openGpkgFile,
  extractMapDataFromDb,
  GpkgLayerInfo,
} from "@/lib/gpkgParser";
import { saveMapData, loadMapData, clearMapData, MapData } from "@/lib/mapData";

export default function BuildPlan() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [layers, setLayers] = useState<GpkgLayerInfo[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [db, setDb] = useState<any>(null);
  const [fileName, setFileName] = useState("");
  const [imported, setImported] = useState<MapData | null>(null);
  const [existing, setExisting] = useState<MapData | null>(null);
  const [saveMsg, setSaveMsg] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const data = loadMapData();
    setExisting(data.imported_at ? data : null);
  }, []);

  async function handleFile(file: File) {
    setLoading(true);
    setError("");
    setWarnings([]);
    setLayers([]);
    setSelected({});
    setImported(null);
    setSaveMsg("");
    try {
      const result = await openGpkgFile(file);
      setDb(result.db);
      setLayers(result.layers);
      setWarnings(result.warnings);
      setFileName(file.name);
      const initial: Record<string, boolean> = {};
      result.layers.forEach((l) => { initial[l.tableName] = l.defaultSelected; });
      setSelected(initial);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function toggleLayer(tableName: string) {
    setSelected((prev) => ({ ...prev, [tableName]: !prev[tableName] }));
  }

  function selectDefaults() {
    const next: Record<string, boolean> = {};
    layers.forEach((l) => { next[l.tableName] = l.defaultSelected; });
    setSelected(next);
  }

  function importSelected() {
    if (!db) return;
    const chosen = layers.filter((l) => selected[l.tableName]).map((l) => l.tableName);
    if (chosen.length === 0) {
      setError("Select at least one layer to import.");
      return;
    }
    setError("");
    const { mapData, warnings: w } = extractMapDataFromDb(db, layers, chosen, fileName);
    setWarnings(w);
    const res = saveMapData(mapData);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setImported(mapData);
    setSaveMsg(
      `${res.message} · ${mapData.points.length} points, ${mapData.lines.length} lines, ${mapData.polygons.length} polygons`
    );
    try { db.close(); } catch {}
    setDb(null);
  }

  function handleClearMap() {
    if (!confirm("Clear imported GeoPackage map data from this browser?")) return;
    clearMapData();
    setImported(null);
    setExisting(null);
    setSaveMsg("Map data cleared.");
  }

  const preview = imported ?? existing;

  return (
    <div className="space-y-5 w-full max-w-5xl mx-auto px-0 sm:px-1">
      <PageIntro
        pageKey="build-plan"
        icon="🗺️"
        title="Build Plan"
        what="Import the operator GeoPackage (QGIS baseline) to power the Dashboard map and project structure. Parsing runs in your browser; nothing leaves the device."
        action="Drop a .gpkg file below, pick layers, then Import selected layers to map."
      />

      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Build Plan · GeoPackage Baseline</h1>
        <p className="text-sm text-neutral-400 mt-1">
          Layer names match by prefix before the UUID (e.g. DISTRIBUTION_POINTS_TELECOM_PREMISE). All layers EPSG:27700 are converted to WGS84 for the map.
        </p>
      </div>

      <div className="bg-app-card border border-app-border rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="flex justify-between items-center flex-wrap gap-2">
          <h2 className="font-semibold">Import GeoPackage (.gpkg)</h2>
          {preview && (
            <button onClick={handleClearMap} className="text-xs text-red-400 hover:text-red-300">
              Clear map data
            </button>
          )}
        </div>
        <p className="text-xs text-neutral-500">
          Eltisley data.gpkg is ~5.5 MB. The SQLite reader (sql.js) loads from CDN on first use. Parsing a large file on a phone may take a few seconds.
        </p>

        <input
          ref={fileRef}
          type="file"
          accept=".gpkg"
          className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
        />
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => fileRef.current?.click()}
            disabled={loading}
            className="btn-gold-metallic min-h-11 px-4 py-2.5 rounded-lg text-sm disabled:opacity-50"
          >
            {loading ? "Parsing GeoPackage..." : "Upload .gpkg"}
          </button>
          {layers.length > 0 && (
            <>
              <button onClick={selectDefaults} className="min-h-11 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 px-3 py-2.5 rounded-lg text-sm">
                Select recommended layers
              </button>
              <button onClick={importSelected} className="min-h-11 btn-gold-metallic px-4 py-2.5 rounded-lg text-sm">
                Import selected layers to map
              </button>
            </>
          )}
        </div>

        {error && <div className="text-xs text-red-400 bg-red-950/40 border border-red-900 rounded px-2 py-1.5">{error}</div>}
        {warnings.length > 0 && (
          <div className="text-xs text-amber-300 bg-amber-950/30 border border-amber-900 rounded px-2 py-1.5 space-y-1">
            {warnings.map((w, i) => <div key={i}>⚠️ {w}</div>)}
          </div>
        )}
        {saveMsg && <div className="text-xs text-green-400 bg-green-950/30 border border-green-900 rounded px-2 py-1.5">{saveMsg}</div>}

        {layers.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs text-neutral-400">
              {fileName} · {layers.length} feature layers found. Tick layers to import, then press Import selected layers to map.
            </div>
            <div className="space-y-1 max-h-80 overflow-y-auto">
              {layers.map((l) => (
                <label key={l.tableName} className="flex items-start gap-3 text-xs bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-3 cursor-pointer hover:border-neutral-600 transition-colors">
                  <input
                    type="checkbox"
                    checked={Boolean(selected[l.tableName])}
                    onChange={() => toggleLayer(l.tableName)}
                    className="mt-0.5 accent-gold"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-neutral-200">
                      {l.label} <span className="text-neutral-500 font-normal">· {l.kind}</span>
                    </div>
                    <div className="text-[10px] text-neutral-500 break-all">
                      {l.prefix} · {l.geometryType} · EPSG:{l.srsId} · {l.featureCount.toLocaleString()} features · limit {l.maxRows.toLocaleString()}
                    </div>
                  </div>
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="bg-app-card border border-app-border rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="flex justify-between items-center flex-wrap gap-2">
          <h2 className="font-semibold">Map preview</h2>
          <Link href="/" className="text-xs text-gold hover:text-amber-300 underline underline-offset-4">Open Dashboard map →</Link>
        </div>
        <MapPanel heightClass="h-80" />
      </div>
    </div>
  );
}