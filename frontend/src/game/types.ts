export type ActivePOV = 'government' | 'student';

export type ZoneType =
  | 'GOV'
  | 'CAMPUS'
  | 'RESIDENTIAL'
  | 'COMMERCIAL'
  | 'PUBLIC'
  | 'ROAD';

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

export const GRID_SIZE = 20;
export const DEFAULT_HOME_CLUSTER_ID = 'tile_6_8';

/** Turn-1 baseline state matching Section 2A of THEOTAX_DEVELOPMENT_PLAN.md */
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

/**
 * Turn-1 20x20 starting city layout mirroring backend/engine/world_grid.py (Phase 4):
 * - Main arterial road along row 9 (cols 4..15) + cross-road at col 9 (rows 7..11)
 * - Balai Kota (8,8), Kampus Utama (11,8)
 * - 2 Kosan Lv.1 clusters: Melati (6,8) [RUMAHMU] & Cempaka (6,10)
 * - 2 UMKM Lv.1 clusters: Sentra Warteg (12,10) & Warung Kopi (10,11)
 * Total starting population: 68.
 */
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
