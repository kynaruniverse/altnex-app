"use client";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  House,
  Stack,
  Warning,
  UsersThree,
  CheckCircle,
  MapTrifold,
  ArrowClockwise,
  Download,
  Trash,
  FloppyDisk,
} from "@phosphor-icons/react";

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
import { fetchSnapshotHistory, type CloudHistoryRow } from "@/lib/supabaseSync";
import {
  deltaPercent,
  findBaseline,
  rolloutProgressSeries,
  activityFeed,
} from "@/lib/deriveKpis";
import {
  downloadBackup,
  validateBackupPayload,
  restoreBackup,
  type BackupPayload,
} from "@/lib/backup";
import { getWorkspaceId } from "@/lib/settings";
import { loadWorkspaceConfig, WorkspaceConfig, DEFAULT_WORKSPACE_CONFIG } from "@/lib/workspace";
import { loadTasks, TaskItem } from "@/lib/tasks";
import {
  loadWorkPackages,
  loadDailyProgress,
  summariseProgress24h,
  WorkPackage,
  DailyProgress,
} from "@/lib/workPackages";

import KpiCard from "./dashboard/KpiCard";
import PipelineStepper from "./dashboard/PipelineStepper";
import TasksPreview from "./dashboard/TasksPreview";
import AIAssistantPanel from "./dashboard/AIAssistantPanel";
import ActivityFeedPanel from "./dashboard/ActivityFeedPanel";
import WorksOverview from "./dashboard/WorksOverview";
import FinancialsCard from "./dashboard/FinancialsCard";
import BriefingCard from "./BriefingCard";
import CopilotChat from "./CopilotChat";
import SurveyPlanningCard from "./SurveyPlanningCard";

const MapPanel = dynamic(() => import("./MapPanel"), { ssr: false });
const RolloutProgressChart = dynamic(() => import("./dashboard/RolloutProgressChart"), { ssr: false });
const ResourceAllocationDonut = dynamic(() => import("./dashboard/ResourceAllocationDonut"), { ssr: false });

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
  const restoreInputRef = useRef<HTMLInputElement>(null);
  const [backupPreview, setBackupPreview] = useState<BackupPayload | null>(null);
  const [backupError, setBackupError] = useState("");
  const [backupMessage, setBackupMessage] = useState("");
  const [isRestoring, setIsRestoring] = useState(false);
  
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

  async function handleBackupFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) return;

    setBackupPreview(null);
    setBackupError("");
    setBackupMessage("");

    try {
      const raw = await file.text();
      const parsed: unknown = JSON.parse(raw);
      const validation = validateBackupPayload(parsed, getWorkspaceId());

      if (!validation.ok) {
        setBackupError(validation.message);
        return;
      }

      setBackupPreview(validation.payload);
    } catch {
      setBackupError("Could not read this file. Please select a valid ALTNEX JSON backup.");
    }
  }

  async function handleRestore() {
    if (!backupPreview || isRestoring) return;

    const confirmed = window.confirm(
      "RESTORE BACKUP?\\n\\nThis will replace the current workspace's saved module data, tasks, work packages, daily progress, workspace configuration and map data with the backup.\n\nYour API keys and existing cloud history will not be changed.\n\nContinue?"
    );

    if (!confirmed) return;

    setIsRestoring(true);
    setBackupError("");
    setBackupMessage("");

    try {
      const result = await restoreBackup(backupPreview);
      setBackupMessage(result.message);

      if (result.ok) {
        setBackupPreview(null);
        refresh();
        refreshHistory();
      }
    } catch (error) {
      setBackupError(`Restore failed: ${(error as Error).message}`);
    } finally {
      setIsRestoring(false);
    }
  }
  
  function handleClearAll() {
    if (!confirm("Clear all saved module snapshots? This does not delete data on the module pages themselves.")) return;
    clearAllSnapshots();
    refresh();
  }

  const briefing = generateBriefing(store);
  const hasAnyData = store.thp !== null || store.otdr !== null || store.permits !== null;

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

  const homesPassed = store.thp ? store.thp.completed_thp : null;
  const sectorTarget = wsCfg.sectorTargetThp || wsCfg.projectTargetThp || 700;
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
            ? `${store.permits.total_permits} permits · ${complianceTotal} compliance`
            : `${store.permits.total_permits} permits tracked`,
        tone:
          store.permits.critical > 0
            ? ("danger" as const)
            : store.permits.high > 0 || complianceTotal > 0
            ? ("warn" as const)
            : ("ok" as const),
      }
    : { label: "Permit Risk", value: "—", sub: "Upload Street Manager CSV", tone: "neutral" as const };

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
        tone: "danger" as const,
      }
    : store.permits && estimateExposure > 0
    ? {
        label: "S74 Exposure",
        value: `£${estimateExposure.toLocaleString()}`,
        sub: `estimated · +£${dailyBurn.toLocaleString()}/day`,
        tone: "danger" as const,
      }
    : {
        label: "S74 Exposure",
        value: "£0",
        sub: store.permits ? "No overrun" : "No permit data",
        tone: store.permits ? ("ok" as const) : ("neutral" as const),
      };

  const insights = buildAssistantInsights(store, compliance, blockersCount);
  const suggestedActions = buildSuggestedActions(store);

  return (
    <div className="space-y-5">
      <div className="flex justify-between items-start flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">FTTP Delivery Dashboard</h1>
          <p className="text-sm text-neutral-400 mt-1">
            Plan, build and deliver fibre networks with AI-powered project management
            {mounted ? ` · refreshed ${refreshedAt.toLocaleTimeString("en-GB")}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleRefresh}
            className="bg-app-card hover:bg-neutral-800 border border-app-border px-3 py-1.5 rounded-md text-sm flex items-center gap-1.5 transition-colors"
          >
            <ArrowClockwise size={14} weight="regular" />
            Refresh
          </button>
          <button
            onClick={handleBackup}
            disabled={!hasAnyData && history.length === 0}
            className="bg-app-card hover:bg-neutral-800 border border-app-border disabled:opacity-40 px-3 py-1.5 rounded-md text-sm flex items-center gap-1.5 transition-colors"
          >
            <FloppyDisk size={14} weight="regular" />
            Backup JSON
          </button>
          <input
            ref={restoreInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleBackupFile}
          />
          <button
            type="button"
            onClick={() => restoreInputRef.current?.click()}
            className="bg-app-card hover:bg-neutral-800 border border-app-border px-3 py-1.5 rounded-md text-sm flex items-center gap-1.5 transition-colors"
          >
            <ArrowClockwise size={14} weight="regular" />
            Restore JSON
          </button>          
          <button
            onClick={handleExport}
            disabled={!hasAnyData}
            className="bg-gold hover:bg-gold-hl text-neutral-950 disabled:opacity-40 px-3 py-1.5 rounded-md text-sm font-medium flex items-center gap-1.5 transition-colors"
          >
            <Download size={14} weight="bold" />
            Export CSV
          </button>
          {hasAnyData && (
            <button
              onClick={handleClearAll}
              className="bg-app-card hover:bg-red-950/60 border border-app-border px-3 py-1.5 rounded-md text-sm flex items-center gap-1.5 transition-colors"
            >
              <Trash size={14} weight="regular" />
              Clear All
            </button>
          )}
        </div>
      </div>

      {backupError && (
        <div
          role="alert"
          className="rounded-lg border border-red-500/40 bg-red-950/30 p-4 text-sm text-red-200"
        >
          {backupError}
        </div>
      )}

      {backupMessage && (
        <div
          role="status"
          className="rounded-lg border border-app-border bg-app-card p-4 text-sm text-neutral-200"
        >
          {backupMessage}
        </div>
      )}

      {backupPreview && (
        <section className="rounded-xl border border-gold/40 bg-app-card p-4 space-y-4">
          <div>
            <h2 className="font-semibold text-gold">Restore preview</h2>
            <p className="text-sm text-neutral-400 mt-1">
              Backup exported {new Date(backupPreview.exported_at).toLocaleString("en-GB")}
              {" · "}Workspace: {backupPreview.workspace_id}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <div>
              <p className="text-neutral-400">Core snapshots</p>
              <p className="font-semibold">
                {[
                  backupPreview.snapshots.thp,
                  backupPreview.snapshots.otdr,
                  backupPreview.snapshots.permits,
                ].filter(Boolean).length} / 3
              </p>
            </div>
            <div>
              <p className="text-neutral-400">Tasks</p>
              <p className="font-semibold">{backupPreview.aux?.tasks?.length ?? 0}</p>
            </div>
            <div>
              <p className="text-neutral-400">Work packages</p>
              <p className="font-semibold">{backupPreview.aux?.workpackages?.length ?? 0}</p>
            </div>
            <div>
              <p className="text-neutral-400">Daily progress</p>
              <p className="font-semibold">{backupPreview.aux?.dailyprogress?.length ?? 0}</p>
            </div>
            <div>
              <p className="text-neutral-400">Map points</p>
              <p className="font-semibold">{backupPreview.aux?.map?.points.length ?? 0}</p>
            </div>
            <div>
              <p className="text-neutral-400">Map lines</p>
              <p className="font-semibold">{backupPreview.aux?.map?.lines.length ?? 0}</p>
            </div>
            <div>
              <p className="text-neutral-400">Map polygons</p>
              <p className="font-semibold">{backupPreview.aux?.map?.polygons.length ?? 0}</p>
            </div>
            <div>
              <p className="text-neutral-400">Workspace config</p>
              <p className="font-semibold">Included</p>
            </div>
          </div>

          <p className="text-xs text-neutral-400">
            This replaces the current workspace's local module data. API credentials
            are excluded. Existing cloud history is preserved and is not imported
            from this file.
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleRestore}
              disabled={isRestoring}
              className="bg-gold hover:bg-gold-hl text-neutral-950 disabled:opacity-50 px-4 py-2 rounded-md text-sm font-semibold"
            >
              {isRestoring ? "Restoring..." : "Confirm Restore"}
            </button>
            <button
              type="button"
              onClick={() => setBackupPreview(null)}
              disabled={isRestoring}
              className="bg-app-bg hover:bg-neutral-900 border border-app-border px-4 py-2 rounded-md text-sm"
            >
              Cancel
            </button>
          </div>
        </section>
      )}
      
      {!hasAnyData && (
        <div className="bg-app-card border border-app-border rounded-xl p-8 text-center">
          <div className="text-4xl mb-3">🎯</div>
          <h2 className="text-lg font-semibold mb-2">Get started</h2>
          <p className="text-sm text-neutral-400 mb-5 max-w-lg mx-auto">
            The Dashboard aggregates data from all ALTNEX modules. Upload data to at least one module first:
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/thp" className="bg-gold hover:bg-gold-hl text-neutral-950 font-medium px-4 py-2 rounded-md text-sm transition-colors">
              THP Progress →
            </Link>
            <Link href="/otdr-auditor" className="bg-app-bg hover:bg-neutral-900 border border-app-border px-4 py-2 rounded-md text-sm transition-colors">
              OTDR Audit →
            </Link>
            <Link href="/permit-sentinel" className="bg-app-bg hover:bg-neutral-900 border border-app-border px-4 py-2 rounded-md text-sm transition-colors">
              Permit Sentinel →
            </Link>
          </div>
        </div>
      )}

      {hasAnyData && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <KpiCard
              icon={<House size={14} weight="regular" className="text-gold" />}
              label="Homes Passed"
              value={homesPassed !== null ? homesPassed.toLocaleString() : "—"}
              sub={store.thp ? `of ${sectorTarget.toLocaleString()} sector target` : "Upload QGIS on THP"}
              tone={store.thp ? "ok" : "neutral"}
              delta={homesDelta}
              deltaGoodWhenUp
            />
            <KpiCard
              icon={<Stack size={14} weight="regular" className="text-gold" />}
              label="Live Builds"
              value={liveBuilds !== null ? liveBuilds.toLocaleString() : "—"}
              sub={store.permits ? `${liveBuilds} permit records` : "No permit data"}
              tone={store.permits ? "ok" : "neutral"}
              delta={liveBuildsDelta}
            />
            <KpiCard
              icon={<Warning size={14} weight="regular" className="text-amber-400" />}
              label="Blockers"
              value={blockersCount !== null ? blockersCount.toLocaleString() : "—"}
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
              icon={<UsersThree size={14} weight="regular" className="text-gold" />}
              label="Teams Active"
              value={teamsCount > 0 ? teamsCount.toString() : "—"}
              sub={teamsCount > 0 ? `${wsCfg.areaName} roster` : "Add roster in Settings"}
              tone={teamsCount > 0 ? "ok" : "neutral"}
            />
            <KpiCard
              icon={<CheckCircle size={14} weight="regular" className="text-gold" />}
              label="Completion Rate"
              value={completionRate !== null ? `${completionRate.toFixed(0)}%` : "—"}
              sub={store.thp ? (store.thp.on_track ? "On Track" : "At Risk") : "No THP data"}
              tone={store.thp ? (store.thp.on_track ? "ok" : "warn") : "neutral"}
              delta={completionDelta}
              deltaGoodWhenUp
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard label={permitsCard.label} value={permitsCard.value} sub={permitsCard.sub} tone={permitsCard.tone} size="sm" />
            <KpiCard label={exposureCard.label} value={exposureCard.value} sub={exposureCard.sub} tone={exposureCard.tone} size="sm" />
            {compliance && compliance.s74Count > 0 ? (
              <KpiCard
                label="Section 74 actuals"
                value={`${compliance.s74Count} charges`}
                sub={
                  compliance.s74Final > 0
                    ? `£${compliance.s74Final.toLocaleString()} final${compliance.s74Draft > 0 ? ` · £${compliance.s74Draft.toLocaleString()} draft` : ""}`
                    : compliance.s74Draft > 0
                    ? `£${compliance.s74Draft.toLocaleString()} draft`
                    : "No amounts"
                }
                tone={compliance.s74Final > 0 ? "danger" : compliance.s74Draft > 0 ? "warn" : "neutral"}
                size="sm"
              />
            ) : (
              <KpiCard label="Section 74 actuals" value="—" sub="No S74 data" tone="neutral" size="sm" />
            )}
            {compliance && (compliance.fpnCount > 0 || compliance.ncCount > 0) ? (
              <KpiCard
                label="FPN & Non-Compliance"
                value={`${compliance.fpnCount} FPN · ${compliance.ncCount} NC`}
                sub={
                  compliance.fpnOpen > 0
                    ? `${compliance.fpnOpen} FPN open`
                    : compliance.fpnCount > 0
                    ? "No FPN open"
                    : `${compliance.ncCount} NC records`
                }
                tone={compliance.fpnOpen > 0 ? "warn" : "neutral"}
                size="sm"
              />
            ) : (
              <KpiCard label="FPN & Non-Compliance" value="—" sub="No compliance data" tone="neutral" size="sm" />
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8 space-y-4">
              <div className="bg-app-card border border-app-border rounded-lg overflow-hidden">
                <div className="px-4 py-3 flex justify-between items-start">
                  <div>
                    <h2 className="font-semibold text-sm flex items-center gap-2">
                      <MapTrifold size={14} weight="regular" className="text-gold" />
                      Project Overview
                    </h2>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      FTTP rollout progress, live build areas and network footprint
                    </p>
                  </div>
                  <Link href="/build-plan" className="text-xs px-2 py-1 rounded-md bg-app-bg border border-app-border text-neutral-300 hover:text-gold transition-colors">
                    Import GPKG →
                  </Link>
                </div>
                <div className="px-3 pb-3">
                  <MapPanel heightClass="h-80" />
                </div>
              </div>

              <SurveyPlanningCard />

              <PipelineStepper wsCfg={wsCfg} thp={store.thp} />

              <TasksPreview tasks={tasks} />

              <BriefingCard briefing={briefing} />
            </div>

            <div className="lg:col-span-4 space-y-4">
              <AIAssistantPanel headline={briefing.headline} insights={insights} suggestedActions={suggestedActions} />

              <ActivityFeedPanel feed={feed} />

              <CopilotChat store={store} />

              <div className="bg-app-card border border-app-border rounded-lg p-4">
                <h2 className="font-semibold text-sm mb-3">Active Alerts</h2>
                {store.permits && store.permits.alerts.length > 0 ? (
                  <div className="space-y-2 max-h-[240px] overflow-y-auto">
                    {store.permits.alerts.slice(0, 10).map((a, i) => (
                      <div
                        key={i}
                        className={`border rounded-md p-2 text-xs ${
                          a.severity === "CRITICAL"
                            ? "border-red-800/60 bg-red-950/30"
                            : a.severity === "HIGH"
                            ? "border-amber-800/60 bg-amber-950/30"
                            : "border-yellow-800/60 bg-yellow-950/30"
                        }`}
                      >
                        <div className="font-medium text-neutral-200">
                          {a.severity === "CRITICAL" ? "🔴" : a.severity === "HIGH" ? "🟠" : "🟡"} {a.title}
                        </div>
                        <div className="text-neutral-400 mt-1">{a.message}</div>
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

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <RolloutProgressChart
              points={rolloutSeries}
              currentThp={store.thp ? store.thp.completed_thp : undefined}
            />
            <ResourceAllocationDonut teams={wsCfg.teams} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <WorksOverview
              progress24h={progress24h}
              remainingThp={remainingThp}
              plannedIndicator={plannedIndicator}
            />
            <FinancialsCard
              store={store}
              spendInput={spendInput}
              onSpendInputChange={setSpendInput}
              onSaveSpend={saveSpend}
            />
          </div>
        </>
      )}

      <details className="bg-app-card border border-app-border rounded-lg p-4">
        <summary className="font-semibold text-sm cursor-pointer">Module Health</summary>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mt-3">
          <HealthRow label="THP Progress" snapshot={store.thp} href="/thp" />
          <HealthRow label="OTDR Audit" snapshot={store.otdr} href="/otdr-auditor" />
          <HealthRow label="Permits" snapshot={store.permits} href="/permit-sentinel" />
        </div>
      </details>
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
      <div className="flex items-center justify-between text-sm border border-app-border rounded-md p-2">
        <span className="text-neutral-500">{label}</span>
        <Link href={href} className="text-xs text-gold hover:text-gold-hl">
          Upload →
        </Link>
      </div>
    );
  }
  const s = staleness(snapshot.last_updated);
  return (
    <div
      className={`flex items-center justify-between text-sm border rounded-md p-2 ${
        s.is_stale ? "border-amber-800/60 bg-amber-950/20" : "border-green-800/60 bg-green-950/20"
      }`}
    >
      <span className="text-neutral-200">{label}</span>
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