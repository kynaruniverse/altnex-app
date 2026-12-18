"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { loadStore, clearAllSnapshots, staleness, StoreSchema, syncStoreFromSupabase } from "@/lib/store";
import { generateBriefing } from "@/lib/briefing";
import { generateMetricsCSV, downloadCSV } from "@/lib/powerbi";
import BriefingCard from "./BriefingCard";
import CopilotChat from "./CopilotChat";

export default function CommandCenter() {
  const [store, setStore] = useState<StoreSchema>({ thp: null, otdr: null, permits: null });
  const [refreshedAt, setRefreshedAt] = useState<Date>(() => new Date());
  const [mounted, setMounted] = useState(false);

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

  // Derived KPIs
  const thpCard = store.thp
    ? {
        label: "THP Sprint",
        value: `${store.thp.completed_thp}/${store.thp.target_thp}`,
        sub: `${store.thp.percent_complete.toFixed(1)}% · ${store.thp.on_track ? "On Track ✅" : "At Risk ⚠️"}`,
        tone: store.thp.on_track ? "ok" : "warn",
      }
    : { label: "THP Sprint", value: "—", sub: "Upload QGIS on THP page", tone: "neutral" };

  const otdrCard = store.otdr
    ? {
        label: "OTDR Pass Rate",
        value: store.otdr.files_audited > 0
          ? `${((store.otdr.files_passed / store.otdr.files_audited) * 100).toFixed(0)}%`
          : "—",
        sub: `${store.otdr.files_passed} pass · ${store.otdr.files_failed} fail`,
        tone: store.otdr.files_failed > 0 ? "warn" : "ok",
      }
    : { label: "OTDR Pass Rate", value: "—", sub: "Upload .sor / photos", tone: "neutral" };

  const permitsCard = store.permits
    ? {
        label: "Permit Risk",
        value: store.permits.critical > 0
          ? `${store.permits.critical} critical`
          : store.permits.high > 0
          ? `${store.permits.high} high`
          : "Clean",
        sub: `${store.permits.total_permits} permits tracked`,
        tone: store.permits.critical > 0 ? "danger" : store.permits.high > 0 ? "warn" : "ok",
      }
    : { label: "Permit Risk", value: "—", sub: "Upload Street Manager CSV", tone: "neutral" };

  const exposureCard = store.permits && store.permits.total_exposure > 0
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-start flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">Command Center</h1>
          <p className="text-sm text-neutral-400 mt-1">
            Unified view{mounted ? ` · refreshed ${refreshedAt.toLocaleTimeString("en-GB")}` : ""}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={refresh} className="bg-neutral-800 hover:bg-neutral-700 px-3 py-1.5 rounded text-sm">
            Refresh
          </button>
          <button onClick={handleExport} disabled={!hasAnyData}
                  className="bg-blue-600 hover:bg-blue-500 disabled:opacity-40 px-3 py-1.5 rounded text-sm">
            📊 Export Power BI CSV
          </button>
          {hasAnyData && (
            <button onClick={handleClearAll}
                    className="bg-neutral-800 hover:bg-red-900/50 px-3 py-1.5 rounded text-sm">
              Clear All
            </button>
          )}
        </div>
      </div>

      {/* No data onboarding */}
      {!hasAnyData && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-6 text-center">
          <div className="text-4xl mb-3">🎯</div>
          <h2 className="text-lg font-semibold mb-2">Get started</h2>
          <p className="text-sm text-neutral-400 mb-4 max-w-lg mx-auto">
            The Command Center aggregates data from all ALTNEX modules. Upload data to at least one module first:
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/" className="bg-blue-600 hover:bg-blue-500 px-4 py-2 rounded text-sm">
              THP Progress →
            </Link>
            <Link href="/otdr-auditor" className="bg-blue-600 hover:bg-blue-500 px-4 py-2 rounded text-sm">
              OTDR Audit →
            </Link>
            <Link href="/permit-sentinel" className="bg-blue-600 hover:bg-blue-500 px-4 py-2 rounded text-sm">
              Permits →
            </Link>
          </div>
        </div>
      )}

      {hasAnyData && (
        <>
          {/* KPI row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[thpCard, otdrCard, permitsCard, exposureCard].map((c) => (
              <KpiCard key={c.label} {...c} />
            ))}
          </div>

          {/* Morning Brief */}
          <BriefingCard briefing={briefing} />

          {/* Copilot + alerts grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <CopilotChat store={store} />
            </div>

            <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-4">
              <h2 className="font-semibold mb-3">🚨 Active Alerts</h2>
              {store.permits && store.permits.alerts.length > 0 ? (
                <div className="space-y-2 max-h-[500px] overflow-y-auto">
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
        </>
      )}

      {/* Integration health */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-4">
        <h2 className="font-semibold mb-3">🔌 Module Health</h2>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <HealthRow label="THP Progress" snapshot={store.thp} href="/" />
          <HealthRow label="OTDR Audit" snapshot={store.otdr} href="/otdr-auditor" />
          <HealthRow label="Permits" snapshot={store.permits} href="/permit-sentinel" />
        </div>
      </div>
    </div>
  );
}

function KpiCard({ label, value, sub, tone }: { label: string; value: string; sub: string; tone: string }) {
  const styles: Record<string, string> = {
    ok: "border-green-800 bg-green-950/20",
    warn: "border-amber-800 bg-amber-950/20",
    danger: "border-red-800 bg-red-950/20",
    neutral: "border-neutral-800 bg-neutral-900",
  };
  return (
    <div className={`border rounded-lg p-3 ${styles[tone] ?? styles.neutral}`}>
      <div className="text-xs text-neutral-400 uppercase tracking-wide">{label}</div>
      <div className="text-xl font-bold mt-1">{value}</div>
      <div className="text-xs text-neutral-400 mt-1">{sub}</div>
    </div>
  );
}

function HealthRow({ label, snapshot, href }: { label: string; snapshot: { last_updated: string } | null; href: string }) {
  if (!snapshot) {
    return (
      <div className="flex items-center justify-between text-sm border border-neutral-800 rounded p-2">
        <span className="text-neutral-500">{label}</span>
        <Link href={href} className="text-xs text-blue-400 hover:text-blue-300">Upload →</Link>
      </div>
    );
  }
  const s = staleness(snapshot.last_updated);
  return (
    <div className={`flex items-center justify-between text-sm border rounded p-2 ${s.is_stale ? "border-amber-800 bg-amber-950/20" : "border-green-800 bg-green-950/20"}`}>
      <span>{label}</span>
      <span className={`text-xs ${s.is_stale ? "text-amber-300" : "text-green-300"}`}>
        {s.is_stale ? "⚠️ " : "✓ "}{s.label}
      </span>
    </div>
  );
}