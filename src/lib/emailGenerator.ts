import { SprintMetrics } from "@/types";

export interface DueByCopItem {
  label: string;
  count: number;
}

export interface ClientEmailExtras {
  dueByCop?: DueByCopItem[];
  civilsActivities?: string[];
  civilsNotes?: string;
}

export function generateClientEmail(
  metrics: SprintMetrics,
  sprintLabel: string,
  streets: [string, number][],
  polygons: [string, number][],
  extras?: ClientEmailExtras
): { subject: string; body: string } {
  const streetList = streets.map(([n, c]) => `  • ${n} · ${c} premise${c === 1 ? "" : "s"}`).join("\n");
  const polygonList = polygons.map(([n, c]) => `  • ${n} · ${c} premise${c === 1 ? "" : "s"}`).join("\n");
  const pct = metrics.percent_complete.toFixed(1);
  const statusLabel = metrics.on_track ? "✅ On Track" : "⚠️ At Risk";

  const dueItems = extras?.dueByCop ?? [];
  const dueTotal = dueItems.reduce((s, d) => s + d.count, 0);
  const dueList = dueItems
    .map((d) => `  • ${d.label} · ${d.count} premise${d.count === 1 ? "" : "s"}`)
    .join("\n");
  const dueSection =
    dueItems.length > 0
      ? `\n───────────────────────────────────────\nTHP DUE BY COP THIS WEEK\n───────────────────────────────────────\nTotal due: ${dueTotal} premise${dueTotal === 1 ? "" : "s"}\n${dueList}\n`
      : "";

  const civilsActivities = extras?.civilsActivities ?? [];
  const civilsNotes = (extras?.civilsNotes ?? "").trim();
  const civilsLines = civilsActivities.map((c) => `  • ${c}`).join("\n");
  const civilsSection =
    civilsLines || civilsNotes
      ? `\n───────────────────────────────────────\nCIVILS ACTIVITIES COMPLETED THIS WEEK\n───────────────────────────────────────\n${civilsLines}${civilsLines && civilsNotes ? "\n" : ""}${civilsNotes ? `  Notes: ${civilsNotes}` : ""}\n`
      : "";

  const subject = `${sprintLabel} FTTP Update · ${metrics.completed_thp}/${metrics.target_thp} THP (${pct}%)`;

  const body = `Dear Client,

Please find below the ${sprintLabel} progress update for our Fibre-to-the-Premise (FTTP) deployment.

═══════════════════════════════════════
SPRINT SUMMARY
═══════════════════════════════════════

Target Homes Passed (THP):  ${metrics.completed_thp} / ${metrics.target_thp}
Achievement:                ${pct}%
Status:                     ${statusLabel}
Sprint Days Elapsed:        ${metrics.days_elapsed} / ${metrics.sprint_days}
Days Remaining:             ${metrics.days_remaining}
Required Daily Velocity:    ${metrics.pace_required.toFixed(1)} THP/day
Actual Daily Velocity:      ${metrics.pace_actual.toFixed(1)} THP/day

───────────────────────────────────────
COMPLETED PREMISES BY POLYGON
───────────────────────────────────────
${polygonList || "  (none)"}

───────────────────────────────────────
COMPLETED PREMISES BY STREET
───────────────────────────────────────
${streetList || "  (none)"}
${dueSection}${civilsSection}
───────────────────────────────────────
OPERATIONAL STATUS
───────────────────────────────────────
• Civils:        Ongoing across active polygons
• Cabling:       Fibre pulling & splicing in progress
• OTDR Testing:  QA verification underway
• NRSWA Permits: Monitored for Section 74 compliance
• A55 Blockages: Survey packs per Openreach 5-day window

Please reach out if you require any further detail or a breakdown by sector.

Best regards,
ALTNEX Project Delivery Team`;

  return { subject, body };
}