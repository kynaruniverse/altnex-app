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

export interface OtdrParseResult {
  file_name: string;
  parsed_at: string;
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