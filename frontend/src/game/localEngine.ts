import {
  GRID_SIZE,
  MAX_TURNS,
  MOVE_KOS_FEE,
  PROTECTED_ZONE_TYPES,
  TOOL_COSTS,
  type BuildTool,
  type CityState,
  type CivicAction,
  type CivilianState,
  type ClusterEffectSummary,
  type ClusterUnit,
  type GameStatus,
  type MealPlan,
  type MonthlyOutcome,
  type RoleMode,
  type WorkMode,
  type ZoneType,
} from './types';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

const NAME_POOLS: Record<'RESIDENTIAL' | 'COMMERCIAL' | 'PUBLIC', string[]> = {
  RESIDENTIAL: [
    'Klaster Kosan Melati',
    'Klaster Kosan Cempaka',
    'Klaster Kosan Anggrek',
    'Klaster Kosan Kenanga',
    'Klaster Kosan Flamboyan',
    'Klaster Kosan Dahlia',
  ],
  COMMERCIAL: [
    'Sentra Warteg Kampus',
    'Deret Warung Kopi & Fotokopi',
    'Pasar Jajanan Sore',
    'Ruko Kuliner Mahasiswa',
    'Kantin & Laundry Express',
  ],
  PUBLIC: [
    'Taman Baca Mahasiswa',
    'Halte Shuttle Kampus',
    'Ruang Terbuka Hijau',
    'Pos Kesehatan Warga',
  ],
};

function pickName(type: ZoneType, existing: ClusterUnit[], col: number, row: number): string {
  if (type === 'ROAD') return `Jalan (${col},${row})`;
  if (type === 'GOV') return 'Balai Kota';
  if (type === 'CAMPUS') return 'Kampus Utama';
  const pool = NAME_POOLS[type];
  const used = new Set(existing.filter((c) => c.type === type).map((c) => c.name));
  const free = pool.find((n) => !used.has(n));
  if (free) return free;
  const count = existing.filter((c) => c.type === type).length + 1;
  return `${pool[0]} #${count}`;
}

export function totalPopulation(clusters: ClusterUnit[]): number {
  return clusters.reduce((sum, c) => sum + c.occupants, 0);
}

export function recomputeRoadAccess(clusters: ClusterUnit[]): ClusterUnit[] {
  const roads = new Set(
    clusters.filter((c) => c.type === 'ROAD').map((c) => `${c.col},${c.row}`),
  );
  return clusters.map((c) => {
    if (c.type === 'ROAD') return { ...c, has_road_access: true };
    const adj =
      roads.has(`${c.col - 1},${c.row}`) ||
      roads.has(`${c.col + 1},${c.row}`) ||
      roads.has(`${c.col},${c.row - 1}`) ||
      roads.has(`${c.col},${c.row + 1}`);
    return { ...c, has_road_access: adj };
  });
}

export function computeBalanceScore(treasury: number, happiness: number): number {
  const treasuryScore = clamp((treasury / 1500) * 100, 0, 100);
  return round1(treasuryScore * 0.45 + happiness * 0.55);
}

export function computeBadges(
  city: CityState,
  civilian: CivilianState,
  clusters: ClusterUnit[],
): string[] {
  const badges: string[] = [];
  const upgraded = clusters.filter((c) => c.level >= 2).length;
  if (upgraded >= 2) badges.push('Arsitek Kota');
  if (city.treasury >= 1350) badges.push('Kas Surplus');
  if (city.student_happiness >= 75 && city.student_living_cost <= 103) {
    badges.push('Sahabat Mahasiswa');
  }
  if (city.protest_risk < 30 && city.turn >= 4) badges.push('Negosiator Andal');
  if (civilian.savings >= 2200 && civilian.well_being >= 70) {
    badges.push('Dompet Tahan Banting');
  }
  return badges;
}

export function calculateProjectedCityState(
  current: CityState,
  vatRate: number,
  propertyTaxRate: number,
  subsidy: number,
  clusters: ClusterUnit[],
): CityState {
  const vat = clamp(vatRate, 5, 25);
  const propTax = clamp(propertyTaxRate, 1, 20);
  const sub = clamp(subsidy, 0, 500);

  const rCount = clusters.filter((c) => c.type === 'RESIDENTIAL').length;
  const cCount = clusters.filter((c) => c.type === 'COMMERCIAL').length;
  const pCount = clusters.filter((c) => c.type === 'PUBLIC').length;

  const baseExpense = 220 + pCount * 8;
  const zoneBonus = rCount * 12 + cCount * 16;
  const taxRevenue = vat * 22 + propTax * 18 + zoneBonus;
  const nextTreasury = round1(current.treasury + taxRevenue - sub - baseExpense);

  // More UMKM eases food cost; more public facilities ease stress
  const kosCost = round1(Math.max(700, 1100 + propTax * 28 - sub * 0.4));
  const foodCost = round1(Math.max(750, 1150 + vat * 25 - sub * 0.5 - Math.max(0, cCount - 2) * 35));
  const livingCost = round1(((kosCost + foodCost) / 2550) * 100);

  const costPressure = Math.max(0, (livingCost - 100) * 1.4);
  const subsidyRelief = (sub - 150) * 0.08 + pCount * 2.5;
  const nextHappiness = round1(clamp(75 - costPressure + subsidyRelief, 0, 100));
  const nextProtest = round1(
    clamp(100 - nextHappiness + costPressure * 0.35 - pCount * 2, 0, 100),
  );

  return {
    turn: current.turn,
    treasury: nextTreasury,
    vat_rate: vat,
    property_tax_rate: propTax,
    subsidy_allocation: sub,
    student_kos_cost: kosCost,
    student_food_cost: foodCost,
    student_living_cost: livingCost,
    student_happiness: nextHappiness,
    protest_risk: nextProtest,
  };
}

export const MEAL_COST_MULTIPLIER: Record<MealPlan, number> = {
  HEMAT: 0.85,
  NORMAL: 1.0,
  NYAMAN: 1.25,
};

export const MEAL_WELL_BEING_DELTA: Record<MealPlan, number> = {
  HEMAT: -4,
  NORMAL: 0,
  NYAMAN: 6,
};

export const WORK_EXTRA_INCOME: Record<WorkMode, number> = {
  KULIAH: 0,
  PART_TIME: 450,
};

export const WORK_WELL_BEING_DELTA: Record<WorkMode, number> = {
  KULIAH: 5,
  PART_TIME: -6,
};

export function computeCivilianBudget(
  city: CityState,
  civ: CivilianState,
  clusters: ClusterUnit[],
) {
  const home = clusters.find((c) => c.id === civ.home_cluster_id);
  const kosExpense =
    home && home.monthly_cost_or_revenue > 0
      ? home.monthly_cost_or_revenue
      : city.student_kos_cost;
  const foodExpense = round1(
    city.student_food_cost * MEAL_COST_MULTIPLIER[civ.meal_plan],
  );
  const income = civ.monthly_allowance + WORK_EXTRA_INCOME[civ.work_mode];
  const netDelta = round1(income - kosExpense - foodExpense);
  const deficitStress = Math.min(0, netDelta / 100) * 1.5;
  const wbDelta = round1(
    MEAL_WELL_BEING_DELTA[civ.meal_plan] +
      WORK_WELL_BEING_DELTA[civ.work_mode] +
      deficitStress,
  );
  return { income, kosExpense, foodExpense, netDelta, wbDelta };
}

export interface LocalBuildResult {
  ok: boolean;
  error?: string;
  clusters: ClusterUnit[];
  treasury: number;
  affected?: ClusterUnit | null;
}

export function applyLocalBuild(
  clusters: ClusterUnit[],
  city: CityState,
  tool: BuildTool,
  col: number,
  row: number,
): LocalBuildResult {
  if (col < 0 || col >= GRID_SIZE || row < 0 || row >= GRID_SIZE) {
    return { ok: false, error: 'Koordinat di luar peta 20×20.', clusters, treasury: city.treasury };
  }
  if (tool === 'INSPECT') {
    const existing = clusters.find((c) => c.col === col && c.row === row) ?? null;
    return { ok: true, clusters, treasury: city.treasury, affected: existing };
  }

  const cost = TOOL_COSTS[tool];
  if (city.treasury < cost) {
    return {
      ok: false,
      error: `Kas Kota tidak cukup (butuh Rp${cost} jt).`,
      clusters,
      treasury: city.treasury,
    };
  }

  const existingIdx = clusters.findIndex((c) => c.col === col && c.row === row);
  if (tool === 'BULLDOZE') {
    if (existingIdx === -1) {
      return { ok: false, error: 'Tile sudah kosong.', clusters, treasury: city.treasury };
    }
    const target = clusters[existingIdx];
    if (PROTECTED_ZONE_TYPES.has(target.type)) {
      return {
        ok: false,
        error: `${target.name} adalah landmark utama dan tidak bisa digusur.`,
        clusters,
        treasury: city.treasury,
      };
    }
    const nextClusters = recomputeRoadAccess(clusters.filter((_, i) => i !== existingIdx));
    return {
      ok: true,
      clusters: nextClusters,
      treasury: round1(city.treasury - cost),
      affected: null,
    };
  }

  if (existingIdx !== -1) {
    return {
      ok: false,
      error: `Tile (${col},${row}) sudah ditempati ${clusters[existingIdx].name}.`,
      clusters,
      treasury: city.treasury,
    };
  }

  const typeMap: Record<'ROAD' | 'ZONE_R' | 'ZONE_C' | 'ZONE_P', ZoneType> = {
    ROAD: 'ROAD',
    ZONE_R: 'RESIDENTIAL',
    ZONE_C: 'COMMERCIAL',
    ZONE_P: 'PUBLIC',
  };
  const ztype = typeMap[tool];
  const baseHappiness = city.student_happiness;

  const newCluster: ClusterUnit = {
    id: `tile_${col}_${row}`,
    col,
    row,
    name: pickName(ztype, clusters, col, row),
    type: ztype,
    level: 1,
    occupants: ztype === 'RESIDENTIAL' ? 12 : ztype === 'COMMERCIAL' ? 10 : 0,
    capacity: ztype === 'RESIDENTIAL' || ztype === 'COMMERCIAL' ? 20 : 0,
    monthly_cost_or_revenue:
      ztype === 'RESIDENTIAL' ? city.student_kos_cost : ztype === 'COMMERCIAL' ? 6800 : 0,
    tax_contribution:
      ztype === 'RESIDENTIAL'
        ? round2((city.student_kos_cost * 12 * (city.property_tax_rate / 100)) / 1000 * 40)
        : ztype === 'COMMERCIAL'
          ? round2((6800 * (city.vat_rate / 100)) / 10)
          : 0,
    happiness: ztype === 'PUBLIC' ? clamp(baseHappiness + 10, 0, 100) : baseHappiness,
    has_road_access: true,
    status_badge: ztype === 'ROAD' ? 'JALAN AKTIF' : ztype === 'PUBLIC' ? 'FASILITAS BARU' : 'BARU DIBUKA',
    resident_quote:
      ztype === 'RESIDENTIAL'
        ? 'Kosan baru siap ditempati mahasiswa semester ini.'
        : ztype === 'COMMERCIAL'
          ? 'Lapak baru dibuka, semoga harga bahan pokok tetap aman.'
          : ztype === 'PUBLIC'
            ? 'Area publik baru bikin suasana sekitar kampus lebih adem.'
            : '',
  };

  let nextClusters = [...clusters, newCluster];
  if (ztype === 'PUBLIC') {
    nextClusters = nextClusters.map((c) => {
      if (c.id === newCluster.id || c.type === 'ROAD') return c;
      const dist = Math.abs(c.col - col) + Math.abs(c.row - row);
      if (dist <= 3) {
        return {
          ...c,
          happiness: round1(clamp(c.happiness + 12, 0, 100)),
          status_badge: 'NYAMAN +12',
          resident_quote: 'Enak banget ada fasilitas publik baru dekat sini.',
        };
      }
      return c;
    });
  }
  nextClusters = recomputeRoadAccess(nextClusters);
  const created = nextClusters.find((c) => c.id === newCluster.id) ?? newCluster;

  return {
    ok: true,
    clusters: nextClusters,
    treasury: round1(city.treasury - cost),
    affected: created,
  };
}

export function applyLocalRelocate(
  clusters: ClusterUnit[],
  civ: CivilianState,
  targetClusterId: string,
): { ok: boolean; error?: string; civilian: CivilianState } {
  const target = clusters.find((c) => c.id === targetClusterId);
  if (!target || target.type !== 'RESIDENTIAL') {
    return { ok: false, error: 'Pilih klaster Kosan yang valid untuk pindah.', civilian: civ };
  }
  if (target.id === civ.home_cluster_id) {
    return { ok: false, error: 'Kamu sudah tinggal di klaster ini.', civilian: civ };
  }
  if (civ.savings < MOVE_KOS_FEE) {
    return {
      ok: false,
      error: `Tabungan kurang untuk biaya pindah (butuh Rp${MOVE_KOS_FEE} rb).`,
      civilian: civ,
    };
  }
  return {
    ok: true,
    civilian: {
      ...civ,
      home_cluster_id: target.id,
      savings: round1(civ.savings - MOVE_KOS_FEE),
      last_outcome_narrative: `Kamu pindah ke ${target.name} (biaya pindahan Rp${MOVE_KOS_FEE} rb).`,
    },
  };
}

function evaluateCivicAction(
  action: CivicAction,
  customText: string,
  city: CityState,
): {
  savingsDelta: number;
  wellBeingDelta: number;
  protestDelta: number;
  happinessDelta: number;
  note: string;
} {
  const trimmed = customText.trim();
  if (action === 'CUSTOM' && trimmed.length > 0) {
    const low = trimmed.toLowerCase();
    const isSavingIdea =
      low.includes('patungan') ||
      low.includes('masak') ||
      low.includes('hemat') ||
      low.includes('side') ||
      low.includes('freelance') ||
      low.includes('jualan') ||
      low.includes('beasiswa');
    const isSocialIdea =
      low.includes('petisi') ||
      low.includes('thread') ||
      low.includes('viral') ||
      low.includes('demo') ||
      low.includes('audiensi') ||
      low.includes('wali kota') ||
      low.includes('bem');

    return {
      savingsDelta: isSavingIdea ? 180 : 60,
      wellBeingDelta: isSocialIdea ? 4 : isSavingIdea ? 2 : 1,
      protestDelta: isSocialIdea ? 6 : -2,
      happinessDelta: isSocialIdea ? 4 : 2,
      note: `Aksimu ("${trimmed.slice(0, 72)}") direspons warga sekitar dan memengaruhi dinamika kota bulan ini.`,
    };
  }

  switch (action) {
    case 'PETISI':
      return {
        savingsDelta: 40,
        wellBeingDelta: 3,
        protestDelta: city.protest_risk >= 50 ? 6 : 2,
        happinessDelta: 3,
        note: 'Petisi mahasiswa ramai ditandatangani. Balai Kota mulai melirik keluhan biaya hidup.',
      };
    case 'DEMO':
      return {
        savingsDelta: 0,
        wellBeingDelta: -5,
        protestDelta: 12,
        happinessDelta: -4,
        note: 'Kamu turun ke jalan bersama BEM. Tekanan ke Balai Kota meningkat tajam, tapi energimu terkuras.',
      };
    case 'KOMUNITAS':
      return {
        savingsDelta: 120,
        wellBeingDelta: 6,
        protestDelta: -6,
        happinessDelta: 5,
        note: 'Kolaborasi bareng UMKM lokal bikin harga makan lebih ringan dan suasana lingkungan makin hangat.',
      };
    default:
      return {
        savingsDelta: 0,
        wellBeingDelta: 2,
        protestDelta: 0,
        happinessDelta: 0,
        note: 'Kamu memilih fokus menjalani rutinitas kuliah dan menjaga pengeluaran bulanan.',
      };
  }
}

export interface AdvanceMonthResult {
  cityState: CityState;
  civilianState: CivilianState;
  clusters: ClusterUnit[];
  status: GameStatus;
  balanceScore: number;
  badges: string[];
  outcome: MonthlyOutcome;
}

export function advanceLocalMonth(params: {
  role: RoleMode;
  city: CityState;
  civilian: CivilianState;
  clusters: ClusterUnit[];
  vatRate: number;
  propertyTaxRate: number;
  subsidyAllocation: number;
  civicAction?: CivicAction;
  customActionText?: string;
}): AdvanceMonthResult {
  const { role, city, civilian, clusters } = params;
  const turnCompleted = city.turn;

  // In Civilian POV, AI Government adjusts tax slightly each month based on treasury & protest
  let nextVat = params.vatRate;
  let nextProp = params.propertyTaxRate;
  let nextSub = params.subsidyAllocation;
  if (role === 'civilian') {
    if (city.protest_risk >= 55) {
      nextSub = clamp(city.subsidy_allocation + 35, 0, 500);
      nextProp = clamp(city.property_tax_rate - 1, 1, 20);
    } else {
      nextVat = clamp(city.vat_rate + (turnCompleted % 2 === 1 ? 1.5 : -0.5), 5, 25);
      nextProp = clamp(city.property_tax_rate + (turnCompleted % 2 === 1 ? 1.0 : 0.0), 1, 20);
    }
  }

  const baseNext = calculateProjectedCityState(
    city,
    nextVat,
    nextProp,
    nextSub,
    clusters,
  );

  const action = params.civicAction ?? civilian.civic_action;
  const customText = params.customActionText ?? civilian.custom_action_text ?? '';
  const civicEffect =
    role === 'civilian'
      ? evaluateCivicAction(action, customText, city)
      : { savingsDelta: 0, wellBeingDelta: 0, protestDelta: 0, happinessDelta: 0, note: '' };

  const nextCity: CityState = {
    ...baseNext,
    student_happiness: round1(
      clamp(baseNext.student_happiness + civicEffect.happinessDelta, 0, 100),
    ),
    protest_risk: round1(
      clamp(baseNext.protest_risk + civicEffect.protestDelta, 0, 100),
    ),
  };

  // Update clusters & check road-gated Lv.1 -> Lv.3 progression
  const kosShift = nextCity.student_kos_cost - city.student_kos_cost;
  const effects: ClusterEffectSummary[] = [];

  const updatedClusters = recomputeRoadAccess(clusters).map((c) => {
    if (c.type === 'ROAD') return c;
    const roadPenalty = c.has_road_access ? 0 : -6;
    const mood = round1(
      clamp(c.happiness * 0.6 + nextCity.student_happiness * 0.4 + roadPenalty, 0, 100),
    );
    const moodDelta = round1(mood - c.happiness);
    let level = c.level;
    if (
      (c.type === 'RESIDENTIAL' || c.type === 'COMMERCIAL') &&
      c.has_road_access &&
      mood >= 72 &&
      level < 3
    ) {
      level = (level + 1) as 1 | 2 | 3;
    } else if (
      (c.type === 'RESIDENTIAL' || c.type === 'COMMERCIAL') &&
      mood <= 28 &&
      level > 1
    ) {
      level = (level - 1) as 1 | 2 | 3;
    }

    const levelChange = level - c.level;
    const cap =
      c.type === 'RESIDENTIAL'
        ? { 1: 20, 2: 45, 3: 80 }[level]
        : c.type === 'COMMERCIAL'
          ? { 1: 20, 2: 35, 3: 60 }[level]
          : 0;
    const occStep = c.has_road_access && mood >= 55 ? 4 : mood < 35 ? -3 : 1;
    const occupants = cap > 0 ? Math.round(clamp(c.occupants + occStep, 2, cap)) : 0;

    let badge = c.status_badge;
    let quote = c.resident_quote;

    if (!c.has_road_access) {
      badge = 'BUTUH JALAN';
      quote = 'Akses jalan belum nyambung, susah berkembang nih.';
    } else if (c.type === 'CAMPUS' && nextCity.protest_risk >= 60) {
      badge = 'DEMO MEMANAS';
      quote = 'Mahasiswa mulai konsolidasi turun ke depan Balai Kota.';
    } else if (c.type === 'RESIDENTIAL' && nextCity.student_kos_cost > 1400) {
      badge = 'SEWA MENCEKIK';
      quote = `Sewa kos tembus Rp${(nextCity.student_kos_cost / 1000).toFixed(2)} jt/bln!`;
    } else if (levelChange > 0) {
      badge = `NAIK LV.${level}`;
      quote = `Mantap! ${c.name} berkembang naik ke level ${level}.`;
    } else if (c.type === 'COMMERCIAL' && nextCity.treasury >= 1300 && nextCity.protest_risk < 40) {
      badge = 'RAMAI PEMBELI';
      quote = 'Warung makin ramai, omzet bulan ini lumayan naik.';
    } else {
      badge = mood >= 65 ? 'STABIL' : 'WASPADA';
      quote =
        mood >= 65
          ? 'Suasana lingkungan masih kondusif bulan ini.'
          : 'Biaya hidup mulai terasa berat di akhir bulan.';
    }

    if (c.type !== 'GOV' || nextCity.treasury < 300 || turnCompleted === 1) {
      effects.push({
        cluster_id: c.id,
        name: c.name,
        status_badge: badge,
        mood_delta: moodDelta,
        level_change: levelChange,
        resident_quote: quote,
      });
    }

    const monthlyCostOrRev =
      c.type === 'RESIDENTIAL'
        ? round1(Math.max(500, c.monthly_cost_or_revenue + kosShift))
        : c.type === 'COMMERCIAL'
          ? round1(5500 + level * 2200 + occupants * 110)
          : 0;

    return {
      ...c,
      level,
      capacity: cap,
      occupants,
      happiness: mood,
      monthly_cost_or_revenue: monthlyCostOrRev,
      status_badge: badge,
      resident_quote: quote,
    };
  });

  // Update civilian wallet
  const budget = computeCivilianBudget(nextCity, civilian, updatedClusters);
  const nextSavings = round1(civilian.savings + budget.netDelta + civicEffect.savingsDelta);
  const nextWellBeing = round1(
    clamp(civilian.well_being + budget.wbDelta + civicEffect.wellBeingDelta, 0, 100),
  );

  // Build crisp Indonesian headline & narrative
  let headline = `Bulan ${turnCompleted}: Kota Kampus Berjalan Stabil`;
  let narrative = `PPN ${nextCity.vat_rate.toFixed(0)}%, pajak kos ${nextCity.property_tax_rate.toFixed(0)}%, dan subsidi Rp${nextCity.subsidy_allocation.toFixed(0)} jt menjaga keseimbangan kas kota dan biaya hidup mahasiswa.`;

  if (nextCity.protest_risk >= 60) {
    headline = `Gelombang Protes Mahasiswa Pecah di Depan Kampus`;
    narrative = `Risiko demo melonjak ke ${nextCity.protest_risk.toFixed(0)}%. Beban sewa kos (Rp${(nextCity.student_kos_cost / 1000).toFixed(2)} jt) dan harga makan memicu aksi solidaritas mahasiswa.`;
  } else if (nextCity.student_kos_cost > 1400) {
    headline = `Pemilik Kos Naikkan Tarif Imbas Pajak Properti`;
    narrative = `Rata-rata sewa kos naik menjadi Rp${(nextCity.student_kos_cost / 1000).toFixed(2)} jt/bulan. Mahasiswa mulai berhitung ulang anggaran makan dan tabungan.`;
  } else if (nextCity.treasury >= 1350 && nextCity.protest_risk < 40) {
    headline = `Kas Kota Surplus & UMKM Kampus Ramai Pembeli`;
    narrative = `Perekonomian warga bergerak positif dengan kas daerah Rp${nextCity.treasury.toFixed(0)} jt dan risiko demo rendah (${nextCity.protest_risk.toFixed(0)}%).`;
  } else if (role === 'civilian' && civicEffect.note) {
    headline = `Respons Bulan ${turnCompleted}: Kebijakan PPN ${nextCity.vat_rate.toFixed(0)}% & Pajak Kos ${nextCity.property_tax_rate.toFixed(0)}%`;
    narrative = civicEffect.note;
  }

  // Evaluate Win / Lose
  let status: GameStatus = 'active';
  if (role === 'government') {
    if (nextCity.treasury <= 0) status = 'game_over_bankrupt';
    else if (nextCity.protest_risk >= 85) status = 'game_over_riot';
  } else {
    if (nextSavings < 0) status = 'game_over_broke';
    else if (nextWellBeing <= 10) status = 'game_over_burnout';
  }
  if (status === 'active' && turnCompleted >= MAX_TURNS) {
    status = 'term_complete';
  }

  const nextTurn = status === 'active' ? turnCompleted + 1 : turnCompleted;
  nextCity.turn = nextTurn;

  const nextCivilian: CivilianState = {
    ...civilian,
    savings: nextSavings,
    well_being: nextWellBeing,
    civic_action: action,
    custom_action_text: customText,
    last_policy_headline: headline,
    last_outcome_narrative: narrative,
  };

  const outcome: MonthlyOutcome = {
    turn_completed: turnCompleted,
    headline,
    narrative,
    treasury_delta: round1(nextCity.treasury - city.treasury),
    kos_delta: round1(nextCity.student_kos_cost - city.student_kos_cost),
    food_delta: round1(nextCity.student_food_cost - city.student_food_cost),
    happiness_delta: round1(nextCity.student_happiness - city.student_happiness),
    protest_risk_delta: round1(nextCity.protest_risk - city.protest_risk),
    savings_delta: round1(nextSavings - civilian.savings),
    well_being_delta: round1(nextWellBeing - civilian.well_being),
    cluster_effects: effects.slice(0, 4),
  };

  return {
    cityState: nextCity,
    civilianState: nextCivilian,
    clusters: updatedClusters,
    status,
    balanceScore: computeBalanceScore(nextCity.treasury, nextCity.student_happiness),
    badges: computeBadges(nextCity, nextCivilian, updatedClusters),
    outcome,
  };
}
