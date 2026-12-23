"use client";
import { StoreSchema } from "./store";
import { generateClientEmail } from "./emailGenerator";
import { SprintMetrics } from "@/types";

export interface CopilotResponse {
  title: string;
  body: string;
  copyText?: string;
}

const COMMANDS: Record<string, string> = {
  "/thp": "thp",
  "/permits": "permits",
  "/otdr": "otdr",
  "/email": "email",
  "/risk": "risk",
  "/action": "action",
  "/help": "help",
};

const PATTERNS = {
  help: /\b(help|commands|what can you|how do i|usage|capabilities)\b/i,
  email: /\b(email|draft|client|letter|comms|update)\b/i,
  risk: /\b(risk|risks|biggest|worst|alert|alerts|problem|problems|issue|issues|priority|priorities)\b/i,
  action: /\b(do today|next step|action|recommend|advice|advise|plan for today|today)\b/i,
  exposure: /\b(exposure|cost|bill|fine|fines|penalt|penalties)\b/i,
  thp: /\b(thp|sprint|progress|velocity|completed|premise|premises|target homes|rfs)\b/i,
  permits: /\b(permit|permits|nrsl|nrsa|s74|expiring|expire|expiry|overrun)\b/i,
  a55: /\b(a55|a55b|blockage|blockages|duct)\b/i,
  otdr: /\b(otdr|splice|splices|loss|trace|fiber|fibre|optical)\b/i,
  streets: /\b(street|streets|road|roads)\b/i,
  polygons: /\b(polygon|polygons)\b/i,
};

export function answerQuery(rawQuery: string, store: StoreSchema): CopilotResponse {
  const q = rawQuery.trim().toLowerCase();

  if (q.startsWith("/")) {
    const cmd = COMMANDS[q.split(/\s+/)[0]];
    if (cmd) return routeIntent(cmd, store);
  }

  if (PATTERNS.help.test(q)) return routeIntent("help", store);
  if (PATTERNS.email.test(q)) return routeIntent("email", store);
  if (PATTERNS.risk.test(q)) return routeIntent("risk", store);
  if (PATTERNS.action.test(q)) return routeIntent("action", store);
  if (PATTERNS.exposure.test(q)) return routeIntent("exposure", store);
  if (PATTERNS.a55.test(q)) return routeIntent("a55", store);
  if (PATTERNS.thp.test(q)) return routeIntent("thp", store);
  if (PATTERNS.permits.test(q)) return routeIntent("permits", store);
  if (PATTERNS.otdr.test(q)) return routeIntent("otdr", store);
  if (PATTERNS.streets.test(q)) return routeIntent("streets", store);
  if (PATTERNS.polygons.test(q)) return routeIntent("polygons", store);

  return routeIntent("help", store);
}

function routeIntent(intent: string, store: StoreSchema): CopilotResponse {
  switch (intent) {
    case "help": return helpResponse();
    case "thp": return thpResponse(store);
    case "permits": return permitsResponse(store);
    case "a55": return a55Response(store);
    case "otdr": return otdrResponse(store);
    case "risk": return riskResponse(store);
    case "exposure": return exposureResponse(store);
    case "email": return emailResponse(store);
    case "action": return actionResponse(store);
    case "streets": return streetsResponse(store);
    case "polygons": return polygonsResponse(store);
    default: return helpResponse();
  }
}

function helpResponse(): CopilotResponse {
  return {
    title: "🤖 What I can do",
    body: `Ask me anything about your current deployment:

• **THP progress**: "What's our THP?"
• **Permit risks**: "Which permits are expiring?"
• **A55 status**: "Show A55 deadlines"
• **OTDR failures**: "How many OTDR failures?"
• **Biggest risk**: "What's our biggest risk?"
• **Total exposure**: "What's our exposure?"
• **Client email**: "Draft a client update"
• **Action plan**: "What should I do today?"

Or use commands: \`/thp\` \`/permits\` \`/otdr\` \`/email\` \`/risk\` \`/action\``,
  };
}

function thpResponse(store: StoreSchema): CopilotResponse {
  if (!store.thp) {
    return {
      title: "📊 THP Progress: no data",
      body: `No THP data available yet.\n\n→ Upload a QGIS layer on the **THP Progress** page to populate this.`,
    };
  }
  const t = store.thp;
  const status = t.on_track ? "✅ On Track" : "⚠️ At Risk";
  const topStreets = [...t.streets].sort((a, b) => b.count - a.count).slice(0, 5);
  const streetLines = topStreets.length
    ? "\n\n**Top streets completed:**\n" + topStreets.map((s) => `  • ${s.name} · ${s.count} premise${s.count === 1 ? "" : "s"}`).join("\n")
    : "";

  return {
    title: "📊 THP Progress",
    body: `**Sprint:** ${t.sprint_start}
**Status:** ${status}

• Completed: **${t.completed_thp} / ${t.target_thp}** THP (${t.percent_complete.toFixed(1)}%)
• Days: ${t.days_elapsed} of ${t.sprint_days} elapsed · ${t.days_remaining} remaining
• Pace required: ${t.pace_required.toFixed(1)} THP/day
• Pace actual: ${t.pace_actual.toFixed(1)} THP/day${streetLines}`,
  };
}

function permitsResponse(store: StoreSchema): CopilotResponse {
  if (!store.permits || store.permits.total_permits === 0) {
    return {
      title: "🚧 Permit Status: no data",
      body: `No permit data available.\n\n→ Upload a Street Manager CSV on the **Permits** page.`,
    };
  }
  const p = store.permits;
  const criticalAlerts = p.alerts.filter((a) => a.severity === "CRITICAL").slice(0, 3);
  const alertBlock = criticalAlerts.length
    ? "\n\n**Critical alerts:**\n" + criticalAlerts.map((a) => `  🔴 ${a.title}\n     ${a.message}`).join("\n")
    : "";

  return {
    title: "🚧 Permit Status",
    body: `**Total permits tracked:** ${p.total_permits}

• 🔴 Critical: ${p.critical}
• 🟠 High: ${p.high}
• 🟡 Medium: ${p.medium}
• 🟢 Low: ${p.low}

**Total exposure:** £${p.total_exposure.toLocaleString()}
**Daily burn rate:** £${p.daily_burn.toLocaleString()}/day${alertBlock}`,
  };
}

function a55Response(store: StoreSchema): CopilotResponse {
  if (!store.permits || store.permits.total_blockages === 0) {
    return {
      title: "🕳️ A55 Blockages: no data",
      body: `No A55 blockage data available.\n\n→ Upload a blockages CSV on the **Permits** page.`,
    };
  }
  const p = store.permits;
  const a55Alerts = p.alerts.filter((a) => a.category.startsWith("A55")).slice(0, 5);
  const alertBlock = a55Alerts.length
    ? "\n\n**A55b alerts:**\n" + a55Alerts.map((a) => `  ${a.severity === "CRITICAL" ? "🔴" : "🟠"} ${a.title}\n     ${a.message}`).join("\n")
    : "\n\nNo A55b deadlines imminent.";

  return {
    title: "🕳️ A55 Blockages",
    body: `**Total blockages tracked:** ${p.total_blockages}

• 🔴 A55b OVERDUE: ${p.blockages_overdue_a55b}
• 🟠 A55b DUE SOON (≤2 working days): ${p.blockages_due_soon_a55b}${alertBlock}`,
  };
}

function otdrResponse(store: StoreSchema): CopilotResponse {
  if (!store.otdr || store.otdr.files_audited === 0) {
    return {
      title: "🔍 OTDR Audit: no data",
      body: `No OTDR audit data available.\n\n→ Upload .sor traces and evidence photos on the **OTDR Audit** page.`,
    };
  }
  const o = store.otdr;
  const passRate = ((o.files_passed / o.files_audited) * 100).toFixed(1);
  const failureLines = o.failures.length
    ? "\n\n**Failures:**\n" + o.failures.slice(0, 5).map((f) => `  ❌ ${f.file}: ${f.reason}`).join("\n")
    : "\n\n✅ All files passed compliance.";

  return {
    title: "🔍 OTDR Audit",
    body: `**Files audited:** ${o.files_audited}
**Pass rate:** ${passRate}%
• ✅ Passed: ${o.files_passed}
• ❌ Failed: ${o.files_failed}${failureLines}`,
  };
}

function riskResponse(store: StoreSchema): CopilotResponse {
  const risks: Array<{ severity: number; line: string }> = [];

  if (store.permits) {
    store.permits.alerts.forEach((a) => {
      const sev = a.severity === "CRITICAL" ? 0 : a.severity === "HIGH" ? 1 : 2;
      risks.push({
        severity: sev,
        line: `${sev === 0 ? "🔴" : sev === 1 ? "🟠" : "🟡"} **${a.title}**\n   ${a.message}`,
      });
    });
  }

  if (store.thp && !store.thp.on_track) {
    risks.push({
      severity: 1,
      line: `🟠 **THP velocity at risk**\n   Currently at ${store.thp.percent_complete.toFixed(1)}%. Needs ${store.thp.pace_required.toFixed(1)}/day vs actual ${store.thp.pace_actual.toFixed(1)}/day.`,
    });
  }

  if (store.otdr && store.otdr.files_failed > 0) {
    risks.push({
      severity: 1,
      line: `🟠 **${store.otdr.files_failed} OTDR file(s) failed compliance**\n   AfP gate locked until resolved`,
    });
  }

  if (risks.length === 0) {
    return {
      title: "✅ Risk Summary",
      body: `No active risks detected across modules.\n\n${store.thp ? "THP on track. " : ""}${store.permits?.critical === 0 && store.permits.total_permits > 0 ? "All permits within windows. " : ""}${store.otdr && store.otdr.files_failed === 0 ? "OTDR clean." : ""}`,
    };
  }

  risks.sort((a, b) => a.severity - b.severity);
  return {
    title: "🎯 Active Risks",
    body: `**${risks.length} risk item${risks.length > 1 ? "s" : ""} sorted by severity:**\n\n${risks.slice(0, 8).map((r) => r.line).join("\n\n")}`,
  };
}

function exposureResponse(store: StoreSchema): CopilotResponse {
  if (!store.permits || store.permits.total_permits === 0) {
    return {
      title: "💰 Section 74 Exposure",
      body: `No permit data available to calculate exposure.\n\n→ Upload Street Manager CSV on the **Permits** page.`,
    };
  }
  const p = store.permits;
  return {
    title: "💰 Section 74 Exposure",
    body: `**Current exposure:** £${p.total_exposure.toLocaleString()}
**Daily burn rate:** £${p.daily_burn.toLocaleString()}/day

${p.critical > 0 ? `⚠️ ${p.critical} permit(s) in overrun. Exposure is growing by £${p.daily_burn.toLocaleString()} every day.` : "✅ No permits currently in overrun."}

**Note:** These figures use statutory maximums (Cat 0-2: £10,000/day, Cat 3-4: £2,500/day). Actual charges are negotiated with the Highway Authority.`,
  };
}

function emailResponse(store: StoreSchema): CopilotResponse {
  if (!store.thp) {
    return {
      title: "✉️ Client Email: no data",
      body: `No THP data to draft an email from.\n\n→ Upload QGIS layer on **THP Progress** page first.`,
    };
  }
  const t = store.thp;
  const metrics: SprintMetrics = {
    completed_thp: t.completed_thp,
    target_thp: t.target_thp,
    percent_complete: t.percent_complete,
    sprint_days: t.sprint_days,
    days_elapsed: t.days_elapsed,
    days_remaining: t.days_remaining,
    pace_required: t.pace_required,
    pace_actual: t.pace_actual,
    on_track: t.on_track,
  };
  const streets: [string, number][] = t.streets.map((s) => [s.name, s.count]);
  const polygons: [string, number][] = t.polygons.map((p) => [p.name, p.count]);
  const ex = t.email_extras;
  const email = generateClientEmail(
    metrics,
    `Bi-Weekly Sprint (${t.sprint_start})`,
    streets,
    polygons,
    ex
      ? {
          dueByCop: ex.due_by_cop,
          civilsActivities: ex.civils_activities,
          civilsNotes: ex.civils_notes,
        }
      : undefined
  );

  return {
    title: "✉️ Client Update Email",
    body: `**Subject:** ${email.subject}\n\n${email.body}`,
    copyText: `Subject: ${email.subject}\n\n${email.body}`,
  };
}

function actionResponse(store: StoreSchema): CopilotResponse {
  const actions: string[] = [];

  if (store.permits) {
    store.permits.alerts
      .filter((a) => a.severity === "CRITICAL")
      .slice(0, 3)
      .forEach((a) => {
        if (a.category === "S74_OVERRUN") actions.push(`**Apply for permit variation** on ${a.related_ref}. Overrun is bleeding £${store.permits!.daily_burn.toLocaleString()}/day`);
        else if (a.category === "A55B_OVERDUE") actions.push(`**Submit A55b pack immediately** for ${a.related_ref} to preserve reimbursement`);
        else if (a.category === "BLOCKAGE_CONFLICT") actions.push(`**Escalate blockage ${a.related_ref}** linked to permit overrun`);
      });
  }

  if (store.otdr && store.otdr.files_failed > 0) {
    actions.push(`**Resolve ${store.otdr.files_failed} OTDR failure(s)** to unlock AfP gate`);
  }

  if (store.thp && !store.thp.on_track && store.thp.days_remaining > 0) {
    actions.push(`**Boost THP velocity.** Need ${store.thp.pace_required.toFixed(1)}/day, running ${store.thp.pace_actual.toFixed(1)}/day`);
  }

  if (actions.length === 0) {
    return {
      title: "✅ Today's Action Plan",
      body: `All clear. No critical actions required today.\n\n${!store.thp ? "• Upload THP data to get sprint visibility\n" : ""}${!store.permits ? "• Upload permits to enable Section 74 monitoring\n" : ""}${!store.otdr ? "• Upload OTDR / photo evidence to unlock AfP gates" : ""}`,
    };
  }

  return {
    title: "🎯 Today's Action Plan",
    body: `**${actions.length} priority action${actions.length > 1 ? "s" : ""}:**\n\n${actions.map((a, i) => `${i + 1}. ${a}`).join("\n\n")}`,
  };
}

function streetsResponse(store: StoreSchema): CopilotResponse {
  if (!store.thp || store.thp.streets.length === 0) {
    return {
      title: "🛣️ Streets",
      body: `No street data available.\n\n→ Upload QGIS layer on **THP Progress** page.`,
    };
  }
  const sorted = [...store.thp.streets].sort((a, b) => b.count - a.count);
  const lines = sorted.slice(0, 20).map((s) => `  • ${s.name} · ${s.count} premises (${s.polygon})`).join("\n");
  return {
    title: `🛣️ Completed Streets (${store.thp.streets.length})`,
    body: `**Top ${Math.min(20, sorted.length)} by premises:**\n\n${lines}`,
  };
}

function polygonsResponse(store: StoreSchema): CopilotResponse {
  if (!store.thp || store.thp.polygons.length === 0) {
    return {
      title: "🗺️ Polygons",
      body: `No polygon data available.\n\n→ Upload QGIS layer on **THP Progress** page.`,
    };
  }
  const lines = [...store.thp.polygons].sort((a, b) => b.count - a.count).map((p) => `  • ${p.name} · ${p.count} premises`).join("\n");
  return {
    title: `🗺️ Completed by Polygon`,
    body: `**${store.thp.polygons.length} polygon(s):**\n\n${lines}`,
  };
}