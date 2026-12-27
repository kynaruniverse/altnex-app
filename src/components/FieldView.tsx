"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import exifr from "exifr";
import PageIntro from "./PageIntro";
import FieldA55bView from "./FieldA55bView";
import {
  WorkPackage,
  DailyProgress,
  FieldEvidence,
  FieldChecklist,
  loadWorkPackages,
  loadDailyProgress,
  saveDailyProgress,
  saveWorkPackages,
  newDailyProgressId,
  newEvidenceId,
  crewNamesFromWorkPackages,
  openWorkPackagesForCrew,
  localDateStr,
} from "@/lib/workPackages";
import { loadStore } from "@/lib/store";
import { haversine } from "@/lib/osGrid";
import { loadWorkspaceConfig } from "@/lib/workspace";
import { getWorkspaceId } from "@/lib/settings";

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | undefined> {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(undefined), ms);
    p.then((v) => { clearTimeout(t); resolve(v); })
     .catch(() => { clearTimeout(t); resolve(undefined); });
  });
}

const EMPTY_CHECKLIST: FieldChecklist = {
  work_complete: false,
  photo_evidence: false,
  area_safe: false,
  labels_visible: false,
};

function crewPrefKey(): string {
  let ws = "main";
  try { ws = getWorkspaceId(); } catch {}
  return `altnex.${ws}.field.crew.v1`;
}

export default function FieldView() {
  const [mode, setMode] = useState<"progress" | "a55b">("progress");
  const [wps, setWps] = useState<WorkPackage[]>([]);
  const [dp, setDp] = useState<DailyProgress[]>([]);
  const [crews, setCrews] = useState<string[]>([]);
  const [crew, setCrew] = useState<string>("");
  const [selectedWpId, setSelectedWpId] = useState<string>("");
  const [date, setDate] = useState<string>(localDateStr());
  const [premises, setPremises] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [checklist, setChecklist] = useState<FieldChecklist>({ ...EMPTY_CHECKLIST });
  const [evidence, setEvidence] = useState<FieldEvidence[]>([]);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [evidenceMsg, setEvidenceMsg] = useState("");
  const [markComplete, setMarkComplete] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const photoRef = useRef<HTMLInputElement>(null);
  const sorRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const reload = () => {
      const loadedWps = loadWorkPackages();
      setWps(loadedWps);
      setDp(loadDailyProgress());
      const cfg = loadWorkspaceConfig();
      const teamCrews = (cfg.teams ?? []).map((t) => (t.crew || t.name || "").trim()).filter(Boolean);
      const names = Array.from(new Set([...crewNamesFromWorkPackages(loadedWps), ...teamCrews])).sort((a, b) => a.localeCompare(b));
      setCrews(names);
      let savedCrew = "";
      try { savedCrew = localStorage.getItem(crewPrefKey()) || ""; } catch {}
      setCrew((prev) => {
        const candidate = prev || savedCrew;
        if (candidate && names.includes(candidate)) return candidate;
        return names[0] ?? "";
      });
    };
    reload();
    window.addEventListener("storage", reload);
    return () => window.removeEventListener("storage", reload);
  }, []);

  function chooseCrew(c: string) {
    setCrew(c);
    setSelectedWpId("");
    try { localStorage.setItem(crewPrefKey(), c); } catch {}
  }

  const visibleWps = useMemo(() => openWorkPackagesForCrew(wps, crew), [wps, crew]);
  const selectedWp = wps.find((w) => w.id === selectedWpId) ?? null;

  const recent = useMemo(() => {
    return dp.slice(0, 6).map((d) => ({
      ...d,
      wp: wps.find((w) => w.id === d.work_package_id),
    }));
  }, [dp, wps]);

  async function handlePhoto(file: File) {
    setPhotoLoading(true);
    setPhotoError("");
    setEvidenceMsg("");
  
    let gps: { latitude: number; longitude: number } | undefined;
    let meta: { DateTimeOriginal?: Date } | undefined;
  
    try {
      gps = await withTimeout(exifr.gps(file), 4000);
    } catch {
      gps = undefined;
    }
    try {
      meta = await withTimeout(exifr.parse(file, ["DateTimeOriginal"]), 4000);
    } catch {
      meta = undefined;
    }
  
    const ev: FieldEvidence = {
      id: newEvidenceId(),
      kind: "photo",
      file_name: file.name,
      timestamp: meta?.DateTimeOriginal ? new Date(meta.DateTimeOriginal).toISOString() : new Date().toISOString(),
      checklist: { ...checklist },
    };
  
    if (gps && Number.isFinite(gps.latitude) && Number.isFinite(gps.longitude)) {
      ev.latitude = gps.latitude;
      ev.longitude = gps.longitude;
      const premisesList = loadStore().thp?.premises ?? [];
      if (premisesList.length > 0) {
        let best: { id: string; street: string; lat: number; lon: number; d: number } | null = null;
        for (const p of premisesList) {
          const d = haversine(gps.latitude, gps.longitude, p.lat, p.lon);
          if (!best || d < best.d) best = { id: p.id, street: p.street, lat: p.lat, lon: p.lon, d };
        }
        if (best) {
          ev.nearest_premise = best.id || best.street || "premise";
          ev.nearest_distance_m = Math.round(best.d * 10) / 10;
        }
      }
    }
  
    setEvidence((prev) => [...prev, ev]);
    setEvidenceMsg(
      gps && Number.isFinite(gps.latitude)
        ? `Photo added: ${file.name}`
        : `Photo added: ${file.name} (no GPS in file)`
    );
    setTimeout(() => setEvidenceMsg(""), 3000);
    setPhotoLoading(false);
  }

  function handleSor(file: File) {
    const ev: FieldEvidence = {
      id: newEvidenceId(),
      kind: "sor",
      file_name: file.name,
      timestamp: new Date().toISOString(),
      checklist: { ...checklist },
    };
    setEvidence((prev) => [...prev, ev]);
    setEvidenceMsg(`.sor attached: ${file.name}`);
    setTimeout(() => setEvidenceMsg(""), 3000);
  }

  function toggleCheck(key: keyof FieldChecklist) {
    setChecklist((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function submit() {
    if (!selectedWpId) return;
    const p = Number(premises) || 0;
    if (p === 0 && !notes.trim() && evidence.length === 0) return;
    const entry: DailyProgress = {
      id: newDailyProgressId(),
      date: date || localDateStr(),
      work_package_id: selectedWpId,
      crew: crew || (selectedWp?.crew ?? ""),
      premises_completed: p,
      civils_notes: notes.trim(),
      evidence: evidence.length ? evidence.map((e) => ({ ...e, checklist: { ...checklist } })) : undefined,
      created_at: new Date().toISOString(),
    };
    const nextDp = [entry, ...dp];
    setDp(nextDp);
    saveDailyProgress(nextDp);

    if (markComplete) {
      const nextWps = wps.map((w) => (w.id === selectedWpId ? { ...w, status: "Complete" as const } : w));
      setWps(nextWps);
      saveWorkPackages(nextWps);
    }

    setPremises("");
    setNotes("");
    setEvidence([]);
    setChecklist({ ...EMPTY_CHECKLIST });
    setMarkComplete(false);
    setSavedMsg("Progress saved");
    setEvidenceMsg("");
    setTimeout(() => setSavedMsg(""), 2500);
  }

  const canSubmit = Boolean(selectedWpId) && (Number(premises) > 0 || notes.trim().length > 0 || evidence.length > 0);

  return (
    <div className="space-y-5 w-full max-w-2xl mx-auto px-0 sm:px-1">
      <PageIntro
        pageKey="field"
        icon="📱"
        title="Field View"
        what="Phone-first view for crews: pick your crew, tap an assigned work package, log progress, add GPS photo or .sor evidence, tick completion checks."
        action="Pick a work package below to start. Progress feeds the Dashboard 24h Works Overview."
      />

      <div>
        <h1 className="text-2xl font-bold">Field View</h1>
        <p className="text-sm text-neutral-400 mt-1">Assigned work packages, daily progress and A55b evidence from the field.</p>
      </div>

      <div
        role="tablist"
        aria-label="Field work sections"
        className="flex gap-2 border-b border-neutral-800 overflow-x-auto"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "progress"}
          onClick={() => setMode("progress")}
          className={`px-4 py-3 text-sm whitespace-nowrap border-b-2 transition-colors ${
            mode === "progress"
              ? "bg-neutral-900/60 text-gold border-gold font-semibold"
              : "border-transparent text-neutral-400 hover:text-neutral-200 hover:border-neutral-600"
          }`}
        >
        Daily Progress
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "a55b"}
          onClick={() => setMode("a55b")}
          className={`px-4 py-3 text-sm whitespace-nowrap border-b-2 transition-colors ${
            mode === "a55b"
              ? "bg-neutral-900/60 text-gold border-gold font-semibold"
              : "border-transparent text-neutral-400 hover:text-neutral-200 hover:border-neutral-600"
          }`}
        >
          A55b Evidence
        </button>
      </div>

      {mode === "a55b" && <FieldA55bView />}

      {mode === "progress" && (
        <>
      <div className="bg-app-card border border-app-border rounded-xl p-4 sm:p-5 shadow-sm space-y-4">
        <div>
          <label className="text-xs text-neutral-400 block mb-1">Crew</label>
          {crews.length === 0 ? (
            <div className="text-xs text-amber-300 bg-amber-950/30 border border-amber-900 rounded px-2 py-1.5">
              No crews yet. Add Work Packages with a crew name, or add teams in Settings.
            </div>
          ) : (
            <select
              value={crew}
              onChange={(e) => chooseCrew(e.target.value)}
              className="w-full min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-3 text-sm text-neutral-100 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold/30"
            >
              {crews.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          )}
        </div>

        <div>
          <div className="text-xs text-neutral-400 mb-1.5">
            Open work packages for {crew || "any crew"} ({visibleWps.length})
          </div>
          {visibleWps.length === 0 ? (
            <div className="text-xs text-neutral-500">No open work packages for this crew. Try Load samples on Work Packages or create one.</div>
          ) : (
            <div className="space-y-1.5">
              {visibleWps.map((w) => {
                const active = w.id === selectedWpId;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setSelectedWpId(active ? "" : w.id)}
                    className={`w-full text-left rounded-xl border p-3 sm:p-4 transition-colors ${
                      active ? "border-gold bg-gold/10" : "border-neutral-800 bg-neutral-950 hover:border-neutral-700"
                    }`}
                  >
                    <div className="flex justify-between items-center">
                      <div className="text-sm font-medium">
                        <span className="font-mono text-gold">{w.reference}</span> · {w.title}
                      </div>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded border ${
                        w.status === "Blocked"
                          ? "border-red-800 text-red-300"
                          : w.status === "In progress"
                          ? "border-gold/50 text-gold"
                          : "border-neutral-700 text-neutral-300"
                      }`}>
                        {w.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-neutral-500 mt-0.5">
                      {w.type} · {w.planned_thp} THP planned{w.target_date ? ` · target ${w.target_date}` : ""}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {selectedWp && (
        <div className="bg-app-card border border-app-border rounded-xl p-4 sm:p-5 shadow-sm space-y-4">
          <div>
            <div className="text-xs uppercase tracking-wide text-neutral-500">Log progress</div>
            <div className="font-semibold mt-0.5">
              <span className="font-mono text-gold">{selectedWp.reference}</span> · {selectedWp.title}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-neutral-400 block mb-1">Date</label>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-3 text-sm text-neutral-100 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold/30" />
            </div>
            <div>
              <label className="text-xs text-neutral-400 block mb-1">Premises completed (AS BUILT)</label>
              <input type="number" inputMode="numeric" value={premises} onChange={(e) => setPremises(e.target.value)} placeholder="e.g. 6" className="w-full min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-3 text-sm text-neutral-100 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold/30" />
            </div>
          </div>

          <div>
            <label className="text-xs text-neutral-400 block mb-1">Civils / work notes</label>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="e.g. Duct cleared section 3, 120m rodded" className="w-full min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-3 text-sm text-neutral-100 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold/30" />
          </div>

          <div>
            <div className="text-xs text-neutral-400 mb-1.5">Completion checks</div>
            <div className="space-y-1.5 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={checklist.work_complete} onChange={() => toggleCheck("work_complete")} className="accent-gold" />
                Work complete for this package
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={checklist.photo_evidence} onChange={() => toggleCheck("photo_evidence")} className="accent-gold" />
                Photo evidence captured
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={checklist.area_safe} onChange={() => toggleCheck("area_safe")} className="accent-gold" />
                Area made safe
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={checklist.labels_visible} onChange={() => toggleCheck("labels_visible")} className="accent-gold" />
                Asset labels visible
              </label>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs text-neutral-400">Evidence (optional)</div>
            <input ref={photoRef} type="file" accept="image/*" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) handlePhoto(f); e.target.value = ""; }} />
            <input ref={sorRef} type="file" accept=".sor" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) handleSor(f); e.target.value = ""; }} />
            <div className="flex gap-2 flex-wrap">
              <button type="button" onClick={() => photoRef.current?.click()} disabled={photoLoading}
                className="bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 disabled:opacity-50 px-4 py-3 rounded-lg text-sm font-medium">
                {photoLoading ? "Reading photo..." : "📷 Take / upload photo"}
              </button>
              <button type="button" onClick={() => sorRef.current?.click()}
                className="bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 px-4 py-3 rounded-lg text-sm font-medium">
                📄 Attach .sor file
              </button>
            </div>
            {photoError && (
              <div className="text-xs text-red-400 bg-red-950/30 border border-red-900 rounded px-2 py-1.5">
                {photoError}
              </div>
            )}
            {evidenceMsg && (
              <div className="text-xs text-green-400 bg-green-950/30 border border-green-900 rounded px-2 py-1.5">
                {evidenceMsg}
              </div>
            )}
            {evidence.length > 0 && (
              <ul className="space-y-1">
                {evidence.map((ev) => (
                  <li key={ev.id} className="text-xs bg-neutral-950 border border-neutral-800 rounded px-2 py-1.5">
                    {ev.kind === "photo" ? "📷" : "📄"} {ev.file_name}
                    {ev.latitude !== undefined && ev.longitude !== undefined && (
                      <span className="text-neutral-500"> · {ev.latitude.toFixed(5)}, {ev.longitude.toFixed(5)}</span>
                    )}
                    {ev.nearest_premise && (
                      <span className="text-neutral-500"> · nearest {ev.nearest_premise} ({ev.nearest_distance_m}m)</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <div className="text-[11px] text-neutral-500">
              .sor files are stored as evidence references here. Open OTDR Audit to parse and QA the trace.
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-neutral-300">
            <input type="checkbox" checked={markComplete} onChange={(e) => setMarkComplete(e.target.checked)} className="accent-gold" />
            Mark this work package Complete when submitting
          </label>

          {savedMsg && (
            <div className="text-xs text-green-400 bg-green-950/30 border border-green-900 rounded px-2 py-1.5">
              {savedMsg}
            </div>
          )}

          <button
            type="button"
            onClick={submit}
            disabled={!canSubmit}
            className="btn-gold-metallic w-full disabled:opacity-40 px-4 py-3 rounded-lg text-sm"
          >
            Submit daily progress
          </button>
        </div>
      )}

      <div className="bg-app-card border border-app-border rounded-xl p-4 sm:p-5 shadow-sm">
        <div className="flex justify-between items-center mb-3">
          <h2 className="font-semibold">Recent field submissions</h2>
          <span className="text-[11px] text-neutral-500">{dp.length} total</span>
        </div>
        {recent.length === 0 ? (
          <div className="text-sm text-neutral-500">No progress logged yet.</div>
        ) : (
          <div className="space-y-2">
            {recent.map((r) => {
              const ev = r.evidence ?? [];
              const photos = ev.filter((e) => e.kind === "photo").length;
              const sor = ev.filter((e) => e.kind === "sor").length;
              return (
                <div key={r.id} className="border border-app-border bg-neutral-950/60 rounded-xl p-3 sm:p-4 text-xs space-y-1">
                  <div className="font-medium text-neutral-200">
                    <span className="font-mono text-gold">{r.date}</span> · {r.wp ? `${r.wp.reference}` : "WP"} · {r.premises_completed} premise{r.premises_completed === 1 ? "" : "s"}
                  </div>
                  <div className="text-neutral-500 mt-0.5">
                    {r.crew || "no crew"}{photos > 0 ? ` · ${photos} photo${photos === 1 ? "" : "s"}` : ""}{sor > 0 ? ` · ${sor} .sor` : ""}
                  </div>
                  {r.civils_notes && <div className="text-neutral-400 mt-1">{r.civils_notes}</div>}
                </div>
              );
            })}
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}