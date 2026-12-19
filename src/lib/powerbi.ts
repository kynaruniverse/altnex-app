"use client";
import { StoreSchema } from "./store";

export function generateMetricsCSV(store: StoreSchema): string {
  const now = new Date().toISOString();
  const rows: string[] = [];
  const add = (cat: string, metric: string, val: string | number, unit: string) => {
    rows.push(`${cat},${metric},${val},${unit},${now}`);
  };

  if (store.thp) {
    add("THP", "Completed", store.thp.completed_thp, "count");
    add("THP", "Target", store.thp.target_thp, "count");
    add("THP", "PercentComplete", store.thp.percent_complete.toFixed(2), "percent");
    add("THP", "PaceRequired", store.thp.pace_required.toFixed(2), "count_per_day");
    add("THP", "PaceActual", store.thp.pace_actual.toFixed(2), "count_per_day");
    add("THP", "OnTrack", store.thp.on_track ? "TRUE" : "FALSE", "boolean");
    add("THP", "DaysRemaining", store.thp.days_remaining, "days");
    if (store.thp.total_spend_gbp !== undefined) {
      add("Financials", "TotalSpendGBP", store.thp.total_spend_gbp, "GBP");
    }
    if (store.thp.total_spend_gbp !== undefined && store.thp.completed_thp > 0) {
      add(
        "Financials",
        "CPPP_GBP_per_premise",
        (store.thp.total_spend_gbp / store.thp.completed_thp).toFixed(2),
        "GBP_per_premise"
      );
    }
  }

  if (store.permits) {
    add("Permits", "Total", store.permits.total_permits, "count");
    add("Permits", "Critical", store.permits.critical, "count");
    add("Permits", "High", store.permits.high, "count");
    add("Permits", "Medium", store.permits.medium, "count");
    add("Permits", "Low", store.permits.low, "count");
    add("Permits", "TotalExposure", store.permits.total_exposure, "GBP");
    add("Permits", "DailyBurn", store.permits.daily_burn, "GBP_per_day");
    add("Permits", "A55bOverdue", store.permits.blockages_overdue_a55b, "count");
    add("Permits", "A55bDueSoon", store.permits.blockages_due_soon_a55b, "count");
    add("Permits", "TotalBlockages", store.permits.total_blockages, "count");
  }

  if (store.otdr) {
    add("OTDR", "FilesAudited", store.otdr.files_audited, "count");
    add("OTDR", "FilesPassed", store.otdr.files_passed, "count");
    add("OTDR", "FilesFailed", store.otdr.files_failed, "count");
    const passRate = store.otdr.files_audited > 0
      ? ((store.otdr.files_passed / store.otdr.files_audited) * 100).toFixed(2)
      : "0";
    add("OTDR", "PassRate", passRate, "percent");
    if (store.otdr.total_length_m !== undefined) {
      add("OTDR", "TotalLengthM", store.otdr.total_length_m.toFixed(2), "meters");
    }
    if (store.otdr.total_length_m !== undefined && store.thp && store.thp.days_elapsed > 0) {
      add(
        "OTDR",
        "DailyMeterageM",
        (store.otdr.total_length_m / store.thp.days_elapsed).toFixed(2),
        "meters_per_day"
      );
    }
  }

  return ["Category,Metric,Value,Unit,Timestamp", ...rows].join("\n");
}

export function downloadCSV(csv: string, filename: string) {
  if (typeof window === "undefined") return;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}