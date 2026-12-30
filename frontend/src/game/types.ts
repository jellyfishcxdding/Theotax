export type ActivePOV = 'government' | 'student';
export type RoleMode = 'government' | 'civilian';

export type ZoneType =
  | 'GOV'
  | 'CAMPUS'
  | 'RESIDENTIAL'
  | 'COMMERCIAL'
  | 'PUBLIC'
  | 'ROAD';

export type BuildTool =
  | 'INSPECT'
  | 'ROAD'
  | 'ZONE_R'
  | 'ZONE_C'
  | 'ZONE_P'
  | 'BULLDOZE';

export type MealPlan = 'HEMAT' | 'NORMAL' | 'NYAMAN';
export type WorkMode = 'KULIAH' | 'PART_TIME';
export type CivicAction = 'NONE' | 'PETISI' | 'DEMO' | 'KOMUNITAS' | 'CUSTOM';

export type GameStatus =
  | 'active'
  | 'term_complete'
  | 'game_over_bankrupt'
  | 'game_over_riot'
  | 'game_over_broke'
  | 'game_over_burnout';

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface CityState {
  turn: number;
  treasury: number;
  vat_rate: number;
  property_tax_rate: number;
  subsidy_allocation: number;
  student_kos_cost: number;
  student_food_cost: number;
  student_living_cost: number;
  student_happiness: number;
  protest_risk: number;
}

/** Matches backend/schemas/world.py ClusterUnitSchema & GDD Section 4 */
export interface ClusterUnit {
  id: string;
  col: number;
  row: number;
  name: string;
  type: ZoneType;
  level: 1 | 2 | 3;
  occupants: number;
  capacity: number;
  monthly_cost_or_revenue: number;
  tax_contribution: number;
  happiness: number;
  has_road_access: boolean;
  status_badge: string;
  resident_quote: string;
}

export interface CivilianState {
  home_cluster_id: string;
  monthly_allowance: number; // ribu Rp
  savings: number; // ribu Rp
  well_being: number; // 0-100
  meal_plan: MealPlan;
  work_mode: WorkMode;
  civic_action: CivicAction;
  custom_action_text?: string;
  last_policy_headline: string;
  last_outcome_narrative: string;
  pending_vat_rate?: number | null;
  pending_property_tax_rate?: number | null;
  pending_subsidy_allocation?: number | null;
}

export interface ClusterEffectSummary {
  cluster_id: string;
  name: string;
  status_badge: string;
  mood_delta: number;
  level_change: number;
  resident_quote: string;
}

export interface MonthlyOutcome {
  turn_completed: number;
  headline: string;
  narrative: string;
  treasury_delta: number;
  kos_delta: number;
  food_delta: number;
  happiness_delta: number;
  protest_risk_delta: number;
  savings_delta: number;
  well_being_delta: number;
  cluster_effects: ClusterEffectSummary[];
  next_hitl_prompt?: string;
  mode?: 'gemini' | 'fallback';
}

export interface ReasoningStep {
  step_number: number;
  step_type: 'DECOMPOSE' | 'TOOL_CALL' | 'TOOL_RESULT' | 'PROPOSAL';
  tool_name?: string | null;
  detail: Record<string, unknown>;
}

export interface ProposedCitySnapshot {
  treasury: number;
  vat_rate: number;
  property_tax_rate: number;
  subsidy_allocation: number;
  student_kos_cost: number;
  student_food_cost: number;
  student_living_cost: number;
  student_happiness: number;
  protest_risk: number;
  risk_level?: RiskLevel;
  balance_score?: number;
  treasury_delta?: number;
}

export interface PolicyProposalPayload {
  proposal_id: string;
  approval_token: string;
  status: 'pending_approval';
  mode: 'gemini' | 'fallback';
  user_goal: string;
  current_state: CityState;
  proposed_state: ProposedCitySnapshot;
  risk_level: RiskLevel;
  ai_summary: string;
  reasoning_steps: ReasoningStep[];
  is_local_only?: boolean;
}

export interface JudgePreset {
  id: 'safe' | 'high_risk' | 'pro_student';
  shortLabel: string;
  badgeTone: 'safe' | 'danger' | 'pending';
  goal: string;
}

export const JUDGE_MODE_PRESETS: readonly JudgePreset[] = [
  {
    id: 'safe',
    shortLabel: 'Aman & Seimbang',
    badgeTone: 'safe',
    goal: 'Jaga surplus kas kota secara bertahap tanpa memicu lonjakan sewa kos atau demo mahasiswa.',
  },
  {
    id: 'high_risk',
    shortLabel: 'High-Risk Pajak',
    badgeTone: 'danger',
    goal: 'Genjot kas daerah secara agresif lewat kenaikan pajak tinggi dan pemangkasan subsidi untuk ekspansi kota.',
  },
  {
    id: 'pro_student',
    shortLabel: 'Pro-Mahasiswa',
    badgeTone: 'pending',
    goal: 'Pro-mahasiswa: turunkan pajak kos serta PPN dan tambah subsidi bulanan agar biaya hidup turun.',
  },
];

export const GRID_SIZE = 20;
export const MAX_TURNS = 12;
export const DEFAULT_HOME_CLUSTER_ID = 'tile_6_8';
export const MOVE_KOS_FEE = 250; // ribu Rp

export const TOOL_COSTS: Record<BuildTool, number> = {
  INSPECT: 0,
  ROAD: 5,
  ZONE_R: 25,
  ZONE_C: 30,
  ZONE_P: 45,
  BULLDOZE: 5,
};

export const TOOL_LABELS: Record<BuildTool, string> = {
  INSPECT: 'Inspect',
  ROAD: 'Jalan',
  ZONE_R: 'Kosan (R)',
  ZONE_C: 'UMKM (C)',
  ZONE_P: 'Publik (P)',
  BULLDOZE: 'Bulldoze',
};

export const PROTECTED_ZONE_TYPES: ReadonlySet<ZoneType> = new Set([
  'GOV',
  'CAMPUS',
]);

export const INITIAL_CITY_STATE: CityState = {
  turn: 1,
  treasury: 1200.0,
  vat_rate: 11.0,
  property_tax_rate: 5.0,
  subsidy_allocation: 150.0,
  student_kos_cost: 1200.0,
  student_food_cost: 1350.0,
  student_living_cost: 100.0,
  student_happiness: 72.0,
  protest_risk: 22.0,
};

export const INITIAL_CIVILIAN_STATE: CivilianState = {
  home_cluster_id: DEFAULT_HOME_CLUSTER_ID,
  monthly_allowance: 3000.0,
  savings: 1500.0,
  well_being: 75.0,
  meal_plan: 'NORMAL',
  work_mode: 'KULIAH',
  civic_action: 'NONE',
  custom_action_text: '',
  last_policy_headline:
    'Bulan 1 di Kota Kampus. PPN 11%, pajak kos 5%, subsidi Rp150 jt/bulan.',
  last_outcome_narrative:
    'Kamu baru pindah ke Klaster Kosan Melati dengan uang saku Rp3.000.000/bulan.',
  pending_vat_rate: 11.0,
  pending_property_tax_rate: 5.5,
  pending_subsidy_allocation: 160.0,
};

export function createInitialClusters(): ClusterUnit[] {
  const clusters: ClusterUnit[] = [];
  const roadSet = new Set<string>();

  for (let col = 4; col <= 15; col++) roadSet.add(`${col},${9}`);
  for (let row = 7; row <= 11; row++) roadSet.add(`${9},${row}`);

  const sortedRoads = Array.from(roadSet)
    .map((k) => k.split(',').map(Number) as [number, number])
    .sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]));

  for (const [col, row] of sortedRoads) {
    clusters.push({
      id: `tile_${col}_${row}`,
      col,
      row,
      name: `Jalan Poros (${col},${row})`,
      type: 'ROAD',
      level: 1,
      occupants: 0,
      capacity: 0,
      monthly_cost_or_revenue: 0,
      tax_contribution: 0,
      happiness: 72,
      has_road_access: true,
      status_badge: 'JALAN AKTIF',
      resident_quote: '',
    });
  }

  clusters.push(
    {
      id: 'tile_8_8',
      col: 8,
      row: 8,
      name: 'Balai Kota',
      type: 'GOV',
      level: 1,
      occupants: 0,
      capacity: 0,
      monthly_cost_or_revenue: 0,
      tax_contribution: 0,
      happiness: 75,
      has_road_access: true,
      status_badge: 'PUSAT KEBIJAKAN',
      resident_quote: 'Kas kota harus cukup sampai akhir tahun anggaran.',
    },
    {
      id: 'tile_11_8',
      col: 11,
      row: 8,
      name: 'Kampus Utama',
      type: 'CAMPUS',
      level: 1,
      occupants: 0,
      capacity: 0,
      monthly_cost_or_revenue: 0,
      tax_contribution: 0,
      happiness: 72,
      has_road_access: true,
      status_badge: 'KULIAH AKTIF',
      resident_quote: 'Uang makan sama sewa kos makin dipantau anak-anak BEM.',
    },
    {
      id: 'tile_6_8',
      col: 6,
      row: 8,
      name: 'Klaster Kosan Melati',
      type: 'RESIDENTIAL',
      level: 1,
      occupants: 18,
      capacity: 20,
      monthly_cost_or_revenue: 1200,
      tax_contribution: 43.2,
      happiness: 72,
      has_road_access: true,
      status_badge: 'STABIL',
      resident_quote: 'Masih Rp1,2 juta sebulan, asal pajak kos nggak naik lagi.',
    },
    {
      id: 'tile_6_10',
      col: 6,
      row: 10,
      name: 'Klaster Kosan Cempaka',
      type: 'RESIDENTIAL',
      level: 1,
      occupants: 16,
      capacity: 20,
      monthly_cost_or_revenue: 1150,
      tax_contribution: 36.8,
      happiness: 73,
      has_road_access: true,
      status_badge: 'STABIL',
      resident_quote: 'Kamar agak sempit tapi dekat warteg, masih ketutup uang saku.',
    },
    {
      id: 'tile_12_10',
      col: 12,
      row: 10,
      name: 'Sentra Warteg Kampus',
      type: 'COMMERCIAL',
      level: 1,
      occupants: 17,
      capacity: 20,
      monthly_cost_or_revenue: 8500,
      tax_contribution: 93.5,
      happiness: 72,
      has_road_access: true,
      status_badge: 'RAMAI MAHASISWA',
      resident_quote: 'Paket nasi sayur telur masih Rp13 ribu kalau bahan pokok stabil.',
    },
    {
      id: 'tile_10_11',
      col: 10,
      row: 11,
      name: 'Deret Warung Kopi & Fotokopi',
      type: 'COMMERCIAL',
      level: 1,
      occupants: 17,
      capacity: 20,
      monthly_cost_or_revenue: 7200,
      tax_contribution: 79.2,
      happiness: 71,
      has_road_access: true,
      status_badge: 'STABIL',
      resident_quote: 'Anak kampus nongkrong tiap malam, tapi sensitif banget sama harga.',
    },
  );

  return clusters;
}

export const INITIAL_CLUSTERS: readonly ClusterUnit[] = createInitialClusters();

export const INITIAL_POPULATION = INITIAL_CLUSTERS.reduce(
  (sum, c) => sum + c.occupants,
  0,
);

export function roleToActivePov(role: RoleMode): ActivePOV {
  return role === 'government' ? 'government' : 'student';
}
