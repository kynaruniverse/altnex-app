import { StoreSchema, staleness } from "./store";

export interface BriefingOutput {
  greeting: string;
  sections: Array<{ heading: string; lines: string[]; tone?: "neutral" | "warn" | "danger" | "ok" }>;
  headline: string;
  copyText: string;
}

export function generateBriefing(store: StoreSchema): BriefingOutput {
  const now = new Date();
  const dayLabel = now.toLocaleDateString("en-GB", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });
  const timeLabel = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

  const sections: BriefingOutput["sections"] = [];
  let headline = "All systems nominal";
  let worstSeverity = 0; // 0 ok, 1 warn, 2 danger

  // THP section
  if (store.thp) {
    const t = store.thp;
    const s = staleness(t.last_updated);
    const lines = [
      `${t.completed_thp} / ${t.target_thp} THP (${t.percent_complete.toFixed(1)}%)`,
      `${t.days_remaining} of ${t.sprint_days} days remaining · pace ${t.pace_actual.toFixed(1)}/day vs ${t.pace_required.toFixed(1)}/day needed`,
    ];
    if (s.is_stale) lines.push(`⚠️ Data from ${s.label}. Re-upload QGIS layer.`);
    sections.push({
      heading: t.on_track ? "THP SPRINT ✅" : "THP SPRINT ⚠️",
      lines,
      tone: t.on_track ? "ok" : "warn",
    });
    if (!t.on_track && worstSeverity < 1) {
      worstSeverity = 1;
      headline = "THP velocity at risk";
    }
  } else {
    sections.push({
      heading: "THP SPRINT",
      lines: ["No data. Upload QGIS layer on THP Progress page"],
      tone: "neutral",
    });
  }

  // Risk section (permits + a55 + otdr combined)
  const riskLines: string[] = [];
  if (store.permits) {
    const p = store.permits;
    if (p.critical > 0) {
      riskLines.push(`🔴 ${p.critical} permit(s) in Section 74 overrun: £${p.total_exposure.toLocaleString()} exposure, +£${p.daily_burn.toLocaleString()}/day`);
      worstSeverity = 2;
      headline = "Section 74 overrun critical";
    }
    if (p.blockages_overdue_a55b > 0) {
      riskLines.push(`🔴 ${p.blockages_overdue_a55b} A55b submission(s) OVERDUE`);
      worstSeverity = 2;
      headline = "A55b submission overdue";
    }
    if (p.blockages_due_soon_a55b > 0) {
      riskLines.push(`🟠 ${p.blockages_due_soon_a55b} A55b deadline(s) due within 2 working days`);
      if (worstSeverity < 1) { worstSeverity = 1; headline = "A55b deadlines imminent"; }
    }
    if (p.high > 0 && p.critical === 0) {
      riskLines.push(`🟠 ${p.high} permit(s) expiring within 3 days`);
      if (worstSeverity < 1) { worstSeverity = 1; headline = "Permits expiring soon"; }
    }
    if ((p.s74_count ?? 0) > 0) {
      const amt = p.s74_final_gbp !== undefined
        ? `, £${p.s74_final_gbp.toLocaleString()} final agreed`
        : p.s74_draft_gbp !== undefined
        ? `, £${p.s74_draft_gbp.toLocaleString()} draft`
        : "";
      riskLines.push(`⚪ ${p.s74_count} Section 74 charge(s)${amt}`);
    }
    if ((p.fpn_count ?? 0) > 0) {
      const open = p.fpn_open_count ?? 0;
      riskLines.push(open > 0
        ? `🟠 ${p.fpn_count} FPN fine(s), ${open} open`
        : `⚪ ${p.fpn_count} FPN fine(s), none open`);
      if (open > 0 && worstSeverity < 1) { worstSeverity = 1; }
    }
    if ((p.nc_count ?? 0) > 0) {
      riskLines.push(`⚪ ${p.nc_count} non-compliance record(s)`);
    }
  }
  if (store.otdr && store.otdr.files_failed > 0) {
    riskLines.push(`🟠 ${store.otdr.files_failed} evidence file(s) failed compliance: AfP gate locked`);
    if (worstSeverity < 1) { worstSeverity = 1; headline = "OTDR failures outstanding"; }
  }

  if (riskLines.length > 0) {
    sections.push({
      heading: "TOP RISKS",
      lines: riskLines.slice(0, 8),
      tone: worstSeverity === 2 ? "danger" : "warn",
    });
  } else if (store.permits || store.otdr) {
    sections.push({
      heading: "TOP RISKS",
      lines: ["✅ No active risks detected"],
      tone: "ok",
    });
  }

  // OTDR summary
  if (store.otdr) {
    const o = store.otdr;
    const passRate = o.files_audited > 0 ? ((o.files_passed / o.files_audited) * 100).toFixed(0) : "0";
    const lines = [
      `${o.files_audited} file(s) audited · ${passRate}% pass rate`,
      o.files_failed > 0 ? `${o.files_failed} failure(s) require action` : "All compliant",
    ];
    sections.push({
      heading: "OTDR AUDIT",
      lines,
      tone: o.files_failed > 0 ? "warn" : "ok",
    });
  }

  // Recommended action
  const action = pickTopAction(store);
  if (action) {
    sections.push({
      heading: "RECOMMENDED ACTION",
      lines: [action],
      tone: worstSeverity === 2 ? "danger" : "warn",
    });
  }

  const copyText = [
    `☀️ ALTNEX Morning Brief . ${dayLabel}`,
    "",
    ...sections.flatMap((s) => [s.heading, ...s.lines.map((l) => `  ${l}`), ""]),
    `Generated ${timeLabel}`,
  ].join("\n");

  return {
    greeting: `☀️ Morning Brief . ${dayLabel}`,
    sections,
    headline,
    copyText,
  };
}

function pickTopAction(store: StoreSchema): string | null {
  if (store.permits) {
    const overrun = store.permits.alerts.find((a) => a.category === "S74_OVERRUN");
    if (overrun) return `${overrun.title}. ${overrun.message} Apply for permit variation immediately.`;
    const a55Overdue = store.permits.alerts.find((a) => a.category === "A55B_OVERDUE");
    if (a55Overdue) return `Submit A55b pack for ${a55Overdue.related_ref} immediately . deadline passed.`;
    const a55Soon = store.permits.alerts.find((a) => a.category === "A55B_SOON");
    if (a55Soon) return `Prepare A55b evidence pack for ${a55Soon.related_ref}.`;
  }
  if (store.otdr && store.otdr.files_failed > 0) {
    return `Resolve ${store.otdr.files_failed} OTDR failure(s) to unlock AfP payment gate.`;
  }
  if (store.thp && !store.thp.on_track) {
    return `Boost THP velocity: need ${store.thp.pace_required.toFixed(1)}/day, currently ${store.thp.pace_actual.toFixed(1)}/day.`;
  }
  return null;
}