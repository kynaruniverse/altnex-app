"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import exifr from "exifr";
import { A55Report, A55bItemStatus } from "@/types";
import {
  A55B_CIRCET_DUCT_ITEMS,
  A55B_CIRCET_POLE_ITEMS,
  evaluateA55bVerdict,
} from "@/lib/streetManager";
import { loadStore, updateA55bItem } from "@/lib/store";

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | undefined> {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(undefined), ms);
    p.then((v) => { clearTimeout(t); resolve(v); })
     .catch(() => { clearTimeout(t); resolve(undefined); });
  });
}

const STATUSES: A55bItemStatus[] = ["Not started", "In progress", "Pass", "Fail"];

function statusStyle(s: A55bItemStatus): string {
  if (s === "Pass") return "bg-green-950 border-green-800 text-green-300";
  if (s === "Fail") return "bg-red-950 border-red-800 text-red-300";
  if (s === "In progress") return "bg-amber-950 border-amber-800 text-amber-300";
  return "bg-neutral-950 border-neutral-800 text-neutral-400";
}

function verdictStyle(v: string): string {
  if (v === "PASS") return "border-green-800 bg-green-950/30 text-green-300";
  if (v === "FAIL") return "border-red-800 bg-red-950/30 text-red-300";
  if (v === "PENDING") return "border-amber-800 bg-amber-950/30 text-amber-300";
  return "border-neutral-700 bg-neutral-950 text-neutral-400";
}

export default function FieldA55bView() {
  const [reports, setReports] = useState<A55Report[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [pendingItemId, setPendingItemId] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const photoRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const reload = () => {
      const permits = loadStore().permits;
      setReports(permits?.a55_reports ?? []);
    };
    reload();
    window.addEventListener("storage", reload);
    return () => window.removeEventListener("storage", reload);
  }, []);

  const activeReports = useMemo(
    () => reports.filter((r) => r.status !== "Resolved" && Boolean(r.blockage_type)),
    [reports]
  );

  const selected = reports.find((r) => r.id === selectedId) ?? null;

  function refreshFromStorage() {
    const permits = loadStore().permits;
    setReports(permits?.a55_reports ?? []);
  }

  function setItemStatus(itemId: string, status: A55bItemStatus) {
    if (!selected) return;
    const res = updateA55bItem(selected.id, itemId, { status });
    if (!res.ok) {
      setErr(res.message);
      return;
    }
    setErr("");
    refreshFromStorage();
  }

  function startPhoto(itemId: string) {
    setPendingItemId(itemId);
    photoRef.current?.click();
  }

  async function handlePhoto(file: File) {
    const itemId = pendingItemId;
    setPendingItemId(null);
    if (!itemId || !selected) return;
    setMsg("");
    setErr("");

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

    const res = updateA55bItem(selected.id, itemId, {
      evidence_ref: file.name,
      evidence_timestamp: meta?.DateTimeOriginal
        ? new Date(meta.DateTimeOriginal).toISOString()
        : new Date().toISOString(),
      latitude: gps && Number.isFinite(gps.latitude) ? gps.latitude : undefined,
      longitude: gps && Number.isFinite(gps.longitude) ? gps.longitude : undefined,
    });
    if (!res.ok) {
      setErr(res.message);
      return;
    }
    setMsg(
      gps && Number.isFinite(gps.latitude)
        ? `Photo attached: ${file.name}`
        : `Photo attached: ${file.name} (no GPS in file)`
    );
    setTimeout(() => setMsg(""), 3000);
    refreshFromStorage();
  }

  function clearPhoto(itemId: string) {
    if (!selected) return;
    const res = updateA55bItem(selected.id, itemId, {
      evidence_ref: undefined,
      evidence_timestamp: undefined,
      latitude: undefined,
      longitude: undefined,
    });
    if (!res.ok) {
      setErr(res.message);
      return;
    }
    setErr("");
    refreshFromStorage();
  }

  if (activeReports.length === 0) {
    return (
      <div className="bg-app-card border border-app-border rounded-xl p-5 text-sm text-neutral-400">
        No active A55 reports. Ask the office to submit an A55 report on Permit Sentinel → A55 &amp; A55b tab first.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-app-card border border-app-border rounded-xl p-4 text-xs text-neutral-400">
        Capture A55b evidence from the field. Photos are stored as metadata (filename, timestamp, GPS) against the matching Circet item. Office reviews on Permit Sentinel → A55 &amp; A55b tab and can adjust Pass/Fail.
      </div>

      <input
        ref={photoRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handlePhoto(f);
          e.target.value = "";
        }}
      />

      {msg && (
        <div className="text-xs text-green-400 bg-green-950/30 border border-green-900 rounded px-2 py-1.5">
          {msg}
        </div>
      )}
      {err && (
        <div className="text-xs text-red-400 bg-red-950/30 border border-red-900 rounded px-2 py-1.5">
          {err}
        </div>
      )}

      {activeReports.map((r) => {
        const verdict = evaluateA55bVerdict(r);
        const isSelected = r.id === selectedId;
        const circet = r.blockage_type === "duct" ? A55B_CIRCET_DUCT_ITEMS : A55B_CIRCET_POLE_ITEMS;

        return (
          <div key={r.id} className="bg-app-card border border-app-border rounded-xl p-4 sm:p-5 space-y-3 shadow-sm">
            <button
              type="button"
              aria-expanded={isSelected}
              onClick={() => setSelectedId(isSelected ? "" : r.id)}
              className="w-full text-left rounded-lg p-2 -m-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
            >
              <div className="flex justify-between items-start gap-2">
                <div>
                  <div className="font-medium text-sm">
                    <span className="font-mono text-gold">{r.reference || "(no ref)"}</span>
                    {r.blockage_ref && <span className="text-neutral-400"> · {r.blockage_ref}</span>}
                  </div>
                  <div className="text-xs text-neutral-500 mt-0.5">
                    {r.date || "-"} · {r.blockage_type} blockage · {r.engineer || "-"}
                  </div>
                </div>
                <span className={`text-[10px] px-1.5 py-0.5 rounded border ${verdictStyle(verdict)}`}>
                  {verdict}
                </span>
              </div>
            </button>

            {isSelected && r.blockage_type && (
              <div className="pt-2 space-y-1.5">
                {circet.map((c) => {
                  const item = r.a55b_evidence?.items.find((i) => i.id === c.id) ?? {
                    id: c.id,
                    status: "Not started" as A55bItemStatus,
                  };
                  return (
                    <div key={c.id} className="border border-app-border bg-neutral-950/60 rounded-xl p-3 sm:p-4 text-xs space-y-3">
                      <div className="flex items-start gap-2">
                        <span className="text-neutral-200">
                          {c.mandatory ? "" : "⊙ "}
                          {c.label}
                        </span>
                        {!c.mandatory && (
                          <span className="text-neutral-500 text-[10px] ml-auto shrink-0">optional</span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2 items-center">
                        <select
                          value={item.status}
                          onChange={(e) => setItemStatus(c.id, e.target.value as A55bItemStatus)}
                          className={`min-w-0 rounded-lg border px-3 py-2 text-xs font-medium ${statusStyle(item.status)}`}
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                        {item.evidence_ref ? (
                          <>
                            <span className="text-green-300">📷 {item.evidence_ref}</span>
                            {item.latitude !== undefined && item.longitude !== undefined && (
                              <span className="text-neutral-500">
                                {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
                              </span>
                            )}
                            <button
                              onClick={() => clearPhoto(c.id)}
                              className="text-red-400 hover:text-red-300 text-xs font-medium px-2 py-1 rounded"
                            >
                              remove
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => startPhoto(c.id)}
                            className="bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 px-3 py-2 rounded-lg text-xs font-medium"
                          >
                            📷 Attach photo
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}