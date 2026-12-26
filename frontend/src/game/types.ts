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
