"use client";
import { useEffect, useRef, useState } from "react";
import exifr from "exifr";
import PageIntro from "./PageIntro";
import { OtdrParseResult, PhotoAuditResult, PhotoChecklist } from "@/types";
import {
  PHOTO_CHECKLIST_LABELS,
  EMPTY_PHOTO_CHECKLIST,
  computePhotoVerdict,
  computePhotoReason,
} from "@/lib/photoChecklist";
import { osGridToLatLon, haversine, arrayBufferToBase64 } from "@/lib/osGrid";
import {
  createSampleGeotaggedPhoto,
  createSampleSorBase64,
  SAMPLE_PHOTO_LAT,
  SAMPLE_PHOTO_LON,
} from "@/lib/sampleEvidence";
import { saveOtdrSnapshot, loadStore } from "@/lib/store";
import { loadWorkspaceConfig } from "@/lib/workspace";

const LOCATION_MODE_KEY = "altnex.otdr.locationMode.v1";

interface PremiseForMatch {
  id: string;
  lat: number;
  lon: number;
  street: string;
  polygon: string;
}

function findNearestPremise(
  premises: PremiseForMatch[],
  lat: number,
  lon: number
): { premise: PremiseForMatch; distance_m: number } | null {
  if (premises.length === 0) return null;
  let best: { premise: PremiseForMatch; distance_m: number } | null = null;
  for (const p of premises) {
    const d = haversine(lat, lon, p.lat, p.lon);
    if (!best || d < best.distance_m) best = { premise: p, distance_m: d };
  }
  return best;
}

export default function OtdrAuditor() {
  const [sorResult, setSorResult] = useState<OtdrParseResult | null>(null);
  const [sorLoading, setSorLoading] = useState(false);
  const [sorError, setSorError] = useState("");

  const [photoResults, setPhotoResults] = useState<Array<{ file_name: string; result: PhotoAuditResult }>>([]);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoError, setPhotoError] = useState("");

  const [coordMode, setCoordMode] = useState<"wgs84" | "os_grid">("wgs84");
  const [expectedEast, setExpectedEast] = useState("");
  const [expectedNorth, setExpectedNorth] = useState("");
  const [expectedLat, setExpectedLat] = useState("");
  const [expectedLon, setExpectedLon] = useState("");
  const [tolerance, setTolerance] = useState(50);
  const [locationMode, setLocationMode] = useState<"auto" | "manual">("auto");
  const [thpPremiseCount, setThpPremiseCount] = useState(0);

  const sorInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LOCATION_MODE_KEY);
      if (saved === "manual" || saved === "auto") setLocationMode(saved);
    } catch {}
    try {
      setThpPremiseCount(loadStore().thp?.premises?.length ?? 0);
    } catch {}
  }, []);

  function setMode(mode: "auto" | "manual") {
    setLocationMode(mode);
    try { localStorage.setItem(LOCATION_MODE_KEY, mode); } catch {}
  }

  async function handleSorUpload(file: File) {
    setSorLoading(true);
    setSorError("");
    try {
      const buf = await file.arrayBuffer();
      const b64 = arrayBufferToBase64(buf);
      const res = await fetch("/api/parse-otdr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          file_name: file.name,
          file_base64: b64,
          thresholds: loadWorkspaceConfig().otdrThresholds,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Parse failed");
      setSorResult(data);
    } catch (e) {
      setSorError((e as Error).message);
    } finally {
      setSorLoading(false);
    }
  }

  function getExpectedLatLon(): [number, number] | null {
    if (coordMode === "os_grid") {
      if (!expectedEast.trim() || !expectedNorth.trim()) return null;
      const e = Number(expectedEast), n = Number(expectedNorth);
      if (!Number.isFinite(e) || !Number.isFinite(n) || !e || !n) return null;
      return osGridToLatLon(e, n);
    }
    if (!expectedLat.trim() || !expectedLon.trim()) return null;
    const la = Number(expectedLat), lo = Number(expectedLon);
    if (!Number.isFinite(la) || !Number.isFinite(lo)) return null;
    return [la, lo];
  }

  async function handlePhotoUpload(files: FileList | File[], overrideTarget?: [number, number]) {
    setPhotoLoading(true);
    setPhotoError("");
    try {
      const thpSnapshot = loadStore().thp;
      const autoPremises = (thpSnapshot?.premises ?? []) as PremiseForMatch[];
      setThpPremiseCount(autoPremises.length);
      const useAuto = locationMode === "auto" && autoPremises.length > 0 && !overrideTarget;

      let manualTarget: [number, number] | null = null;
      if (!useAuto) {
        manualTarget = overrideTarget ?? getExpectedLatLon();
        if (!manualTarget) {
          throw new Error(
            locationMode === "auto"
              ? "Auto-match needs a QGIS layer. Upload one on the THP page, or switch to Manual mode below."
              : "Enter both latitude and longitude (or eastings and northings) before uploading photos"
          );
        }
      }

      const additions: typeof photoResults = [];

      for (const file of Array.from(files)) {
        try {
          const gps = await exifr.gps(file);
          const meta = await exifr.parse(file, ["DateTimeOriginal", "Make", "Model"]);
          if (!gps || !Number.isFinite(gps.latitude) || !Number.isFinite(gps.longitude)) {
            const result: PhotoAuditResult = {
              has_gps: false,
              gps_pass: false,
              gps_reason: "No valid GPS data in EXIF (photo has no location tags or invalid GPS values)",
              checklist: { ...EMPTY_PHOTO_CHECKLIST },
              verdict: "FAIL",
              reason: "No valid GPS data in EXIF (photo has no location tags or invalid GPS values)",
            };
            additions.push({ file_name: file.name, result });
            continue;
          }

          if (useAuto) {
            const nearest = findNearestPremise(autoPremises, gps.latitude, gps.longitude);
            if (!nearest) {
              const reason = "No planned premises in the QGIS layer";
              const result: PhotoAuditResult = {
                has_gps: true,
                photo_gps: { latitude: gps.latitude, longitude: gps.longitude },
                gps_pass: false,
                gps_reason: reason,
                checklist: { ...EMPTY_PHOTO_CHECKLIST },
                verdict: "FAIL",
                reason,
              };
              additions.push({ file_name: file.name, result });
              continue;
            }
            if (nearest.distance_m > tolerance) {
              const reason = `Nearest planned premise ${nearest.premise.id || nearest.premise.street} is ${nearest.distance_m.toFixed(0)}m away. Exceeds ${tolerance}m tolerance.`;
              const result: PhotoAuditResult = {
                has_gps: true,
                photo_gps: { latitude: gps.latitude, longitude: gps.longitude },
                expected_gps: { latitude: nearest.premise.lat, longitude: nearest.premise.lon },
                distance_m: Math.round(nearest.distance_m * 10) / 10,
                tolerance_m: tolerance,
                gps_pass: false,
                gps_reason: reason,
                checklist: { ...EMPTY_PHOTO_CHECKLIST },
                matched_premise: {
                  id: nearest.premise.id,
                  street: nearest.premise.street,
                  polygon: nearest.premise.polygon,
                },
                verdict: "FAIL",
                reason,
              };
              additions.push({ file_name: file.name, result });
              continue;
            }
            const result: PhotoAuditResult = {
              has_gps: true,
              photo_gps: { latitude: gps.latitude, longitude: gps.longitude },
              expected_gps: { latitude: nearest.premise.lat, longitude: nearest.premise.lon },
              distance_m: Math.round(nearest.distance_m * 10) / 10,
              tolerance_m: tolerance,
              timestamp: meta?.DateTimeOriginal ?? undefined,
              camera: `${meta?.Make ?? ""} ${meta?.Model ?? ""}`.trim() || undefined,
              gps_pass: true,
              gps_reason: null,
              checklist: { ...EMPTY_PHOTO_CHECKLIST },
              matched_premise: {
                id: nearest.premise.id,
                street: nearest.premise.street,
                polygon: nearest.premise.polygon,
              },
              verdict: "FAIL",
              reason: null,
            };
            result.verdict = computePhotoVerdict(result);
            result.reason = computePhotoReason(result);
            additions.push({ file_name: file.name, result });
          } else {
            const [expLat, expLon] = manualTarget!;
            const distance = haversine(gps.latitude, gps.longitude, expLat, expLon);
            const gpsPass = distance <= tolerance;
            const gpsReason = gpsPass
              ? null
              : `Photo GPS ${distance.toFixed(1)}m from expected (tolerance ${tolerance}m)`;
            const result: PhotoAuditResult = {
              has_gps: true,
              photo_gps: { latitude: gps.latitude, longitude: gps.longitude },
              expected_gps: { latitude: expLat, longitude: expLon },
              distance_m: Math.round(distance * 10) / 10,
              tolerance_m: tolerance,
              timestamp: meta?.DateTimeOriginal ?? undefined,
              camera: `${meta?.Make ?? ""} ${meta?.Model ?? ""}`.trim() || undefined,
              gps_pass: gpsPass,
              gps_reason: gpsReason,
              checklist: { ...EMPTY_PHOTO_CHECKLIST },
              verdict: "FAIL",
              reason: null,
            };
            result.verdict = computePhotoVerdict(result);
            result.reason = computePhotoReason(result);
            additions.push({ file_name: file.name, result });
          }
        } catch (e) {
          const reason = (e as Error).message;
          const result: PhotoAuditResult = {
            has_gps: false,
            gps_pass: false,
            gps_reason: reason,
            checklist: { ...EMPTY_PHOTO_CHECKLIST },
            verdict: "FAIL",
            reason,
          };
          additions.push({ file_name: file.name, result });
        }
      }
      setPhotoResults((prev) => [...prev, ...additions]);
    } catch (e) {
      setPhotoError((e as Error).message);
    } finally {
      setPhotoLoading(false);
    }
  }

  function togglePhotoCheck(fileIdx: number, key: keyof PhotoChecklist) {
    setPhotoResults((prev) =>
      prev.map((p, i) => {
        if (i !== fileIdx) return p;
        const nextChecklist = { ...p.result.checklist, [key]: !p.result.checklist[key] };
        const nextResult: PhotoAuditResult = { ...p.result, checklist: nextChecklist };
        nextResult.verdict = computePhotoVerdict(nextResult);
        nextResult.reason = computePhotoReason(nextResult);
        return { ...p, result: nextResult };
      })
    );
  }

  async function handleSampleSor() {
    setSorLoading(true);
    setSorError("");
    try {
      const res = await fetch("/api/parse-otdr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          file_name: "SAMPLE_MIXED_PASS_FAIL.sor",
          file_base64: createSampleSorBase64(),
          thresholds: loadWorkspaceConfig().otdrThresholds,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Parse failed");
      setSorResult(data);
    } catch (e) {
      setSorError((e as Error).message);
    } finally {
      setSorLoading(false);
    }
  }

  async function handleSamplePhoto() {
    const thpPremises = (loadStore().thp?.premises ?? []) as PremiseForMatch[];
    const canAuto = locationMode === "auto" && thpPremises.length > 0;
    if (canAuto) {
      // Place the sample photo ~5.6m north of the first loaded premise so it auto-matches
      const p1 = thpPremises[0];
      const file = await createSampleGeotaggedPhoto(p1.lat + 0.00005, p1.lon);
      await handlePhotoUpload([file]);
    } else {
      const expectedLat = SAMPLE_PHOTO_LAT + 0.00005;
      const expectedLon = SAMPLE_PHOTO_LON;
      setCoordMode("wgs84");
      setExpectedLat(expectedLat.toFixed(6));
      setExpectedLon(expectedLon.toFixed(6));
      setTolerance(100);
      const file = await createSampleGeotaggedPhoto(SAMPLE_PHOTO_LAT, SAMPLE_PHOTO_LON);
      await handlePhotoUpload([file], [expectedLat, expectedLon]);
    }
  }

  useEffect(() => {
    const hasAny = sorResult !== null || photoResults.length > 0;
    if (!hasAny) return;
    const failures: Array<{ file: string; event_number: number; reason: string }> = [];
    let filesPassed = 0, filesFailed = 0;
    if (sorResult) {
      if (sorResult.verdict.passed) filesPassed++;
      else {
        filesFailed++;
        sorResult.verdict.failures.forEach((f) =>
          failures.push({ file: sorResult.file_name, event_number: f.event_number, reason: f.reason })
        );
      }
    }
    photoResults.forEach((p) => {
      if (p.result.verdict === "PASS") filesPassed++;
      else {
        filesFailed++;
        failures.push({
          file: p.file_name,
          event_number: 0,
          reason: p.result.reason ?? "Photo audit failed",
        });
      }
    });
    saveOtdrSnapshot({
      files_audited: filesPassed + filesFailed,
      files_passed: filesPassed,
      files_failed: filesFailed,
      failures,
      total_length_m: sorResult?.header.total_length_m ?? 0,
      last_updated: new Date().toISOString(),
    });
  }, [sorResult, photoResults]);

  const sorPassed = sorResult?.verdict.passed === true;
  const allPhotosPassed = photoResults.length > 0 && photoResults.every((p) => p.result.verdict === "PASS");
  const hasAnyEvidence = sorResult !== null || photoResults.length > 0;
  const afpUnlocked =
    hasAnyEvidence &&
    (sorResult === null || sorPassed) &&
    (photoResults.length === 0 || allPhotosPassed);

  return (
    <div className="space-y-6">
      <PageIntro
        pageKey="otdr"
        icon="🔍"
        title="OTDR & Photo QA"
        what="Audit .sor trace files and field photos before they go to Openreach or the client. AfP stays locked until everything passes."
        action="Try Test Sample .sor, Test Sample Geotagged Photo, or upload your own files."
      />

      <div className={`rounded-lg p-4 border-2 ${afpUnlocked ? "border-green-500 bg-green-950/30" : "border-amber-500 bg-amber-950/20"}`}>
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm text-neutral-400">Applications for Payment Gate</div>
            <div className="text-2xl font-bold mt-1">{afpUnlocked ? "🔓 UNLOCKED" : "🔒 LOCKED"}</div>
          </div>
          <div className="text-right text-xs space-y-1">
            <div>OTDR: {sorResult ? (sorPassed ? "✅ PASS" : "❌ FAIL") : "-"}</div>
            <div>Photos: {photoResults.length > 0 ? (allPhotosPassed ? `✅ ${photoResults.length} PASS` : `❌ ${photoResults.filter((p) => p.result.verdict === "FAIL").length} FAIL`) : "-"}</div>
          </div>
        </div>
      </div>

      <div className="bg-app-card border border-app-border rounded-lg p-4 space-y-3">
        <h2 className="text-lg font-semibold">OTDR Trace (.sor)</h2>
        <p className="text-xs text-neutral-400">
          Telcordia SR-4731 parser. Client spec defaults (section 3.10): splice ≤ 0.30 dB, mated connector ≤ 0.50 dB, 1:8 splitter ≤ 11.0 dB, cable ≤ 0.25 dB/km, total optical budget ≤ 23.0 dB. Change per workspace in Settings.
        </p>

        <input ref={sorInputRef} type="file" accept=".sor" className="hidden"
               onChange={(e) => { const f = e.target.files?.[0]; if (f) handleSorUpload(f); }} />
        <div className="flex gap-2 flex-wrap">
          <button onClick={() => sorInputRef.current?.click()} disabled={sorLoading}
                  className="bg-gold hover:bg-gold-hl text-neutral-950 font-medium disabled:opacity-50 px-4 py-2 rounded-md text-sm transition-colors">
            {sorLoading ? "Parsing..." : "Upload .sor"}
          </button>
          <button onClick={handleSampleSor} disabled={sorLoading}
                  className="bg-app-bg hover:bg-neutral-900 border border-app-border disabled:opacity-50 px-4 py-2 rounded-md text-sm transition-colors">
            Test Sample .sor (Mixed PASS/FAIL)
          </button>
        </div>

        {sorError && <div className="text-xs text-red-400 bg-red-950/40 border border-red-900 rounded px-2 py-1.5">{sorError}</div>}

        {sorResult && (
          <div className="space-y-3 mt-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
              <Stat label="Wavelength" value={`${sorResult.header.wavelength_nm?.toFixed(0) ?? "?"} nm`} />
              <Stat label="Pulse Width" value={`${sorResult.header.pulse_width_ns ?? "?"} ns`} />
              <Stat label="Total Length" value={`${sorResult.header.total_length_m.toFixed(1)} m`} />
              <Stat label="Total Loss" value={`${sorResult.optical_summary.total_loss_db.toFixed(3)} dB`} />
            </div>
            <div className="text-xs text-neutral-400">
              Avg attenuation: {sorResult.optical_summary.avg_attenuation_db_km.toFixed(3)} dB/km · Blocks: {sorResult.blocks_found.join(", ")}
            </div>
            {sorResult.budget && (
              <div className={`text-xs rounded px-2 py-1.5 border ${sorResult.budget.within_budget ? "border-green-800 bg-green-950/20 text-green-300" : "border-red-800 bg-red-950/20 text-red-300"}`}>
                Optical budget: {sorResult.budget.actual_loss_db.toFixed(2)} dB used of {sorResult.budget.max_loss_db.toFixed(0)} dB · {sorResult.budget.remaining_db.toFixed(2)} dB remaining · cable length {sorResult.budget.cable_length_km.toFixed(2)} km
              </div>
            )}

            <div>
              <div className="text-sm font-medium mb-2">Events ({sorResult.events.length})</div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="text-neutral-400 border-b border-neutral-800">
                    <tr>
                      <th className="text-left py-1">#</th><th className="text-left py-1">Type</th>
                      <th className="text-right py-1">Dist (m)</th><th className="text-right py-1">Loss (dB)</th>
                      <th className="text-right py-1 pr-3">Refl (dB)</th><th className="text-left py-1 pl-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sorResult.events.map((ev) => (
                      <tr key={ev.event_number} className="border-b border-neutral-900">
                        <td className="py-1">{ev.event_number}</td>
                        <td className="py-1">{ev.event_type}</td>
                        <td className="py-1 text-right">{ev.distance_m.toFixed(1)}</td>
                        <td className="py-1 text-right">{ev.splice_loss_db.toFixed(3)}</td>
                        <td className="py-1 text-right pr-3">{ev.reflection_db.toFixed(1)}</td>
                        <td className={`py-1 font-medium pl-2 ${ev.status === "PASS" ? "text-green-400" : ev.status === "FAIL" ? "text-red-400" : "text-neutral-400"}`}>
                          {ev.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {sorResult.verdict.failures.length > 0 && (
              <div className="bg-red-950/40 border border-red-900 rounded p-2">
                <div className="text-xs font-medium text-red-300 mb-1">Failures</div>
                {sorResult.verdict.failures.map((f, i) => (
                  <div key={i} className="text-xs text-red-400">• Event #{f.event_number}: {f.reason}</div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="bg-app-card border border-app-border rounded-lg p-4 space-y-3">
        <h2 className="text-lg font-semibold">Evidence Photos</h2>
        <p className="text-xs text-neutral-400">EXIF GPS is parsed in-browser and checked against the expected location.</p>

        <div className="space-y-3">
          <div>
            <div className="text-xs text-neutral-400 mb-1.5">Location check</div>
            <div className="flex gap-2 text-xs flex-wrap">
              <button onClick={() => setMode("auto")}
                      className={`px-3 py-1 rounded ${locationMode === "auto" ? "bg-gold text-neutral-950 font-medium" : "bg-app-bg border border-app-border text-neutral-300"}`}>
                Auto (match to my QGIS layer)
              </button>
              <button onClick={() => setMode("manual")}
                      className={`px-3 py-1 rounded ${locationMode === "manual" ? "bg-gold text-neutral-950 font-medium" : "bg-app-bg border border-app-border text-neutral-300"}`}>
                Manual (enter coordinates)
              </button>
            </div>
          </div>

          {locationMode === "auto" && (
            <div className="text-xs rounded-md p-2 border border-app-border bg-app-bg/60">
              {thpPremiseCount > 0 ? (
                <span className="text-green-300">
                  Photos match to the nearest premise in your QGIS layer ({thpPremiseCount} premise{thpPremiseCount === 1 ? "" : "s"} loaded).
                </span>
              ) : (
                <span className="text-amber-300">
                  ⚠️ No QGIS layer loaded yet. Upload one on the <a href="/thp" className="underline">THP Progress page</a>, or switch to <button onClick={() => setMode("manual")} className="underline">Manual</button> mode.
                </span>
              )}
            </div>
          )}

          {locationMode === "manual" && (
            <>
              <div className="flex gap-2 text-xs">
                <button onClick={() => setCoordMode("os_grid")}
                        className={`px-3 py-1 rounded ${coordMode === "os_grid" ? "bg-gold text-neutral-950 font-medium" : "bg-app-bg border border-app-border text-neutral-300"}`}>OS Grid</button>
                <button onClick={() => setCoordMode("wgs84")}
                        className={`px-3 py-1 rounded ${coordMode === "wgs84" ? "bg-gold text-neutral-950 font-medium" : "bg-app-bg border border-app-border text-neutral-300"}`}>WGS84</button>
              </div>

              {coordMode === "os_grid" ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input type="number" value={expectedEast} onChange={(e) => setExpectedEast(e.target.value)}
                         placeholder="Eastings (545200)" className="w-full min-w-0 bg-app-bg border border-app-border rounded px-2 py-1.5 text-sm" />
                  <input type="number" value={expectedNorth} onChange={(e) => setExpectedNorth(e.target.value)}
                         placeholder="Northings (258300)" className="w-full min-w-0 bg-app-bg border border-app-border rounded px-2 py-1.5 text-sm" />
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input type="number" step="0.000001" value={expectedLat} onChange={(e) => setExpectedLat(e.target.value)}
                         placeholder="Latitude (e.g. 51.794701)" className="w-full min-w-0 bg-app-bg border border-app-border rounded px-2 py-1.5 text-sm" />
                  <input type="number" step="0.000001" value={expectedLon} onChange={(e) => setExpectedLon(e.target.value)}
                         placeholder="Longitude (e.g. -0.123456)" className="w-full min-w-0 bg-app-bg border border-app-border rounded px-2 py-1.5 text-sm" />
                </div>
              )}
            </>
          )}

          <div className="flex items-center gap-2 text-xs text-neutral-400">
            <span>Tolerance:</span>
            <input type="number" value={tolerance} onChange={(e) => setTolerance(Number(e.target.value) || 0)}
                   className="w-20 bg-app-bg border border-app-border rounded px-2 py-1 text-sm" />
            <span>meters</span>
          </div>
        </div>

        <input ref={photoInputRef} type="file" accept="image/jpeg,image/jpg" multiple className="hidden"
               onChange={(e) => { if (e.target.files) handlePhotoUpload(e.target.files); }} />
        <div className="flex gap-2 flex-wrap">
          <button onClick={() => photoInputRef.current?.click()} disabled={photoLoading}
                  className="bg-gold hover:bg-gold-hl text-neutral-950 font-medium disabled:opacity-50 px-4 py-2 rounded-md text-sm transition-colors">
            {photoLoading ? "Auditing..." : "Upload Photos"}
          </button>
          <button onClick={handleSamplePhoto} disabled={photoLoading}
                  className="bg-app-bg hover:bg-neutral-900 border border-app-border disabled:opacity-50 px-4 py-2 rounded-md text-sm transition-colors">
            Test Sample Geotagged Photo
          </button>
        </div>

        {photoError && <div className="text-xs text-red-400 bg-red-950/40 border border-red-900 rounded px-2 py-1.5">{photoError}</div>}

        {photoResults.length > 0 && (
          <div className="space-y-2 mt-4">
            {photoResults.map((p, i) => (
              <div key={i} className={`border rounded p-2 text-xs ${p.result.verdict === "PASS" ? "border-green-800 bg-green-950/20" : "border-red-800 bg-red-950/20"}`}>
                <div className="flex justify-between">
                  <div className="font-medium truncate">{p.file_name}</div>
                  <div className={`font-bold ${p.result.verdict === "PASS" ? "text-green-400" : "text-red-400"}`}>{p.result.verdict}</div>
                </div>
                {p.result.matched_premise && (
                  <div className="text-neutral-300 mt-1">
                    {p.result.gps_pass ? "Matched to " : "Nearest premise: "}
                    {p.result.matched_premise.id || "premise"}
                    {p.result.matched_premise.street && ` · ${p.result.matched_premise.street}`}
                    {p.result.matched_premise.polygon && ` (${p.result.matched_premise.polygon})`}
                    {p.result.distance_m !== undefined && ` · ${p.result.distance_m}m away`}
                    {p.result.gps_pass ? " ✓" : " ❌"}
                  </div>
                )}
                {!p.result.matched_premise && p.result.has_gps && p.result.photo_gps && (
                  <div className="text-neutral-400 mt-1">
                    GPS: {p.result.photo_gps.latitude.toFixed(6)}, {p.result.photo_gps.longitude.toFixed(6)}
                    {p.result.distance_m !== undefined && ` · ${p.result.distance_m}m from expected`}
                    {p.result.gps_pass ? " ✓" : " ❌"}
                  </div>
                )}
                {p.result.gps_pass && (
                  <div className="mt-2 space-y-1">
                    <div className="text-neutral-500 text-[10px] uppercase tracking-wide">Photo evidence checklist</div>
                    <div className="text-neutral-500 text-[10px] mb-1">Full A55b evidence (Circet criteria) is on the A55 &amp; A55b tab in Permit Sentinel.</div>
                    {(Object.keys(PHOTO_CHECKLIST_LABELS) as Array<keyof PhotoChecklist>).map((ck) => (
                      <label key={ck} className="flex items-center gap-2 text-neutral-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={p.result.checklist[ck]}
                          onChange={() => togglePhotoCheck(i, ck)}
                          className="accent-blue-500"
                        />
                        <span>{PHOTO_CHECKLIST_LABELS[ck]}</span>
                      </label>
                    ))}
                  </div>
                )}
                {p.result.reason && <div className="text-red-400 mt-1">{p.result.reason}</div>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-app-bg border border-app-border rounded-md p-2">
      <div className="text-xs text-neutral-500">{label}</div>
      <div className="text-sm font-medium">{value}</div>
    </div>
  );
}