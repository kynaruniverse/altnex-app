"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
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
  Clock,
  RefreshCw,
  Download,
  Trash2,
  ArrowRight,
  Save,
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
import {
  fetchSnapshotHistory,
  type CloudHistoryRow,
} from "@/lib/supabaseSync";
import {
  deltaPercent,
  findBaseline,
  rolloutProgressSeries,
  activityFeed,
  type Delta,
  type RolloutPoint,
} from "@/lib/deriveKpis";
import { downloadBackup } from "@/lib/backup";
import { loadWorkspaceConfig, WorkspaceConfig, DEFAULT_WORKSPACE_CONFIG } from "@/lib/workspace";
import { loadTasks, TaskItem } from "@/lib/tasks";
import {
  loadWorkPackages,
  loadDailyProgress,
  summariseProgress24h,
  WorkPackage,
  DailyProgress,
} from "@/lib/workPackages";
import BriefingCard from "./BriefingCard";
import CopilotChat from "./CopilotChat";

const MapPanel = dynamic(() => import("./MapPanel"), { ssr: false });

export default function CommandCenter() {
  const [store, setStore] = useState<StoreSchema>({ thp: null, otdr: null, permits: null });
  const [history, setHistory] = useState<CloudHistoryRow[]>([]);
  const [refreshedAt, setRefreshedAt] = useState<Date>(() => new Date());
  const [mounted, setMounted] = useState(false);
  const [spendInput, setSpendInput] = useState<string>("");
  const [wsCfg, setWsCfg] = useState<WorkspaceConfig>(DEFAULT_WORKSPACE_CONFIG);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [wps, setWps] = useState<WorkPackage[]>([]);
  const [dpEntries, setDpEntries] = useState<DailyProgress[]>([]);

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
    setWsCfg(loadWorkspaceConfig());
    setTasks(loadTasks());
    setWps(loadWorkPackages());
    setDpEntries(loadDailyProgress());
    setRefreshedAt(new Date());
  }

  function refreshHistory() {
    void fetchSnapshotHistory().then((rows) => {
      if (rows) setHistory(rows);
    });
  }

  useEffect(() => {
    refresh();
    setMounted(true);
    void syncStoreFromSupabase().then((r) => {
      if (r.ok) refresh();
    });
    refreshHistory();
    const handler = (e: StorageEvent) => {
      if (e.key?.startsWith("altnex.")) refresh();
    };
    window.addEventListener("storage", handler);
    return () => window.removeEventListener("storage", handler);
  }, []);

  function handleRefresh() {
    refresh();
    refreshHistory();
  }

  function handleExport() {
    const csv = generateMetricsCSV(store);
    const ts = new Date().toISOString().split("T")[0];
    downloadCSV(csv, `altnex-metrics-${ts}.csv`);
  }

  function handleBackup() {
    downloadBackup(store, history);
  }

  function handleClearAll() {
    if (!confirm("Clear all saved module snapshots? This does not delete data on the module pages themselves.")) return;
    clearAllSnapshots();
    refresh();
  }

  const briefing = generateBriefing(store);
  const hasAnyData = store.thp !== null || store.otdr !== null || store.permits !== null;

  // Compliance summary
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

  // KPI values
  const homesPassed = store.thp ? store.thp.completed_thp : null;
  const sectorTarget = wsCfg.sectorTargetThp || wsCfg.projectTargetThp || 700;
  const targetThp = store.thp?.target_thp ?? sectorTarget;
  const teamsCount = wsCfg.teams.length;

  const progress24h = summariseProgress24h(dpEntries, wps);
  const remainingThp = store.thp ? Math.max(0, store.thp.target_thp - store.thp.completed_thp) : null;
  const plannedIndicator = (() => {
    if (remainingThp === null || remainingThp === 0) return { label: "No remaining target", tone: "neutral" as const };
    if (progress24h.plannedOpenThp === 0) return { label: "No open work packages", tone: "warn" as const };
    if (progress24h.plannedOpenThp >= remainingThp) return { label: "Plan covers target", tone: "ok" as const };
    if (progress24h.plannedOpenThp >= remainingThp * 0.7) return { label: `Short by ${remainingThp - progress24h.plannedOpenThp} THP`, tone: "warn" as const };
    return { label: `Gap ${remainingThp - progress24h.plannedOpenThp} THP`, tone: "danger" as const };
  })();
  const liveBuilds = store.permits?.total_permits ?? null;
  const blockersCount = store.permits || store.otdr
    ? (store.permits?.critical ?? 0) +
      (store.permits?.blockages_overdue_a55b ?? 0) +
      (store.otdr?.files_failed ?? 0) +
      (compliance?.fpnOpen ?? 0)
    : null;
  const completionRate = store.thp ? store.thp.percent_complete : null;

  // Deltas vs baseline (uses THP and Permits history)
  const baselineThp = findBaseline(history, "thp");
  const baselinePermits = findBaseline(history, "permits");
  const homesDelta = deltaPercent(
    homesPassed,
    baselineThp ? Number((baselineThp.data as { completed_thp?: unknown })?.completed_thp ?? 0) || null : null
  );
  const completionDelta = deltaPercent(
    completionRate,
    baselineThp ? Number((baselineThp.data as { percent_complete?: unknown })?.percent_complete ?? 0) || null : null
  );
  const liveBuildsDelta = deltaPercent(
    liveBuilds,
    baselinePermits ? Number((baselinePermits.data as { total_permits?: unknown })?.total_permits ?? 0) || null : null
  );

  const rolloutSeries = rolloutProgressSeries(history);
  const feed = activityFeed(history);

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

  const s74ActualHeadline = compliance
    ? compliance.s74Final > 0
      ? { value: compliance.s74Final, kind: "final" as const }
      : compliance.s74Draft > 0
      ? { value: compliance.s74Draft, kind: "draft" as const }
      : null
    : null;

  const estimateExposure = store.permits?.total_exposure ?? 0;
  const dailyBurn = store.permits?.daily_burn ?? 0;

  const exposureCard = s74ActualHeadline
    ? {
        label: "S74 Exposure",
        value: `£${s74ActualHeadline.value.toLocaleString()}`,
        sub:
          `${s74ActualHeadline.kind === "final" ? "actual final" : "actual draft"}` +
          (estimateExposure > 0 ? ` · est £${estimateExposure.toLocaleString()}` : "") +
          (dailyBurn > 0 ? ` · +£${dailyBurn.toLocaleString()}/day` : ""),
        tone: "danger",
      }
    : store.permits && estimateExposure > 0
    ? {
        label: "S74 Exposure",
        value: `£${estimateExposure.toLocaleString()}`,
        sub: `estimated · +£${dailyBurn.toLocaleString()}/day`,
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
            onClick={handleRefresh}
            className="bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 px-3 py-1.5 rounded text-sm flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            onClick={handleBackup}
            disabled={!hasAnyData && history.length === 0}
            className="bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 disabled:opacity-40 px-3 py-1.5 rounded text-sm flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            Backup JSON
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
          {/* Top 5 KPI cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <KpiCard
              icon={<Home className="w-4 h-4 text-gold" />}
              label="Homes Passed"
              value={homesPassed !== null ? homesPassed.toLocaleString() : "-"}
              sub={store.thp ? `of ${sectorTarget.toLocaleString()} sector target (${wsCfg.projectTargetThp.toLocaleString()} project)` : "Upload QGIS on THP"}
              tone={store.thp ? "ok" : "neutral"}
              delta={homesDelta}
              deltaGoodWhenUp
            />
            <KpiCard
              icon={<Layers className="w-4 h-4 text-gold" />}
              label="Live Builds"
              value={liveBuilds !== null ? liveBuilds.toLocaleString() : "-"}
              sub={store.permits ? `${liveBuilds} permit records` : "No permit data"}
              tone={store.permits ? "ok" : "neutral"}
              delta={liveBuildsDelta}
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
              value={teamsCount > 0 ? teamsCount.toString() : "-"}
              sub={teamsCount > 0 ? `${wsCfg.areaName} roster` : "Add roster in Settings"}
              tone={teamsCount > 0 ? "ok" : "neutral"}
            />
            <KpiCard
              icon={<CheckCircle2 className="w-4 h-4 text-gold" />}
              label="Completion Rate"
              value={completionRate !== null ? `${completionRate.toFixed(0)}%` : "-"}
              sub={store.thp ? (store.thp.on_track ? "On Track" : "At Risk") : "No THP data"}
              tone={store.thp ? (store.thp.on_track ? "ok" : "warn") : "neutral"}
              delta={completionDelta}
              deltaGoodWhenUp
            />
          </div>

          {/* Compliance + Permit Risk strip */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard label={permitsCard.label} value={permitsCard.value} sub={permitsCard.sub} tone={permitsCard.tone} />
            <KpiCard label={exposureCard.label} value={exposureCard.value} sub={exposureCard.sub} tone={exposureCard.tone} />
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

          {/* Main grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left */}
            <div className="lg:col-span-8 space-y-4">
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
                  <Link href="/build-plan" className="text-[11px] px-2 py-0.5 rounded bg-neutral-800 border border-neutral-700 text-neutral-300 hover:text-gold">
                    Import GPKG →
                  </Link>
                </div>
                <MapPanel heightClass="h-72" />
              </div>

              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
                <div className="flex justify-between items-center mb-3">
                  <div>
                    <h2 className="font-semibold flex items-center gap-2">
                      <GitBranch className="w-4 h-4 text-gold" />
                      Rollout Pipeline
                    </h2>
                    <p className="text-xs text-neutral-500 mt-0.5">End-to-end FTTP delivery lifecycle</p>
                  </div>
                  <span className="text-[11px] text-neutral-500">Stages configurable in pass 2</span>
                </div>
                <div className="grid grid-cols-5 gap-2 text-center text-xs">
                  {([
                    { label: "Plan", key: "plan" as const },
                    { label: "Design", key: "design" as const },
                    { label: "Build", key: "build" as const },
                    { label: "Test", key: "test" as const },
                    { label: "Activate", key: "activate" as const },
                  ]).map((stage, idx) => {
                    const active = idx === 2;
                    const dateVal = wsCfg.stages[stage.key];
                    return (
                      <div
                        key={stage.label}
                        className={`rounded-lg border p-2 ${
                          active
                            ? "border-gold/60 bg-gold/10 text-gold"
                            : "border-neutral-800 bg-neutral-950 text-neutral-400"
                        }`}
                      >
                        <div className="font-medium">{stage.label}</div>
                        <div className="text-[10px] mt-0.5 opacity-80">
                          {dateVal ? dateVal.slice(5) : active ? (store.thp ? `${store.thp.percent_complete.toFixed(0)}%` : "In progress") : "Scheduled"}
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

              {/* 24h Works Overview */}
              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
                <div className="flex justify-between items-center mb-3">
                  <h2 className="font-semibold flex items-center gap-2">
                    <Clock className="w-4 h-4 text-gold" />
                    24h Works Overview
                  </h2>
                  <Link href="/jobs" className="text-[11px] text-gold hover:text-amber-300">
                    Manage packages →
                  </Link>
                </div>
                <div className="grid grid-cols-3 gap-2 mb-3">
                  <div className="bg-neutral-950 border border-neutral-800 rounded p-2 text-center">
                    <div className="text-lg font-bold">{progress24h.premises}</div>
                    <div className="text-[10px] uppercase text-neutral-500">Premises done</div>
                  </div>
                  <div className="bg-neutral-950 border border-neutral-800 rounded p-2 text-center">
                    <div className="text-lg font-bold">{progress24h.activeWps}</div>
                    <div className="text-[10px] uppercase text-neutral-500">Active WPs</div>
                  </div>
                  <div className={`bg-neutral-950 border rounded p-2 text-center ${progress24h.blockedWps > 0 ? "border-red-800" : "border-neutral-800"}`}>
                    <div className={`text-lg font-bold ${progress24h.blockedWps > 0 ? "text-red-400" : ""}`}>{progress24h.blockedWps}</div>
                    <div className="text-[10px] uppercase text-neutral-500">Blocked WPs</div>
                  </div>
                </div>
                {remainingThp !== null ? (
                  <div className="text-xs space-y-1">
                    <div className="flex justify-between text-neutral-400">
                      <span>Planned open work</span>
                      <span className="text-neutral-200">{progress24h.plannedOpenThp} THP across {progress24h.totalOpenWps} WP{progress24h.totalOpenWps === 1 ? "" : "s"}</span>
                    </div>
                    <div className="flex justify-between text-neutral-400">
                      <span>Remaining to hit target</span>
                      <span className="text-neutral-200">{remainingThp} THP</span>
                    </div>
                    <div
                      className={`mt-1 px-2 py-1.5 rounded border text-[11px] font-medium ${
                        plannedIndicator.tone === "ok"
                          ? "border-green-800 bg-green-950/20 text-green-300"
                          : plannedIndicator.tone === "warn"
                          ? "border-amber-800 bg-amber-950/20 text-amber-300"
                          : plannedIndicator.tone === "danger"
                          ? "border-red-800 bg-red-950/20 text-red-300"
                          : "border-neutral-800 bg-neutral-950 text-neutral-400"
                      }`}
                    >
                      {plannedIndicator.label}
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-neutral-500">
                    Upload THP data on THP Progress to compare planned work against target.
                  </div>
                )}
              </div>

              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
                <div className="flex justify-between items-center mb-3">
                  <h2 className="font-semibold flex items-center gap-2">
                    <ListChecks className="w-4 h-4 text-gold" />
                    Tasks & Jobs
                  </h2>
                  <Link href="/jobs" className="text-[11px] text-gold hover:text-amber-300">Manage tasks →</Link>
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
                      {tasks.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-neutral-500">
                            No tasks yet. Open Work Packages to add tasks or load samples.
                          </td>
                        </tr>
                      ) : (
                        tasks.slice(0, 5).map((t) => (
                          <tr key={t.id} className="border-b border-neutral-900">
                            <td className="py-2">{t.project}</td>
                            <td className="py-2">{t.area}</td>
                            <td className="py-2">{t.owner}</td>
                            <td className="py-2">{t.due_date}</td>
                            <td className="py-2">
                              <span className={`text-[10px] px-1.5 py-0.5 rounded border ${
                                t.status === "At risk"
                                  ? "border-red-800 text-red-300"
                                  : t.status === "Complete"
                                  ? "border-green-800 text-green-300"
                                  : t.status === "On track"
                                  ? "border-gold/50 text-gold"
                                  : "border-neutral-700 text-neutral-300"
                              }`}>
                                {t.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <BriefingCard briefing={briefing} />
            </div>

            {/* Right */}
            <div className="lg:col-span-4 space-y-4">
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

              <CopilotChat store={store} />

              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
                <h2 className="font-semibold mb-3 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-gold" />
                  Active Alerts
                </h2>
                {store.permits && store.permits.alerts.length > 0 ? (
                  <div className="space-y-2 max-h-[280px] overflow-y-auto">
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

              {/* Recent Activity (from snapshot history) */}
              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
                <h2 className="font-semibold mb-3 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-gold" />
                  Recent Activity
                </h2>
                {feed.length === 0 ? (
                  <div className="text-sm text-neutral-500">
                    History builds as snapshots are saved. First meaningful change creates a point.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[300px] overflow-y-auto">
                    {feed.map((e, i) => (
                      <div key={i} className="flex items-start gap-2 text-xs">
                        <span
                          className={`mt-1 inline-block w-1.5 h-1.5 rounded-full shrink-0 ${
                            e.severity === "danger"
                              ? "bg-red-400"
                              : e.severity === "warn"
                              ? "bg-amber-400"
                              : "bg-gold"
                          }`}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="text-neutral-200">{e.summary}</div>
                          <div className="text-neutral-500 text-[10px] mt-0.5">
                            {formatRelative(e.time)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bottom analytics */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
              <h2 className="font-semibold flex items-center gap-2 mb-1">
                <TrendingUp className="w-4 h-4 text-gold" />
                Rollout Progress
              </h2>
              <p className="text-xs text-neutral-500 mb-3">
                {rolloutSeries.length >= 2
                  ? `${rolloutSeries.length} history points · latest ${rolloutSeries[rolloutSeries.length - 1].v} THP`
                  : "History builds as THP snapshots are saved"}
              </p>
              {rolloutSeries.length >= 2 ? (
                <RolloutChart points={rolloutSeries} />
              ) : (
                <div className="h-32 bg-neutral-950 border border-neutral-800 rounded-lg flex items-center justify-center text-xs text-neutral-500 px-4 text-center">
                  {store.thp
                    ? `Current: ${store.thp.completed_thp} / ${store.thp.target_thp} THP. Chart appears with 2+ history points.`
                    : "Upload THP data to start history"}
                </div>
              )}
            </div>

            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
              <h2 className="font-semibold flex items-center gap-2 mb-1">
                <PieChart className="w-4 h-4 text-gold" />
                Resource Allocation
              </h2>
              <p className="text-xs text-neutral-500 mb-3">
                Teams / crews by function (Build, Survey, Design, Test) in pass 2
              </p>
              {wsCfg.teams.length > 0 ? (
                <div className="space-y-1.5 text-xs">
                  {Object.entries(
                    wsCfg.teams.reduce<Record<string, number>>((acc, t) => {
                      acc[t.role] = (acc[t.role] ?? 0) + 1;
                      return acc;
                    }, {})
                  ).map(([role, count]) => (
                    <div key={role} className="flex items-center justify-between bg-neutral-950 border border-neutral-800 rounded px-2 py-1.5">
                      <span className="text-neutral-300">{role}</span>
                      <span className="text-gold font-medium">{count} team{count === 1 ? "" : "s"}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="h-32 bg-neutral-950 border border-neutral-800 rounded-lg flex items-center justify-center text-xs text-neutral-500">
                  Add team roster in Settings to populate allocation
                </div>
              )}
            </div>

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

      {/* Module Health */}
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

/* ---------- Subcomponents ---------- */

function KpiCard({
  icon,
  label,
  value,
  sub,
  tone,
  delta,
  deltaGoodWhenUp,
}: {
  icon?: React.ReactNode;
  label: string;
  value: string;
  sub: string;
  tone: string;
  delta?: Delta | null;
  deltaGoodWhenUp?: boolean;
}) {
  const styles: Record<string, string> = {
    ok: "border-neutral-800 bg-neutral-900",
    warn: "border-amber-800/70 bg-amber-950/15",
    danger: "border-red-800/70 bg-red-950/15",
    neutral: "border-neutral-800 bg-neutral-900",
  };
  const deltaColor = !delta
    ? ""
    : delta.direction === "flat"
    ? "text-neutral-500"
    : delta.direction === "up"
    ? deltaGoodWhenUp
      ? "text-green-400"
      : "text-neutral-400"
    : deltaGoodWhenUp
    ? "text-red-400"
    : "text-neutral-400";
  return (
    <div className={`border rounded-xl p-3.5 ${styles[tone] ?? styles.neutral}`}>
      <div className="flex items-center gap-2 text-xs text-neutral-400 uppercase tracking-wide">
        {icon}
        <span>{label}</span>
      </div>
      <div className="text-2xl font-bold mt-1.5">{value}</div>
      <div className="text-xs text-neutral-400 mt-1">{sub}</div>
      {delta && (
        <div className={`text-xs mt-0.5 font-medium ${deltaColor}`}>{delta.label}</div>
      )}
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

function RolloutChart({ points }: { points: RolloutPoint[] }) {
  if (points.length < 2) return null;
  const W = 400;
  const H = 128;
  const PAD = 12;
  const values = points.map((p) => p.v);
  const minV = Math.min(...values);
  const maxV = Math.max(...values);
  const range = Math.max(1, maxV - minV);
  const xs = points.map((_, i) => PAD + (i / (points.length - 1)) * (W - PAD * 2));
  const ys = values.map((v) => H - PAD - ((v - minV) / range) * (H - PAD * 2 - 16));
  const linePath = xs.map((x, i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${ys[i].toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L${xs[xs.length - 1].toFixed(1)},${H - PAD} L${xs[0].toFixed(1)},${H - PAD} Z`;
  const firstT = new Date(points[0].t).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
  const lastT = new Date(points[points.length - 1].t).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
  const firstV = points[0].v;
  const lastV = points[points.length - 1].v;
  return (
    <div>
      <div className="w-full aspect-[400/128]">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full">
          <path d={areaPath} fill="rgba(212,162,78,0.15)" />
          <path d={linePath} fill="none" stroke="#D4A24E" strokeWidth={2} />
          {xs.map((x, i) => (
            <circle key={i} cx={x} cy={ys[i]} r={2.5} fill="#D4A24E" />
          ))}
        </svg>
      </div>
      <div className="flex justify-between text-[10px] text-neutral-500 mt-1">
        <span>{firstT} · {firstV}</span>
        <span>{lastT} · {lastV}</span>
      </div>
    </div>
  );
}

function formatRelative(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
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
    lines.push(`OTDR: ${store.otdr.files_audited} audited · ${store.otdr.files_failed} failed`);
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
    actions.push({ label: "Review THP pace and sprint overrides", href: "/thp" });
  }
  if (actions.length === 0) {
    actions.push({ label: "Open Permit Sentinel", href: "/permit-sentinel" });
    actions.push({ label: "Open THP Progress", href: "/thp" });
  }
  return actions.slice(0, 3);
}