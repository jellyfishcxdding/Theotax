export type ActivePOV = 'government' | 'student';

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

export type ZoneId = 'balai_kota' | 'kampus' | 'kosan' | 'umkm';

export interface CityZoneSpec {
  id: ZoneId;
  name: string;
  shortLabel: string;
  col: number;
  row: number;
  pov: ActivePOV;
}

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

/** 4 fixed city zones matching Section 2C of THEOTAX_DEVELOPMENT_PLAN.md */
export const CITY_ZONES: readonly CityZoneSpec[] = [
  {
    id: 'balai_kota',
    name: 'Balai Kota',
    shortLabel: 'BALAI KOTA',
    col: 1,
    row: 1,
    pov: 'government',
  },
  {
    id: 'kampus',
    name: 'Kampus Utama',
    shortLabel: 'KAMPUS UTAMA',
    col: 4,
    row: 1,
    pov: 'student',
  },
  {
    id: 'kosan',
    name: 'Kawasan Kosan',
    shortLabel: 'KAWASAN KOSAN',
    col: 1,
    row: 4,
    pov: 'student',
  },
  {
    id: 'umkm',
    name: 'Warung & UMKM',
    shortLabel: 'WARUNG & UMKM',
    col: 4,
    row: 4,
    pov: 'student',
  },
] as const;
