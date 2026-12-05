export type Lang = 'ru' | 'kk';
export type ThemeMode = 'twilight' | 'daylight';
export type RouteDirection = 'both' | 'forward' | 'reverse';
export type Role = 'resident' | 'dispatcher' | 'carrier' | 'analyst' | 'admin';
export type NavSection =
  | 'home'
  | 'map3d'
  | 'atlas'
  | 'defects'
  | 'auylbus'
  | 'jolimpact'
  | 'analytics';

export interface UserAccount {
  id: string;
  username: string;
  full_name_ru: string;
  full_name_kk: string;
  role: Role;
  is_active?: boolean;
}

export interface Territory {
  id: string;
  parent_id: string | null;
  level: 'region' | 'district' | 'city' | 'pilot';
  name_ru: string;
  name_kk: string;
  center_lon: number;
  center_lat: number;
  default_zoom: number;
  bbox: [number, number, number, number];
  boundary_geojson: any;
  population: number;
  school_access_score: number;
  transit_access_score: number;
  data_coverage_pct: number;
  has_calculated_scenarios: boolean;
  available_layers: string[];
  available_calculations: string[];
  data_source: string;
  updated_date: string;
  data_type: 'source' | 'estimated' | 'demo';
}

export interface SpatialFeature {
  id: string;
  territory_id: string;
  feature_type: string;
  name_ru: string;
  name_kk: string;
  address_ru?: string;
  address_kk?: string;
  geometry: any;
  properties: Record<string, any>;
  data_source: string;
  updated_date: string;
  data_type: 'source' | 'estimated' | 'demo';
}

export interface ScenarioChange {
  id?: string;
  type:
    | 'add_school'
    | 'increase_capacity'
    | 'add_crossing'
    | 'connect_sidewalk'
    | 'add_stop'
    | 'relocate_stop'
    | 'modify_route';
  name_ru?: string;
  name_kk?: string;
  lon?: number;
  lat?: number;
  lon1?: number;
  lat1?: number;
  lon2?: number;
  lat2?: number;
  from_coord?: [number, number];
  to_coord?: [number, number];
  capacity?: number;
  added_capacity?: number;
  target_school_id?: string;
  target_stop_id?: string;
  target_route_id?: string;
  route_id?: string;
  headway_min?: number;
  operating_hours?: string;
  height?: number;
  cost_kzt_mln?: number;
  u?: string;
  v?: string;
  penalty_sec?: number;
}

export interface ScenarioKPIs {
  avg_walk_to_school_min: number;
  buildings_total: number;
  buildings_within_15min_count: number;
  buildings_within_15min_pct: number;
  residents_within_15min: number;
  children_within_15min: number;
  total_residents: number;
  total_school_age_children: number;
  max_school_load_pct: number;
  overloaded_schools_count: number;
  buildings_with_stop_access_count: number;
  gained_stop_access_count: number;
  lost_stop_access_count: number;
  avg_transit_trip_min: number;
  improved_quarters_count: number;
  worsened_quarters_count: number;
  improved_buildings_count: number;
  worsened_buildings_count: number;
  estimated_cost_kzt_mln: number;
}

export interface SchoolLoadItem {
  id: string;
  name_ru: string;
  name_kk: string;
  capacity: number;
  assigned_students: number;
  load_pct: number;
  deficit_seats: number;
  is_overloaded: boolean;
  is_planned: boolean;
  centroid: [number, number];
}

export interface QuarterSummary {
  id: string;
  name_ru: string;
  name_kk: string;
  buildings: number;
  residents: number;
  children: number;
  avg_walk_min: number;
  avg_stop_walk_min: number;
  avg_transit_min: number;
  within_15_buildings: number;
  delta_walk_min: number;
  delta_stop_min: number;
  delta_transit_min: number;
  status: 'improved' | 'worsened' | 'unchanged';
}

export interface ScenarioMetrics {
  validation: { valid: boolean; issues: any[] };
  parameters: {
    walk_threshold_min: number;
    stop_walk_threshold_min: number;
    departure_time: string;
    use_schedule: boolean;
  };
  kpis: ScenarioKPIs;
  deltas_vs_baseline: Record<string, { abs: number; pct: number }>;
  schools_load: SchoolLoadItem[];
  quarters: QuarterSummary[];
  buildings: any[];
  isochrones: any;
  planned_overlays: any[];
  effective_features: SpatialFeature[];
}

export interface ScenarioVersion {
  id: string;
  version_number: number;
  note_ru: string;
  note_kk: string;
  dataset_version: string;
  changes_snapshot: ScenarioChange[];
  parameters_snapshot: Record<string, any>;
  created_by: string;
  created_at: string;
}

export interface Scenario {
  id: string;
  territory_id: string;
  name_ru: string;
  name_kk: string;
  description_ru: string;
  description_kk: string;
  is_baseline: boolean;
  is_published: boolean;
  preset_code: string | null;
  created_by: string;
  dataset_version: string;
  changes: ScenarioChange[];
  parameters: Record<string, any>;
  metrics_result: ScenarioMetrics | null;
  versions?: ScenarioVersion[];
}

export interface DatasetSource {
  id: string;
  territory_id: string;
  name_ru: string;
  name_kk: string;
  category: string;
  source_org: string;
  source_url: string | null;
  updated_date: string;
  data_type: 'source' | 'estimated' | 'demo';
  coverage_pct: number;
  record_count: number;
  assumptions_ru: string;
  assumptions_kk: string;
  version_tag: string;
}

export interface LayerState {
  boundaries: boolean;
  buildings: boolean;
  schools: boolean;
  streets: boolean;
  transit: boolean;
  isochrones: boolean;
  school_overload: boolean;
  scenario_changes: boolean;
}
