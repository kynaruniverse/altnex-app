export interface PremiseFeature {
  premise_id: string;
  postcode: string;
  street_name: string;
  polygon_id: string;
  status: string;
  completion_date: string;
  fat_id?: string;
  olt_id?: string;
  geometry?: { type: "Point"; coordinates: [number, number] };
}

export interface SprintMetrics {
  completed_thp: number;
  target_thp: number;
  percent_complete: number;
  sprint_days: number;
  days_elapsed: number;
  days_remaining: number;
  pace_required: number;
  pace_actual: number;
  on_track: boolean;
}

export interface OtdrEvent {
  event_number: number;
  event_type: string;
  distance_m: number;
  splice_loss_db: number;
  reflection_db: number;
  status: "PASS" | "FAIL" | "INFO";
  _interpretation?: string;
}

export interface OtdrVerdict {
  passed: boolean;
  failures: Array<{ event_number: number; reason: string }>;
  warnings: Array<{ event_number: number; reason: string }>;
  total_event_loss_db: number;
}

export interface OtdrThresholdsUsed {
  splice_max_db: number;
  connector_max_db: number;
  splitter_max_db: number;
  cable_loss_max_db_km: number;
  budget_max_db: number;
}

export interface OtdrBudgetSummary {
  max_loss_db: number;
  actual_loss_db: number;
  remaining_db: number;
  within_budget: boolean;
  cable_length_km: number;
}

export interface OtdrParseResult {
  file_name: string;
  parsed_at: string;
  budget?: OtdrBudgetSummary;
  thresholds_used?: OtdrThresholdsUsed;
  header: {
    wavelength_nm: number | null;
    pulse_width_ns: number | null;
    fiber_type: string;
    total_length_m: number;
    num_data_points: number | null;
    group_index: number | null;
  };
  optical_summary: {
    total_loss_db: number;
    avg_attenuation_db_km: number;
    pass_fail_status: "PASS" | "FAIL";
  };
  events: OtdrEvent[];
  verdict: OtdrVerdict;
  blocks_found: string[];
}

export interface PhotoChecklist {
  depth_rod: boolean;
  duct_sealed: boolean;
  asset_labels: boolean;
  surface_reinstatement: boolean;
}

export interface PhotoAuditResult {
  has_gps: boolean;
  photo_gps?: { latitude: number; longitude: number };
  expected_gps?: { latitude: number; longitude: number };
  distance_m?: number;
  tolerance_m?: number;
  timestamp?: string;
  camera?: string;
  gps_pass: boolean;
  gps_reason: string | null;
  checklist: PhotoChecklist;
  matched_premise?: { id: string; street: string; polygon: string };
  verdict: "PASS" | "FAIL";
  reason: string | null;
}

export interface Permit {
  permit_reference: string;
  usrn: string;
  highway_authority: string;
  street_name?: string;
  road_category: 0 | 1 | 2 | 3 | 4;
  traffic_management_type: string;
  proposed_start_date: string; // ISO
  proposed_end_date: string;   // ISO
  reasonable_period_end_date?: string; // ISO. S74 overrun trigger; falls back to proposed_end_date when absent
  work_status: string;
  a55_blockage_ref?: string;
  eastings?: number;
  northings?: number;
}

export interface A55Blockage {
  blockage_ref: string;
  eastings: number;
  northings: number;
  usrn?: string;
  reported_date?: string;
  repair_completed_date?: string;
  status: "REPORTED" | "IN_PROGRESS" | "REPAIRED" | "A55B_SUBMITTED";
  notes?: string;
}

export type RiskLevel = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "CLOSED" | "SCHEDULED" | "IGNORE";

export interface PermitRisk {
  permit: Permit;
  risk_level: RiskLevel;
  days_remaining: number;            // negative = overrun
  daily_charge: number;
  current_exposure: number;          // accumulated to date
  days_of_exposure: number;
  recommendation: string;
}

export interface BlockageRisk {
  blockage: A55Blockage;
  a55b_deadline?: string;            // ISO
  working_days_to_deadline?: number; // negative = overdue
  a55b_status: "NOT_DUE" | "DUE_SOON" | "OVERDUE" | "SUBMITTED" | "N/A";
  related_permit_refs: string[];
  related_permit_risk: RiskLevel;    // worst risk among related
  severity: RiskLevel;
  recommendation: string;
}

export interface SentinelAlert {
  severity: "CRITICAL" | "HIGH" | "MEDIUM";
  category: "S74_OVERRUN" | "S74_AT_RISK" | "A55B_OVERDUE" | "A55B_SOON" | "BLOCKAGE_CONFLICT";
  title: string;
  message: string;
  related_ref: string;
}

export interface Section74Charge {
  works_reference: string;
  permit_reference: string;
  s74_reference: string;
  promoter: string;
  highway_authority: string;
  road_street: string;
  town?: string;
  area?: string;
  road_category: number;
  traffic_sensitive: boolean;
  inspection_date?: string;
  reasonable_period_end_date?: string;
  status: string;
  final_agreed_amount?: number;
  final_days_overrun?: number;
  draft_invoice_amount?: number;
  draft_days_overrun?: number;
  final_invoice_issue_date?: string;
  final_invoice_reference?: string;
  warning_date_created?: string;
  usrn?: string;
}

export interface FpnFine {
  works_reference: string;
  fpn_number: string;
  fpn_status: string;
  offence_code: string;
  offence_date?: string;
  offence_details?: string;
  issuing_authority: string;
  issue_date_time?: string;
  works_promoter: string;
  road_street?: string;
  town?: string;
  usrn?: string;
  authorised_officer_name?: string;
}

export interface NonComplianceRecord {
  non_compliance_reference: string;
  promoter: string;
  highway_authority: string;
  created_date?: string;
  no_of_inspections: number;
  non_compliance_status: string;
  most_recent_inspection_type?: string;
  most_recent_inspection_outcome?: string;
  ha_response?: string;
  promoter_response?: string;
}

/* ---------- A55 Traffic Management Stoppage Report ---------- */

export type A55ReportStatus = "Draft" | "Submitted" | "Resolved";
export type A55TrafficControl = "Survey Required" | "2 Way" | "3 Way" | "None";
export type A55PrivateProperty = "Yes" | "No" | "Don't Know";
export type A55DuctType = "PVC" | "Steel" | "Other";
export type A55BoreFull = "0-50" | "51-75" | "76-90" | "91-100";

export interface A55ReportWorkRequired {
  desilt: boolean;
  blockage: boolean;
  surface: boolean;
  traffic_management: boolean;
}

export interface A55ReportDistances {
  soft_m: number;
  footway_m: number;
  carriageway_m: number;
}

export interface A55ReportLengths {
  l1: A55ReportDistances;
  l2: A55ReportDistances;
  l3: A55ReportDistances;
}

export type A55bBlockageType = "duct" | "pole";
export type A55bItemStatus = "Not started" | "In progress" | "Pass" | "Fail";

export interface A55bEvidenceItem {
  id: string;
  status: A55bItemStatus;
  evidence_ref?: string;
  evidence_timestamp?: string;
  latitude?: number;
  longitude?: number;
}

export interface A55bEvidence {
  items: A55bEvidenceItem[];
}

export interface A55Report {
  id: string;
  reference: string;
  date: string;
  status: A55ReportStatus;
  blockage_ref?: string;
  permit_ref?: string;
  work_package_ref?: string;
  work_required: A55ReportWorkRequired;
  traffic_control: A55TrafficControl;
  engineer: string;
  tel_no: string;
  exchange: string;
  dfe_ref: string;
  os_ref: string;
  ouc: string;
  cow_est_no: string;
  css_cosmoss_ord_no: string;
  private_property: A55PrivateProperty;
  box_a_type: string;
  box_b_type: string;
  duct_section_no: string;
  ee_section_length_m: number;
  duct_type: A55DuctType;
  percentage_bore_full: A55BoreFull;
  no_of_cables_in_bore: number;
  proposed_cable: string;
  proposed_cable_diameter_mm: number;
  lengths: A55ReportLengths;
  comments: string;
  rodded_both_ways: boolean;
  blockage_type?: A55bBlockageType;
  a55b_evidence?: A55bEvidence;
  created_at: string;
  last_updated: string;
}