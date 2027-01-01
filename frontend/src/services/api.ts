import type {
  BuildTool,
  CityState,
  CivicAction,
  CivilianState,
  ClusterUnit,
  GameStatus,
  MealPlan,
  PolicyProposalPayload,
  RoleMode,
  WorkMode,
} from '../game/types';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000';

const GUEST_SESSION_STORAGE_KEY = 'theotax_guest_session_id';

export function getOrCreateGuestSessionId(): string {
  if (typeof window === 'undefined') return 'guest_server';
  try {
    const existing = window.localStorage.getItem(GUEST_SESSION_STORAGE_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `guest_${crypto.randomUUID()}`
        : `guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(GUEST_SESSION_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `guest_${Date.now().toString(36)}`;
  }
}

export interface HealthResponse {
  status: string;
}

export interface WorldApiPayload {
  grid_size: number;
  clusters: ClusterUnit[];
  population: number;
  demand?: Record<string, number>;
}

export interface SessionApiResponse {
  session_id: string;
  user_id?: string | null;
  guest_session_id?: string | null;
  is_guest?: boolean;
  city_name: string;
  role: RoleMode;
  status: GameStatus;
  hitl_phase?: string;
  current_turn: number;
  max_turns?: number | null;
  balance_score: number;
  badges: string[];
  city_state: CityState;
  civilian_state: CivilianState;
  world: WorldApiPayload;
}

export interface BuildApiResponse {
  session_id: string;
  treasury: number;
  affected_cluster: ClusterUnit | null;
  city_state: CityState;
  world: WorldApiPayload;
}

export interface SimulationOutcomeApi {
  headline: string;
  narrative: string;
  treasury_delta: number;
  student_kos_delta: number;
  student_food_delta: number;
  happiness_delta: number;
  protest_risk_delta: number;
  savings_delta: number;
  well_being_delta: number;
  cluster_effects: Array<{
    cluster_id: string;
    mood_delta: number;
    level_change: number;
    status_badge: string;
    resident_quote: string;
  }>;
  next_hitl_prompt: string;
}

export interface PolicyApproveApiResponse {
  status: 'approved';
  mode: 'gemini' | 'fallback';
  game_status: GameStatus;
  hitl_phase: string;
  current_turn: number;
  balance_score: number;
  badges: string[];
  city_state: CityState;
  civilian_state: CivilianState;
  world: WorldApiPayload;
  outcome: SimulationOutcomeApi | null;
}

export interface CivilianRespondApiResponse {
  mode: 'gemini' | 'fallback';
  game_status: GameStatus;
  hitl_phase: string;
  current_turn: number;
  balance_score: number;
  badges: string[];
  city_state: CityState;
  civilian_state: CivilianState;
  world: WorldApiPayload;
  outcome: SimulationOutcomeApi;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 5000,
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
  guestSessionId?: string,
): Promise<SessionApiResponse> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/api/session/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role,
      game_mode: 'campaign',
      city_name: cityName,
      user_id: null,
      guest_session_id: guestSessionId ?? getOrCreateGuestSessionId(),
    }),
  });
  if (!response.ok) {
    throw new Error(`Start session failed (${response.status})`);
  }
  return response.json() as Promise<SessionApiResponse>;
}

export async function getSession(sessionId: string): Promise<SessionApiResponse> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/api/session/${sessionId}`);
  if (!response.ok) {
    throw new Error(`Get session failed (${response.status})`);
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

export async function proposeAgentPolicy(
  sessionId: string,
  userGoal: string,
  revisionOfProposalId?: string,
): Promise<PolicyProposalPayload> {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/agent/propose`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        session_id: sessionId,
        user_goal: userGoal,
        revision_of_proposal_id: revisionOfProposalId ?? null,
      }),
    },
    24000,
  );
  if (!response.ok) {
    const err = await response.json().catch(() => ({ detail: 'Gagal menyusun usulan AI.' }));
    throw new Error(err.detail || `Propose failed (${response.status})`);
  }
  return response.json() as Promise<PolicyProposalPayload>;
}

export async function approvePolicy(
  proposalId: string,
  approvalToken: string,
): Promise<PolicyApproveApiResponse> {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/policy/approve`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        proposal_id: proposalId,
        approval_token: approvalToken,
      }),
    },
    24000,
  );
  if (!response.ok) {
    const err = await response.json().catch(() => ({ detail: 'Persetujuan kebijakan ditolak.' }));
    throw new Error(err.detail || `Approve failed (${response.status})`);
  }
  return response.json() as Promise<PolicyApproveApiResponse>;
}

export async function revisePolicy(
  proposalId: string,
  revisionNotes: string,
): Promise<PolicyProposalPayload> {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/policy/revise`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        proposal_id: proposalId,
        revision_notes: revisionNotes,
      }),
    },
    24000,
  );
  if (!response.ok) {
    const err = await response.json().catch(() => ({ detail: 'Gagal merevisi usulan.' }));
    throw new Error(err.detail || `Revise failed (${response.status})`);
  }
  return response.json() as Promise<PolicyProposalPayload>;
}

export async function rejectPolicy(
  proposalId: string,
): Promise<{ status: 'rejected' }> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/api/policy/reject`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ proposal_id: proposalId }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({ detail: 'Gagal menolak usulan.' }));
    throw new Error(err.detail || `Reject failed (${response.status})`);
  }
  return response.json() as Promise<{ status: 'rejected' }>;
}

export async function respondCivilian(payload: {
  session_id: string;
  meal_plan: MealPlan;
  work_mode: WorkMode;
  civic_action: CivicAction;
  custom_action_text?: string;
}): Promise<CivilianRespondApiResponse> {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/civilian/respond`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    24000,
  );
  if (!response.ok) {
    const err = await response.json().catch(() => ({ detail: 'Gagal mengirim respons warga.' }));
    throw new Error(err.detail || `Respond failed (${response.status})`);
  }
  return response.json() as Promise<CivilianRespondApiResponse>;
}
