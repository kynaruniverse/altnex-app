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