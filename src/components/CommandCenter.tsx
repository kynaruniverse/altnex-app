"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Home,
  Layers,
  AlertTriangle,
  Users,
  CheckCircle2,
  Map as MapIcon,
  GitBranch,
  ListChecks,
  Sparkles,
  TrendingUp,
  PieChart,
  Activity,
  RefreshCw,
  Download,
  Trash2,
  ArrowRight,
} from "lucide-react";
import {
  loadStore,
  clearAllSnapshots,
  staleness,
  StoreSchema,
  syncStoreFromSupabase,
  saveThpSnapshot,
} from "@/lib/store";
import { generateBriefing } from "@/lib/briefing";
import { generateMetricsCSV, downloadCSV } from "@/lib/powerbi";
import BriefingCard from "./BriefingCard";
import CopilotChat from "./CopilotChat";

export default function CommandCenter() {
  const [store, setStore] = useState<StoreSchema>({ thp: null, otdr: null, permits: null });
  const [refreshedAt, setRefreshedAt] = useState<Date>(() => new Date());
  const [mounted, setMounted] = useState(false);
  const [spendInput, setSpendInput] = useState<string>("");

  useEffect(() => {
    if (store.thp?.total_spend_gbp !== undefined) {
      setSpendInput(String(store.thp.total_spend_gbp));
    }
  }, [store.thp?.total_spend_gbp]);

  function saveSpend() {
    if (!store.thp) return;
    const value = spendInput === "" ? undefined : Number(spendInput);
    if (value !== undefined && (!Number.isFinite(value) || value < 0)) return;
    saveThpSnapshot({
      ...store.thp,
      total_spend_gbp: value,
      last_updated: new Date().toISOString(),
    });
    refresh();
  }

  function refresh() {
    setStore(loadStore());
    setRefreshedAt(new Date());
  }

  useEffect(() => {
    refresh();
    setMounted(true);
    void syncStoreFromSupabase().then((r) => {
      if (r.ok) refresh();
    });
    const handler = (e: StorageEvent) => {
      if (e.key?.startsWith("altnex.")) refresh();
    };
    window.addEventListener("storage", handler);
    return () => window.removeEventListener("storage", handler);
  }, []);

  function handleExport() {
    const csv = generateMetricsCSV(store);
    const ts = new Date().toISOString().split("T")[0];
    downloadCSV(csv, `altnex-metrics-${ts}.csv`);
  }

  function handleClearAll() {
    if (!confirm("Clear all saved module snapshots? This does not delete data on the module pages themselves.")) return;
    clearAllSnapshots();
    refresh();
  }

  const briefing = generateBriefing(store);
  const hasAnyData = store.thp !== null || store.otdr !== null || store.permits !== null;

  // Compliance summary (real S74 charges, FPN fines, non-compliance records)
  const compliance = store.permits
    ? {
        s74Count: store.permits.s74_count ?? 0,
        s74Final: store.permits.s74_final_gbp ?? 0,
        s74Draft: store.permits.s74_draft_gbp ?? 0,
        fpnCount: store.permits.fpn_count ?? 0,
        fpnOpen: store.permits.fpn_open_count ?? 0,
        ncCount: store.permits.nc_count ?? 0,
      }
    : null;
  const complianceTotal = compliance
    ? compliance.s74Count + compliance.fpnCount + compliance.ncCount
    : 0;

  // Mockup KPI values (derived from existing snapshots, no fake live data)
  const homesPassed = store.thp ? store.thp.completed_thp : null;
  const targetThp = store.thp?.target_thp ?? 700;
  const liveBuilds = store.permits?.total_permits ?? null;

  const blockersCount = store.permits || store.otdr
    ? (store.permits?.critical ?? 0) +
      (store.permits?.blockages_overdue_a55b ?? 0) +
      (store.otdr?.files_failed ?? 0) +
      (compliance?.fpnOpen ?? 0)
    : null;

  const completionRate = store.thp ? store.thp.percent_complete : null;

  const permitsCard = store.permits
    ? {
        label: "Permit Risk",
        value:
          store.permits.critical > 0
            ? `${store.permits.critical} critical`
            : store.permits.high > 0
            ? `${store.permits.high} high`
            : "Clean",
        sub:
          complianceTotal > 0
            ? `${store.permits.total_permits} permits tracked · ${complianceTotal} compliance`
            : `${store.permits.total_permits} permits tracked`,
        tone:
          store.permits.critical > 0
            ? "danger"
            : store.permits.high > 0 || complianceTotal > 0
            ? "warn"
            : "ok",
      }
    : { label: "Permit Risk", value: "-", sub: "Upload Street Manager CSV", tone: "neutral" };

  const exposureCard =
    store.permits && store.permits.total_exposure > 0
      ? {
          label: "S74 Exposure",
          value: `£${store.permits.total_exposure.toLocaleString()}`,
          sub: `+£${store.permits.daily_burn.toLocaleString()}/day`,
          tone: "danger",
        }
      : {
          label: "S74 Exposure",
          value: "£0",
          sub: store.permits ? "No overrun" : "No permit data",
          tone: store.permits ? "ok" : "neutral",
        };

  const insights = buildAssistantInsights(store, compliance, blockersCount);

  const suggestedActions = buildSuggestedActions(store);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-start flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">FTTP Delivery Dashboard</h1>
          <p className="text-sm text-neutral-400 mt-1">
            Plan, build and deliver fibre networks with AI-powered project management
            {mounted ? ` · refreshed ${refreshedAt.toLocaleTimeString("en-GB")}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden sm:flex items-center gap-2 bg-neutral-900 border border-neutral-800 rounded px-3 py-1.5 text-xs">
            <span className="text-neutral-500">Project area</span>
            <span className="text-neutral-200 font-medium">Current project</span>
          </div>
          <div className="hidden sm:flex items-center gap-2 bg-neutral-900 border border-neutral-800 rounded px-3 py-1.5 text-xs">
            <span className="text-neutral-500">Period</span>
            <span className="text-neutral-200 font-medium">Current sprint</span>
          </div>
          <button
            onClick={refresh}
            className="bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 px-3 py-1.5 rounded text-sm flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            onClick={handleExport}
            disabled={!hasAnyData}
            className="bg-gold hover:bg-amber-400 text-neutral-950 disabled:opacity-40 px-3 py-1.5 rounded text-sm font-medium flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          {hasAnyData && (
            <button
              onClick={handleClearAll}
              className="bg-neutral-900 hover:bg-red-950/60 border border-neutral-800 px-3 py-1.5 rounded text-sm flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear All
            </button>
          )}
        </div>
      </div>

      {/* Empty onboarding */}
      {!hasAnyData && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-8 text-center">
          <div className="text-4xl mb-3">🎯</div>
          <h2 className="text-lg font-semibold mb-2">Get started</h2>
          <p className="text-sm text-neutral-400 mb-5 max-w-lg mx-auto">
            The Dashboard aggregates data from all ALTNEX modules. Upload data to at least one module first:
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/thp" className="bg-gold hover:bg-amber-400 text-neutral-950 font-medium px-4 py-2 rounded text-sm">
              THP Progress →
            </Link>
            <Link href="/otdr-auditor" className="bg-neutral-800 hover:bg-neutral-700 px-4 py-2 rounded text-sm">
              OTDR Audit →
            </Link>
            <Link href="/permit-sentinel" className="bg-neutral-800 hover:bg-neutral-700 px-4 py-2 rounded text-sm">
              Permit Sentinel →
            </Link>
          </div>
        </div>
      )}

      {hasAnyData && (
        <>
          {/* Top KPI row (5 cards matching mockup) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <KpiCard
              icon={<Home className="w-4 h-4 text-gold" />}
              label="Homes Passed"
              value={homesPassed !== null ? homesPassed.toLocaleString() : "-"}
              sub={store.thp ? `of ${targetThp.toLocaleString()} target` : "Upload QGIS on THP"}
              tone={store.thp ? "ok" : "neutral"}
            />
            <KpiCard
              icon={<Layers className="w-4 h-4 text-gold" />}
              label="Live Builds"
              value={liveBuilds !== null ? liveBuilds.toLocaleString() : "-"}
              sub={store.permits ? `${liveBuilds} permits tracked` : "No permit data"}
              tone={store.permits ? "ok" : "neutral"}
            />
            <KpiCard
              icon={<AlertTriangle className="w-4 h-4 text-amber-400" />}
              label="Blockers"
              value={blockersCount !== null ? blockersCount.toLocaleString() : "-"}
              sub={
                blockersCount !== null && blockersCount > 0
                  ? "Critical permits, A55b, OTDR, FPN"
                  : blockersCount === 0
                  ? "No active blockers"
                  : "Waiting for module data"
              }
              tone={blockersCount && blockersCount > 0 ? "danger" : blockersCount === 0 ? "ok" : "neutral"}
            />
            <KpiCard
              icon={<Users className="w-4 h-4 text-gold" />}
              label="Teams Active"
              value="-"
              sub="Roster coming Base 2"
              tone="neutral"
            />
            <KpiCard
              icon={<CheckCircle2 className="w-4 h-4 text-gold" />}
              label="Completion Rate"
              value={completionRate !== null ? `${completionRate.toFixed(0)}%` : "-"}
              sub={store.thp ? (store.thp.on_track ? "On Track" : "At Risk") : "No THP data"}
              tone={store.thp ? (store.thp.on_track ? "ok" : "warn") : "neutral"}
            />
          </div>

          {/* Compliance + Permit Risk strip */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard
              label={permitsCard.label}
              value={permitsCard.value}
              sub={permitsCard.sub}
              tone={permitsCard.tone}
            />
            <KpiCard
              label={exposureCard.label}
              value={exposureCard.value}
              sub={exposureCard.sub}
              tone={exposureCard.tone}
            />
            {compliance && compliance.s74Count > 0 && (
              <KpiCard
                label="Section 74 actuals"
                value={`${compliance.s74Count} charges`}
                sub={
                  compliance.s74Final > 0
                    ? `£${compliance.s74Final.toLocaleString()} final${compliance.s74Draft > 0 ? ` · £${compliance.s74Draft.toLocaleString()} draft` : ""}`
                    : compliance.s74Draft > 0
                    ? `£${compliance.s74Draft.toLocaleString()} draft`
                    : "No amounts recorded"
                }
                tone={compliance.s74Final > 0 ? "danger" : compliance.s74Draft > 0 ? "warn" : "neutral"}
              />
            )}
            {compliance && (compliance.fpnCount > 0 || compliance.ncCount > 0) && (
              <KpiCard
                label="FPN & Non-compliance"
                value={`${compliance.fpnCount} FPN · ${compliance.ncCount} NC`}
                sub={
                  compliance.fpnOpen > 0
                    ? `${compliance.fpnOpen} FPN open`
                    : compliance.fpnCount > 0
                    ? "No FPN open"
                    : `${compliance.ncCount} NC records`
                }
                tone={compliance.fpnOpen > 0 ? "warn" : "neutral"}
              />
            )}
          </div>

          {/* Main Dashboard grid (mockup layout) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left 8 cols */}
            <div className="lg:col-span-8 space-y-4">
              {/* Project Overview / Map placeholder */}
              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
                <div className="flex justify-between items-center mb-3">
                  <div>
                    <h2 className="font-semibold flex items-center gap-2">
                      <MapIcon className="w-4 h-4 text-gold" />
                      Project Overview
                    </h2>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      FTTP rollout progress, live build areas and network footprint
                    </p>
                  </div>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-neutral-800 border border-neutral-700 text-neutral-300">
                    Build status
                  </span>
                </div>
                <div className="bg-neutral-950 border border-neutral-800 rounded-lg h-56 flex flex-col items-center justify-center text-center p-4">
                  <div className="text-2xl mb-1">🗺️</div>
                  {store.thp ? (
                    <>
                      <div className="text-sm font-medium text-neutral-200">
                        {store.thp.premises?.length
                          ? `${store.thp.premises.length.toLocaleString()} geocoded premises loaded`
                          : `${store.thp.streets.length} streets · ${store.thp.polygons.length} polygons loaded`}
                      </div>
                      <p className="text-xs text-neutral-500 mt-1 max-w-md">
                        Interactive Leaflet map + GPKG layer plot (premises, chambers, fibre cable, blockages) lands in Base 2.
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="text-sm font-medium text-neutral-300">No QGIS geometry loaded yet</div>
                      <p className="text-xs text-neutral-500 mt-1 max-w-md">
                        Upload QGIS on THP Progress (or wait for GPKG parser in Base 2) to preview network layers here.
                      </p>
                    </>
                  )}
                </div>
              </div>

              {/* Rollout Pipeline */}
              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
                <div className="flex justify-between items-center mb-3">
                  <div>
                    <h2 className="font-semibold flex items-center gap-2">
                      <GitBranch className="w-4 h-4 text-gold" />
                      Rollout Pipeline
                    </h2>
                    <p className="text-xs text-neutral-500 mt-0.5">End-to-end FTTP delivery lifecycle</p>
                  </div>
                  <span className="text-[11px] text-neutral-500">Stages configurable in Base 2</span>
                </div>
                <div className="grid grid-cols-5 gap-2 text-center text-xs">
                  {["Plan", "Design", "Build", "Test", "Activate"].map((stage, idx) => {
                    const active = idx === 2;
                    return (
                      <div
                        key={stage}
                        className={`rounded-lg border p-2 ${
                          active
                            ? "border-gold/60 bg-gold/10 text-gold"
                            : "border-neutral-800 bg-neutral-950 text-neutral-400"
                        }`}
                      >
                        <div className="font-medium">{stage}</div>
                        <div className="text-[10px] mt-0.5 opacity-80">
                          {active ? (store.thp ? `${store.thp.percent_complete.toFixed(0)}%` : "In progress") : "Scheduled"}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-3">
                  <div className="flex justify-between text-xs text-neutral-400 mb-1">
                    <span>Build phase progress</span>
                    <span>{store.thp ? `${store.thp.percent_complete.toFixed(1)}%` : "No THP data"}</span>
                  </div>
                  <div className="h-2 rounded-full bg-neutral-800 overflow-hidden">
                    <div
                      className="h-full bg-gold rounded-full transition-all"
                      style={{ width: `${Math.min(100, Math.max(0, store.thp?.percent_complete ?? 0))}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Tasks & Jobs placeholder */}
              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
                <div className="flex justify-between items-center mb-3">
                  <h2 className="font-semibold flex items-center gap-2">
                    <ListChecks className="w-4 h-4 text-gold" />
                    Tasks & Jobs
                  </h2>
                  <span className="text-[11px] text-neutral-500">Module coming Base 2</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="text-neutral-500 border-b border-neutral-800">
                      <tr>
                        <th className="text-left py-2">Project</th>
                        <th className="text-left py-2">Area</th>
                        <th className="text-left py-2">Owner</th>
                        <th className="text-left py-2">Due date</th>
                        <th className="text-left py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-neutral-500">
                          No tasks yet. Tasks & Jobs with owner, due date and status arrives in Base 2.
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Morning Brief */}
              <BriefingCard briefing={briefing} />
            </div>

            {/* Right 4 cols */}
            <div className="lg:col-span-4 space-y-4">
              {/* AI Assistant panel */}
              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-gold" />
                    AI Assistant
                  </h2>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-gold/15 text-gold border border-gold/30">
                    Beta
                  </span>
                </div>
                <p className="text-xs text-neutral-400">
                  {briefing.headline}. Here are today&apos;s key insights and suggested actions.
                </p>
                <ul className="space-y-1.5 text-xs text-neutral-300">
                  {insights.map((line, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-gold mt-0.5">▸</span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
                {suggestedActions.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] uppercase tracking-wider text-neutral-500">
                      Suggested actions
                    </div>
                    {suggestedActions.map((a, i) => (
                      <Link
                        key={i}
                        href={a.href}
                        className="flex items-center justify-between text-xs bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 rounded px-3 py-2 text-neutral-200"
                      >
                        <span>{a.label}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-neutral-500" />
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* Co-Pilot chat (keeps /help and interactive assistant) */}
              <CopilotChat store={store} />

              {/* Active Alerts */}
              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
                <h2 className="font-semibold mb-3 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-gold" />
                  Active Alerts
                </h2>
                {store.permits && store.permits.alerts.length > 0 ? (
                  <div className="space-y-2 max-h-[320px] overflow-y-auto">
                    {store.permits.alerts.slice(0, 10).map((a, i) => (
                      <div
                        key={i}
                        className={`border rounded p-2 text-xs ${
                          a.severity === "CRITICAL"
                            ? "border-red-800 bg-red-950/30"
                            : a.severity === "HIGH"
                            ? "border-amber-800 bg-amber-950/30"
                            : "border-yellow-800 bg-yellow-950/30"
                        }`}
                      >
                        <div className="font-medium">
                          {a.severity === "CRITICAL" ? "🔴" : a.severity === "HIGH" ? "🟠" : "🟡"} {a.title}
                        </div>
                        <div className="text-neutral-300 mt-1">{a.message}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-sm text-neutral-500">
                    {store.permits ? "No active permit alerts." : "No permit data uploaded."}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bottom analytics row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Rollout Progress chart placeholder */}
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
              <h2 className="font-semibold flex items-center gap-2 mb-1">
                <TrendingUp className="w-4 h-4 text-gold" />
                Rollout Progress
              </h2>
              <p className="text-xs text-neutral-500 mb-3">
                Snapshot history line chart (deltas vs prior 30 days) coming in Base 2
              </p>
              <div className="h-32 bg-neutral-950 border border-neutral-800 rounded-lg flex items-center justify-center text-xs text-neutral-500">
                {store.thp
                  ? `Current: ${store.thp.completed_thp} / ${store.thp.target_thp} THP (${store.thp.percent_complete.toFixed(1)}%)`
                  : "Upload THP data to start history"}
              </div>
            </div>

            {/* Resource Allocation donut placeholder */}
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
              <h2 className="font-semibold flex items-center gap-2 mb-1">
                <PieChart className="w-4 h-4 text-gold" />
                Resource Allocation
              </h2>
              <p className="text-xs text-neutral-500 mb-3">
                Teams / crews by function (Build, Survey, Design, Test) in Base 2 & 3
              </p>
              <div className="h-32 bg-neutral-950 border border-neutral-800 rounded-lg flex items-center justify-center text-xs text-neutral-500">
                Add team roster in Settings (Base 2) or assign crews to work packages (Base 3)
              </div>
            </div>

            {/* Financials & Velocity */}
            {store.thp ? (
              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 space-y-3">
                <h2 className="font-semibold">💷 Financials & Velocity</h2>
                <div>
                  <div className="text-xs text-neutral-400 mb-1">Total Spend (£)</div>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      value={spendInput}
                      onChange={(e) => setSpendInput(e.target.value)}
                      placeholder="e.g. 125000"
                      className="flex-1 min-w-0 bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm"
                    />
                    <button
                      onClick={saveSpend}
                      className="bg-gold hover:bg-amber-400 text-neutral-950 font-medium px-3 py-1.5 rounded text-sm whitespace-nowrap"
                    >
                      Save
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-neutral-950 rounded p-2 border border-neutral-800">
                    <div className="text-xs text-neutral-500">CPPP</div>
                    <div className="text-base font-medium">
                      {store.thp.total_spend_gbp !== undefined && store.thp.completed_thp > 0
                        ? `£${(store.thp.total_spend_gbp / store.thp.completed_thp).toLocaleString("en-GB", { maximumFractionDigits: 2 })}`
                        : "-"}
                    </div>
                  </div>
                  <div className="bg-neutral-950 rounded p-2 border border-neutral-800">
                    <div className="text-xs text-neutral-500">Daily Meterage</div>
                    <div className="text-base font-medium">
                      {store.otdr?.total_length_m !== undefined && store.thp.days_elapsed > 0
                        ? `${(store.otdr.total_length_m / store.thp.days_elapsed).toFixed(1)} m/day`
                        : "-"}
                    </div>
                  </div>
                </div>
                <div className="text-xs text-neutral-400">
                  Gang defect rate:{" "}
                  <span className="font-medium text-neutral-200">
                    {store.otdr && store.otdr.files_audited > 0
                      ? `${((store.otdr.files_failed / store.otdr.files_audited) * 100).toFixed(1)}%`
                      : "-"}
                  </span>
                </div>
              </div>
            ) : (
              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
                <h2 className="font-semibold mb-1">💷 Financials & Velocity</h2>
                <p className="text-xs text-neutral-500 mb-3">
                  CPPP, daily meterage and gang defect rate
                </p>
                <div className="h-32 bg-neutral-950 border border-neutral-800 rounded-lg flex items-center justify-center text-xs text-neutral-500">
                  Upload QGIS on THP Progress to enable financial metrics
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Module health */}
      <details className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
        <summary className="font-semibold cursor-pointer">🔌 Module Health</summary>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mt-3">
          <HealthRow label="THP Progress" snapshot={store.thp} href="/thp" />
          <HealthRow label="OTDR Audit" snapshot={store.otdr} href="/otdr-auditor" />
          <HealthRow label="Permits" snapshot={store.permits} href="/permit-sentinel" />
        </div>
      </details>
    </div>
  );
}

function KpiCard({
  icon,
  label,
  value,
  sub,
  tone,
}: {
  icon?: React.ReactNode;
  label: string;
  value: string;
  sub: string;
  tone: string;
}) {
  const styles: Record<string, string> = {
    ok: "border-neutral-800 bg-neutral-900",
    warn: "border-amber-800/70 bg-amber-950/15",
    danger: "border-red-800/70 bg-red-950/15",
    neutral: "border-neutral-800 bg-neutral-900",
  };
  return (
    <div className={`border rounded-xl p-3.5 ${styles[tone] ?? styles.neutral}`}>
      <div className="flex items-center gap-2 text-xs text-neutral-400 uppercase tracking-wide">
        {icon}
        <span>{label}</span>
      </div>
      <div className="text-2xl font-bold mt-1.5">{value}</div>
      <div className="text-xs text-neutral-400 mt-1">{sub}</div>
    </div>
  );
}

function HealthRow({
  label,
  snapshot,
  href,
}: {
  label: string;
  snapshot: { last_updated: string } | null;
  href: string;
}) {
  if (!snapshot) {
    return (
      <div className="flex items-center justify-between text-sm border border-neutral-800 rounded p-2">
        <span className="text-neutral-500">{label}</span>
        <Link href={href} className="text-xs text-gold hover:text-amber-300">
          Upload →
        </Link>
      </div>
    );
  }
  const s = staleness(snapshot.last_updated);
  return (
    <div
      className={`flex items-center justify-between text-sm border rounded p-2 ${
        s.is_stale ? "border-amber-800 bg-amber-950/20" : "border-green-800 bg-green-950/20"
      }`}
    >
      <span>{label}</span>
      <span className={`text-xs ${s.is_stale ? "text-amber-300" : "text-green-300"}`}>
        {s.is_stale ? "⚠️ " : "✓ "}
        {s.label}
      </span>
    </div>
  );
}

function buildAssistantInsights(
  store: StoreSchema,
  compliance: {
    s74Count: number;
    s74Final: number;
    s74Draft: number;
    fpnCount: number;
    fpnOpen: number;
    ncCount: number;
  } | null,
  blockersCount: number | null
): string[] {
  const lines: string[] = [];

  if (store.thp) {
    lines.push(
      `THP pace: ${store.thp.completed_thp}/${store.thp.target_thp} (${store.thp.percent_complete.toFixed(1)}%) · ${
        store.thp.on_track ? "on track" : "at risk"
      }`
    );
  } else {
    lines.push("No THP data uploaded yet.");
  }

  if (store.permits) {
    lines.push(
      `Permits: ${store.permits.total_permits} tracked · ${blockersCount ?? 0} blocker(s) across permits / A55b / OTDR`
    );
  }

  if (compliance && (compliance.s74Count > 0 || compliance.fpnCount > 0 || compliance.ncCount > 0)) {
    const parts: string[] = [];
    if (compliance.s74Count > 0) {
      parts.push(`${compliance.s74Count} S74${compliance.s74Final > 0 ? ` (£${compliance.s74Final.toLocaleString()} final)` : ""}`);
    }
    if (compliance.fpnCount > 0) parts.push(`${compliance.fpnCount} FPN${compliance.fpnOpen > 0 ? ` (${compliance.fpnOpen} open)` : ""}`);
    if (compliance.ncCount > 0) parts.push(`${compliance.ncCount} NC`);
    lines.push(`Compliance: ${parts.join(" · ")}`);
  }

  if (store.otdr) {
    lines.push(
      `OTDR: ${store.otdr.files_audited} audited · ${store.otdr.files_failed} failed`
    );
  }

  return lines.slice(0, 4);
}

function buildSuggestedActions(store: StoreSchema): Array<{ label: string; href: string }> {
  const actions: Array<{ label: string; href: string }> = [];

  if (store.permits && store.permits.critical > 0) {
    actions.push({
      label: `Resolve ${store.permits.critical} critical permit overrun(s)`,
      href: "/permit-sentinel",
    });
  }
  if (store.permits && store.permits.blockages_overdue_a55b > 0) {
    actions.push({
      label: `Submit ${store.permits.blockages_overdue_a55b} overdue A55b pack(s)`,
      href: "/permit-sentinel",
    });
  }
  if (store.otdr && store.otdr.files_failed > 0) {
    actions.push({
      label: `Resolve ${store.otdr.files_failed} OTDR failure(s) to unlock AfP`,
      href: "/otdr-auditor",
    });
  }
  if (store.thp && !store.thp.on_track) {
    actions.push({
      label: "Review THP pace and sprint overrides",
      href: "/thp",
    });
  }
  if (actions.length === 0) {
    actions.push({ label: "Open Permit Sentinel", href: "/permit-sentinel" });
    actions.push({ label: "Open THP Progress", href: "/thp" });
  }

  return actions.slice(0, 3);
}