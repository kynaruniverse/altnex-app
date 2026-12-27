"use client";
import { useEffect, useState } from "react";
import PageIntro from "./PageIntro";
import TasksJobs from "./TasksJobs";
import {
  WorkPackage,
  DailyProgress,
  WorkPackageStatus,
  WorkPackageType,
  AlertRef,
  summariseWpAlerts,
  loadWorkPackages,
  saveWorkPackages,
  loadDailyProgress,
  saveDailyProgress,
  newWorkPackageId,
  newDailyProgressId,
  SAMPLE_WORK_PACKAGES,
  SAMPLE_DAILY_PROGRESS,
  localDateStr,
} from "@/lib/workPackages";
import { loadWorkspaceConfig } from "@/lib/workspace";
import { loadStore } from "@/lib/store";

type Tab = "wp" | "dp" | "tasks";

const WP_STATUSES: WorkPackageStatus[] = ["Planned", "In progress", "Blocked", "Complete"];
const WP_TYPES: WorkPackageType[] = ["Civils", "Cabling", "Splicing", "Testing", "Other"];

function dedupeById<T extends { id: string }>(arr: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const x of arr) {
    if (seen.has(x.id)) continue;
    seen.add(x.id);
    out.push(x);
  }
  return out;
}

export default function WorkPackages() {
  const [tab, setTab] = useState<Tab>("wp");
  const [wps, setWps] = useState<WorkPackage[]>([]);
  const [dp, setDp] = useState<DailyProgress[]>([]);
  const [project, setProject] = useState("Eltisley Project");
  const [area, setArea] = useState("Eltisley");
  const [alerts, setAlerts] = useState<AlertRef[]>([]);

  const [wRef, setWRef] = useState("");
  const [wTitle, setWTitle] = useState("");
  const [wType, setWType] = useState<WorkPackageType>("Civils");
  const [wContractor, setWContractor] = useState("");
  const [wCrew, setWCrew] = useState("");
  const [wStatus, setWStatus] = useState<WorkPackageStatus>("Planned");
  const [wThp, setWThp] = useState<string>("");
  const [wStart, setWStart] = useState("");
  const [wTarget, setWTarget] = useState("");
  const [wPermits, setWPermits] = useState("");
  const [wBlockages, setWBlockages] = useState("");
  const [wNotes, setWNotes] = useState("");

  const [dpDate, setDpDate] = useState(localDateStr());
  const [dpWp, setDpWp] = useState("");
  const [dpCrew, setDpCrew] = useState("");
  const [dpPrem, setDpPrem] = useState<string>("");
  const [dpNotes, setDpNotes] = useState("");

  useEffect(() => {
    const reload = () => {
      const cfg = loadWorkspaceConfig();
      setProject(cfg.projectName);
      setArea(cfg.areaName);
      setWps(dedupeById(loadWorkPackages()));
      setDp(dedupeById(loadDailyProgress()));
      const ps = loadStore().permits;
      setAlerts((ps?.alerts ?? []) as AlertRef[]);
    };
    reload();
    window.addEventListener("storage", reload);
    return () => window.removeEventListener("storage", reload);
  }, []);

  function persistWps(next: WorkPackage[]) {
    setWps(next);
    saveWorkPackages(next);
  }
  function persistDp(next: DailyProgress[]) {
    setDp(next);
    saveDailyProgress(next);
  }

  function addWp() {
    if (!wRef.trim() || !wTitle.trim()) return;
    const wp: WorkPackage = {
      id: newWorkPackageId(),
      reference: wRef.trim(),
      title: wTitle.trim(),
      project: project || "Project",
      area: area || "Area",
      type: wType,
      contractor: wContractor.trim(),
      crew: wCrew.trim(),
      status: wStatus,
      planned_thp: Number(wThp) || 0,
      start_date: wStart,
      target_date: wTarget,
      linked_permit_refs: wPermits.split(",").map((s) => s.trim()).filter(Boolean),
      linked_blockage_refs: wBlockages.split(",").map((s) => s.trim()).filter(Boolean),
      notes: wNotes.trim(),
      created_at: new Date().toISOString(),
    };
    persistWps([wp, ...wps]);
    setWRef("");
    setWTitle("");
    setWContractor("");
    setWCrew("");
    setWThp("");
    setWStart("");
    setWTarget("");
    setWPermits("");
    setWBlockages("");
    setWNotes("");
  }

  function addDp() {
    if (!dpWp || !dpPrem) return;
    const entry: DailyProgress = {
      id: newDailyProgressId(),
      date: dpDate || localDateStr(),
      work_package_id: dpWp,
      crew: dpCrew.trim(),
      premises_completed: Number(dpPrem) || 0,
      civils_notes: dpNotes.trim(),
      created_at: new Date().toISOString(),
    };
    persistDp([entry, ...dp]);
    setDpPrem("");
    setDpNotes("");
  }

  function updateWpStatus(id: string, status: WorkPackageStatus) {
    persistWps(wps.map((w) => (w.id === id ? { ...w, status } : w)));
  }

  function removeWp(id: string) {
    persistWps(wps.filter((w) => w.id !== id));
  }

  function removeDp(id: string) {
    persistDp(dp.filter((d) => d.id !== id));
  }

  function loadSamples() {
    const existingWpIds = new Set(wps.map((w) => w.id));
    const existingDpIds = new Set(dp.map((d) => d.id));
    const newWps = SAMPLE_WORK_PACKAGES.filter((w) => !existingWpIds.has(w.id));
    const newDp = SAMPLE_DAILY_PROGRESS.filter((d) => !existingDpIds.has(d.id));
    if (newWps.length === 0 && newDp.length === 0) return;
    if (newWps.length > 0) persistWps([...newWps, ...wps]);
    if (newDp.length > 0) persistDp([...newDp, ...dp]);
  }

  const missingWpSamples = SAMPLE_WORK_PACKAGES.some((s) => !wps.some((w) => w.id === s.id));
  const missingDpSamples = SAMPLE_DAILY_PROGRESS.some((s) => !dp.some((d) => d.id === s.id));
  const canLoadSamples = missingWpSamples || missingDpSamples;

  return (
    <div className="space-y-6">
      <PageIntro
        pageKey="work-packages"
        icon="📋"
        title="Work Packages & Jobs"
        what="Plan the work (Work Packages), log what crews delivered (Daily Progress), and keep light Tasks linked to packages."
        action="Add a Work Package first, then log Daily Progress against it. Use Load samples to see examples."
      />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Work Packages &amp; Jobs</h1>
          <p className="text-sm text-neutral-400 mt-1">
            Work Packages, Daily Progress and Tasks. Feeds the 24h Works Overview on the Dashboard.
          </p>
        </div>
        <button onClick={loadSamples} disabled={!canLoadSamples} className="btn-gold-metallic px-4 py-2 rounded-lg text-sm disabled:opacity-50">
          {canLoadSamples ? "Load samples" : "Samples loaded"}
        </button>
      </div>

      <div
        role="tablist"
        aria-label="Work management sections"
        className="flex gap-2 border-b border-neutral-800 overflow-x-auto"
      >
        {([
          ["wp", `Work Packages (${wps.length})`],
          ["dp", `Daily Progress (${dp.length})`],
          ["tasks", "Tasks"],
        ] as const).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`px-4 py-3 text-sm whitespace-nowrap border-b-2 transition-colors ${
              tab === k
                ? "bg-neutral-900/60 text-gold border-gold font-semibold"
                : "border-transparent text-neutral-400 hover:text-neutral-200 hover:border-neutral-600"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "wp" && (
        <>
          <div className="bg-app-card border border-app-border rounded-xl p-4 sm:p-5 shadow-sm space-y-4">
            <h2 className="font-semibold">Add work package</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              <input value={wRef} onChange={(e) => setWRef(e.target.value)} placeholder="Ref (WP-CIV-01)" className="w-full min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold/30" />
              <input value={wTitle} onChange={(e) => setWTitle(e.target.value)} placeholder="Title" className="w-full min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold/30 sm:col-span-2 lg:col-span-2" />
              <select value={wType} onChange={(e) => setWType(e.target.value as WorkPackageType)} className="w-full min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold/30">
                {WP_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <input value={wContractor} onChange={(e) => setWContractor(e.target.value)} placeholder="Contractor / org" className="w-full min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold/30" />
              <input value={wCrew} onChange={(e) => setWCrew(e.target.value)} placeholder="Crew / team" className="w-full min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold/30" />
              <select value={wStatus} onChange={(e) => setWStatus(e.target.value as WorkPackageStatus)} className="w-full min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold/30">
                {WP_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <input type="number" value={wThp} onChange={(e) => setWThp(e.target.value)} placeholder="Planned THP" className="w-full min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold/30" />
              <input type="date" value={wStart} onChange={(e) => setWStart(e.target.value)} className="w-full min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold/30" />
              <input type="date" value={wTarget} onChange={(e) => setWTarget(e.target.value)} className="w-full min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold/30" />
              <input value={wPermits} onChange={(e) => setWPermits(e.target.value)} placeholder="Linked permits (comma)" className="w-full min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold/30" />
              <input value={wBlockages} onChange={(e) => setWBlockages(e.target.value)} placeholder="Linked blockages (comma)" className="w-full min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold/30" />
            </div>
            <input value={wNotes} onChange={(e) => setWNotes(e.target.value)} placeholder="Notes (optional)" className="w-full w-full min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold/30" />
            <button onClick={addWp} disabled={!wRef.trim() || !wTitle.trim()} className="btn-gold-metallic disabled:opacity-50 px-4 py-2.5 rounded-lg text-sm">
              Add work package
            </button>
          </div>

          <div className="bg-app-card border border-app-border rounded-xl p-4 sm:p-5 shadow-sm">
            <h2 className="font-semibold mb-3">Work Packages ({wps.length})</h2>
            {wps.length === 0 ? (
              <div className="text-sm text-neutral-500 py-6 text-center">No work packages yet. Add one above or Load samples.</div>
            ) : (
              <div className="space-y-2">
                {wps.map((w) => {
                  const alertSummary = summariseWpAlerts(w, alerts);
                  return (
                    <div key={w.id} className="border border-app-border bg-neutral-950/60 rounded-xl p-4 space-y-3">
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <div className="font-medium text-sm">
                            <span className="font-mono text-gold">{w.reference}</span> · {w.title}
                          </div>
                          <div className="text-xs text-neutral-500 mt-0.5">
                            {w.type} · {w.area} · {w.contractor || "-"} · {w.crew || "-"} · {w.planned_thp} THP · {w.start_date || "?"} to {w.target_date || "?"}
                          </div>
                          {(w.linked_permit_refs.length > 0 || w.linked_blockage_refs.length > 0) && (
                            <div className="text-[11px] text-neutral-500 mt-1">
                              {w.linked_permit_refs.length > 0 && <>Permits: {w.linked_permit_refs.join(", ")} </>}
                              {w.linked_blockage_refs.length > 0 && <>Blockages: {w.linked_blockage_refs.join(", ")}</>}
                            </div>
                          )}
                          {alertSummary.count > 0 && (
                            <div
                              className={`inline-block text-[10px] font-medium px-1.5 py-0.5 rounded border mt-1.5 ${
                                alertSummary.worst_severity === "CRITICAL"
                                  ? "border-red-800 bg-red-950/40 text-red-300"
                                  : alertSummary.worst_severity === "HIGH"
                                  ? "border-amber-800 bg-amber-950/40 text-amber-300"
                                  : "border-yellow-800 bg-yellow-950/40 text-yellow-300"
                              }`}
                            >
                              {alertSummary.worst_severity === "CRITICAL" ? "🔴" : alertSummary.worst_severity === "HIGH" ? "🟠" : "🟡"}{" "}
                              {alertSummary.count} alert{alertSummary.count === 1 ? "" : "s"}
                              {alertSummary.permits > 0 && alertSummary.blockages > 0 && ` (${alertSummary.permits} permit${alertSummary.permits === 1 ? "" : "s"}, ${alertSummary.blockages} blockage${alertSummary.blockages === 1 ? "" : "s"})`}
                {alertSummary.permits > 0 && alertSummary.blockages === 0 && ` (${alertSummary.permits} permit${alertSummary.permits === 1 ? "" : "s"})`}
                {alertSummary.blockages > 0 && alertSummary.permits === 0 && ` (${alertSummary.blockages} blockage${alertSummary.blockages === 1 ? "" : "s"})`}
                            </div>
                          )}
                          {w.notes && <div className="text-[11px] text-neutral-500 mt-1">Notes: {w.notes}</div>}
                        </div>
                        <button onClick={() => removeWp(w.id)} className="text-xs text-red-400 hover:text-red-300">
                          Delete
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {WP_STATUSES.map((s) => (
                          <button
                            key={s}
                            onClick={() => updateWpStatus(w.id, s)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                              w.status === s
                                ? "bg-gold/15 border-gold/60 text-gold"
                                : "bg-neutral-950 border-neutral-800 text-neutral-400 hover:border-neutral-600 hover:text-neutral-200"
                            }`}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {tab === "dp" && (
        <>
          <div className="bg-app-card border border-app-border rounded-xl p-4 sm:p-5 shadow-sm space-y-4">
            <h2 className="font-semibold">Log daily progress</h2>
            <p className="text-xs text-neutral-500">
              Record what crews completed today. Feeds the 24h Works Overview on the Dashboard.
            </p>
            {wps.length === 0 ? (
              <div className="text-xs text-amber-300 bg-amber-950/30 border border-amber-900 rounded px-2 py-1.5">
                Add a Work Package first on the Work Packages tab, or Load samples.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                <input type="date" value={dpDate} onChange={(e) => setDpDate(e.target.value)} className="w-full min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold/30" />
                <select value={dpWp} onChange={(e) => setDpWp(e.target.value)} className="w-full min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold/30 sm:col-span-2">
                  <option value="">Select work package...</option>
                  {wps.filter((w) => w.status !== "Complete").map((w) => (
                    <option key={w.id} value={w.id}>{w.reference} · {w.title}</option>
                  ))}
                </select>
                <input value={dpCrew} onChange={(e) => setDpCrew(e.target.value)} placeholder="Crew (optional)" className="w-full min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold/30" />
                <input type="number" value={dpPrem} onChange={(e) => setDpPrem(e.target.value)} placeholder="Premises completed (AS BUILT)" className="w-full min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold/30" />
                <input value={dpNotes} onChange={(e) => setDpNotes(e.target.value)} placeholder="Civils notes (optional)" className="w-full min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold/30" />
              </div>
            )}
            {wps.length > 0 && (
              <button onClick={addDp} disabled={!dpWp || !dpPrem} className="btn-gold-metallic disabled:opacity-50 px-4 py-2.5 rounded-lg text-sm">
                Log progress
              </button>
            )}
          </div>

          <div className="bg-app-card border border-app-border rounded-xl p-4 sm:p-5 shadow-sm">
            <h2 className="font-semibold mb-3">Daily Progress ({dp.length})</h2>
            {dp.length === 0 ? (
              <div className="text-sm text-neutral-500 py-6 text-center">No progress logged yet.</div>
            ) : (
              <div className="space-y-2">
                {dp.map((d) => {
                  const wp = wps.find((w) => w.id === d.work_package_id);
                  return (
                    <div key={d.id} className="border border-app-border bg-neutral-950/60 rounded-lg p-3 text-xs">
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <div className="font-medium text-neutral-200">
                            <span className="font-mono text-gold">{d.date}</span> · {wp ? `${wp.reference} · ${wp.title}` : "Unknown WP"}
                          </div>
                          <div className="text-neutral-400 mt-0.5">
                            {d.premises_completed} premise{d.premises_completed === 1 ? "" : "s"} completed
                            {d.crew && ` · ${d.crew}`}
                          </div>
                          {d.civils_notes && <div className="text-neutral-500 mt-1">Notes: {d.civils_notes}</div>}
                          {d.evidence && d.evidence.length > 0 && (
                            <div className="text-neutral-500 mt-1">
                              Evidence: {d.evidence.filter((e) => e.kind === "photo").length} photo(s)
                              {d.evidence.some((e) => e.kind === "sor") ? `, ${d.evidence.filter((e) => e.kind === "sor").length} .sor` : ""}
                            </div>
                          )}
                        </div>
                        <button onClick={() => removeDp(d.id)} className="text-red-400 hover:text-red-300">
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {tab === "tasks" && <TasksJobs />}
    </div>
  );
}