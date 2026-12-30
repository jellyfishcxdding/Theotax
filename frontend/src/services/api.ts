import type {
  BuildTool,
  CityState,
  CivilianState,
  ClusterUnit,
  MealPlan,
  RoleMode,
  WorkMode,
} from '../game/types';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000';

export interface HealthResponse {
  status: string;
}

export interface SessionApiResponse {
  session_id: string;
  city_name: string;
  role: RoleMode;
  status: string;
  current_turn: number;
  balance_score: number;
  badges: string[];
  city_state: CityState;
  civilian_state: CivilianState;
  world: {
    grid_size: number;
    clusters: ClusterUnit[];
    population: number;
  };
}

export interface BuildApiResponse {
  session_id: string;
  treasury: number;
  affected_cluster: ClusterUnit | null;
  city_state: CityState;
  world: {
    grid_size: number;
    clusters: ClusterUnit[];
    population: number;
  };
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 2500,
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export async function checkHealth(): Promise<HealthResponse> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/health`);
  if (!response.ok) {
    throw new Error(`Health check failed with status ${response.status}`);
  }
  return response.json() as Promise<HealthResponse>;
}

export async function startSession(
  role: RoleMode,
  cityName = 'Kota Kampus',
): Promise<SessionApiResponse> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/api/session/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role, game_mode: 'campaign', city_name: cityName }),
  });
  if (!response.ok) {
    throw new Error(`Start session failed (${response.status})`);
  }
  return response.json() as Promise<SessionApiResponse>;
}

export async function buildOnGrid(
  sessionId: string,
  tool: BuildTool,
  col: number,
  row: number,
): Promise<BuildApiResponse> {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/session/${sessionId}/build`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool, col, row }),
    },
  );
  if (!response.ok) {
    const err = await response.json().catch(() => ({ detail: 'Build gagal.' }));
    throw new Error(err.detail || `Build failed (${response.status})`);
  }
  return response.json() as Promise<BuildApiResponse>;
}

export async function relocateHome(
  sessionId: string,
  targetClusterId: string,
): Promise<SessionApiResponse> {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/session/${sessionId}/relocate`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target_cluster_id: targetClusterId }),
    },
  );
  if (!response.ok) {
    const err = await response.json().catch(() => ({ detail: 'Pindah kos gagal.' }));
    throw new Error(err.detail || `Relocate failed (${response.status})`);
  }
  return response.json() as Promise<SessionApiResponse>;
}

export async function updateCivilianLifestyle(
  sessionId: string,
  patch: { meal_plan?: MealPlan; work_mode?: WorkMode },
): Promise<SessionApiResponse> {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/session/${sessionId}/civilian`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    },
  );
  if (!response.ok) {
    throw new Error(`Update lifestyle failed (${response.status})`);
  }
  return response.json() as Promise<SessionApiResponse>;
}
