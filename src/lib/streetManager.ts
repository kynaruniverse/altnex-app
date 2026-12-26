import {
  Permit, A55Blockage, PermitRisk, BlockageRisk, SentinelAlert, RiskLevel,
  Section74Charge, FpnFine, NonComplianceRecord,
  A55Report, A55ReportStatus, A55TrafficControl, A55PrivateProperty, A55DuctType, A55BoreFull,
  A55bBlockageType, A55bItemStatus, A55bEvidenceItem,
} from "@/types";
import { addWorkingDays, workingDaysBetween, calendarDaysBetween, parseDateOnly, todayDateOnly } from "./workingDays";

export const S74_RATE_TRAFFIC_SENSITIVE = 10000;      // Cat 0-2
export const S74_RATE_NON_TRAFFIC_SENSITIVE = 2500;   // Cat 3-4
export const A55B_WORKING_DAYS = 5;
export const GEO_MATCH_RADIUS_M = 50;

export const A55_STATUSES: A55ReportStatus[] = ["Draft", "Submitted", "Resolved"];
export const A55_TRAFFIC_CONTROLS: A55TrafficControl[] = ["None", "Survey Required", "2 Way", "3 Way"];
export const A55_PRIVATE_PROPERTY: A55PrivateProperty[] = ["No", "Yes", "Don't Know"];
export const A55_DUCT_TYPES: A55DuctType[] = ["PVC", "Steel", "Other"];
export const A55_BORE_FULL: A55BoreFull[] = ["0-50", "51-75", "76-90", "91-100"];

export interface A55bCircetItem {
  id: string;
  label: string;
  mandatory: boolean;
}

/* Circet-JWNS A55 Criteria (PPTX):
   Duct blockage evidence:
     1. 2x closed chamber with surroundings
     2. 2x open chamber with 25mm rod into sprayed bore
     3. X spray mark photo (cross not bigger than A55 paper, temporary marking paint)
     4. A55 sheet with grid ref and address
     5. If double blockage, both spray marks included
     6. Rodded both ends mandatory
     7. One A55 per duct section confirmed
   Pole blockage evidence:
     1. Full pole photo with DP number
     2. Spray at base of pole
     3. X spray mark photo
     4. Closed chamber
     5. Open chamber with 25mm rod
     6. DIG with rod at base (if applicable)
     7. Rodded both ends mandatory
*/
export const A55B_CIRCET_DUCT_ITEMS: A55bCircetItem[] = [
  { id: "duct_closed_chamber", label: "2x closed chamber with surroundings", mandatory: true },
  { id: "duct_open_chamber_rod", label: "2x open chamber with 25mm rod into sprayed bore", mandatory: true },
  { id: "duct_x_spray", label: "X spray mark photo (cross not bigger than A55 paper, temporary marking paint)", mandatory: true },
  { id: "duct_a55_sheet", label: "A55 sheet with grid ref and address", mandatory: true },
  { id: "duct_double_blockage", label: "If double blockage, both spray marks included", mandatory: false },
  { id: "duct_rodded_both_ends", label: "Rodded both ends (mandatory)", mandatory: true },
  { id: "duct_one_a55_per_section", label: "One A55 per duct section confirmed", mandatory: true },
];

export const A55B_CIRCET_POLE_ITEMS: A55bCircetItem[] = [
  { id: "pole_full_dp", label: "Full pole photo with DP number", mandatory: true },
  { id: "pole_base_spray", label: "Spray at base of pole", mandatory: true },
  { id: "pole_x_spray", label: "X spray mark photo", mandatory: true },
  { id: "pole_closed_chamber", label: "Closed chamber", mandatory: true },
  { id: "pole_open_chamber_rod", label: "Open chamber with 25mm rod", mandatory: true },
  { id: "pole_dig_with_rod", label: "DIG with rod at base (if applicable)", mandatory: false },
  { id: "pole_rodded_both_ends", label: "Rodded both ends (mandatory)", mandatory: true },
];

/* ---------- CSV parsing ---------- */

function splitCSVLine(line: string): string[] {
  const out: string[] = [];
  let cur = "", inQ = false;
  for (const ch of line) {
    if (ch === '"') inQ = !inQ;
    else if (ch === "," && !inQ) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((v) => v.trim());
}

function parseCSV(content: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let inQ = false;
  let i = content.charCodeAt(0) === 0xFEFF ? 1 : 0;
  const len = content.length;

  while (i < len) {
    const ch = content[i];
    if (inQ) {
      if (ch === '"') {
        if (content[i + 1] === '"') {
          cur += '"';
          i += 2;
        } else {
          inQ = false;
          i++;
        }
      } else {
        cur += ch;
        i++;
      }
    } else {
      if (ch === '"') {
        inQ = true;
        i++;
      } else if (ch === ",") {
        row.push(cur);
        cur = "";
        i++;
      } else if (ch === "\n") {
        row.push(cur);
        cur = "";
        if (row.length > 1 || (row.length === 1 && row[0] !== "")) {
          rows.push(row);
        }
        row = [];
        i++;
      } else if (ch === "\r") {
        row.push(cur);
        cur = "";
        if (row.length > 1 || (row.length === 1 && row[0] !== "")) {
          rows.push(row);
        }
        row = [];
        if (content[i + 1] === "\n") i += 2;
        else i++;
      } else {
        cur += ch;
        i++;
      }
    }
  }

  if (cur !== "" || row.length > 0) {
    row.push(cur);
    if (row.length > 1 || (row.length === 1 && row[0] !== "")) {
      rows.push(row);
    }
  }

  return rows;
}

function normalizeHeaders(headers: string[]): string[] {
  return headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ""));
}

function pick(row: Record<string, string>, keys: string[]): string {
  for (const k of keys) if (row[k]) return row[k];
  return "";
}

function monthIndex(name: string): number | null {
  const m = name.toLowerCase().slice(0, 3);
  const map: Record<string, number> = {
    jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
    jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
  };
  return map[m] ?? null;
}

function parseDate(s: string): string {
  if (!s) return "";
  const t = s.trim();
  if (!t) return "";
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  const dmy = t.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  const dmyName = t.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  if (dmyName) {
    const month = monthIndex(dmyName[2]);
    if (month !== null) return `${dmyName[3]}-${String(month).padStart(2, "0")}-${dmyName[1].padStart(2, "0")}`;
  }
  const mdyName = t.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})/);
  if (mdyName) {
    const month = monthIndex(mdyName[1]);
    if (month !== null) return `${mdyName[3]}-${String(month).padStart(2, "0")}-${mdyName[2].padStart(2, "0")}`;
  }
  return "";
}

function parseWorksLocationCoordinates(raw: string): { eastings?: number; northings?: number } {
  if (!raw) return {};
  const colonIdx = raw.indexOf(":");
  if (colonIdx === -1) return {};
  const coordsPart = raw.slice(colonIdx + 1).trim();
  const parts = coordsPart.split(",").map((s) => Number(s.trim()));
  if (parts.length < 2) return {};
  const e = parts[0];
  const n = parts[1];
  if (!Number.isFinite(e) || !Number.isFinite(n)) return {};
  if (e === 0 || n === 0) return {};
  return { eastings: e, northings: n };
}

export function parsePermitsCSV(content: string): Permit[] {
  const rows = parseCSV(content);
  if (rows.length < 2) return [];
  const headers = normalizeHeaders(rows[0]);
  const permits: Permit[] = [];
  for (let i = 1; i < rows.length; i++) {
    const vals = rows[i];
    if (vals.every((v) => !v || !v.trim())) continue;
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => (row[h] = vals[idx] ?? ""));

    const rcRaw = pick(row, ["roadcategory", "roadcat", "rc"]);
    const rc = rcRaw === "" ? NaN : Number(rcRaw);
    const eastRaw = pick(row, ["eastings", "easting", "x"]);
    const northRaw = pick(row, ["northings", "northing", "y"]);
    const explicitCoords = {
      eastings: eastRaw === "" ? undefined : Number(eastRaw),
      northings: northRaw === "" ? undefined : Number(northRaw),
    };
    const parsedCoords = parseWorksLocationCoordinates(pick(row, ["workslocationcoordinates"]));
    const east = explicitCoords.eastings ?? parsedCoords.eastings ?? NaN;
    const north = explicitCoords.northings ?? parsedCoords.northings ?? NaN;

    permits.push({
      permit_reference: pick(row, ["permitreferencenumber", "permitnumber", "permitid", "permitreference", "permitref"]),
      usrn: pick(row, ["usrn"]),
      highway_authority: pick(row, ["highwayauthority", "authority", "ha"]),
      street_name: pick(row, ["streetname", "street", "roadstreet"]),
      road_category: ([0, 1, 2, 3, 4].includes(rc) ? rc : 3) as Permit["road_category"],
      traffic_management_type: pick(row, ["trafficmanagementtype", "tmtype", "trafficmanagement"]),
      proposed_start_date: parseDate(pick(row, ["proposedstartdate", "startdate", "start"])),
      proposed_end_date: parseDate(pick(row, ["proposedenddate", "enddate", "end"])),
      reasonable_period_end_date: parseDate(pick(row, ["reasonableperiodenddate", "reasonableenddate", "reasonableperiodend", "s74reasonableperiodenddate"])) || undefined,
      work_status: pick(row, ["workstatus", "status"]),
      a55_blockage_ref: pick(row, ["a55reference", "a55ref", "a55blockageref", "a55blockagereference"]) || undefined,
      eastings: isFinite(east) && east > 0 ? east : undefined,
      northings: isFinite(north) && north > 0 ? north : undefined,
    });
  }
  return permits.filter((p) => p.permit_reference);
}

export function parseBlockagesCSV(content: string): A55Blockage[] {
  const rows = parseCSV(content);
  if (rows.length < 2) return [];
  const headers = normalizeHeaders(rows[0]);
  const blockages: A55Blockage[] = [];
  for (let i = 1; i < rows.length; i++) {
    const vals = rows[i];
    if (vals.every((v) => !v || !v.trim())) continue;
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => (row[h] = vals[idx] ?? ""));

    const east = Number(pick(row, ["eastings", "easting", "x"]));
    const north = Number(pick(row, ["northings", "northing", "y"]));
    const statusRaw = pick(row, ["status", "workstatus"]).toUpperCase();
    let status: A55Blockage["status"] = "REPORTED";
    if (statusRaw.includes("A55B") || statusRaw.includes("SUBMIT")) status = "A55B_SUBMITTED";
    else if (statusRaw.includes("REPAIR") || statusRaw.includes("COMPLETE")) status = "REPAIRED";
    else if (statusRaw.includes("PROGRESS") || statusRaw.includes("ACTIVE")) status = "IN_PROGRESS";

    blockages.push({
      blockage_ref: pick(row, ["blockagereference", "blockageref", "a55reference", "a55ref", "ref"]),
      eastings: isFinite(east) ? east : 0,
      northings: isFinite(north) ? north : 0,
      usrn: pick(row, ["usrn"]) || undefined,
      reported_date: parseDate(pick(row, ["reporteddate", "datereported", "reported"])),
      repair_completed_date: parseDate(pick(row, ["repaircompleted", "repairdate", "completeddate", "repairstart"])),
      status,
      notes: pick(row, ["notes", "comments"]) || undefined,
    });
  }
  return blockages.filter((b) => b.blockage_ref);
}

/* ---------- Risk evaluation ---------- */

function dailyRate(roadCategory: number): number {
  return roadCategory <= 2 ? S74_RATE_TRAFFIC_SENSITIVE : S74_RATE_NON_TRAFFIC_SENSITIVE;
}

function statusPhase(status: string): "ACTIVE" | "COMPLETED" | "SCHEDULED" | "CANCELLED" {
  const s = status.toLowerCase();
  if (s.includes("cancel") || s.includes("withdraw")) return "CANCELLED";
  if (s.includes("complete") || s.includes("closed") || s === "works closed") return "COMPLETED";
  if (s.includes("progress") || s.includes("started") || s.includes("in progress")) return "ACTIVE";
  if (s.includes("proposed") || s.includes("planned") || s.includes("granted") || s.includes("permit")) return "SCHEDULED";
  return "SCHEDULED";
}

/** Permits that evaluatePermit() skips because no readable end date was found (cancelled permits excluded). */
export function permitsMissingEndDate(permits: Permit[]): Permit[] {
  return permits.filter(
    (p) => !p.proposed_end_date && !p.reasonable_period_end_date && statusPhase(p.work_status) !== "CANCELLED"
  );
}

export function evaluatePermit(permit: Permit, today: Date = new Date()): PermitRisk {
  const todayD = todayDateOnly(today);
  const endDate = permit.reasonable_period_end_date || permit.proposed_end_date;
  const end = endDate ? parseDateOnly(endDate) : null;
  const rate = dailyRate(permit.road_category);
  const phase = statusPhase(permit.work_status);

  if (phase === "CANCELLED" || !end) {
    return {
      permit, risk_level: "IGNORE", days_remaining: 0, daily_charge: rate,
      current_exposure: 0, days_of_exposure: 0, recommendation: "Cancelled or no end date.",
    };
  }

  const daysRemaining = calendarDaysBetween(todayD, end);

  if (phase === "SCHEDULED") {
    return {
      permit, risk_level: "SCHEDULED", days_remaining: daysRemaining, daily_charge: rate,
      current_exposure: 0, days_of_exposure: 0,
      recommendation: daysRemaining <= 3
        ? "Permit starts soon: confirm resources ready."
        : "Scheduled. No immediate action.",
    };
  }

  if (phase === "COMPLETED") {
    return {
      permit, risk_level: "CLOSED", days_remaining: daysRemaining, daily_charge: rate,
      current_exposure: 0, days_of_exposure: 0,
      recommendation: "Completed. Verify actual completion date on Street Manager if overrun was suspected.",
    };
  }

  // ACTIVE
  if (daysRemaining < 0) {
    const overrun = Math.abs(daysRemaining);
    return {
      permit, risk_level: "CRITICAL", days_remaining: daysRemaining, daily_charge: rate,
      current_exposure: overrun * rate, days_of_exposure: overrun,
      recommendation: `OVERRUN by ${overrun} day(s). Estimated exposure £${(overrun * rate).toLocaleString()}. Apply for permit variation IMMEDIATELY. Growing at £${rate.toLocaleString()}/day.`,
    };
  }
  if (daysRemaining <= 3) {
    return {
      permit, risk_level: "HIGH", days_remaining: daysRemaining, daily_charge: rate,
      current_exposure: 0, days_of_exposure: 0,
      recommendation: daysRemaining === 0
        ? "Expires TODAY. Submit permit variation or confirm completion today."
        : `Expires in ${daysRemaining} day(s). Submit permit variation or confirm completion date.`,
    };
  }
  if (daysRemaining <= 7) {
    return {
      permit, risk_level: "MEDIUM", days_remaining: daysRemaining, daily_charge: rate,
      current_exposure: 0, days_of_exposure: 0,
      recommendation: `Expires in ${daysRemaining} day(s). Review civils progress.`,
    };
  }
  return {
    permit, risk_level: "LOW", days_remaining: daysRemaining, daily_charge: rate,
    current_exposure: 0, days_of_exposure: 0,
    recommendation: "Within permit window.",
  };
}

export function evaluateBlockage(
  blockage: A55Blockage,
  permits: Permit[],
  permitRisks: PermitRisk[],
  today: Date = new Date()
): BlockageRisk {
  const todayD = todayDateOnly(today);
  // Find related permits
  const related: Permit[] = [];
  for (const p of permits) {
    let match = false;
    if (blockage.blockage_ref && p.a55_blockage_ref && p.a55_blockage_ref === blockage.blockage_ref) match = true;
    if (blockage.usrn && p.usrn && p.usrn === blockage.usrn) match = true;
    if (!match && p.eastings && p.northings && blockage.eastings && blockage.northings) {
      const d = Math.hypot(p.eastings - blockage.eastings, p.northings - blockage.northings);
      if (d <= GEO_MATCH_RADIUS_M) match = true;
    }
    if (match) related.push(p);
  }

  const relatedRefs = related.map((p) => p.permit_reference);
  const relatedRisks = permitRisks.filter((pr) => relatedRefs.includes(pr.permit.permit_reference));

  const worstOrder: RiskLevel[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "SCHEDULED", "CLOSED", "IGNORE"];
  const worstRisk: RiskLevel = relatedRisks.length === 0
    ? "IGNORE"
    : relatedRisks.reduce<RiskLevel>((worst, pr) => {
        const wi = worstOrder.indexOf(worst);
        const ri = worstOrder.indexOf(pr.risk_level);
        return ri < wi ? pr.risk_level : worst;
      }, "IGNORE");

  let a55bStatus: BlockageRisk["a55b_status"] = "N/A";
  let a55bDeadline: string | undefined;
  let wdToDeadline: number | undefined;

  if (blockage.status === "A55B_SUBMITTED") {
    a55bStatus = "SUBMITTED";
  } else if (blockage.status === "REPAIRED" && blockage.repair_completed_date) {
    const repairDate = parseDateOnly(blockage.repair_completed_date);
    const deadline = addWorkingDays(repairDate, A55B_WORKING_DAYS);
    a55bDeadline = `${deadline.getFullYear()}-${String(deadline.getMonth() + 1).padStart(2, "0")}-${String(deadline.getDate()).padStart(2, "0")}`;
    wdToDeadline = workingDaysBetween(todayD, deadline);
    if (wdToDeadline < 0) a55bStatus = "OVERDUE";
    else if (wdToDeadline <= 2) a55bStatus = "DUE_SOON";
    else a55bStatus = "NOT_DUE";
  }

  let severity: RiskLevel = worstRisk;
  if (a55bStatus === "OVERDUE") severity = "CRITICAL";
  else if (a55bStatus === "DUE_SOON" && worstOrder.indexOf(severity) > 1) severity = "HIGH";

  let recommendation = "No action required.";
  if (a55bStatus === "OVERDUE") {
    recommendation = `A55b submission is ${Math.abs(wdToDeadline ?? 0)} working day(s) OVERDUE. Submit immediately to preserve A55 reimbursement.`;
  } else if (a55bStatus === "DUE_SOON") {
    recommendation = `A55b deadline in ${wdToDeadline} working day(s) (${a55bDeadline}). Prepare submission pack.`;
  } else if (worstRisk === "CRITICAL" && related.length > 0) {
    recommendation = `Blockage depends on permit(s) at risk of Section 74 overrun (${relatedRefs.join(", ")}). Escalate to civils delivery.`;
  } else if (worstRisk === "HIGH") {
    recommendation = `Blockage linked to permit expiring soon. Confirm repair schedule.`;
  } else if (blockage.status === "REPAIRED" && !blockage.repair_completed_date) {
    recommendation = "Marked repaired. Add repair completion date to track A55b window.";
  } else if (blockage.status === "REPORTED") {
    recommendation = "Reported. Awaiting repair scheduling.";
  } else if (blockage.status === "IN_PROGRESS") {
    recommendation = "Repair in progress.";
  }

  return {
    blockage,
    a55b_deadline: a55bDeadline,
    working_days_to_deadline: wdToDeadline,
    a55b_status: a55bStatus,
    related_permit_refs: relatedRefs,
    related_permit_risk: worstRisk,
    severity,
    recommendation,
  };
}

export function generateAlerts(
  permitRisks: PermitRisk[],
  blockageRisks: BlockageRisk[]
): SentinelAlert[] {
  const alerts: SentinelAlert[] = [];
  const orderedPermits = [...permitRisks].sort((a, b) => {
    if (b.current_exposure !== a.current_exposure) return b.current_exposure - a.current_exposure;
    return a.days_remaining - b.days_remaining;
  });

  for (const pr of orderedPermits) {
    if (pr.risk_level === "CRITICAL") {
      alerts.push({
        severity: "CRITICAL",
        category: "S74_OVERRUN",
        title: `Section 74 overrun: ${pr.permit.permit_reference}`,
        message: `${pr.permit.street_name ?? "Street"}: overrun by ${pr.days_of_exposure} day(s), £${pr.current_exposure.toLocaleString()} exposure and growing at £${pr.daily_charge.toLocaleString()}/day.`,
        related_ref: pr.permit.permit_reference,
      });
    } else if (pr.risk_level === "HIGH") {
      alerts.push({
        severity: "HIGH",
        category: "S74_AT_RISK",
        title: pr.days_remaining === 0
          ? `Permit expires today: ${pr.permit.permit_reference}`
          : `Permit expiring in ${pr.days_remaining} day(s): ${pr.permit.permit_reference}`,
        message: `${pr.permit.street_name ?? "Street"}: ${pr.recommendation}`,
        related_ref: pr.permit.permit_reference,
      });
    }
  }

  for (const br of blockageRisks) {
    if (br.a55b_status === "OVERDUE") {
      alerts.push({
        severity: "CRITICAL",
        category: "A55B_OVERDUE",
        title: `A55b submission OVERDUE: ${br.blockage.blockage_ref}`,
        message: `${Math.abs(br.working_days_to_deadline ?? 0)} working day(s) past the 5-day window. Submit evidence immediately to preserve reimbursement.`,
        related_ref: br.blockage.blockage_ref,
      });
    } else if (br.a55b_status === "DUE_SOON") {
      alerts.push({
        severity: "HIGH",
        category: "A55B_SOON",
        title: `A55b deadline in ${br.working_days_to_deadline} working day(s): ${br.blockage.blockage_ref}`,
        message: `Deadline ${br.a55b_deadline}. Prepare Openreach evidence pack (depth rod, duct seal, labels, reinstatement).`,
        related_ref: br.blockage.blockage_ref,
      });
    } else if (br.severity === "CRITICAL" && br.related_permit_refs.length > 0) {
      alerts.push({
        severity: "CRITICAL",
        category: "BLOCKAGE_CONFLICT",
        title: `Blockage ${br.blockage.blockage_ref} at risk from permit overrun`,
        message: `Linked to permit(s): ${br.related_permit_refs.join(", ")}. Escalate to delivery manager.`,
        related_ref: br.blockage.blockage_ref,
      });
    }
  }

  const sevOrder = { CRITICAL: 0, HIGH: 1, MEDIUM: 2 };
  return alerts.sort((a, b) => sevOrder[a.severity] - sevOrder[b.severity]);
}

/* ---------- Sample data for testing ---------- */

// Relative dates so Load Sample always shows the same demo states
// (CRITICAL / HIGH / MEDIUM / LOW) regardless of when it is loaded.
function sampleDatePlusDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function sampleIsoPlusDays(days: number): string {
  return new Date(Date.now() + days * 86400000).toISOString();
}

export const SAMPLE_PERMITS_CSV = `Permit Reference Number,USRN,Highway Authority,Street Name,Road Category,Traffic Management Type,Proposed Start Date,Proposed End Date,Work Status,Eastings,Northings,A55 Reference
TSR-2026-001,8401426,Cambridgeshire County Council,High Street,2,Multi-Way Signals,${sampleDatePlusDays(-10)},${sampleDatePlusDays(-3)},In Progress,545200,258300,A55-CB1-8401
TSR-2026-002,8401427,Cambridgeshire County Council,Mill Road,2,Road Closure,${sampleDatePlusDays(-2)},${sampleDatePlusDays(5)},In Progress,545350,258420,A55-CB1-8402
TSR-2026-003,8401428,Cambridgeshire County Council,Station Road,3,Give and Take,${sampleDatePlusDays(-5)},${sampleDatePlusDays(10)},In Progress,545500,258600,
TSR-2026-004,8401429,Cambridgeshire County Council,Park Lane,1,Two-Way Signals,${sampleDatePlusDays(-7)},${sampleDatePlusDays(0)},In Progress,545100,258150,A55-CB1-8404`;

export const SAMPLE_BLOCKAGES_CSV = `Blockage Reference,Eastings,Northings,USRN,Reported Date,Repair Completed,Status,Notes
A55-CB1-8401,545205,258305,8401426,${sampleDatePlusDays(-10)},${sampleDatePlusDays(-6)},REPAIRED,Duct cleared - awaiting A55b submission
A55-CB1-8402,545352,258422,8401427,${sampleDatePlusDays(-2)},,IN_PROGRESS,Crew on site
A55-CB1-8404,545105,258155,8401429,${sampleDatePlusDays(-3)},,REPORTED,Initial survey`;

export function normalizePermitFromApi(raw: Record<string, unknown>): Permit {
  const rcVal = raw.road_category;
  const rc = rcVal === "" || rcVal === null || rcVal === undefined ? NaN : Number(rcVal);
  const eastVal = raw.eastings;
  const east = eastVal === "" || eastVal === null || eastVal === undefined ? NaN : Number(eastVal);
  const northVal = raw.northings;
  const north = northVal === "" || northVal === null || northVal === undefined ? NaN : Number(northVal);
  return {
    permit_reference: String(raw.permit_reference ?? "").trim(),
    usrn: String(raw.usrn ?? "").trim(),
    highway_authority: String(raw.highway_authority ?? "").trim(),
    street_name: String(raw.street_name ?? "").trim(),
    road_category: ([0, 1, 2, 3, 4].includes(rc) ? rc : 3) as Permit["road_category"],
    traffic_management_type: String(raw.traffic_management_type ?? "").trim(),
    proposed_start_date: String(raw.proposed_start_date ?? "").slice(0, 10),
    proposed_end_date: String(raw.proposed_end_date ?? "").slice(0, 10),
    reasonable_period_end_date: raw.reasonable_period_end_date
      ? String(raw.reasonable_period_end_date).slice(0, 10)
      : undefined,
    work_status: String(raw.work_status ?? "").trim(),
    a55_blockage_ref: raw.a55_blockage_ref ? String(raw.a55_blockage_ref).trim() : undefined,
    eastings: Number.isFinite(east) && east > 0 ? east : undefined,
    northings: Number.isFinite(north) && north > 0 ? north : undefined,
  };
}

/* ---------- Compliance parsers (S74 / FPN / Non-compliance) ---------- */

function parseCurrency(raw: string): number | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/[£,\s]/g, "").replace(/[^0-9.\-]/g, "");
  if (!cleaned) return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : undefined;
}

function parseIntSafe(raw: string): number | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/[^0-9\-]/g, "");
  if (!cleaned) return undefined;
  const n = parseInt(cleaned, 10);
  return Number.isFinite(n) ? n : undefined;
}

function parseYesNo(raw: string): boolean {
  const v = (raw || "").trim().toLowerCase();
  return v === "yes" || v === "y" || v === "true" || v === "1";
}

export function parseS74CSV(content: string): Section74Charge[] {
  const rows = parseCSV(content);
  if (rows.length < 2) return [];
  const headers = normalizeHeaders(rows[0]);
  const charges: Section74Charge[] = [];
  for (let i = 1; i < rows.length; i++) {
    const vals = rows[i];
    if (vals.every((v) => !v || !v.trim())) continue;
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => (row[h] = vals[idx] ?? ""));

    const s74_ref = pick(row, ["section74referencenumber", "section74reference"]);
    if (!s74_ref) continue;

    const rcRaw = pick(row, ["roadcategory"]);
    const rc = rcRaw === "" ? NaN : Number(rcRaw);

    charges.push({
      works_reference: pick(row, ["worksreferencenumber"]),
      permit_reference: pick(row, ["permitreferencenumber"]),
      s74_reference: s74_ref,
      promoter: pick(row, ["promoter"]),
      highway_authority: pick(row, ["highwayauthority"]),
      road_street: pick(row, ["roadstreet"]),
      town: pick(row, ["town"]) || undefined,
      area: pick(row, ["area"]) || undefined,
      road_category: [0, 1, 2, 3, 4].includes(rc) ? rc : 3,
      traffic_sensitive: parseYesNo(pick(row, ["trafficsensitive"])),
      inspection_date: parseDate(pick(row, ["inspectiondate"])) || undefined,
      reasonable_period_end_date: parseDate(pick(row, ["reasonableperiodenddate"])) || undefined,
      status: pick(row, ["status"]),
      final_agreed_amount: parseCurrency(pick(row, ["finalagreedamount"])),
      final_days_overrun: parseIntSafe(pick(row, ["finalnumberdaysofoverrun"])),
      draft_invoice_amount: parseCurrency(pick(row, ["draftinvoiceamount"])),
      draft_days_overrun: parseIntSafe(pick(row, ["draftnumberdaysofoverrun"])),
        final_invoice_issue_date: parseDate(pick(row, ["finalinvoiceissuedate"])) || undefined,
        final_invoice_reference: pick(row, ["finalinvoicereference"]) || undefined,
        warning_date_created: parseDate(pick(row, ["warningdatecreated"])) || undefined,
        usrn: pick(row, ["usrn"]) || undefined,
      });
  }
  return charges;
}

export function parseFpnCSV(content: string): FpnFine[] {
  const rows = parseCSV(content);
  if (rows.length < 2) return [];
  const headers = normalizeHeaders(rows[0]);
  const fines: FpnFine[] = [];
  for (let i = 1; i < rows.length; i++) {
    const vals = rows[i];
    if (vals.every((v) => !v || !v.trim())) continue;
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => (row[h] = vals[idx] ?? ""));

    const fpnNumber = pick(row, ["fpnnumber"]);
    if (!fpnNumber) continue;

    fines.push({
      works_reference: pick(row, ["worksreferencenumber"]),
      fpn_number: fpnNumber,
      fpn_status: pick(row, ["fpnstatus"]),
      offence_code: pick(row, ["offencecode"]),
      offence_date: parseDate(pick(row, ["offencedate"])) || undefined,
      offence_details: pick(row, ["offencedetails"]) || undefined,
      issuing_authority: pick(row, ["issuingauthority"]),
      issue_date_time: pick(row, ["issuedateandtime"]) || undefined,
      works_promoter: pick(row, ["workspromoter"]),
      road_street: pick(row, ["roadstreet"]) || undefined,
      town: pick(row, ["town"]) || undefined,
      usrn: pick(row, ["usrn"]) || undefined,
      authorised_officer_name: pick(row, ["authorisedofficername"]) || undefined,
    });
  }
  return fines;
}

export function parseNonComplianceCSV(content: string): NonComplianceRecord[] {
  const rows = parseCSV(content);
  if (rows.length < 2) return [];
  const headers = normalizeHeaders(rows[0]);
  const records: NonComplianceRecord[] = [];
  for (let i = 1; i < rows.length; i++) {
    const vals = rows[i];
    if (vals.every((v) => !v || !v.trim())) continue;
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => (row[h] = vals[idx] ?? ""));

    const ref = pick(row, ["noncompliancereferencenumber", "noncompliancereference"]);
    if (!ref) continue;

    records.push({
      non_compliance_reference: ref,
      promoter: pick(row, ["promoter"]),
      highway_authority: pick(row, ["highwayauthority"]),
      created_date: parseDate(pick(row, ["createddate"])) || undefined,
      no_of_inspections: parseIntSafe(pick(row, ["noofinspections"])) ?? 0,
      non_compliance_status: pick(row, ["noncompliancestatus"]),
      most_recent_inspection_type: pick(row, ["mostrecentinspectiontype"]) || undefined,
      most_recent_inspection_outcome: pick(row, ["mostrecentinspectionoutcome"]) || undefined,
      ha_response: pick(row, ["haresponse"]) || undefined,
      promoter_response: pick(row, ["promoterresponse"]) || undefined,
    });
  }
  return records;
}

/* ---------- Sample compliance data ---------- */

export const SAMPLE_S74_CSV = `Works reference number,Permit reference number,Section 74 reference number,Warning date created,Promoter,Highway authority,Location types,Location description,Road/Street,Town,Area,Road category,Traffic sensitive,Inspection date,Reasonable period end date,Overrun warning reasons,Status,HA status changed date,Promoter response,Promoter status changed date,Promoter additional details,Draft invoice amount,Draft number days of overrun,Draft issued date,Draft invoice reference,Draft invoice additional details,Final agreed amount,Final number days of overrun,Final invoice issue date,Final invoice reference,Final additional details,USRN,Section 74 evidence,Workstream prefix
SAMPLE-WR-1,SAMPLE-PERMIT-1,S74-SAMPLE-001,10-11-2026,SAMPLE PROMOTER LTD,ESSEX COUNTY COUNCIL,Section,Section 1,High Street,BRIGHTLINGSEA,ESS,4,No,05-11-2026,12-11-2026,Overrun,Resolved,20-11-2026,Agreed,20-11-2026,,1250.00,3,15-11-2026,DRAFT-001,,1250.00,2,25-11-2026,FINAL-001,,8401426,,305
SAMPLE-WR-2,SAMPLE-PERMIT-2,S74-SAMPLE-002,15-11-2026,SAMPLE PROMOTER LTD,ESSEX COUNTY COUNCIL,Section,Section 2,Mill Road,CAMBRIDGE,CAM,2,Yes,20-11-2026,25-11-2026,Overrun,Warning issued,22-11-2026,,,,3000.00,2,25-11-2026,DRAFT-002,,,,,,,,,,,305`;

export const SAMPLE_FPN_CSV = `Works reference number,FPN number,FPN status,Offence code,Offence date,Offence details,Authorised officer name,Officer contact details,Officer address,Representations contact,Representations contact address,Payment methods,Works promoter,Issuing authority,Issue date and time,Road/Street,Area,USRN,Attach photo evidence,Workstream prefix,Town,Status changed date
SAMPLE-WR-1,FPN-SAMPLE-001,Issued,FPN001,10-11-2026,Works outside permitted hours,Officer Name,01234567890,1 Council Road,Reps Contact,Reps Address,Bank transfer,SAMPLE PROMOTER LTD,ESSEX COUNTY COUNCIL,15-11-2026 10:30,High Street,ESS,8401426,,305,BRIGHTLINGSEA,`;

export const SAMPLE_NC_CSV = `Non-compliance reference number,Promoter,Highway Authority,Created date,No of inspections,Non-compliance status,HA response,HA response date,Promoter response,Promoter response date,Most recent inspection type,Most recent inspection outcome,Most recent inspection promoter response status,Most recent inspection HA response status
NC-SAMPLE-001,SAMPLE PROMOTER LTD,ESSEX COUNTY COUNCIL,12-11-2026,2,Open,Reinstatement poor,15-11-2026,Pending review,,Follow-up,Failed,Pending,Open`;

/* ---------- A55 report helpers ---------- */

export function newA55ReportId(): string {
  return `a55-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function emptyA55Report(): A55Report {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  return {
    id: newA55ReportId(),
    reference: "",
    date: today,
    status: "Draft",
    work_required: { desilt: false, blockage: true, surface: false, traffic_management: false },
    traffic_control: "None",
    engineer: "",
    tel_no: "",
    exchange: "",
    dfe_ref: "",
    os_ref: "",
    ouc: "",
    cow_est_no: "",
    css_cosmoss_ord_no: "",
    private_property: "No",
    box_a_type: "",
    box_b_type: "",
    duct_section_no: "",
    ee_section_length_m: 0,
    duct_type: "PVC",
    percentage_bore_full: "0-50",
    no_of_cables_in_bore: 0,
    proposed_cable: "",
    proposed_cable_diameter_mm: 0,
    lengths: {
      l1: { soft_m: 0, footway_m: 0, carriageway_m: 0 },
      l2: { soft_m: 0, footway_m: 0, carriageway_m: 0 },
      l3: { soft_m: 0, footway_m: 0, carriageway_m: 0 },
    },
    comments: "",
    rodded_both_ways: false,
    blockage_type: undefined,
    a55b_evidence: undefined,
    created_at: now,
    last_updated: now,
  };
}

export function cloneA55Report(r: A55Report): A55Report {
  const l = r.lengths ?? {
    l1: { soft_m: 0, footway_m: 0, carriageway_m: 0 },
    l2: { soft_m: 0, footway_m: 0, carriageway_m: 0 },
    l3: { soft_m: 0, footway_m: 0, carriageway_m: 0 },
  };
  const wr = r.work_required ?? { desilt: false, blockage: true, surface: false, traffic_management: false };
  const ev = r.a55b_evidence
    ? { items: r.a55b_evidence.items.map((i) => ({ ...i })) }
    : undefined;
  return {
    ...r,
    work_required: { ...wr },
    lengths: {
      l1: { ...l.l1 },
      l2: { ...l.l2 },
      l3: { ...l.l3 },
    },
    a55b_evidence: ev,
  };
}

export function validateA55Report(r: A55Report): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!r.reference.trim()) missing.push("Reference");
  if (!r.date) missing.push("Date");
  if (!r.work_required.desilt && !r.work_required.blockage && !r.work_required.surface && !r.work_required.traffic_management) {
    missing.push("At least one work required");
  }
  if (!r.engineer.trim()) missing.push("Engineer");
  if (!r.blockage_ref && !r.os_ref.trim()) missing.push("Blockage ref or O/S grid ref");
  if (!r.rodded_both_ways) missing.push("Rodded from both ways");
  return { ok: missing.length === 0, missing };
}

export function summariseA55Reports(reports: A55Report[]): { total: number; draft: number; submitted: number; resolved: number } {
  const counts = { total: reports.length, draft: 0, submitted: 0, resolved: 0 };
  for (const r of reports) {
    if (r.status === "Submitted") counts.submitted++;
    else if (r.status === "Resolved") counts.resolved++;
    else counts.draft++;
  }
  return counts;
}

export function setA55bBlockageType(r: A55Report, type: A55bBlockageType): A55Report {
  const circet = type === "duct" ? A55B_CIRCET_DUCT_ITEMS : A55B_CIRCET_POLE_ITEMS;
  const existing = r.a55b_evidence?.items ?? [];
  const byId = new Map(existing.map((i) => [i.id, i] as const));
  const items: A55bEvidenceItem[] = circet.map((c) => {
    const found = byId.get(c.id);
    if (found) return found;
    return { id: c.id, status: "Not started" as A55bItemStatus };
  });
  return { ...r, blockage_type: type, a55b_evidence: { items } };
}

export function ensureA55bItems(r: A55Report): A55Report {
  if (!r.blockage_type) return r;
  return setA55bBlockageType(r, r.blockage_type);
}

export function evaluateA55bVerdict(r: A55Report): "PASS" | "PENDING" | "FAIL" | "N/A" {
  if (!r.blockage_type) return "N/A";
  const items = r.a55b_evidence?.items ?? [];
  if (items.length === 0) return "N/A";
  if (items.some((i) => i.status === "Fail")) return "FAIL";
  const circet = r.blockage_type === "duct" ? A55B_CIRCET_DUCT_ITEMS : A55B_CIRCET_POLE_ITEMS;
  const allMandatoryPass = circet
    .filter((c) => c.mandatory)
    .every((c) => items.find((i) => i.id === c.id)?.status === "Pass");
  if (allMandatoryPass) return "PASS";
  return "PENDING";
}

export interface A55bDeadlineResult {
  deadline?: string;
  working_days_to_deadline?: number;
  status: "NOT_DUE" | "DUE_SOON" | "OVERDUE" | "N/A";
}

export function computeA55bDeadline(
  r: A55Report,
  blockages: A55Blockage[],
  today: Date = new Date()
): A55bDeadlineResult {
  if (!r.blockage_ref) return { status: "N/A" };
  const blockage = blockages.find((b) => b.blockage_ref === r.blockage_ref);
  if (!blockage || !blockage.repair_completed_date) return { status: "N/A" };
  const repairDate = parseDateOnly(blockage.repair_completed_date);
  const deadline = addWorkingDays(repairDate, A55B_WORKING_DAYS);
  const deadlineStr = `${deadline.getFullYear()}-${String(deadline.getMonth() + 1).padStart(2, "0")}-${String(deadline.getDate()).padStart(2, "0")}`;
  const todayD = todayDateOnly(today);
  const wdToDeadline = workingDaysBetween(todayD, deadline);
  let status: A55bDeadlineResult["status"] = "NOT_DUE";
  if (wdToDeadline < 0) status = "OVERDUE";
  else if (wdToDeadline <= 2) status = "DUE_SOON";
  return { deadline: deadlineStr, working_days_to_deadline: wdToDeadline, status };
}

export const SAMPLE_A55_REPORTS: A55Report[] = [
  {
    id: "a55-sample-1",
    reference: "A55-CB1-8401",
    date: sampleDatePlusDays(-10),
    status: "Submitted",
    blockage_ref: "A55-CB1-8401",
    permit_ref: "TSR-2026-001",
    work_package_ref: "WP-CIV-01",
    work_required: { desilt: false, blockage: true, surface: false, traffic_management: false },
    traffic_control: "None",
    engineer: "Shaun Goddard",
    tel_no: "7557038805",
    exchange: "IVER V8048",
    dfe_ref: "",
    os_ref: "545205,258305",
    ouc: "",
    cow_est_no: "WCGMM10N",
    css_cosmoss_ord_no: "",
    private_property: "No",
    box_a_type: "JMF104",
    box_b_type: "JMF106",
    duct_section_no: "DS-01",
    ee_section_length_m: 85,
    duct_type: "PVC",
    percentage_bore_full: "0-50",
    no_of_cables_in_bore: 2,
    proposed_cable: "TBC",
    proposed_cable_diameter_mm: 25,
    lengths: {
      l1: { soft_m: 12, footway_m: 20, carriageway_m: 53 },
      l2: { soft_m: 0, footway_m: 40, carriageway_m: 0 },
      l3: { soft_m: 0, footway_m: 0, carriageway_m: 0 },
    },
    comments: "Two spans tree surgery required from DP4 (WP4) to WP5. Bangers Road South.",
    rodded_both_ways: true,
    blockage_type: "duct",
    a55b_evidence: {
      items: [
        { id: "duct_closed_chamber", status: "Pass", evidence_ref: "chamber_closed_01.jpg" },
        { id: "duct_open_chamber_rod", status: "Pass", evidence_ref: "chamber_open_01.jpg" },
        { id: "duct_x_spray", status: "Pass", evidence_ref: "spray_x_01.jpg" },
        { id: "duct_a55_sheet", status: "Pass", evidence_ref: "a55_sheet.pdf" },
        { id: "duct_double_blockage", status: "Not started" },
        { id: "duct_rodded_both_ends", status: "Pass" },
        { id: "duct_one_a55_per_section", status: "Pass" },
      ],
    },
    created_at: sampleIsoPlusDays(-10),
    last_updated: sampleIsoPlusDays(-10),
  },
  {
    id: "a55-sample-2",
    reference: "A55-CB1-8402",
    date: sampleDatePlusDays(-8),
    status: "Draft",
    blockage_ref: "A55-CB1-8402",
    permit_ref: "TSR-2026-002",
    work_required: { desilt: false, blockage: true, surface: false, traffic_management: false },
    traffic_control: "Survey Required",
    engineer: "Shaun Goddard",
    tel_no: "",
    exchange: "IVER V8048",
    dfe_ref: "",
    os_ref: "545352,258422",
    ouc: "",
    cow_est_no: "",
    css_cosmoss_ord_no: "",
    private_property: "Don't Know",
    box_a_type: "JMF106",
    box_b_type: "JMF104",
    duct_section_no: "DS-02",
    ee_section_length_m: 60,
    duct_type: "PVC",
    percentage_bore_full: "51-75",
    no_of_cables_in_bore: 1,
    proposed_cable: "",
    proposed_cable_diameter_mm: 0,
    lengths: {
      l1: { soft_m: 0, footway_m: 0, carriageway_m: 0 },
      l2: { soft_m: 0, footway_m: 0, carriageway_m: 0 },
      l3: { soft_m: 0, footway_m: 0, carriageway_m: 0 },
    },
    comments: "Awaiting rod both ends.",
    rodded_both_ways: false,
    blockage_type: "duct",
    a55b_evidence: {
      items: [
        { id: "duct_closed_chamber", status: "In progress" },
        { id: "duct_open_chamber_rod", status: "Not started" },
        { id: "duct_x_spray", status: "Not started" },
        { id: "duct_a55_sheet", status: "Not started" },
        { id: "duct_double_blockage", status: "Not started" },
        { id: "duct_rodded_both_ends", status: "Not started" },
        { id: "duct_one_a55_per_section", status: "Not started" },
      ],
    },
    created_at: sampleIsoPlusDays(-8),
    last_updated: sampleIsoPlusDays(-8),
  },
];

/* ---------- A55b item update merge (pure, testable) ---------- */

export interface A55bItemUpdate {
  status?: A55bItemStatus;
  evidence_ref?: string;
  evidence_timestamp?: string;
  latitude?: number;
  longitude?: number;
}

export interface MergeA55bResult {
  updated: A55Report[];
  found: boolean;
  updatedReport?: A55Report;
}

export function mergeA55bItemUpdate(
  reports: A55Report[],
  reportId: string,
  itemId: string,
  updates: A55bItemUpdate
): MergeA55bResult {
  let found = false;
  let updatedReport: A55Report | undefined;

  const updated = reports.map((r) => {
    if (r.id !== reportId) return r;
    if (!r.a55b_evidence) return r;

    const items = r.a55b_evidence.items.map((i) => {
      if (i.id !== itemId) return i;
      found = true;
      const next: A55bEvidenceItem = { ...i };
      if ("status" in updates && updates.status !== undefined) next.status = updates.status;
      if ("evidence_ref" in updates) next.evidence_ref = updates.evidence_ref;
      if ("evidence_timestamp" in updates) next.evidence_timestamp = updates.evidence_timestamp;
      if ("latitude" in updates) next.latitude = updates.latitude;
      if ("longitude" in updates) next.longitude = updates.longitude;
      return next;
    });

    const nextReport: A55Report = {
      ...r,
      a55b_evidence: { items },
      last_updated: new Date().toISOString(),
    };
    updatedReport = nextReport;
    return nextReport;
  });

  return { updated, found, updatedReport };
}