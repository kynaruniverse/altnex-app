"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Permit, A55Blockage, PermitRisk, BlockageRisk, SentinelAlert, RiskLevel,
  Section74Charge, FpnFine, NonComplianceRecord, A55Report,
} from "@/types";
import {
  parsePermitsCSV, parseBlockagesCSV,
  parseS74CSV, parseFpnCSV, parseNonComplianceCSV,
  evaluatePermit, evaluateBlockage, generateAlerts, permitsMissingEndDate,
  normalizePermitFromApi,
  SAMPLE_PERMITS_CSV, SAMPLE_BLOCKAGES_CSV,
  SAMPLE_S74_CSV, SAMPLE_FPN_CSV, SAMPLE_NC_CSV,
  SAMPLE_A55_REPORTS, cloneA55Report,
} from "@/lib/streetManager";
import { loadSettings } from "@/lib/settings";
import { paginate } from "@/lib/pagination";
import PageIntro from "./PageIntro";
import A55ReportTab from "./A55ReportTab";
import { savePermitsSnapshot, loadStore } from "@/lib/store";

export default function PermitSentinel() {
  const [permits, setPermits] = useState<Permit[]>([]);
  const [blockages, setBlockages] = useState<A55Blockage[]>([]);
  const [s74Charges, setS74Charges] = useState<Section74Charge[]>([]);
  const [fpnFines, setFpnFines] = useState<FpnFine[]>([]);
  const [nonCompliance, setNonCompliance] = useState<NonComplianceRecord[]>([]);
  const [a55Reports, setA55Reports] = useState<A55Report[]>([]);
  const [section, setSection] = useState<"compliance" | "a55">("compliance");
  const [permitsFile, setPermitsFile] = useState("");
  const [blockagesFile, setBlockagesFile] = useState("");
  const [s74File, setS74File] = useState("");
  const [fpnFile, setFpnFile] = useState("");
  const [ncFile, setNcFile] = useState("");
  const [error, setError] = useState("");
  const [filterRisk, setFilterRisk] = useState<RiskLevel | "ALL">("ALL");
  const [hideClosed, setHideClosed] = useState(true);
  const [search, setSearch] = useState("");
  const [s74Search, setS74Search] = useState("");
  const [s74Filter, setS74Filter] = useState<"ALL" | "FINAL" | "DRAFT" | "OPEN">("ALL");
  const [smLoading, setSmLoading] = useState(false);
  const [smError, setSmError] = useState("");
  const [smMessage, setSmMessage] = useState("");
  const [hasSmKey, setHasSmKey] = useState(false);
  const [permitsPage, setPermitsPage] = useState(1);
  const [permitsPageSize, setPermitsPageSize] = useState(25);

  useEffect(() => {
    const check = () => {
      const s = loadSettings();
      setHasSmKey(Boolean(s.streetManagerKey.trim()));
    };
    check();
    window.addEventListener("focus", check);
    window.addEventListener("storage", check);
    return () => {
      window.removeEventListener("focus", check);
      window.removeEventListener("storage", check);
    };
  }, []);

  useEffect(() => {
    const reload = () => {
      const snap = loadStore().permits;
      if (snap?.a55_reports?.length) {
        setA55Reports(snap.a55_reports.map(cloneA55Report));
      }
    };
    reload();
    const onStorage = (e: StorageEvent) => {
      if (e.key?.includes(".permits.v1")) reload();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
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

  const s74TotalFinal = useMemo(
    () => s74Charges.reduce((s, c) => s + (c.final_agreed_amount ?? 0), 0),
    [s74Charges]
  );
  const s74TotalDraft = useMemo(
    () =>
      s74Charges
        .filter((c) => c.final_agreed_amount === undefined)
        .reduce((s, c) => s + (c.draft_invoice_amount ?? 0), 0),
    [s74Charges]
  );
  const fpnOpenCount = useMemo(
    () => fpnFines.filter((f) => !/paid|cancel|withdraw|resolved/i.test(f.fpn_status)).length,
    [fpnFines]
  );
  const fpnPaidCount = useMemo(
    () => fpnFines.filter((f) => /paid/i.test(f.fpn_status)).length,
    [fpnFines]
  );

  const filteredS74 = useMemo(() => {
    let list = s74Charges;
    if (s74Filter === "FINAL") list = list.filter((c) => c.final_agreed_amount !== undefined);
    else if (s74Filter === "DRAFT") list = list.filter((c) => c.final_agreed_amount === undefined && c.draft_invoice_amount !== undefined);
    else if (s74Filter === "OPEN") list = list.filter((c) => !/resolved|withdrawn|cancel|paid/i.test(c.status || ""));
    if (s74Search.trim()) {
      const q = s74Search.trim().toLowerCase();
      list = list.filter(
        (c) =>
          c.s74_reference.toLowerCase().includes(q) ||
          (c.permit_reference || "").toLowerCase().includes(q) ||
          (c.road_street || "").toLowerCase().includes(q) ||
          (c.status || "").toLowerCase().includes(q)
      );
    }
    return list;
  }, [s74Charges, s74Filter, s74Search]);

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
    setPermitsPage(1);
  }, [filterRisk, hideClosed, search]);

  const permitsPaged = paginate(filteredRisks, permitsPage, permitsPageSize);

  useEffect(() => {
    if (
      permits.length === 0 &&
      blockages.length === 0 &&
      s74Charges.length === 0 &&
      fpnFines.length === 0 &&
      nonCompliance.length === 0 &&
      a55Reports.length === 0
    ) return;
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
      s74_count: s74Charges.length || undefined,
      s74_final_gbp: s74TotalFinal > 0 ? s74TotalFinal : undefined,
      s74_draft_gbp: s74TotalDraft > 0 ? s74TotalDraft : undefined,
      fpn_count: fpnFines.length || undefined,
      fpn_open_count: fpnOpenCount || undefined,
      nc_count: nonCompliance.length || undefined,
      a55_reports: a55Reports.length ? a55Reports : undefined,
      last_updated: new Date().toISOString(),
    });
  }, [permits, blockages, permitRisks, blockageRisks, alerts, summary, s74Charges, fpnFines, nonCompliance, s74TotalFinal, s74TotalDraft, a55Reports]);

  async function handleCsvFile(file: File) {
    setError("");
    setSmError("");
    setSmMessage("");
    try {
      const text = await file.text();
      const firstLine = text.replace(/^\uFEFF/, "").split(/\r?\n/)[0].toLowerCase();

      if (firstLine.includes("section 74 reference")) {
        const parsed = parseS74CSV(text);
        if (parsed.length === 0) throw new Error("No Section 74 charges parsed. Check the CSV headers.");
        setS74Charges(parsed);
        setS74File(file.name);
        return;
      }
      if (firstLine.includes("fpn number")) {
        const parsed = parseFpnCSV(text);
        if (parsed.length === 0) throw new Error("No FPN fines parsed. Check the CSV headers.");
        setFpnFines(parsed);
        setFpnFile(file.name);
        return;
      }
      if (firstLine.includes("non-compliance reference")) {
        const parsed = parseNonComplianceCSV(text);
        if (parsed.length === 0) throw new Error("No non-compliance records parsed. Check the CSV headers.");
        setNonCompliance(parsed);
        setNcFile(file.name);
        return;
      }

      const parsed = parsePermitsCSV(text);
      if (parsed.length === 0) {
        throw new Error("Unrecognised CSV. Upload a Street Manager Permits (PA), Section 74, FPN, or Non-Compliance export.");
      }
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
    setS74Charges(parseS74CSV(SAMPLE_S74_CSV));
    setFpnFines(parseFpnCSV(SAMPLE_FPN_CSV));
    setNonCompliance(parseNonComplianceCSV(SAMPLE_NC_CSV));
    setA55Reports(SAMPLE_A55_REPORTS.map(cloneA55Report));
    setPermitsFile("sample-permits  .csv");
    setBlockagesFile("sample-blockages.csv");
    setS74File("sample-s74.csv");
    setFpnFile("sample-fpn.csv");
    setNcFile("sample-nc.csv");
    setToday(new Date());
    setError("");
    setSmError("");
    setSmMessage("");
  }

  function clearAll() {
    if (!confirm("Clear all loaded Street Manager data? This won't affect anything already saved in the cloud.")) return;
    setPermits([]); setBlockages([]);
    setS74Charges([]); setFpnFines([]); setNonCompliance([]);
    setA55Reports([]);
    setPermitsFile(""); setBlockagesFile("");
    setS74File(""); setFpnFile(""); setNcFile("");
    setError("");
    savePermitsSnapshot({
      total_permits: 0, critical: 0, high: 0, medium: 0, low: 0,
      total_exposure: 0, daily_burn: 0, alerts: [],
      blockages_overdue_a55b: 0, blockages_due_soon_a55b: 0, total_blockages: 0,
      a55_reports: undefined,
      last_updated: new Date().toISOString(),
    });
  }

  const loadedParts: string[] = [];
  if (permits.length > 0) loadedParts.push(`${permits.length} permits`);
  if (s74Charges.length > 0) loadedParts.push(`${s74Charges.length} S74`);
  if (fpnFines.length > 0) loadedParts.push(`${fpnFines.length} FPN`);
  if (nonCompliance.length > 0) loadedParts.push(`${nonCompliance.length} NC`);

  const hasAnyCompliance = s74Charges.length > 0 || fpnFines.length > 0 || nonCompliance.length > 0;

  return (
    <div className="space-y-6">
      <PageIntro
        pageKey="permits"
        icon="🚧"
        title="Permit Sentinel"
        what="Upload Street Manager exports to see Section 74 exposure, A55 blockage deadlines, and permit alerts."
        action="Drop a CSV below (auto-detects Permits, S74, FPN, or Non-Compliance), or tap Load Sample."
      />

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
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
          <button onClick={loadSamples} className="btn-gold-metallic px-3 py-2 rounded-lg text-sm">
            Load Sample
          </button>
          {(permits.length > 0 || blockages.length > 0 || hasAnyCompliance) && (
            <button onClick={clearAll} className="bg-neutral-800 hover:bg-red-900/50 px-3 py-1.5 rounded text-sm">
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Tab switcher */}
      <div
        role="tablist"
        aria-label="Permit Sentinel sections"
        className="flex gap-2 border-b border-neutral-800 overflow-x-auto"
      >
        <button
          type="button"
          role="tab"
          id="permit-sentinel-tab-compliance"
          aria-selected={section === "compliance"}
          aria-controls="permit-sentinel-panel-compliance"
          onClick={() => setSection("compliance")}
          className={`px-4 py-3 text-sm whitespace-nowrap border-b-2 transition-colors ${
            section === "compliance"
              ? "border-gold text-gold font-semibold bg-neutral-900/60"
              : "border-transparent text-neutral-400 hover:text-neutral-200 hover:border-neutral-600"
          }`}
        >
          Permits &amp; Compliance
        </button>

        <button
          type="button"
          role="tab"
          id="permit-sentinel-tab-a55"
          aria-selected={section === "a55"}
          aria-controls="permit-sentinel-panel-a55"
          onClick={() => setSection("a55")}
          className={`px-4 py-3 text-sm whitespace-nowrap border-b-2 transition-colors ${
            section === "a55"
              ? "border-gold text-gold font-semibold bg-neutral-900/60"
              : "border-transparent text-neutral-400 hover:text-neutral-200 hover:border-neutral-600"
          }`}
        >
          A55 &amp; A55b{a55Reports.length > 0 ? ` (${a55Reports.length})` : ""}
        </button>
      </div>

      {section === "compliance" && (
        <div
          role="tabpanel"
          id="permit-sentinel-panel-compliance"
          aria-labelledby="permit-sentinel-tab-compliance"
          className="space-y-5 outline-none"
        >
      {/* Upload */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-app-card border border-app-border rounded-xl p-4 sm:p-5 shadow-sm">
          <div className="flex justify-between items-center mb-2 gap-2 flex-wrap">
            <h2 className="font-semibold">Street Manager exports</h2>
            {loadedParts.length > 0 && (
              <span className="text-xs text-green-400">✓ {loadedParts.join(" · ")}</span>
            )}
          </div>
          <p className="text-xs text-neutral-500 mb-3">
            CSV export from DfT Street Manager. Auto-detects Permits (PA), Section 74, FPN, or Non-Compliance by headers. Flexible column matching: accepts "Permit Reference Number" or "permit_reference", DD/MM/YYYY or ISO dates, etc.
          </p>
          <input ref={permitRef} type="file" accept=".csv" className="hidden"
                 onChange={(e) => { const f = e.target.files?.[0]; if (f) handleCsvFile(f); }} />
          <div className="flex gap-2">
            <button onClick={() => permitRef.current?.click()}
                    className="btn-gold-metallic px-3 py-2 rounded-lg text-sm flex-1">
              Upload CSV
            </button>
            {hasSmKey && (
              <button onClick={handleStreetManagerFetch} disabled={smLoading}
                      className="bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 disabled:opacity-50 px-3 py-2 rounded-lg text-sm flex-1 transition-colors">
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

        <div className="bg-app-card border border-app-border rounded-xl p-4 sm:p-5 shadow-sm">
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
                  className="btn-gold-metallic px-3 py-2 rounded-lg text-sm w-full">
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

      {/* Permit summary */}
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

      {/* Compliance summary */}
      {hasAnyCompliance && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {s74Charges.length > 0 && (
            <SummaryCard
              label="Section 74 charges"
              value={s74Charges.length.toString()}
              sub={s74TotalFinal > 0 ? `£${s74TotalFinal.toLocaleString()} final` : s74TotalDraft > 0 ? `£${s74TotalDraft.toLocaleString()} draft` : undefined}
              tone={s74TotalFinal > 0 ? "red" : s74TotalDraft > 0 ? "amber" : "neutral"}
            />
          )}
          {fpnFines.length > 0 && (
            <SummaryCard
              label="FPN fines"
              value={fpnFines.length.toString()}
              sub={fpnOpenCount > 0 ? `${fpnOpenCount} open` : fpnPaidCount > 0 ? `${fpnPaidCount} paid` : undefined}
              tone={fpnOpenCount > 0 ? "amber" : "neutral"}
            />
          )}
          {nonCompliance.length > 0 && (
            <SummaryCard
              label="Non-compliance"
              value={nonCompliance.length.toString()}
              tone="neutral"
            />
          )}
        </div>
      )}

      {/* Alerts */}
      {alerts.length > 0 && (
        <div className="bg-app-card border border-app-border rounded-xl p-4 sm:p-5 shadow-sm">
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
        <div className="bg-app-card border border-app-border rounded-xl p-4 sm:p-5 shadow-sm">
          <div className="flex justify-between items-center mb-3 flex-wrap gap-2">
            <h2 className="font-semibold">Permits ({filteredRisks.length} / {permitRisks.length})</h2>
            <div className="flex gap-1 text-xs flex-wrap">
              {(["ALL", "CRITICAL", "HIGH", "MEDIUM", "LOW", "CLOSED"] as const).map((f) => (
                <button key={f} onClick={() => setFilterRisk(f)}
                        className={`px-3 py-1.5 rounded-lg border text-[11px] font-semibold tracking-wide transition-colors ${
                          filterRisk === f
                            ? "bg-gold text-neutral-950 border-gold shadow-sm"
                            : "bg-neutral-800/70 text-neutral-300 border-neutral-700 hover:border-gold/50 hover:text-white"
                        }`}>
                  {f}
                </button>
              ))}
            </div>
          </div>
          {filterRisk === "ALL" && (
            <div className="flex flex-col sm:flex-row gap-2 mb-4">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search reference, street, status..."
                className="flex-1 min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-neutral-100 placeholder:text-neutral-500 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold/30"
              />
              <button
                onClick={() => setHideClosed(!hideClosed)}
                className="bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 px-3 py-2.5 rounded-lg text-xs whitespace-nowrap transition-colors"
              >
                {hideClosed ? "Show closed" : "Hide closed"}
              </button>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-xs">
              <thead className="text-neutral-400 border-b border-neutral-800">
                <tr>
                  <th className="text-left py-2">Reference</th>
                  <th className="text-left py-2">Street</th>
                  <th className="text-left py-2">Status</th>
                  <th className="text-right py-2" title="Reasonable period end date when present, otherwise proposed end date">S74 end</th>
                  <th className="text-right py-2">Days</th>
                  <th className="text-right py-2">Rate</th>
                  <th className="text-right py-2">Exposure</th>
                  <th className="text-left py-2 pl-3">Risk</th>
                </tr>
              </thead>
              <tbody>
                {permitsPaged.items.map((pr) => {
                  const effectiveEnd = pr.permit.reasonable_period_end_date || pr.permit.proposed_end_date;
                  const showProposed = Boolean(
                    pr.permit.reasonable_period_end_date &&
                    pr.permit.proposed_end_date &&
                    pr.permit.reasonable_period_end_date !== pr.permit.proposed_end_date
                  );
                  return (
                  <tr key={pr.permit.permit_reference} className="border-b border-neutral-900 hover:bg-neutral-800/40">
                    <td className="py-2 font-mono text-[11px]">{pr.permit.permit_reference}</td>
                    <td className="py-2">{pr.permit.street_name || "-"}</td>
                    <td className="py-2 text-neutral-400">{pr.permit.work_status}</td>
                    <td className="py-2 text-right">
                      {effectiveEnd || "-"}
                      {showProposed && (
                        <div className="text-[10px] text-neutral-500">prop {pr.permit.proposed_end_date}</div>
                      )}
                    </td>
                    <td
                      className={`py-2 text-right ${
                        pr.risk_level === "IGNORE" || pr.risk_level === "CLOSED"
                          ? "text-neutral-500"
                          : pr.days_remaining < 0
                          ? "text-red-400 font-bold"
                          : pr.days_remaining <= 3
                          ? "text-amber-400"
                          : ""
                      }`}
                    >
                      {pr.risk_level === "IGNORE" || pr.risk_level === "CLOSED" ? "-" : pr.days_remaining}
                    </td>
                    <td className="py-2 text-right text-neutral-400">£{pr.daily_charge.toLocaleString()}</td>
                    <td className={`py-2 text-right ${pr.current_exposure > 0 ? "text-red-400 font-medium" : "text-neutral-500"}`}>
                      {pr.current_exposure > 0 ? `£${pr.current_exposure.toLocaleString()}` : "-"}
                    </td>
                    <td className="py-2 pl-3"><RiskBadge level={pr.risk_level} /></td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {permitsPaged.totalItems > permitsPageSize && (
            <div className="flex flex-wrap justify-between items-center gap-2 pt-3 text-xs text-neutral-400">
              <div>
                Showing {permitsPaged.startIndex + 1}-{permitsPaged.endIndex} of {permitsPaged.totalItems}
              </div>
              <div className="flex gap-1 items-center">
                <button
                  onClick={() => setPermitsPage(1)}
                  disabled={permitsPaged.page === 1}
                  className="bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 px-2 py-1 rounded"
                >
                  «
                </button>
                <button
                  onClick={() => setPermitsPage((p) => Math.max(1, p - 1))}
                  disabled={permitsPaged.page === 1}
                  className="bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 px-2 py-1 rounded"
                >
                  Prev
                </button>
                <span className="px-2">
                  Page {permitsPaged.page} / {permitsPaged.totalPages}
                </span>
                <button
                  onClick={() => setPermitsPage((p) => Math.min(permitsPaged.totalPages, p + 1))}
                  disabled={permitsPaged.page === permitsPaged.totalPages}
                  className="bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 px-2 py-1 rounded"
                >
                  Next
                </button>
                <button
                  onClick={() => setPermitsPage(permitsPaged.totalPages)}
                  disabled={permitsPaged.page === permitsPaged.totalPages}
                  className="bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 px-2 py-1 rounded"
                >
                  »
                </button>
              </div>
              <select
                value={permitsPageSize}
                onChange={(e) => {
                  setPermitsPageSize(Number(e.target.value));
                  setPermitsPage(1);
                }}
                className="bg-neutral-800 border border-neutral-700 rounded px-2 py-1 text-xs"
              >
                <option value={25}>25 per page</option>
                <option value={50}>50 per page</option>
                <option value={100}>100 per page</option>
              </select>
            </div>
          )}
          {filteredRisks.length === 0 && (
            <div className="text-center text-neutral-500 text-sm py-6">
              {permitRisks.length === 0
                ? "No permits loaded."
                : hideClosed && filterRisk === "ALL" && !search.trim()
                  ? `All ${permitRisks.length} permits are closed. Tap "Show closed" to view them.`
                  : "No permits match this filter."}
            </div>
          )}
        </div>
      )}

      {/* Section 74 charges */}
      {s74Charges.length > 0 && (
        <div className="bg-app-card border border-app-border rounded-xl p-4 sm:p-5 shadow-sm">
          <div className="flex justify-between items-center mb-3 flex-wrap gap-2">
            <div>
              <h2 className="font-semibold">
                Section 74 charges ({filteredS74.length}{filteredS74.length !== s74Charges.length ? ` / ${s74Charges.length}` : ""})
              </h2>
              {s74File && <div className="text-xs text-neutral-500">from {s74File}</div>}
            </div>
            <div className="text-right text-xs">
              {s74TotalFinal > 0 && (
                <div>
                  <span className="text-neutral-500">Final agreed:</span>{" "}
                  <span className="text-red-400 font-bold">£{s74TotalFinal.toLocaleString()}</span>
                </div>
              )}
              {s74TotalDraft > 0 && (
                <div>
                  <span className="text-neutral-500">Draft invoices:</span>{" "}
                  <span className="text-amber-400">£{s74TotalDraft.toLocaleString()}</span>
                </div>
              )}
            </div>
          </div>
          <p className="text-xs text-neutral-500 mb-3">
            Actual charges issued by the Highway Authority. Final agreed amounts are what you'll pay; draft invoices aren't yet finalised.
          </p>
          <div className="flex flex-wrap gap-2 mb-3">
            <input
              type="text"
              value={s74Search}
              onChange={(e) => setS74Search(e.target.value)}
              placeholder="Search S74 ref, permit, street, status..."
              className="flex-1 min-w-[180px] bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-neutral-100 placeholder:text-neutral-500 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold/30"
            />
            <div className="flex flex-wrap gap-1.5 text-xs">
              {(["ALL", "FINAL", "DRAFT", "OPEN"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setS74Filter(f)}
                  className={`px-3 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                    s74Filter === f
                      ? "bg-gold text-neutral-950 border-gold"
                      : "bg-neutral-800/70 text-neutral-300 border-neutral-700 hover:border-gold/50"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-xs">
              <thead className="text-neutral-400 border-b border-neutral-800">
                <tr>
                  <th className="text-left py-2">Permit ref</th>
                  <th className="text-left py-2">S74 ref</th>
                  <th className="text-left py-2">Status</th>
                  <th className="text-right py-2">Days</th>
                  <th className="text-right py-2">Amount</th>
                  <th className="text-left py-2 pl-2">Street</th>
                </tr>
              </thead>
              <tbody>
                {filteredS74.slice(0, 50).map((c) => {
                  const amount = c.final_agreed_amount ?? c.draft_invoice_amount;
                  const isFinal = c.final_agreed_amount !== undefined;
                  const days = c.final_days_overrun ?? c.draft_days_overrun;
                  return (
                    <tr key={c.s74_reference} className="border-b border-neutral-900 hover:bg-neutral-800/40">
                      <td className="py-2 font-mono text-[10px]">{c.permit_reference || "-"}</td>
                      <td className="py-2 font-mono text-[10px]">{c.s74_reference}</td>
                      <td className="py-2 text-neutral-400">{c.status}</td>
                      <td className="py-2 text-right">{days ?? "-"}</td>
                      <td className={`py-2 text-right ${isFinal ? "text-red-400 font-medium" : amount ? "text-amber-400" : "text-neutral-500"}`}>
                        {amount !== undefined ? `£${amount.toLocaleString()}${isFinal ? "" : " (draft)"}` : "-"}
                      </td>
                      <td className="py-2 pl-2">{c.road_street || "-"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {filteredS74.length === 0 && (
            <div className="text-xs text-neutral-500 text-center py-4">No S74 charges match this filter.</div>
            )}
          {filteredS74.length > 50 && (
            <div className="text-xs text-neutral-500 text-center pt-2">
              Showing first 50 of {filteredS74.length}
            </div>
          )}
        </div>
      )}

      {/* FPN fines */}
      {fpnFines.length > 0 && (
        <div className="bg-app-card border border-app-border rounded-xl p-4 sm:p-5 shadow-sm">
          <div className="flex justify-between items-center mb-3 flex-wrap gap-2">
            <div>
              <h2 className="font-semibold">FPN fines ({fpnFines.length})</h2>
              {fpnFile && <div className="text-xs text-neutral-500">from {fpnFile}</div>}
            </div>
            <div className="text-xs text-neutral-400">
              {fpnOpenCount > 0 && <span className="text-amber-400 font-medium">{fpnOpenCount} open</span>}
              {fpnOpenCount > 0 && fpnPaidCount > 0 && " · "}
              {fpnPaidCount > 0 && <span className="text-green-400">{fpnPaidCount} paid</span>}
            </div>
          </div>
          <p className="text-xs text-neutral-500 mb-3">
            Fixed Penalty Notices issued by the Highway Authority for permit breaches.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-xs">
              <thead className="text-neutral-400 border-b border-neutral-800">
                <tr>
                  <th className="text-left py-2">FPN</th>
                  <th className="text-left py-2">Status</th>
                  <th className="text-left py-2">Offence</th>
                  <th className="text-left py-2">Date</th>
                  <th className="text-left py-2">Authority</th>
                  <th className="text-left py-2 pl-2">Street</th>
                </tr>
              </thead>
              <tbody>
                {fpnFines.slice(0, 50).map((f) => (
                  <tr key={f.fpn_number} className="border-b border-neutral-900 hover:bg-neutral-800/40">
                    <td className="py-2 font-mono text-[10px]">{f.fpn_number}</td>
                    <td className="py-2 text-neutral-400">{f.fpn_status}</td>
                    <td className="py-2">{f.offence_code || "-"}</td>
                    <td className="py-2 text-neutral-500">{f.offence_date || "-"}</td>
                    <td className="py-2 text-neutral-500">{f.issuing_authority || "-"}</td>
                    <td className="py-2 pl-2">{f.road_street || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {fpnFines.length > 50 && (
            <div className="text-xs text-neutral-500 text-center pt-2">
              Showing first 50 of {fpnFines.length}
            </div>
          )}
        </div>
      )}

      {/* Non-compliance */}
      {nonCompliance.length > 0 && (
        <div className="bg-app-card border border-app-border rounded-xl p-4 sm:p-5 shadow-sm">
          <div className="flex justify-between items-center mb-3 flex-wrap gap-2">
            <div>
              <h2 className="font-semibold">Non-compliance records ({nonCompliance.length})</h2>
              {ncFile && <div className="text-xs text-neutral-500">from {ncFile}</div>}
            </div>
          </div>
          <p className="text-xs text-neutral-500 mb-3">
            Failed inspections recorded by the Highway Authority. These may escalate to FPNs if not resolved.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-xs">
              <thead className="text-neutral-400 border-b border-neutral-800">
                <tr>
                  <th className="text-left py-2">Reference</th>
                  <th className="text-left py-2">Status</th>
                  <th className="text-left py-2">Created</th>
                  <th className="text-left py-2">Last outcome</th>
                  <th className="text-right py-2">Inspections</th>
                  <th className="text-left py-2 pl-2">Authority</th>
                </tr>
              </thead>
              <tbody>
                {nonCompliance.slice(0, 50).map((n) => (
                  <tr key={n.non_compliance_reference} className="border-b border-neutral-900 hover:bg-neutral-800/40">
                    <td className="py-2 font-mono text-[10px]">{n.non_compliance_reference}</td>
                    <td className="py-2 text-neutral-400">{n.non_compliance_status}</td>
                    <td className="py-2 text-neutral-500">{n.created_date || "-"}</td>
                    <td className="py-2 text-neutral-500">{n.most_recent_inspection_outcome || "-"}</td>
                    <td className="py-2 text-right">{n.no_of_inspections}</td>
                    <td className="py-2 pl-2 text-neutral-500">{n.highway_authority}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {nonCompliance.length > 50 && (
            <div className="text-xs text-neutral-500 text-center pt-2">
              Showing first 50 of {nonCompliance.length}
            </div>
          )}
        </div>
      )}

      {/* Blockages table */}
      {blockages.length > 0 && (
        <div className="bg-app-card border border-app-border rounded-xl p-4 sm:p-5 shadow-sm">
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

      {permits.length === 0 && blockages.length === 0 && !hasAnyCompliance && (
        <div className="text-center text-neutral-500 text-sm py-8 border border-dashed border-neutral-800 rounded-lg">
          Upload a Street Manager CSV (Permits, S74, FPN, or Non-Compliance) and/or an A55 blockages CSV, or click <span className="text-neutral-300">Load Sample</span> to see the engine in action.
        </div>
      )}
        </div>
      )}

      {section === "a55" && (
        <div
          role="tabpanel"
          id="permit-sentinel-panel-a55"
          aria-labelledby="permit-sentinel-tab-a55"
          className="space-y-5 outline-none"
        >
          <A55ReportTab
            reports={a55Reports}
            onChange={setA55Reports}
            blockages={blockages}
            permits={permits}
          />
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