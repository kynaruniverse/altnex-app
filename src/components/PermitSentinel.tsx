"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Permit, A55Blockage, PermitRisk, BlockageRisk, SentinelAlert, RiskLevel,
} from "@/types";
import {
  parsePermitsCSV, parseBlockagesCSV,
  evaluatePermit, evaluateBlockage, generateAlerts, permitsMissingEndDate,
  normalizePermitFromApi,
  SAMPLE_PERMITS_CSV, SAMPLE_BLOCKAGES_CSV,
} from "@/lib/streetManager";
import { loadSettings } from "@/lib/settings";
import PageIntro from "./PageIntro";
import { savePermitsSnapshot } from "@/lib/store";

export default function PermitSentinel() {
  const [permits, setPermits] = useState<Permit[]>([]);
  const [blockages, setBlockages] = useState<A55Blockage[]>([]);
  const [permitsFile, setPermitsFile] = useState("");
  const [blockagesFile, setBlockagesFile] = useState("");
  const [error, setError] = useState("");
  const [filterRisk, setFilterRisk] = useState<RiskLevel | "ALL">("ALL");
  const [hideClosed, setHideClosed] = useState(true);
  const [search, setSearch] = useState("");
  const [smLoading, setSmLoading] = useState(false);
  const [smError, setSmError] = useState("");
  const [smMessage, setSmMessage] = useState("");
  const [hasSmKey, setHasSmKey] = useState(false);

  useEffect(() => {
    const s = loadSettings();
    setHasSmKey(Boolean(s.streetManagerKey.trim()));
  }, []);
  const permitRef = useRef<HTMLInputElement>(null);
  const blockageRef = useRef<HTMLInputElement>(null);
  const [today, setToday] = useState<Date>(() => new Date());
  const [mounted, setMounted] = useState(false);

  useEffect(() => { setMounted(true); }, []);

  const permitRisks: PermitRisk[] = useMemo(
    () => permits.map((p) => evaluatePermit(p, today)),
    [permits, today]
  );

  const blockageRisks: BlockageRisk[] = useMemo(
    () => blockages.map((b) => evaluateBlockage(b, permits, permitRisks, today)),
    [blockages, permits, permitRisks, today]
  );

  const alerts: SentinelAlert[] = useMemo(
    () => generateAlerts(permitRisks, blockageRisks),
    [permitRisks, blockageRisks]
  );

  const summary = useMemo(() => {
    const critical = permitRisks.filter((r) => r.risk_level === "CRITICAL").length;
    const high = permitRisks.filter((r) => r.risk_level === "HIGH").length;
    const exposure = permitRisks.reduce((s, r) => s + r.current_exposure, 0);
    const dailyBurn = permitRisks
      .filter((r) => r.risk_level === "CRITICAL")
      .reduce((s, r) => s + r.daily_charge, 0);
    return { critical, high, exposure, dailyBurn, total: permits.length };
  }, [permitRisks]);

  const filteredRisks = useMemo(() => {
    const order: Record<RiskLevel, number> = {
      CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3, SCHEDULED: 4, CLOSED: 5, IGNORE: 6,
    };
    let base = permitRisks;
    if (filterRisk === "ALL" && hideClosed) {
      base = base.filter((r) => r.risk_level !== "CLOSED" && r.risk_level !== "IGNORE");
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      base = base.filter(
        (r) =>
          r.permit.permit_reference.toLowerCase().includes(q) ||
          (r.permit.street_name || "").toLowerCase().includes(q) ||
          (r.permit.work_status || "").toLowerCase().includes(q)
      );
    }
    const sorted = [...base].sort((a, b) => {
      const o = order[a.risk_level] - order[b.risk_level];
      return o !== 0 ? o : a.days_remaining - b.days_remaining;
    });
    return filterRisk === "ALL" ? sorted : sorted.filter((r) => r.risk_level === filterRisk);
  }, [permitRisks, filterRisk, hideClosed, search]);

  useEffect(() => {
    if (permits.length === 0 && blockages.length === 0) return;
    const counts = { critical: 0, high: 0, medium: 0, low: 0 };
    permitRisks.forEach((pr) => {
      const key = pr.risk_level.toLowerCase() as keyof typeof counts;
      if (key in counts) counts[key]++;
    });
    savePermitsSnapshot({
      total_permits: permits.length,
      critical: counts.critical,
      high: counts.high,
      medium: counts.medium,
      low: counts.low,
      total_exposure: summary.exposure,
      daily_burn: summary.dailyBurn,
      alerts: alerts.map((a) => ({
        severity: a.severity,
        category: a.category,
        title: a.title,
        message: a.message,
        related_ref: a.related_ref,
      })),
      blockages_overdue_a55b: blockageRisks.filter((b) => b.a55b_status === "OVERDUE").length,
      blockages_due_soon_a55b: blockageRisks.filter((b) => b.a55b_status === "DUE_SOON").length,
      total_blockages: blockages.length,
      last_updated: new Date().toISOString(),
    });
  }, [permits, blockages, permitRisks, blockageRisks, alerts, summary]);

  async function handlePermitsFile(file: File) {
    setError("");
    setSmError("");
    setSmMessage("");
    try {
      const text = await file.text();
      const firstLine = text.split(/\r?\n/)[0].toLowerCase();
      if (firstLine.includes("section 74 reference")) {
        throw new Error(
          "This looks like a Section 74 export. Section 74 import isn't built yet — coming in the next push. For now, upload the Permits (PA) export."
        );
      }
      if (firstLine.includes("fpn number")) {
        throw new Error(
          "This looks like an FPN (Fixed Penalty Notice) export. FPN import isn't built yet — coming in the next push."
        );
      }
      if (firstLine.includes("non-compliance reference")) {
        throw new Error(
          "This looks like a Non-Compliance export. Non-compliance import isn't built yet — coming in the next push."
        );
      }
      const parsed = parsePermitsCSV(text);
      if (parsed.length === 0) throw new Error("No permits parsed. Check CSV headers.");
      setPermits(parsed);
      setPermitsFile(file.name);
      setToday(new Date());
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function handleBlockagesFile(file: File) {
    setError("");
    try {
      const text = await file.text();
      const parsed = parseBlockagesCSV(text);
      if (parsed.length === 0) throw new Error("No blockages parsed. Check CSV headers.");
      setBlockages(parsed);
      setBlockagesFile(file.name);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function handleStreetManagerFetch() {
    setSmError("");
    setSmMessage("");
    setSmLoading(true);
    try {
      const settings = loadSettings();
      if (!settings.streetManagerKey.trim()) {
        throw new Error("No Street Manager key saved. Add it in Settings first.");
      }
      if (!settings.streetManagerBaseUrl.trim()) {
        throw new Error("No Street Manager Base URL saved. Add it in Settings first.");
      }
      const res = await fetch("/api/street-manager", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "fetch_permits",
          key: settings.streetManagerKey.trim(),
          secret: settings.streetManagerSecret.trim() || undefined,
          base_url: settings.streetManagerBaseUrl.trim() || undefined,
          limit: 200,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const parts = [data.error];
        if (data.detail) parts.push(`detail: ${String(data.detail).slice(0, 200)}`);
        if (data.hint) parts.push(String(data.hint));
        throw new Error(parts.filter(Boolean).join(". "));
      }
      const rawPermits: Array<Record<string, unknown>> = Array.isArray(data.permits) ? data.permits : [];
      const parsed: Permit[] = rawPermits
        .map(normalizePermitFromApi)
        .filter((p) => p.permit_reference);
      if (parsed.length === 0) {
        setSmMessage(
          "Connected but Street Manager returned 0 permits. Check whether your credentials expect sandbox vs production Base URL, or whether the USRN/date filters narrowed results to zero."
        );
        return;
      }
      setPermits(parsed);
      setPermitsFile("street-manager-api");
      setToday(new Date());
      setSmMessage(`Fetched ${parsed.length} permits from Street Manager`);
    } catch (e) {
      setSmError((e as Error).message);
    } finally {
      setSmLoading(false);
    }
  }

  function loadSamples() {
    setPermits(parsePermitsCSV(SAMPLE_PERMITS_CSV));
    setBlockages(parseBlockagesCSV(SAMPLE_BLOCKAGES_CSV));
    setPermitsFile("sample-permits.csv");
    setBlockagesFile("sample-blockages.csv");
    setToday(new Date());
    setError("");
    setSmError("");
    setSmMessage("");
  }

  function clearAll() {
    if (!confirm("Clear all loaded permits and blockages? This won't affect anything already saved in the cloud.")) return;
    setPermits([]); setBlockages([]);
    setPermitsFile(""); setBlockagesFile("");
    setError("");
  }

  return (
    <div className="space-y-6">
      <PageIntro
        pageKey="permits"
        icon="🚧"
        title="Permit Sentinel"
        what="Upload a Street Manager export to see Section 74 exposure, A55 blockage deadlines, and permit alerts."
        action="Drop a permits CSV below, or tap Load Sample to see what a busy sprint looks like."
      />
      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-2xl font-bold">Permit Sentinel</h1>
          <p className="text-sm text-neutral-400 mt-1">
            NRSWA Section 74 & A55b monitoring{mounted ? ` · ${today.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}` : ""}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setToday(new Date())} className="bg-neutral-800 hover:bg-neutral-700 px-3 py-1.5 rounded text-sm">
            Refresh
          </button>
          <button onClick={loadSamples} className="bg-blue-600 hover:bg-blue-500 px-3 py-1.5 rounded text-sm">
            Load Sample
          </button>
          {(permits.length > 0 || blockages.length > 0) && (
            <button onClick={clearAll} className="bg-neutral-800 hover:bg-red-900/50 px-3 py-1.5 rounded text-sm">
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Upload */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-4">
          <div className="flex justify-between items-center mb-2">
            <h2 className="font-semibold">Street Manager Permits</h2>
            {permitsFile && <span className="text-xs text-green-400">✓ {permits.length} loaded</span>}
          </div>
          <p className="text-xs text-neutral-500 mb-3">
            CSV export from DfT Street Manager, or fetch live from the API if you've saved credentials in Settings. Flexible column matching: accepts "Permit Reference Number" or "permit_reference", DD/MM/YYYY or ISO dates, etc.
          </p>
          <input ref={permitRef} type="file" accept=".csv" className="hidden"
                 onChange={(e) => { const f = e.target.files?.[0]; if (f) handlePermitsFile(f); }} />
          <div className="flex gap-2">
            <button onClick={() => permitRef.current?.click()}
                    className="bg-blue-600 hover:bg-blue-500 px-3 py-1.5 rounded text-sm flex-1">
              {permitsFile ? `Replace (${permitsFile})` : "Upload Permits CSV"}
            </button>
            {hasSmKey && (
              <button onClick={handleStreetManagerFetch} disabled={smLoading}
                      className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-3 py-1.5 rounded text-sm flex-1">
                {smLoading ? "Fetching..." : "Fetch from API"}
              </button>
            )}
          </div>
          {smError && (
            <div className="text-xs text-red-400 bg-red-950/40 border border-red-900 rounded px-2 py-1.5 mt-2">
              {smError}
            </div>
          )}
          {smMessage && (
            <div className="text-xs text-green-400 bg-green-950/40 border border-green-900 rounded px-2 py-1.5 mt-2">
              {smMessage}
            </div>
          )}
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-4">
          <div className="flex justify-between items-center mb-2">
            <h2 className="font-semibold">A55 Blockages</h2>
            {blockagesFile && <span className="text-xs text-green-400">✓ {blockages.length} loaded</span>}
          </div>
          <p className="text-xs text-neutral-500 mb-3">
            Duct blockage log with OS Grid coordinates. Columns: Blockage Reference, Eastings, Northings, USRN, Reported Date, Repair Completed, Status.
          </p>
          <input ref={blockageRef} type="file" accept=".csv" className="hidden"
                 onChange={(e) => { const f = e.target.files?.[0]; if (f) handleBlockagesFile(f); }} />
          <button onClick={() => blockageRef.current?.click()}
                  className="bg-blue-600 hover:bg-blue-500 px-3 py-1.5 rounded text-sm w-full">
            {blockagesFile ? `Replace (${blockagesFile})` : "Upload Blockages CSV"}
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-950/40 border border-red-900 rounded px-3 py-2 text-sm text-red-300">
          {error}
        </div>
      )}

      {permitsMissingEndDate(permits).length > 0 && (
        <div className="bg-amber-950/40 border border-amber-900 rounded px-3 py-2 text-sm text-amber-300">
          ⚠️ {permitsMissingEndDate(permits).length} permit(s) have no readable end date and are excluded from risk and exposure:{" "}
          {permitsMissingEndDate(permits).slice(0, 5).map((p) => p.permit_reference).join(", ")}
          {permitsMissingEndDate(permits).length > 5 ? ", …" : ""}. Check the date format in your CSV.
        </div>
      )}

      {/* Summary */}
      {permits.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <SummaryCard label="Total Permits" value={summary.total.toString()} tone="neutral" />
          <SummaryCard label="Critical (Overrun)" value={summary.critical.toString()} tone={summary.critical > 0 ? "red" : "neutral"} />
          <SummaryCard label="High Risk" value={summary.high.toString()} tone={summary.high > 0 ? "amber" : "neutral"} />
          <SummaryCard
            label="Total Exposure"
            value={`£${summary.exposure.toLocaleString()}`}
            sub={summary.dailyBurn > 0 ? `+£${summary.dailyBurn.toLocaleString()}/day` : undefined}
            tone={summary.exposure > 0 ? "red" : "neutral"}
          />
        </div>
      )}

      {/* Alerts */}
      {alerts.length > 0 && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-4">
          <h2 className="font-semibold mb-3 flex items-center gap-2">
            <span>🚨</span> Alerts ({alerts.length})
          </h2>
          <div className="space-y-2">
            {alerts.map((a, i) => (
              <AlertRow key={i} alert={a} />
            ))}
          </div>
        </div>
      )}

      {/* Permits table */}
      {permits.length > 0 && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-4">
          <div className="flex justify-between items-center mb-3 flex-wrap gap-2">
            <h2 className="font-semibold">Permits ({filteredRisks.length} / {permitRisks.length})</h2>
            <div className="flex gap-1 text-xs flex-wrap">
              {(["ALL", "CRITICAL", "HIGH", "MEDIUM", "LOW", "CLOSED"] as const).map((f) => (
                <button key={f} onClick={() => setFilterRisk(f)}
                        className={`px-2 py-1 rounded ${filterRisk === f ? "bg-blue-600" : "bg-neutral-800 hover:bg-neutral-700"}`}>
                  {f}
                </button>
              ))}
            </div>
          </div>
          {filterRisk === "ALL" && (
            <div className="flex gap-2 mb-3">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search reference, street, status..."
                className="flex-1 min-w-0 bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm"
              />
              <button
                onClick={() => setHideClosed(!hideClosed)}
                className="bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 px-2 py-1.5 rounded text-xs whitespace-nowrap"
              >
                {hideClosed ? "Show closed" : "Hide closed"}
              </button>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-neutral-400 border-b border-neutral-800">
                <tr>
                  <th className="text-left py-2">Reference</th>
                  <th className="text-left py-2">Street</th>
                  <th className="text-left py-2">Status</th>
                  <th className="text-right py-2">Ends</th>
                  <th className="text-right py-2">Days</th>
                  <th className="text-right py-2">Rate</th>
                  <th className="text-right py-2">Exposure</th>
                  <th className="text-left py-2 pl-3">Risk</th>
                </tr>
              </thead>
              <tbody>
                {filteredRisks.map((pr) => (
                  <tr key={pr.permit.permit_reference} className="border-b border-neutral-900 hover:bg-neutral-800/40">
                    <td className="py-2 font-mono text-[11px]">{pr.permit.permit_reference}</td>
                    <td className="py-2">{pr.permit.street_name || "-"}</td>
                    <td className="py-2 text-neutral-400">{pr.permit.work_status}</td>
                    <td className="py-2 text-right">{pr.permit.proposed_end_date || "-"}</td>
                    <td className={`py-2 text-right ${pr.days_remaining < 0 ? "text-red-400 font-bold" : pr.days_remaining <= 3 ? "text-amber-400" : ""}`}>
                      {pr.risk_level === "IGNORE" ? "—" : pr.days_remaining}
                    </td>
                    <td className="py-2 text-right text-neutral-400">£{pr.daily_charge.toLocaleString()}</td>
                    <td className={`py-2 text-right ${pr.current_exposure > 0 ? "text-red-400 font-medium" : "text-neutral-500"}`}>
                      {pr.current_exposure > 0 ? `£${pr.current_exposure.toLocaleString()}` : "-"}
                    </td>
                    <td className="py-2 pl-3"><RiskBadge level={pr.risk_level} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filteredRisks.length === 0 && (
            <div className="text-center text-neutral-500 text-sm py-6">No permits match this filter.</div>
          )}
        </div>
      )}

      {/* Blockages table */}
      {blockages.length > 0 && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-4">
          <h2 className="font-semibold mb-3">A55 Blockages ({blockages.length})</h2>
          <div className="space-y-2">
            {blockageRisks.map((br) => (
              <div key={br.blockage.blockage_ref} className="border border-neutral-800 rounded p-3 space-y-2">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="font-medium">{br.blockage.blockage_ref}</div>
                    <div className="text-xs text-neutral-500">
                      {br.blockage.eastings}, {br.blockage.northings} · {br.blockage.status}
                      {br.blockage.usrn && ` · USRN ${br.blockage.usrn}`}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {br.a55b_status !== "N/A" && br.a55b_status !== "SUBMITTED" && br.a55b_deadline && (
                      <span className={`text-xs px-2 py-0.5 rounded ${
                        br.a55b_status === "OVERDUE" ? "bg-red-950 text-red-300" :
                        br.a55b_status === "DUE_SOON" ? "bg-amber-950 text-amber-300" :
                        "bg-neutral-800 text-neutral-400"
                      }`}>
                        A55b: {br.a55b_deadline}
                      </span>
                    )}
                    <RiskBadge level={br.severity} />
                  </div>
                </div>
                {br.related_permit_refs.length > 0 && (
                  <div className="text-xs text-neutral-400">
                    Linked permits: <span className="font-mono">{br.related_permit_refs.join(", ")}</span>
                  </div>
                )}
                <div className="text-xs text-neutral-300 bg-neutral-800/50 rounded px-2 py-1">
                  {br.recommendation}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {permits.length === 0 && blockages.length === 0 && (
        <div className="text-center text-neutral-500 text-sm py-8 border border-dashed border-neutral-800 rounded-lg">
          Upload a Street Manager permits CSV and/or an A55 blockages CSV, or click <span className="text-neutral-300">Load Sample</span> to see the engine in action.
        </div>
      )}

      <div className="text-xs text-neutral-600 text-center pt-4">
        CSV import works offline. Live DfT fetch available when credentials are saved in Settings.
      </div>
    </div>
  );
}

/* ---------- Subcomponents ---------- */

function SummaryCard({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone: "neutral" | "red" | "amber" }) {
  const color = tone === "red" ? "border-red-800 bg-red-950/20" : tone === "amber" ? "border-amber-800 bg-amber-950/20" : "border-neutral-800 bg-neutral-900";
  return (
    <div className={`border rounded-lg p-3 ${color}`}>
      <div className="text-xs text-neutral-400">{label}</div>
      <div className="text-2xl font-bold mt-1">{value}</div>
      {sub && <div className="text-xs text-red-400 mt-0.5">{sub}</div>}
    </div>
  );
}

function RiskBadge({ level }: { level: RiskLevel }) {
  const styles: Record<RiskLevel, string> = {
    CRITICAL: "bg-red-950 text-red-300 border-red-800",
    HIGH: "bg-amber-950 text-amber-300 border-amber-800",
    MEDIUM: "bg-yellow-950 text-yellow-300 border-yellow-800",
    LOW: "bg-green-950 text-green-300 border-green-800",
    SCHEDULED: "bg-blue-950 text-blue-300 border-blue-800",
    CLOSED: "bg-neutral-800 text-neutral-400 border-neutral-700",
    IGNORE: "bg-neutral-800 text-neutral-500 border-neutral-700",
  };
  return (
    <span className={`inline-block text-[10px] font-medium px-1.5 py-0.5 rounded border ${styles[level]}`}>
      {level}
    </span>
  );
}

function AlertRow({ alert }: { alert: SentinelAlert }) {
  const styles = {
    CRITICAL: "border-red-800 bg-red-950/30",
    HIGH: "border-amber-800 bg-amber-950/30",
    MEDIUM: "border-yellow-800 bg-yellow-950/30",
  };
  const icon = alert.severity === "CRITICAL" ? "🔴" : alert.severity === "HIGH" ? "🟠" : "🟡";
  return (
    <div className={`border rounded px-3 py-2 ${styles[alert.severity]}`}>
      <div className="flex justify-between items-start gap-3">
        <div>
          <div className="font-medium text-sm">{icon} {alert.title}</div>
          <div className="text-xs text-neutral-300 mt-0.5">{alert.message}</div>
        </div>
        <span className="text-[10px] text-neutral-500 font-mono whitespace-nowrap">{alert.category}</span>
      </div>
    </div>
  );
}