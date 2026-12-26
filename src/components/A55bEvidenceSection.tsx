"use client";
import { useRef, useState } from "react";
import exifr from "exifr";
import { A55Report, A55Blockage, A55bBlockageType, A55bItemStatus } from "@/types";
import {
  A55B_CIRCET_DUCT_ITEMS,
  A55B_CIRCET_POLE_ITEMS,
  setA55bBlockageType,
  evaluateA55bVerdict,
  computeA55bDeadline,
} from "@/lib/streetManager";

interface Props {
  report: A55Report;
  blockages: A55Blockage[];
  onUpdate: (updated: A55Report) => void;
}

const STATUSES: A55bItemStatus[] = ["Not started", "In progress", "Pass", "Fail"];

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | undefined> {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(undefined), ms);
    p.then((v) => {
      clearTimeout(t);
      resolve(v);
    }).catch(() => {
      clearTimeout(t);
      resolve(undefined);
    });
  });
}

function statusStyle(s: A55bItemStatus): string {
  if (s === "Pass") return "bg-green-950 border-green-800 text-green-300";
  if (s === "Fail") return "bg-red-950 border-red-800 text-red-300";
  if (s === "In progress") return "bg-amber-950 border-amber-800 text-amber-300";
  return "bg-neutral-950 border-neutral-800 text-neutral-400";
}

export default function A55bEvidenceSection({ report, blockages, onUpdate }: Props) {
  const [pendingItemId, setPendingItemId] = useState<string | null>(null);
  const [photoMsg, setPhotoMsg] = useState("");
  const [photoError, setPhotoError] = useState("");
  const photoRef = useRef<HTMLInputElement>(null);

  const verdict = evaluateA55bVerdict(report);
  const deadline = computeA55bDeadline(report, blockages);

  function chooseBlockageType(type: A55bBlockageType) {
    onUpdate(setA55bBlockageType(report, type));
  }

  function setItemStatus(itemId: string, status: A55bItemStatus) {
    const items = (report.a55b_evidence?.items ?? []).map((i) =>
      i.id === itemId ? { ...i, status } : i
    );
    onUpdate({ ...report, a55b_evidence: { items } });
  }

  function startPhoto(itemId: string) {
    setPendingItemId(itemId);
    photoRef.current?.click();
  }

  async function handlePhoto(file: File) {
    const itemId = pendingItemId;
    if (!itemId) return;
    setPendingItemId(null);
    setPhotoMsg("");
    setPhotoError("");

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

    const items = (report.a55b_evidence?.items ?? []).map((i) =>
      i.id === itemId
        ? {
            ...i,
            evidence_ref: file.name,
            evidence_timestamp: meta?.DateTimeOriginal
              ? new Date(meta.DateTimeOriginal).toISOString()
              : new Date().toISOString(),
            latitude: gps && Number.isFinite(gps.latitude) ? gps.latitude : undefined,
            longitude: gps && Number.isFinite(gps.longitude) ? gps.longitude : undefined,
          }
        : i
    );
    onUpdate({ ...report, a55b_evidence: { items } });
    setPhotoMsg(
      gps && Number.isFinite(gps.latitude)
        ? `Photo attached: ${file.name}`
        : `Photo attached: ${file.name} (no GPS in file)`
    );
    setTimeout(() => setPhotoMsg(""), 3000);
  }

  function clearPhoto(itemId: string) {
    const items = (report.a55b_evidence?.items ?? []).map((i) =>
      i.id === itemId
        ? { ...i, evidence_ref: undefined, evidence_timestamp: undefined, latitude: undefined, longitude: undefined }
        : i
    );
    onUpdate({ ...report, a55b_evidence: { items } });
  }

  const verdictBadge =
    verdict === "PASS"
      ? "border-green-800 bg-green-950/30 text-green-300"
      : verdict === "FAIL"
      ? "border-red-800 bg-red-950/30 text-red-300"
      : verdict === "PENDING"
      ? "border-amber-800 bg-amber-950/30 text-amber-300"
      : "border-neutral-700 bg-neutral-950 text-neutral-400";

  const deadlineBadge =
    deadline.status === "OVERDUE"
      ? "border-red-800 bg-red-950/30 text-red-300"
      : deadline.status === "DUE_SOON"
      ? "border-amber-800 bg-amber-950/30 text-amber-300"
      : "border-neutral-800 bg-neutral-950 text-neutral-400";

  const deadlineLabel = (() => {
    if (deadline.status === "N/A" || !deadline.deadline) return "";
    const wd = deadline.working_days_to_deadline ?? 0;
    if (deadline.status === "OVERDUE") {
      return `A55b deadline ${deadline.deadline} · OVERDUE by ${Math.abs(wd)} working day${Math.abs(wd) === 1 ? "" : "s"}`;
    }
    if (deadline.status === "DUE_SOON") {
      return `A55b deadline ${deadline.deadline} · due in ${wd} working day${wd === 1 ? "" : "s"}`;
    }
    return `A55b deadline ${deadline.deadline} · ${wd} working day${wd === 1 ? "" : "s"} left`;
  })();

  return (
    <div className="mt-3 pt-3 border-t border-neutral-800 space-y-2">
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

      <div className="flex flex-wrap gap-2 items-center text-xs">
        <span className="text-neutral-400">A55b evidence</span>
        {verdict !== "N/A" && (
          <span className={`px-1.5 py-0.5 rounded border ${verdictBadge}`}>{verdict}</span>
        )}
        {deadlineLabel && (
          <span className={`px-1.5 py-0.5 rounded border ${deadlineBadge}`}>{deadlineLabel}</span>
        )}
        {verdict !== "N/A" && (
          <span className={`ml-auto px-1.5 py-0.5 rounded border ${verdict === "PASS" ? "border-green-800 bg-green-950/30 text-green-300" : "border-amber-800 bg-amber-950/30 text-amber-300"}`}>
            AfP gate: {verdict === "PASS" ? "🔓 UNLOCKED" : "🔒 LOCKED"}
          </span>
        )}
      </div>

      {!report.blockage_type && (
        <div className="text-xs text-neutral-400 space-y-1.5">
          <div>A55b evidence not started. Choose the blockage type:</div>
          <div className="flex gap-2">
            <button
              onClick={() => chooseBlockageType("duct")}
              className="bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 px-3 py-1.5 rounded text-xs"
            >
              Duct blockage
            </button>
            <button
              onClick={() => chooseBlockageType("pole")}
              className="bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 px-3 py-1.5 rounded text-xs"
            >
              Pole blockage
            </button>
          </div>
        </div>
      )}

      {report.blockage_type && (
        <>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-neutral-400">Blockage type:</span>
            <select
              value={report.blockage_type}
              onChange={(e) => chooseBlockageType(e.target.value as A55bBlockageType)}
              className="bg-neutral-800 border border-neutral-700 rounded px-2 py-1 text-xs"
            >
              <option value="duct">Duct</option>
              <option value="pole">Pole</option>
            </select>
          </div>

          {photoError && (
            <div className="text-xs text-red-400 bg-red-950/30 border border-red-900 rounded px-2 py-1.5">
              {photoError}
            </div>
          )}
          {photoMsg && (
            <div className="text-xs text-green-400 bg-green-950/30 border border-green-900 rounded px-2 py-1.5">
              {photoMsg}
            </div>
          )}

          <div className="space-y-1.5">
            {(report.blockage_type === "duct" ? A55B_CIRCET_DUCT_ITEMS : A55B_CIRCET_POLE_ITEMS).map((c) => {
              const item = report.a55b_evidence?.items.find((i) => i.id === c.id) ?? {
                id: c.id,
                status: "Not started" as A55bItemStatus,
              };
              return (
                <div key={c.id} className="border border-neutral-800 rounded p-2 text-xs space-y-1.5">
                  <div className="flex items-start gap-2">
                    <span className="text-neutral-200">
                      {c.mandatory ? "" : "⊙ "}
                      {c.label}
                    </span>
                    {!c.mandatory && <span className="text-neutral-500 text-[10px] ml-auto shrink-0">optional</span>}
                  </div>
                  <div className="flex flex-wrap gap-2 items-center">
                    <select
                      value={item.status}
                      onChange={(e) => setItemStatus(c.id, e.target.value as A55bItemStatus)}
                      className={`text-[11px] rounded border px-1.5 py-0.5 ${statusStyle(item.status)}`}
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>{s}</option>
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
                          className="text-red-400 hover:text-red-300 text-[11px]"
                        >
                          remove
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={() => startPhoto(c.id)}
                        className="bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 px-2 py-0.5 rounded text-[11px]"
                      >
                        📷 Attach photo
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}