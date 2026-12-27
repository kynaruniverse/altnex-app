"use client";
import { useEffect, useMemo, useState } from "react";
import MetricsRow from "@/components/MetricsRow";
import QgisUploader from "@/components/QgisUploader";
import EmailPreview from "@/components/EmailPreview";
import PageIntro from "@/components/PageIntro";
import { PremiseFeature, SprintMetrics } from "@/types";
import { isRFS } from "@/lib/geojsonParser";
import { generateClientEmail } from "@/lib/emailGenerator";
import { parseDateOnly, todayDateOnly, calendarDaysBetween } from "@/lib/workingDays";
import { saveThpSnapshot, loadStore } from "@/lib/store";
import { pushSnapshot } from "@/lib/supabaseSync";
import { detectAndConvertCoords } from "@/lib/osGrid";
import { loadWorkspaceConfig } from "@/lib/workspace";

function addDays(iso: string, days: number): string {
  const d = parseDateOnly(iso);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function ThpPage() {
  const [features, setFeatures] = useState<PremiseFeature[]>([]);
  const [fileName, setFileName] = useState("");
  const [targetTHP, setTargetTHP] = useState(700);

  useEffect(() => {
    const cfg = loadWorkspaceConfig();
    const t = cfg.sectorTargetThp || cfg.projectTargetThp || 700;
    if (t) setTargetTHP(t);
  }, []);
  const [sprintStart, setSprintStart] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  const [sprintDays, setSprintDays] = useState(14);
  const [manualCompleted, setManualCompleted] = useState<number | "">("");
  const [manualStreets, setManualStreets] = useState<{ name: string; count: number }[]>([]);
  const [excludedStreets, setExcludedStreets] = useState<string[]>([]);
  const [newStreetName, setNewStreetName] = useState("");
  const [newStreetCount, setNewStreetCount] = useState<number | "">("");
  const [copied, setCopied] = useState(false);
  const [dueStreets, setDueStreets] = useState<{ name: string; count: number }[]>([]);
  const [newDueName, setNewDueName] = useState("");
  const [newDueCount, setNewDueCount] = useState<number | "">("");
  const [civilsTrack, setCivilsTrack] = useState(false);
  const [civilsBlockage, setCivilsBlockage] = useState(false);
  const [civilsChamber, setCivilsChamber] = useState(false);
  const [civilsNotes, setCivilsNotes] = useState("");

  useEffect(() => {
    const ex = loadStore().thp?.email_extras;
    if (!ex) return;
    if (ex.due_by_cop?.length) {
      setDueStreets(ex.due_by_cop.map((d) => ({ name: d.label, count: d.count })));
    }
    const acts = ex.civils_activities ?? [];
    setCivilsTrack(acts.includes("New track work completed"));
    setCivilsBlockage(acts.includes("Blockage repairs completed"));
    setCivilsChamber(acts.includes("Chamber builds completed (to house equipment)"));
    if (ex.civils_notes) setCivilsNotes(ex.civils_notes);
  }, []);

  const autoCompleted = useMemo(() => features.filter(isRFS).length, [features]);

  const metrics: SprintMetrics = useMemo(() => {
    const completed = manualCompleted !== "" ? Number(manualCompleted) : autoCompleted;
    const start = parseDateOnly(sprintStart);
    const now = todayDateOnly();
    const elapsed = Math.max(0, Math.min(sprintDays, calendarDaysBetween(start, now) + 1));
    const remaining = Math.max(0, sprintDays - elapsed);
    const pct = targetTHP > 0 ? (completed / targetTHP) * 100 : 0;
    const paceReq = remaining > 0 ? Math.max(0, (targetTHP - completed) / remaining) : 0;
    const paceAct = elapsed > 0 ? completed / elapsed : 0;
    const onTrack = completed >= targetTHP || elapsed === 0 || (remaining > 0 && paceReq <= paceAct);
    return {
      completed_thp: completed,
      target_thp: targetTHP,
      percent_complete: pct,
      sprint_days: sprintDays,
      days_elapsed: elapsed,
      days_remaining: remaining,
      pace_required: paceReq,
      pace_actual: paceAct,
      on_track: onTrack,
    };
  }, [autoCompleted, manualCompleted, targetTHP, sprintStart, sprintDays]);

  const email = useMemo(() => {
    const rfs = features.filter(isRFS);
    const byStreet = new Map<string, number>();
    const byPolygon = new Map<string, number>();

    rfs.forEach((f) => {
      const s = f.street_name || "Unknown Street";
      if (!excludedStreets.includes(s)) {
        byStreet.set(s, (byStreet.get(s) || 0) + 1);
      }
      const p = f.polygon_id || "Unassigned";
      byPolygon.set(p, (byPolygon.get(p) || 0) + 1);
    });

    manualStreets.forEach((ms) => {
      if (!excludedStreets.includes(ms.name)) {
        byStreet.set(ms.name, (byStreet.get(ms.name) || 0) + ms.count);
      }
    });

    const streets = Array.from(byStreet.entries()).sort((a, b) => b[1] - a[1]);
    const polygons = Array.from(byPolygon.entries()).sort((a, b) => b[1] - a[1]);

      const label = `Bi-Weekly Sprint (${sprintStart} → ${addDays(sprintStart, sprintDays - 1)})`;
        const civilsActivities: string[] = [];
      if (civilsTrack) civilsActivities.push("New track work completed");
    if (civilsBlockage) civilsActivities.push("Blockage repairs completed");
    if (civilsChamber) civilsActivities.push("Chamber builds completed (to house equipment)");
    return generateClientEmail(metrics, label, streets, polygons, {
      dueByCop: dueStreets.length
        ? dueStreets.map((d) => ({ label: d.name, count: d.count }))
        : undefined,
      civilsActivities: civilsActivities.length ? civilsActivities : undefined,
      civilsNotes: civilsNotes.trim() || undefined,
    });
  }, [features, manualStreets, excludedStreets, metrics, sprintStart, sprintDays, dueStreets, civilsTrack, civilsBlockage, civilsChamber, civilsNotes]);

  const thpSnapshotData = useMemo(() => {
    if (features.length === 0 && manualCompleted === "") return null;
    const rfs = features.filter(isRFS);
    const streetMap = new Map<string, { polygon: string; count: number }>();
    rfs.forEach((f) => {
      const s = f.street_name || "Unknown Street";
      const existing = streetMap.get(s);
      if (existing) existing.count++;
      else streetMap.set(s, { polygon: f.polygon_id || "Unassigned", count: 1 });
    });
    manualStreets.forEach((ms) => {
      if (excludedStreets.includes(ms.name)) return;
      const existing = streetMap.get(ms.name);
      if (existing) existing.count += ms.count;
      else streetMap.set(ms.name, { polygon: "Manual", count: ms.count });
    });
    const streets = Array.from(streetMap.entries())
      .filter(([name]) => !excludedStreets.includes(name))
      .map(([name, v]) => ({ name, polygon: v.polygon, count: v.count }));
    const polyMap = new Map<string, number>();
    rfs.forEach((f) => {
      const p = f.polygon_id || "Unassigned";
      polyMap.set(p, (polyMap.get(p) || 0) + 1);
    });
    const polygons = Array.from(polyMap.entries()).map(([name, count]) => ({ name, count }));
    const premises = rfs
      .filter((f) => f.geometry?.type === "Point" && Array.isArray(f.geometry.coordinates) && f.geometry.coordinates.length >= 2)
      .map((f) => {
        const [e, n] = f.geometry!.coordinates;
        if (!Number.isFinite(e) || !Number.isFinite(n)) return null;
        const [lat, lon] = detectAndConvertCoords(e, n);
        return { id: f.premise_id || "", lat, lon, street: f.street_name || "", polygon: f.polygon_id || "" };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null)
      .slice(0, 5000);
    return { streets, polygons, premises };
  }, [features, manualCompleted, manualStreets, excludedStreets]);

  useEffect(() => {
    if (!thpSnapshotData) return;
    const existing = loadStore().thp;
    const snapshot = {
      completed_thp: metrics.completed_thp,
      target_thp: metrics.target_thp,
      percent_complete: metrics.percent_complete,
      sprint_days: metrics.sprint_days,
      days_elapsed: metrics.days_elapsed,
      days_remaining: metrics.days_remaining,
      pace_required: metrics.pace_required,
      pace_actual: metrics.pace_actual,
      on_track: metrics.on_track,
      sprint_start: sprintStart,
      streets: thpSnapshotData.streets,
      polygons: thpSnapshotData.polygons,
      premises: thpSnapshotData.premises,
      total_spend_gbp: existing?.total_spend_gbp,
      email_extras: (() => {
        const acts: string[] = [];
        if (civilsTrack) acts.push("New track work completed");
        if (civilsBlockage) acts.push("Blockage repairs completed");
        if (civilsChamber) acts.push("Chamber builds completed (to house equipment)");
        const due = dueStreets.map((d) => ({ label: d.name, count: d.count }));
        const notes = civilsNotes.trim();
        if (due.length === 0 && acts.length === 0 && !notes) return undefined;
        return {
          due_by_cop: due.length ? due : undefined,
          civils_activities: acts.length ? acts : undefined,
          civils_notes: notes || undefined,
        };
      })(),
      last_updated: new Date().toISOString(),
    };
    saveThpSnapshot(snapshot, { cloud: false });
    const timeout = setTimeout(() => {
      void pushSnapshot("thp", snapshot);
    }, 800);
    return () => clearTimeout(timeout);
  }, [thpSnapshotData, metrics, sprintStart, dueStreets, civilsTrack, civilsBlockage, civilsChamber, civilsNotes]);

  async function copyEmail() {
    await navigator.clipboard.writeText(`Subject: ${email.subject}\n\n${email.body}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function addManualStreet() {
    if (!newStreetName.trim() || !newStreetCount) return;
    setManualStreets([...manualStreets, { name: newStreetName.trim(), count: Number(newStreetCount) }]);
    setNewStreetName("");
    setNewStreetCount("");
  }

  function addDueStreet() {
    if (!newDueName.trim() || !newDueCount) return;
    setDueStreets([...dueStreets, { name: newDueName.trim(), count: Number(newDueCount) }]);
    setNewDueName("");
    setNewDueCount("");
  }

  const hasEmailContent = metrics.completed_thp > 0 || manualStreets.length > 0;

  return (
    <div className="space-y-6">
      <PageIntro
        pageKey="thp"
        icon="📊"
        title="THP Progress"
        what="Upload your completed QGIS layer to see progress against your 700 target and a draft of the client update email."
        action="Drop a .geojson / .csv in the box below, or tap Try with example."
      />
      <MetricsRow metrics={metrics} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <QgisUploader
          fileName={fileName}
          featureCount={features.length}
          onParsed={(name, feats) => { setFileName(name); setFeatures(feats); }}
          onClear={() => { setFeatures([]); setFileName(""); }}
        />

        <details className="bg-app-card border border-app-border rounded-lg p-4">
          <summary className="text-lg font-semibold cursor-pointer">
            Manual Overrides{" "}
            <span className="text-xs text-neutral-500 font-normal">
              (target {targetTHP} THP · {sprintDays}d from {sprintStart})
            </span>
          </summary>
          <div className="space-y-4 mt-4">
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-xs text-neutral-400 block mb-1">Target THP</label>
                <input
                  type="number"
                  value={targetTHP}
                  onChange={(e) => setTargetTHP(Number(e.target.value) || 0)}
                  className="w-full bg-app-bg border border-app-border rounded px-2 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-neutral-400 block mb-1">Sprint Start</label>
                <input
                  type="date"
                  value={sprintStart}
                  onChange={(e) => setSprintStart(e.target.value)}
                  className="w-full bg-app-bg border border-app-border rounded px-2 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-neutral-400 block mb-1">Sprint Days</label>
                <input
                  type="number"
                  value={sprintDays}
                  onChange={(e) => setSprintDays(Number(e.target.value) || 1)}
                  className="w-full bg-app-bg border border-app-border rounded px-2 py-1.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-neutral-400 block mb-1">
                Manual Completed THP Override <span className="text-neutral-500">(blank = use uploaded data: {autoCompleted})</span>
              </label>
              <input
                type="number"
                value={manualCompleted}
                onChange={(e) => setManualCompleted(e.target.value === "" ? "" : Number(e.target.value))}
                placeholder={String(autoCompleted)}
                className="w-full bg-app-bg border border-app-border rounded px-2 py-1.5 text-sm"
              />
            </div>

            <div>
              <label className="text-xs text-neutral-400 block mb-1">Add Manual Street</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newStreetName}
                  onChange={(e) => setNewStreetName(e.target.value)}
                  placeholder="Street name"
                  className="flex-1 bg-app-bg border border-app-border rounded px-2 py-1.5 text-sm"
                />
                <input
                  type="number"
                  value={newStreetCount}
                  onChange={(e) => setNewStreetCount(e.target.value === "" ? "" : Number(e.target.value))}
                  placeholder="Count"
                  className="w-20 bg-app-bg border border-app-border rounded px-2 py-1.5 text-sm"
                />
                <button
                  onClick={addManualStreet}
                  className="bg-gold hover:bg-gold-hl text-neutral-950 font-medium px-3 py-1.5 rounded-md text-sm transition-colors"
                >
                  Add
                </button>
              </div>
              {manualStreets.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {manualStreets.map((ms, i) => (
                    <li key={i} className="flex justify-between items-center text-sm bg-app-bg border border-app-border px-2 py-1 rounded-md">
                      <span>{ms.name} · {ms.count}</span>
                      <button
                        onClick={() => setManualStreets(manualStreets.filter((_, j) => j !== i))}
                        className="text-red-400 hover:text-red-300 text-xs"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {features.length > 0 && (
              <details className="text-xs">
                <summary className="cursor-pointer text-neutral-400 hover:text-neutral-200">
                  Exclude streets from email ({excludedStreets.length} excluded)
                </summary>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {Array.from(new Set(features.filter(isRFS).map((f) => f.street_name))).map((s) => {
                    const active = excludedStreets.includes(s);
                    return (
                      <button
                        key={s}
                        onClick={() =>
                          setExcludedStreets(active
                            ? excludedStreets.filter((x) => x !== s)
                            : [...excludedStreets, s])
                        }
                        className={`px-2 py-0.5 rounded border text-xs ${
                          active
                            ? "bg-red-950/40 border-red-900 text-red-300"
                            : "bg-neutral-800 border-neutral-700 text-neutral-300"
                        }`}
                      >
                        {s || "Unknown"}
                      </button>
                    );
                  })}
                </div>
              </details>
            )}
          </div>
        </details>
      </div>

      <details className="bg-app-card border border-app-border rounded-lg p-4">
        <summary className="text-lg font-semibold cursor-pointer">
          Client Email Extras{" "}
          <span className="text-xs text-neutral-500 font-normal">
            (due by COP this week · civils completed)
          </span>
        </summary>
        <div className="space-y-4 mt-4">
          <div>
            <label className="text-xs text-neutral-400 block mb-1">
              THP due to be tested and passed by COP this week
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newDueName}
                onChange={(e) => setNewDueName(e.target.value)}
                placeholder="Street name"
                className="flex-1 bg-app-bg border border-app-border rounded px-2 py-1.5 text-sm"
              />
              <input
                type="number"
                value={newDueCount}
                onChange={(e) => setNewDueCount(e.target.value === "" ? "" : Number(e.target.value))}
                placeholder="Count"
                className="w-20 bg-app-bg border border-app-border rounded px-2 py-1.5 text-sm"
              />
              <button onClick={addDueStreet} className="bg-gold hover:bg-gold-hl text-neutral-950 font-medium px-3 py-1.5 rounded-md text-sm transition-colors">
                Add
              </button>
            </div>
            {dueStreets.length > 0 && (
              <ul className="mt-2 space-y-1">
                {dueStreets.map((d, i) => (
                  <li key={i} className="flex justify-between items-center text-sm bg-app-bg border border-app-border px-2 py-1 rounded-md">
                    <span>{d.name} · {d.count}</span>
                    <button
                      onClick={() => setDueStreets(dueStreets.filter((_, j) => j !== i))}
                      className="text-red-400 hover:text-red-300 text-xs"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <div className="text-xs text-neutral-400 mb-1.5">Civils activities completed this week</div>
            <div className="space-y-1 text-sm">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={civilsTrack} onChange={(e) => setCivilsTrack(e.target.checked)} className="accent-blue-500" />
                New track work
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={civilsBlockage} onChange={(e) => setCivilsBlockage(e.target.checked)} className="accent-blue-500" />
                Blockage repairs
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={civilsChamber} onChange={(e) => setCivilsChamber(e.target.checked)} className="accent-blue-500" />
                Chamber builds (to house equipment)
              </label>
            </div>
            <textarea
              value={civilsNotes}
              onChange={(e) => setCivilsNotes(e.target.value)}
              placeholder="Optional notes (e.g. 2 chambers built on Mill Road)"
              rows={2}
              className="mt-2 w-full bg-app-bg border border-app-border rounded px-2 py-1.5 text-sm"
            />
          </div>
        </div>
      </details>

      {hasEmailContent ? (
        <EmailPreview
          subject={email.subject}
          body={email.body}
          copied={copied}
          onCopy={copyEmail}
        />
      ) : (
        <div className="bg-app-card border border-app-border rounded-lg p-6 text-center text-sm text-neutral-400">
          Upload a QGIS file above (or tap <span className="text-neutral-200 font-medium">Try with example</span>) to see the client email draft here.
        </div>
      )}
    </div>
  );
}