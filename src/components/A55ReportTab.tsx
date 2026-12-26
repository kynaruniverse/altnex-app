"use client";
import { useMemo, useState, type ReactNode } from "react";
import {
  A55Report,
  A55ReportStatus,
  A55TrafficControl,
  A55PrivateProperty,
  A55DuctType,
  A55BoreFull,
  A55Blockage,
  Permit,
} from "@/types";
import {
  A55_STATUSES,
  A55_TRAFFIC_CONTROLS,
  A55_PRIVATE_PROPERTY,
  A55_DUCT_TYPES,
  A55_BORE_FULL,
  emptyA55Report,
  cloneA55Report,
  validateA55Report,
  summariseA55Reports,
  evaluateA55bVerdict,
} from "@/lib/streetManager";
import A55bEvidenceSection from "./A55bEvidenceSection";

interface Props {
  reports: A55Report[];
  onChange: (next: A55Report[]) => void;
  blockages: A55Blockage[];
  permits: Permit[];
}

const WORK_REQUIRED_LABELS: Array<{ key: keyof A55Report["work_required"]; label: string }> = [
  { key: "desilt", label: "Desilt" },
  { key: "blockage", label: "Blockage" },
  { key: "surface", label: "Surface" },
  { key: "traffic_management", label: "Traffic Management" },
];

function statusStyle(status: A55ReportStatus): string {
  if (status === "Submitted") return "border-blue-800 bg-blue-950/30 text-blue-300";
  if (status === "Resolved") return "border-green-800 bg-green-950/30 text-green-300";
  return "border-neutral-700 bg-neutral-950 text-neutral-300";
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="text-xs uppercase tracking-wider text-neutral-500 mt-2">{children}</h3>;
}

export default function A55ReportTab({ reports, onChange, blockages, permits }: Props) {
  const [editing, setEditing] = useState<A55Report | null>(null);
  const [error, setError] = useState("");

  const summary = useMemo(() => summariseA55Reports(reports), [reports]);

  function startNew() {
    setEditing(emptyA55Report());
    setError("");
  }

  function startEdit(r: A55Report) {
    setEditing(cloneA55Report(r));
    setError("");
  }

  function update<K extends keyof A55Report>(key: K, value: A55Report[K]) {
    setEditing((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  function updateWorkRequired(key: keyof A55Report["work_required"], value: boolean) {
    setEditing((prev) => (prev ? { ...prev, work_required: { ...prev.work_required, [key]: value } } : prev));
  }

  function updateLengths(section: "l1" | "l2" | "l3", key: "soft_m" | "footway_m" | "carriageway_m", value: number) {
    setEditing((prev) =>
      prev
        ? { ...prev, lengths: { ...prev.lengths, [section]: { ...prev.lengths[section], [key]: value } } }
        : prev
    );
  }

  function save() {
    if (!editing) return;
    if (editing.status === "Submitted" || editing.status === "Resolved") {
      const { ok, missing } = validateA55Report(editing);
      if (!ok) {
        setError(`Missing required fields for ${editing.status}: ${missing.join(", ")}. Set status to Draft if not ready to submit.`);
        return;
      }
    }
    const updated: A55Report = { ...editing, last_updated: new Date().toISOString() };
    const exists = reports.some((r) => r.id === updated.id);
    const next = exists
      ? reports.map((r) => (r.id === updated.id ? updated : r))
      : [updated, ...reports];
    onChange(next);
    setEditing(null);
    setError("");
  }

  function cancel() {
    setEditing(null);
    setError("");
  }

  function remove(id: string) {
    if (!confirm("Delete this A55 report?")) return;
    onChange(reports.filter((r) => r.id !== id));
  }

  if (editing) {
    return (
      <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-4 space-y-3">
        <div className="flex justify-between items-center">
          <h2 className="font-semibold">A55 report</h2>
          <span className={`text-[10px] px-1.5 py-0.5 rounded border ${statusStyle(editing.status)}`}>{editing.status}</span>
        </div>

        <SectionTitle>Linkage &amp; status</SectionTitle>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Reference</label>
            <input value={editing.reference} onChange={(e) => update("reference", e.target.value)} placeholder="e.g. A55-CB1-8401" className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm" />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Date</label>
            <input type="date" value={editing.date} onChange={(e) => update("date", e.target.value)} className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm" />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Status</label>
            <select value={editing.status} onChange={(e) => update("status", e.target.value as A55ReportStatus)} className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm">
              {A55_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Linked blockage</label>
            <select value={editing.blockage_ref ?? ""} onChange={(e) => update("blockage_ref", e.target.value || undefined)} className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm">
              <option value="">(none)</option>
              {blockages.map((b) => (
                <option key={b.blockage_ref} value={b.blockage_ref}>{b.blockage_ref}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Linked permit</label>
            <select value={editing.permit_ref ?? ""} onChange={(e) => update("permit_ref", e.target.value || undefined)} className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm">
              <option value="">(none)</option>
              {permits.map((p) => (
                <option key={p.permit_reference} value={p.permit_reference}>{p.permit_reference}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Work package ref</label>
            <input value={editing.work_package_ref ?? ""} onChange={(e) => update("work_package_ref", e.target.value || undefined)} placeholder="e.g. WP-CIV-01" className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm" />
          </div>
        </div>

        <SectionTitle>Work required &amp; traffic control</SectionTitle>
        <div className="flex flex-wrap gap-3 text-sm">
          {WORK_REQUIRED_LABELS.map(({ key, label }) => (
            <label key={key} className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={editing.work_required[key]} onChange={(e) => updateWorkRequired(key, e.target.checked)} className="accent-gold" />
              {label}
            </label>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Traffic control</label>
            <select value={editing.traffic_control} onChange={(e) => update("traffic_control", e.target.value as A55TrafficControl)} className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm">
              {A55_TRAFFIC_CONTROLS.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Private property</label>
            <select value={editing.private_property} onChange={(e) => update("private_property", e.target.value as A55PrivateProperty)} className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm">
              {A55_PRIVATE_PROPERTY.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>
        </div>

        <SectionTitle>Admin</SectionTitle>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Engineer</label>
            <input value={editing.engineer} onChange={(e) => update("engineer", e.target.value)} className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm" />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Tel No.</label>
            <input value={editing.tel_no} onChange={(e) => update("tel_no", e.target.value)} className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm" />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Exchange</label>
            <input value={editing.exchange} onChange={(e) => update("exchange", e.target.value)} className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm" />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">DFE Ref.</label>
            <input value={editing.dfe_ref} onChange={(e) => update("dfe_ref", e.target.value)} className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm" />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">O/S Ref. (grid)</label>
            <input value={editing.os_ref} onChange={(e) => update("os_ref", e.target.value)} placeholder="e.g. 545205,258305" className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm" />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">OUC</label>
            <input value={editing.ouc} onChange={(e) => update("ouc", e.target.value)} className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm" />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">COW/Est. No.</label>
            <input value={editing.cow_est_no} onChange={(e) => update("cow_est_no", e.target.value)} className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs text-neutral-400 block mb-1">CSS/COSMOSS Ord No.</label>
            <input value={editing.css_cosmoss_ord_no} onChange={(e) => update("css_cosmoss_ord_no", e.target.value)} className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm" />
          </div>
        </div>

        <SectionTitle>Duct &amp; bore</SectionTitle>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Box A type</label>
            <input value={editing.box_a_type} onChange={(e) => update("box_a_type", e.target.value)} placeholder="e.g. JMF104" className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm" />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Box B type</label>
            <input value={editing.box_b_type} onChange={(e) => update("box_b_type", e.target.value)} placeholder="e.g. JMF106" className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm" />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Duct section no</label>
            <input value={editing.duct_section_no} onChange={(e) => update("duct_section_no", e.target.value)} className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm" />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">E/E section length (m)</label>
            <input type="number" value={editing.ee_section_length_m || ""} onChange={(e) => update("ee_section_length_m", Number(e.target.value) || 0)} className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm" />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Duct type</label>
            <select value={editing.duct_type} onChange={(e) => update("duct_type", e.target.value as A55DuctType)} className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm">
              {A55_DUCT_TYPES.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Percentage bore full</label>
            <select value={editing.percentage_bore_full} onChange={(e) => update("percentage_bore_full", e.target.value as A55BoreFull)} className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm">
              {A55_BORE_FULL.map((v) => <option key={v} value={v}>{v}%</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">No. of cables in bore</label>
            <input type="number" value={editing.no_of_cables_in_bore || ""} onChange={(e) => update("no_of_cables_in_bore", Number(e.target.value) || 0)} className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm" />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Proposed cable</label>
            <input value={editing.proposed_cable} onChange={(e) => update("proposed_cable", e.target.value)} className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm" />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Proposed cable diameter (mm)</label>
            <input type="number" value={editing.proposed_cable_diameter_mm || ""} onChange={(e) => update("proposed_cable_diameter_mm", Number(e.target.value) || 0)} className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm" />
          </div>
        </div>

        <SectionTitle>Section distances (metres)</SectionTitle>
        <div className="space-y-2">
          {(["l1", "l2", "l3"] as const).map((sec) => (
            <div key={sec} className="grid grid-cols-4 gap-2 items-center">
              <div className="text-xs text-neutral-400 uppercase">{sec.toUpperCase()}</div>
              <input type="number" placeholder="Soft" value={editing.lengths[sec].soft_m || ""} onChange={(e) => updateLengths(sec, "soft_m", Number(e.target.value) || 0)} className="bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm" />
              <input type="number" placeholder="Footway" value={editing.lengths[sec].footway_m || ""} onChange={(e) => updateLengths(sec, "footway_m", Number(e.target.value) || 0)} className="bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm" />
              <input type="number" placeholder="Carriageway" value={editing.lengths[sec].carriageway_m || ""} onChange={(e) => updateLengths(sec, "carriageway_m", Number(e.target.value) || 0)} className="bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm" />
            </div>
          ))}
        </div>

        <SectionTitle>Notes &amp; confirmation</SectionTitle>
        <div>
          <label className="text-xs text-neutral-400 block mb-1">Comments</label>
          <textarea value={editing.comments} onChange={(e) => update("comments", e.target.value)} rows={3} className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm" />
        </div>
        <label className="flex items-center gap-2 text-sm text-neutral-200">
          <input type="checkbox" checked={editing.rodded_both_ways} onChange={(e) => update("rodded_both_ways", e.target.checked)} className="accent-gold" />
          Rodded from both ways (mandatory)
        </label>

        {error && (
          <div className="text-xs text-red-400 bg-red-950/40 border border-red-900 rounded px-2 py-1.5">
            {error}
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-2">
          <button onClick={save} className="bg-gold hover:bg-amber-400 text-neutral-950 px-4 py-2 rounded text-sm font-medium">
            Save
          </button>
          <button onClick={cancel} className="bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 px-4 py-2 rounded text-sm">
            Cancel
          </button>
          {reports.some((r) => r.id === editing.id) && (
            <button onClick={() => { remove(editing.id); setEditing(null); }} className="bg-neutral-800 hover:bg-red-900/50 border border-neutral-700 px-4 py-2 rounded text-sm ml-auto">
              Delete
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-4 space-y-2">
        <h2 className="font-semibold">A55 Traffic Management Stoppage Form</h2>
        <p className="text-xs text-neutral-500">
          A55 is the blockage report. All blockages must be rodded from both ways. One A55 per duct section.
          A55b post-repair evidence (Circet criteria) lives on each report below. AfP gate unlocks on PASS.
</p>
        <div className="flex flex-wrap gap-3 text-xs">
          <span className="text-neutral-300">Total: {summary.total}</span>
          <span className="text-neutral-400">Draft: {summary.draft}</span>
          <span className="text-blue-400">Submitted: {summary.submitted}</span>
          <span className="text-green-400">Resolved: {summary.resolved}</span>
        </div>
      </div>

      <div className="flex justify-between items-center">
        <h3 className="font-semibold">A55 reports ({reports.length})</h3>
        <button onClick={startNew} className="bg-gold hover:bg-amber-400 text-neutral-950 px-3 py-1.5 rounded text-sm font-medium">
          + New A55 report
        </button>
      </div>

      {reports.length === 0 && (
        <div className="text-sm text-neutral-500 text-center py-8 border border-dashed border-neutral-800 rounded-lg">
          No A55 reports yet. Tap New A55 report, or tap Load Sample on Permit Sentinel.
        </div>
      )}

      {reports.map((r) => (
        <div key={r.id} className="bg-neutral-900 border border-neutral-800 rounded-lg p-3 space-y-2">
          <div className="flex justify-between items-start gap-2">
            <div>
              <div className="font-medium text-sm">
                <span className="font-mono text-gold">{r.reference || "(no ref)"}</span>
                {r.blockage_ref ? <span className="text-neutral-400"> · {r.blockage_ref}</span> : null}
              </div>
              <div className="text-xs text-neutral-500 mt-0.5">
                {r.date || "-"} · {r.traffic_control}
                {r.permit_ref ? ` · ${r.permit_ref}` : ""}
                {r.work_package_ref ? ` · ${r.work_package_ref}` : ""}
              </div>
            </div>
            <span className={`text-[10px] px-1.5 py-0.5 rounded border ${statusStyle(r.status)}`}>{r.status}</span>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px] text-neutral-400">
            {r.work_required.desilt && <span className="bg-neutral-800 border border-neutral-700 rounded px-1.5 py-0.5">Desilt</span>}
            {r.work_required.blockage && <span className="bg-neutral-800 border border-neutral-700 rounded px-1.5 py-0.5">Blockage</span>}
            {r.work_required.surface && <span className="bg-neutral-800 border border-neutral-700 rounded px-1.5 py-0.5">Surface</span>}
            {r.work_required.traffic_management && <span className="bg-neutral-800 border border-neutral-700 rounded px-1.5 py-0.5">Traffic Mgmt</span>}
            {r.rodded_both_ways && <span className="bg-green-950 border border-green-800 text-green-300 rounded px-1.5 py-0.5">Rodded both ways</span>}
            {!r.rodded_both_ways && <span className="bg-amber-950 border border-amber-800 text-amber-300 rounded px-1.5 py-0.5">Not rodded both ways</span>}
            {(() => {
              const v = evaluateA55bVerdict(r);
              if (v === "N/A") {
                return <span className="bg-neutral-800 border border-neutral-700 text-neutral-400 rounded px-1.5 py-0.5">A55b not started</span>;
              }
              const cls =
                v === "PASS" ? "bg-green-950 border border-green-800 text-green-300"
                : v === "FAIL" ? "bg-red-950 border border-red-800 text-red-300"
                : "bg-amber-950 border border-amber-800 text-amber-300";
              return <span className={`rounded px-1.5 py-0.5 ${cls}`}>A55b {v}</span>;
            })()}
          </div>
          <div className="text-[11px] text-neutral-500">
            Engineer: {r.engineer || "-"}{r.os_ref ? ` · O/S ${r.os_ref}` : ""}{r.ee_section_length_m ? ` · ${r.ee_section_length_m}m` : ""}
          </div>
          {r.comments && <div className="text-[11px] text-neutral-400">Notes: {r.comments}</div>}
          <A55bEvidenceSection
            report={r}
            blockages={blockages}
            onUpdate={(updated) => onChange(reports.map((x) => (x.id === updated.id ? updated : x)))}
          />
          <div className="flex gap-2 pt-1">
            <button onClick={() => startEdit(r)} className="bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 px-3 py-1 rounded text-xs">
              Edit
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}