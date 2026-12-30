import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  GraduationCap,
  Landmark,
  Send,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import PhaserGame from '../components/PhaserGame';
import ApprovalGateModal from '../components/play/ApprovalGateModal';
import BuildToolbar from '../components/play/BuildToolbar';
import OutcomeModal from '../components/play/OutcomeModal';
import RoleStartModal from '../components/play/RoleStartModal';
import StudentPortrait from '../components/play/StudentPortrait';
import UnitHoverTooltip from '../components/play/UnitHoverTooltip';
import type { CityScene, HoverPayload } from '../game/scenes/CityScene';
import {
  advanceLocalMonth,
  applyLocalBuild,
  applyLocalRelocate,
  calculateProjectedCityState,
  computeBalanceScore,
  computeCivilianBudget,
  totalPopulation,
} from '../game/localEngine';
import {
  INITIAL_CITY_STATE,
  INITIAL_CIVILIAN_STATE,
  JUDGE_MODE_PRESETS,
  MAX_TURNS,
  TOOL_COSTS,
  createInitialClusters,
  roleToActivePov,
  type BuildTool,
  type CityState,
  type CivicAction,
  type CivilianState,
  type ClusterEffectSummary,
  type ClusterUnit,
  type GameStatus,
  type MealPlan,
  type MonthlyOutcome,
  type PolicyProposalPayload,
  type RiskLevel,
  type RoleMode,
  type WorkMode,
} from '../game/types';
import {
  approvePolicy,
  buildOnGrid,
  getOrCreateGuestSessionId,
  getSession,
  loadSessionFromSupabase,
  proposeAgentPolicy,
  rejectPolicy,
  relocateHome,
  respondCivilian,
  revisePolicy,
  startSession,
  syncSessionToSupabase,
  updateCivilianLifestyle,
  type SessionApiResponse,
  type SimulationOutcomeApi,
} from '../services/api';

const ACTIVE_SESSION_STORAGE_KEY = 'theotax_active_session_id';

const CIVIC_ACTIONS: ReadonlyArray<{
  id: CivicAction;
  label: string;
}> = [
  { id: 'NONE', label: 'Bertahan' },
  { id: 'PETISI', label: 'Petisi' },
  { id: 'DEMO', label: 'Demo' },
  { id: 'KOMUNITAS', label: 'Komunitas' },
];

function readStoredActiveSessionId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

function buildLocalFallbackProposal(
  cityState: CityState,
  clusters: ClusterUnit[],
  userGoal: string,
  draftVat: number,
  draftPropTax: number,
  draftSubsidy: number,
): PolicyProposalPayload {
  const low = userGoal.toLowerCase();
  let vat = draftVat;
  let prop = draftPropTax;
  let sub = draftSubsidy;

  if (low.includes('agresif') || low.includes('high-risk') || low.includes('genjot')) {
    vat = Math.min(25, cityState.vat_rate + 6);
    prop = Math.min(20, cityState.property_tax_rate + 6);
    sub = Math.max(0, cityState.subsidy_allocation - 60);
  } else if (low.includes('pro-mahasiswa') || low.includes('turunkan')) {
    vat = Math.max(5, cityState.vat_rate - 2);
    prop = Math.max(1, cityState.property_tax_rate - 1.5);
    sub = Math.min(500, cityState.subsidy_allocation + 80);
  } else if (low.includes('bertahap') || low.includes('seimbang')) {
    vat = Math.min(25, cityState.vat_rate + 1);
    prop = Math.min(20, cityState.property_tax_rate + 1);
    sub = Math.max(0, cityState.subsidy_allocation - 10);
  }

  const projected = calculateProjectedCityState(cityState, vat, prop, sub, clusters);
  const riskLevel: RiskLevel =
    projected.protest_risk >= 65
      ? 'HIGH'
      : projected.protest_risk >= 40
        ? 'MEDIUM'
        : 'LOW';
  const deltaKas = Math.round((projected.treasury - cityState.treasury) * 10) / 10;

  return {
    proposal_id: `local_${Date.now()}`,
    approval_token: `local_tok_${Math.random().toString(36).slice(2, 12)}`,
    status: 'pending_approval',
    mode: 'fallback',
    user_goal: userGoal,
    current_state: cityState,
    proposed_state: {
      ...projected,
      risk_level: riskLevel,
      treasury_delta: deltaKas,
    },
    risk_level: riskLevel,
    ai_summary: `Usulan PPN ${vat.toFixed(0)}%, pajak kos ${prop.toFixed(0)}%, dan subsidi Rp${sub.toFixed(0)} jt membawa kas ke Rp${projected.treasury.toFixed(0)} jt (${deltaKas >= 0 ? '+' : ''}${deltaKas.toFixed(0)} jt) dengan risiko demo ${projected.protest_risk.toFixed(0)}%.`,
    reasoning_steps: [
      {
        step_number: 1,
        step_type: 'DECOMPOSE',
        detail: { goal: userGoal },
      },
      {
        step_number: 2,
        step_type: 'TOOL_CALL',
        tool_name: 'run_tax_scenario',
        detail: { vat_rate: vat, property_tax_rate: prop, subsidy: sub },
      },
      {
        step_number: 3,
        step_type: 'TOOL_RESULT',
        tool_name: 'run_tax_scenario',
        detail: { ...projected },
      },
      {
        step_number: 4,
        step_type: 'PROPOSAL',
        detail: { status: 'pending_approval', risk_level: riskLevel },
      },
    ],
    is_local_only: true,
  };
}

function mapApiOutcomeToMonthly(
  turnCompleted: number,
  prevCity: CityState,
  nextCity: CityState,
  prevCiv: CivilianState,
  nextCiv: CivilianState,
  clusters: ClusterUnit[],
  apiOutcome: SimulationOutcomeApi | null,
  mode: 'gemini' | 'fallback',
): MonthlyOutcome {
  const clusterNameMap = new Map(clusters.map((c) => [c.id, c.name]));
  const effects: ClusterEffectSummary[] = (apiOutcome?.cluster_effects ?? []).map(
    (eff) => ({
      cluster_id: eff.cluster_id,
      name: clusterNameMap.get(eff.cluster_id) ?? eff.cluster_id,
      status_badge: eff.status_badge,
      mood_delta: eff.mood_delta,
      level_change: eff.level_change,
      resident_quote: eff.resident_quote,
    }),
  );

  return {
    turn_completed: turnCompleted,
    headline: apiOutcome?.headline || `Laporan Bulan ${turnCompleted}`,
    narrative: apiOutcome?.narrative || '',
    treasury_delta: Math.round((nextCity.treasury - prevCity.treasury) * 10) / 10,
    kos_delta:
      Math.round((nextCity.student_kos_cost - prevCity.student_kos_cost) * 10) / 10,
    food_delta:
      Math.round((nextCity.student_food_cost - prevCity.student_food_cost) * 10) / 10,
    happiness_delta:
      Math.round((nextCity.student_happiness - prevCity.student_happiness) * 10) / 10,
    protest_risk_delta:
      Math.round((nextCity.protest_risk - prevCity.protest_risk) * 10) / 10,
    savings_delta: Math.round((nextCiv.savings - prevCiv.savings) * 10) / 10,
    well_being_delta:
      Math.round((nextCiv.well_being - prevCiv.well_being) * 10) / 10,
    cluster_effects: effects,
    next_hitl_prompt: apiOutcome?.next_hitl_prompt || '',
    mode,
  };
}

export default function SimulationPage() {
  const sceneRef = useRef<CityScene | null>(null);
  const guestSessionId = useMemo(() => getOrCreateGuestSessionId(), []);

  const [role, setRole] = useState<RoleMode | null>(null);
  const [restoringSession, setRestoringSession] = useState<boolean>(() =>
    Boolean(readStoredActiveSessionId()),
  );
  const [starting, setStarting] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(false);
  const [maxTurns, setMaxTurns] = useState<number>(MAX_TURNS);
  const [hitlPhase, setHitlPhase] = useState<string>('ready');

  const [cityState, setCityState] = useState<CityState>(INITIAL_CITY_STATE);
  const [civilianState, setCivilianState] = useState<CivilianState>(
    INITIAL_CIVILIAN_STATE,
  );
  const [clusters, setClusters] = useState<ClusterUnit[]>(() =>
    createInitialClusters(),
  );
  const [gameStatus, setGameStatus] = useState<GameStatus>('active');
  const [balanceScore, setBalanceScore] = useState<number>(() =>
    computeBalanceScore(
      INITIAL_CITY_STATE.treasury,
      INITIAL_CITY_STATE.student_happiness,
    ),
  );
  const [badges, setBadges] = useState<string[]>([]);

  const [selectedTool, setSelectedTool] = useState<BuildTool>('INSPECT');
  const [taxDrawerOpen, setTaxDrawerOpen] = useState(false);
  const [draftVat, setDraftVat] = useState<number>(INITIAL_CITY_STATE.vat_rate);
  const [draftPropTax, setDraftPropTax] = useState<number>(
    INITIAL_CITY_STATE.property_tax_rate,
  );
  const [draftSubsidy, setDraftSubsidy] = useState<number>(
    INITIAL_CITY_STATE.subsidy_allocation,
  );
  const [aiGoalInput, setAiGoalInput] = useState('');
  const [proposing, setProposing] = useState(false);
  const [pendingProposal, setPendingProposal] =
    useState<PolicyProposalPayload | null>(null);
  const [hitlBusyAction, setHitlBusyAction] = useState<
    'approve' | 'revise' | 'reject' | null
  >(null);

  const [customActionText, setCustomActionText] = useState('');
  const [respondingCivilian, setRespondingCivilian] = useState(false);

  const [hoverInfo, setHoverInfo] = useState<HoverPayload | null>(null);
  const [pinnedCluster, setPinnedCluster] = useState<ClusterUnit | null>(null);
  const [toast, setToast] = useState<{
    text: string;
    tone: 'safe' | 'danger' | 'neutral';
  } | null>(null);
  const [pendingOutcome, setPendingOutcome] = useState<MonthlyOutcome | null>(null);

  const showToast = useCallback(
    (text: string, tone: 'safe' | 'danger' | 'neutral' = 'neutral') => {
      setToast({ text, tone });
      window.setTimeout(() => {
        setToast((prev) => (prev?.text === text ? null : prev));
      }, 3000);
    },
    [],
  );

  const hydrateFromSession = useCallback(
    (res: SessionApiResponse, onlineBackend: boolean) => {
      setSessionId(res.session_id);
      setIsOnline(onlineBackend);
      setRole(res.role);
      setMaxTurns(res.max_turns ?? MAX_TURNS);
      setHitlPhase(
        res.hitl_phase ??
          (res.role === 'civilian' ? 'pending_decision' : 'ready'),
      );
      setCityState(res.city_state);
      setCivilianState({
        ...res.civilian_state,
        custom_action_text: res.civilian_state.custom_action_text ?? '',
      });
      setClusters(res.world.clusters);
      setGameStatus(res.status);
      setBalanceScore(res.balance_score);
      setBadges(res.badges);
      setDraftVat(res.city_state.vat_rate);
      setDraftPropTax(res.city_state.property_tax_rate);
      setDraftSubsidy(res.city_state.subsidy_allocation);
      setSelectedTool(res.role === 'government' ? 'ZONE_R' : 'INSPECT');
    },
    [],
  );

  // Resume saved guest session from FastAPI or Supabase on refresh; fall back to RoleStartModal when missing.
  useEffect(() => {
    const savedId = readStoredActiveSessionId();
    if (!savedId) {
      setRestoringSession(false);
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const res = await getSession(savedId);
        if (!cancelled) {
          hydrateFromSession(res, true);
          setRestoringSession(false);
        }
        return;
      } catch {
        const supaRes = await loadSessionFromSupabase(savedId);
        if (cancelled) return;
        if (supaRes) {
          hydrateFromSession(supaRes, false);
          setRestoringSession(false);
          return;
        }
        try {
          window.localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
        } catch {
          // Storage disabled in private browsing.
        }
        setRestoringSession(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [hydrateFromSession]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (taxDrawerOpen) setTaxDrawerOpen(false);
        if (pinnedCluster) setPinnedCluster(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [taxDrawerOpen, pinnedCluster]);

  const handleStartRole = useCallback(
    async (chosenRole: RoleMode) => {
      setStarting(true);
      setPendingOutcome(null);
      setPendingProposal(null);
      setHoverInfo(null);
      setPinnedCluster(null);
      setTaxDrawerOpen(false);
      setCustomActionText('');
      setAiGoalInput('');
      setSelectedTool(chosenRole === 'government' ? 'ZONE_R' : 'INSPECT');

      try {
        const res = await startSession(chosenRole, 'Kota Kampus', guestSessionId);
        try {
          window.localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, res.session_id);
        } catch {
          // Storage disabled in private browsing.
        }
        hydrateFromSession(res, true);

        void syncSessionToSupabase({
          sessionId: res.session_id,
          guestSessionId,
          cityName: res.city_name,
          role: chosenRole,
          status: 'active',
          hitlPhase: res.hitl_phase ?? 'ready',
          currentTurn: res.current_turn,
          balanceScore: res.balance_score,
          badges: res.badges,
          cityState: res.city_state,
          clusters: res.world.clusters,
          civilianState: res.civilian_state,
        });

        showToast('Sesi dimulai & tersimpan di backend.', 'safe');
      } catch {
        const localSid = `local_${Date.now()}`;
        const freshClusters = createInitialClusters();
        setSessionId(localSid);
        setIsOnline(false);
        setRole(chosenRole);
        setMaxTurns(MAX_TURNS);
        setHitlPhase(chosenRole === 'civilian' ? 'pending_decision' : 'ready');
        setCityState({ ...INITIAL_CITY_STATE });
        setCivilianState({ ...INITIAL_CIVILIAN_STATE });
        setClusters(freshClusters);
        setGameStatus('active');
        const initScore = computeBalanceScore(
          INITIAL_CITY_STATE.treasury,
          INITIAL_CITY_STATE.student_happiness,
        );
        setBalanceScore(initScore);
        setBadges([]);
        setDraftVat(INITIAL_CITY_STATE.vat_rate);
        setDraftPropTax(INITIAL_CITY_STATE.property_tax_rate);
        setDraftSubsidy(INITIAL_CITY_STATE.subsidy_allocation);

        try {
          window.localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, localSid);
        } catch {
          // Storage disabled in private browsing.
        }
        void syncSessionToSupabase({
          sessionId: localSid,
          guestSessionId,
          cityName: 'Kota Kampus',
          role: chosenRole,
          status: 'active',
          hitlPhase: chosenRole === 'civilian' ? 'pending_decision' : 'ready',
          currentTurn: 1,
          balanceScore: initScore,
          badges: [],
          cityState: INITIAL_CITY_STATE,
          clusters: freshClusters,
          civilianState: INITIAL_CIVILIAN_STATE,
        });

        showToast('Backend offline: mode simulasi lokal aktif.', 'neutral');
      } finally {
        setStarting(false);
      }
    },
    [guestSessionId, hydrateFromSession, showToast],
  );

  const handleRestart = useCallback(() => {
    if (!role) return;
    void handleStartRole(role);
  }, [role, handleStartRole]);

  const handleSwitchRole = useCallback(() => {
    try {
      window.localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
    } catch {
      // Storage disabled in private browsing.
    }
    setPendingOutcome(null);
    setPendingProposal(null);
    setTaxDrawerOpen(false);
    setPinnedCluster(null);
    setRole(null);
    setHoverInfo(null);
  }, []);

  const handleClusterHover = useCallback((payload: HoverPayload) => {
    setHoverInfo(payload.cluster ? payload : null);
  }, []);

  const handleTileClick = useCallback(
    async (col: number, row: number) => {
      if (!role || gameStatus !== 'active' || pendingOutcome || pendingProposal) {
        return;
      }

      if (role === 'government') {
        if (selectedTool === 'INSPECT') {
          const unit = clusters.find((c) => c.col === col && c.row === row) ?? null;
          setPinnedCluster(unit);
          if (unit) {
            showToast(`${unit.name} (${unit.status_badge})`, 'neutral');
          }
          return;
        }

        if (isOnline && sessionId) {
          try {
            const res = await buildOnGrid(sessionId, selectedTool, col, row);
            setClusters(res.world.clusters);
            setCityState(res.city_state);
            const cost = TOOL_COSTS[selectedTool];
            if (cost > 0) {
              sceneRef.current?.spawnIndicator(col, row, `-Rp${cost}jt`, '#B23B24');
            }
            showToast(
              selectedTool === 'BULLDOZE'
                ? `Tile (${col},${row}) dibersihkan.`
                : `Dibangun: ${res.affected_cluster?.name ?? selectedTool}`,
              'safe',
            );
            return;
          } catch (err) {
            showToast(
              err instanceof Error ? err.message : 'Gagal membangun di tile ini.',
              'danger',
            );
            return;
          }
        }

        const local = applyLocalBuild(clusters, cityState, selectedTool, col, row);
        if (!local.ok) {
          showToast(local.error ?? 'Aksi tidak valid.', 'danger');
          return;
        }
        setClusters(local.clusters);
        setCityState((prev) => ({ ...prev, treasury: local.treasury }));
        const cost = TOOL_COSTS[selectedTool];
        if (cost > 0) {
          sceneRef.current?.spawnIndicator(col, row, `-Rp${cost}jt`, '#B23B24');
        }
        showToast(
          selectedTool === 'BULLDOZE'
            ? `Tile (${col},${row}) dibersihkan.`
            : `Dibangun: ${local.affected?.name ?? selectedTool}`,
          'safe',
        );
        return;
      }

      const clicked = clusters.find((c) => c.col === col && c.row === row) ?? null;
      if (!clicked) {
        setPinnedCluster(null);
        return;
      }
      if (clicked.type !== 'RESIDENTIAL' || clicked.id === civilianState.home_cluster_id) {
        setPinnedCluster(clicked);
        return;
      }

      if (isOnline && sessionId) {
        try {
          const res = await relocateHome(sessionId, clicked.id);
          setClusters(res.world.clusters);
          setCivilianState({
            ...res.civilian_state,
            custom_action_text: res.civilian_state.custom_action_text ?? '',
          });
          sceneRef.current?.spawnIndicator(col, row, 'PINDAH KOS', '#2C221E');
          showToast(`Pindah ke ${clicked.name} (-Rp250rb).`, 'safe');
          return;
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Gagal pindah kos.', 'danger');
          return;
        }
      }

      const reloc = applyLocalRelocate(clusters, civilianState, clicked.id);
      if (!reloc.ok) {
        showToast(reloc.error ?? 'Gagal pindah kos.', 'danger');
        return;
      }
      setCivilianState(reloc.civilian);
      sceneRef.current?.spawnIndicator(col, row, 'PINDAH KOS', '#2C221E');
      showToast(`Pindah ke ${clicked.name} (-Rp250rb).`, 'safe');
    },
    [
      role,
      gameStatus,
      pendingOutcome,
      pendingProposal,
      selectedTool,
      clusters,
      cityState,
      civilianState,
      isOnline,
      sessionId,
      showToast,
    ],
  );

  const handleLifestyleChange = useCallback(
    async (patch: { meal_plan?: MealPlan; work_mode?: WorkMode }) => {
      setCivilianState((prev) => ({ ...prev, ...patch }));
      if (isOnline && sessionId) {
        try {
          await updateCivilianLifestyle(sessionId, patch);
        } catch {
          // Keep optimistic local selection if network drops.
        }
      }
    },
    [isOnline, sessionId],
  );

  const handleSelectCivicAction = useCallback((action: CivicAction) => {
    setCivilianState((prev) => ({ ...prev, civic_action: action }));
  }, []);

  // Government turns always stop at a pending_approval proposal before advancing the month.
  const handleProposeGovPolicy = useCallback(
    async (explicitGoal?: string) => {
      if (role !== 'government' || gameStatus !== 'active' || proposing) return;

      const goalText =
        (explicitGoal ?? aiGoalInput).trim() ||
        `Terapkan PPN ${draftVat.toFixed(0)}%, pajak kos ${draftPropTax.toFixed(0)}%, dan subsidi Rp${draftSubsidy.toFixed(0)} juta untuk bulan ini.`;

      setProposing(true);
      setTaxDrawerOpen(false);
      setPinnedCluster(null);

      try {
        if (isOnline && sessionId) {
          const proposal = await proposeAgentPolicy(sessionId, goalText);
          setPendingProposal(proposal);
          setHitlPhase('pending_approval');
          setAiGoalInput('');
          return;
        }
      } catch (err) {
        showToast(
          err instanceof Error
            ? `${err.message} (beralih ke fallback lokal)`
            : 'Menggunakan fallback lokal.',
          'neutral',
        );
      } finally {
        setProposing(false);
      }

      const localProp = buildLocalFallbackProposal(
        cityState,
        clusters,
        goalText,
        draftVat,
        draftPropTax,
        draftSubsidy,
      );
      setPendingProposal(localProp);
      setHitlPhase('pending_approval');
      setAiGoalInput('');
    },
    [
      role,
      gameStatus,
      proposing,
      aiGoalInput,
      draftVat,
      draftPropTax,
      draftSubsidy,
      isOnline,
      sessionId,
      cityState,
      clusters,
      showToast,
    ],
  );

  const handleApproveProposal = useCallback(async () => {
    if (!pendingProposal || hitlBusyAction) return;
    setHitlBusyAction('approve');

    const turnCompleted = cityState.turn;
    const prevCity = cityState;
    const prevCiv = civilianState;

    try {
      if (isOnline && sessionId && !pendingProposal.is_local_only) {
        const res = await approvePolicy(
          pendingProposal.proposal_id,
          pendingProposal.approval_token,
        );
        setCityState(res.city_state);
        setCivilianState({
          ...res.civilian_state,
          custom_action_text: res.civilian_state.custom_action_text ?? '',
        });
        setClusters(res.world.clusters);
        setGameStatus(res.game_status);
        setHitlPhase(res.hitl_phase);
        setBalanceScore(res.balance_score);
        setBadges(res.badges);
        setDraftVat(res.city_state.vat_rate);
        setDraftPropTax(res.city_state.property_tax_rate);
        setDraftSubsidy(res.city_state.subsidy_allocation);
        setPendingProposal(null);

        const monthly = mapApiOutcomeToMonthly(
          turnCompleted,
          prevCity,
          res.city_state,
          prevCiv,
          res.civilian_state,
          res.world.clusters,
          res.outcome,
          res.mode,
        );
        setPendingOutcome(monthly);

        void syncSessionToSupabase({
          sessionId,
          guestSessionId,
          cityName: 'Kota Kampus',
          role: 'government',
          status: res.game_status,
          hitlPhase: res.hitl_phase,
          currentTurn: res.current_turn,
          balanceScore: res.balance_score,
          badges: res.badges,
          cityState: res.city_state,
          clusters: res.world.clusters,
          civilianState: res.civilian_state,
        });
        return;
      }

      const ps = pendingProposal.proposed_state;
      const localRes = advanceLocalMonth({
        role: 'government',
        city: cityState,
        civilian: civilianState,
        clusters,
        vatRate: ps.vat_rate,
        propertyTaxRate: ps.property_tax_rate,
        subsidyAllocation: ps.subsidy_allocation,
      });
      setCityState(localRes.cityState);
      setCivilianState(localRes.civilianState);
      setClusters(localRes.clusters);
      setGameStatus(localRes.status);
      setHitlPhase('ready');
      setBalanceScore(localRes.balanceScore);
      setBadges(localRes.badges);
      setDraftVat(localRes.cityState.vat_rate);
      setDraftPropTax(localRes.cityState.property_tax_rate);
      setDraftSubsidy(localRes.cityState.subsidy_allocation);
      setPendingProposal(null);
      setPendingOutcome({ ...localRes.outcome, mode: 'fallback' });

      if (sessionId) {
        void syncSessionToSupabase({
          sessionId,
          guestSessionId,
          cityName: 'Kota Kampus',
          role: 'government',
          status: localRes.status,
          hitlPhase: 'ready',
          currentTurn: localRes.cityState.turn,
          balanceScore: localRes.balanceScore,
          badges: localRes.badges,
          cityState: localRes.cityState,
          clusters: localRes.clusters,
          civilianState: localRes.civilianState,
        });
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Persetujuan HITL gagal.',
        'danger',
      );
    } finally {
      setHitlBusyAction(null);
    }
  }, [
    pendingProposal,
    hitlBusyAction,
    cityState,
    civilianState,
    clusters,
    isOnline,
    sessionId,
    guestSessionId,
    showToast,
  ]);

  const handleReviseProposal = useCallback(
    async (revisionNotes: string) => {
      if (!pendingProposal || hitlBusyAction) return;
      setHitlBusyAction('revise');
      try {
        if (isOnline && sessionId && !pendingProposal.is_local_only) {
          const revised = await revisePolicy(
            pendingProposal.proposal_id,
            revisionNotes,
          );
          setPendingProposal(revised);
          showToast('Usulan dirancang ulang sesuai syarat revisi.', 'safe');
          return;
        }
        const localRevised = buildLocalFallbackProposal(
          cityState,
          clusters,
          `${pendingProposal.user_goal} (Revisi: ${revisionNotes})`,
          draftVat,
          draftPropTax,
          draftSubsidy,
        );
        setPendingProposal(localRevised);
        showToast('Usulan lokal diperbarui.', 'safe');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Gagal merevisi usulan.',
          'danger',
        );
      } finally {
        setHitlBusyAction(null);
      }
    },
    [
      pendingProposal,
      hitlBusyAction,
      isOnline,
      sessionId,
      cityState,
      clusters,
      draftVat,
      draftPropTax,
      draftSubsidy,
      showToast,
    ],
  );

  const handleRejectProposal = useCallback(async () => {
    if (!pendingProposal || hitlBusyAction) return;
    setHitlBusyAction('reject');
    try {
      if (isOnline && sessionId && !pendingProposal.is_local_only) {
        await rejectPolicy(pendingProposal.proposal_id);
      }
      setPendingProposal(null);
      setHitlPhase('ready');
      showToast('Usulan ditolak. Kondisi kota tidak berubah.', 'neutral');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal menolak usulan.',
        'danger',
      );
    } finally {
      setHitlBusyAction(null);
    }
  }, [pendingProposal, hitlBusyAction, isOnline, sessionId, showToast]);

  const handleSubmitCivilianResponse = useCallback(async () => {
    if (role !== 'civilian' || gameStatus !== 'active' || respondingCivilian) {
      return;
    }

    const trimmedCustom = customActionText.trim();
    const effectiveAction: CivicAction =
      trimmedCustom.length > 0 ? 'CUSTOM' : civilianState.civic_action;

    const turnCompleted = cityState.turn;
    const prevCity = cityState;
    const prevCiv = civilianState;

    setRespondingCivilian(true);
    setPinnedCluster(null);

    try {
      if (isOnline && sessionId) {
        const res = await respondCivilian({
          session_id: sessionId,
          meal_plan: civilianState.meal_plan,
          work_mode: civilianState.work_mode,
          civic_action: effectiveAction,
          custom_action_text: trimmedCustom || undefined,
        });

        setCityState(res.city_state);
        setCivilianState({
          ...res.civilian_state,
          custom_action_text: '',
        });
        setClusters(res.world.clusters);
        setGameStatus(res.game_status);
        setHitlPhase(res.hitl_phase);
        setBalanceScore(res.balance_score);
        setBadges(res.badges);
        setCustomActionText('');

        const monthly = mapApiOutcomeToMonthly(
          turnCompleted,
          prevCity,
          res.city_state,
          prevCiv,
          res.civilian_state,
          res.world.clusters,
          res.outcome,
          res.mode,
        );
        setPendingOutcome(monthly);

        void syncSessionToSupabase({
          sessionId,
          guestSessionId,
          cityName: 'Kota Kampus',
          role: 'civilian',
          status: res.game_status,
          hitlPhase: res.hitl_phase,
          currentTurn: res.current_turn,
          balanceScore: res.balance_score,
          badges: res.badges,
          cityState: res.city_state,
          clusters: res.world.clusters,
          civilianState: res.civilian_state,
        });
        return;
      }

      const localRes = advanceLocalMonth({
        role: 'civilian',
        city: cityState,
        civilian: civilianState,
        clusters,
        vatRate: cityState.vat_rate,
        propertyTaxRate: cityState.property_tax_rate,
        subsidyAllocation: cityState.subsidy_allocation,
        civicAction: effectiveAction,
        customActionText: trimmedCustom,
      });
      setCityState(localRes.cityState);
      setCivilianState(localRes.civilianState);
      setClusters(localRes.clusters);
      setGameStatus(localRes.status);
      setHitlPhase('pending_decision');
      setBalanceScore(localRes.balanceScore);
      setBadges(localRes.badges);
      setCustomActionText('');
      setPendingOutcome({ ...localRes.outcome, mode: 'fallback' });

      if (sessionId) {
        void syncSessionToSupabase({
          sessionId,
          guestSessionId,
          cityName: 'Kota Kampus',
          role: 'civilian',
          status: localRes.status,
          hitlPhase: 'pending_decision',
          currentTurn: localRes.cityState.turn,
          balanceScore: localRes.balanceScore,
          badges: localRes.badges,
          cityState: localRes.cityState,
          clusters: localRes.clusters,
          civilianState: localRes.civilianState,
        });
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal memproses keputusan warga.',
        'danger',
      );
    } finally {
      setRespondingCivilian(false);
    }
  }, [
    role,
    gameStatus,
    respondingCivilian,
    customActionText,
    civilianState,
    cityState,
    clusters,
    isOnline,
    sessionId,
    guestSessionId,
    showToast,
  ]);

  const activePov = role ? roleToActivePov(role) : 'government';
  const pop = useMemo(() => totalPopulation(clusters), [clusters]);

  const projectedCity = useMemo(
    () =>
      calculateProjectedCityState(
        cityState,
        draftVat,
        draftPropTax,
        draftSubsidy,
        clusters,
      ),
    [cityState, draftVat, draftPropTax, draftSubsidy, clusters],
  );
  const cashflowDelta = Math.round(projectedCity.treasury - cityState.treasury);

  const civBudget = useMemo(
    () => computeCivilianBudget(cityState, civilianState, clusters),
    [cityState, civilianState, clusters],
  );

  const activeTooltipCluster = hoverInfo?.cluster ?? pinnedCluster;
  const tooltipX = hoverInfo?.cluster ? hoverInfo.screenX : 24;
  const tooltipY = hoverInfo?.cluster ? hoverInfo.screenY : 88;

  return (
    <div className="fixed inset-0 h-dvh w-screen overflow-hidden bg-[#E5DFC5] text-[#2C221E] select-none">
      <PhaserGame
        cityState={cityState}
        activePov={activePov}
        clusters={clusters}
        homeClusterId={civilianState.home_cluster_id}
        selectedTool={role === 'government' ? selectedTool : 'INSPECT'}
        onClusterHover={handleClusterHover}
        onTileClick={(c, r) => void handleTileClick(c, r)}
        onSceneReady={(s) => {
          sceneRef.current = s;
        }}
      />

      {activeTooltipCluster && !pendingOutcome && !pendingProposal && role && (
        <UnitHoverTooltip
          cluster={activeTooltipCluster}
          screenX={tooltipX}
          screenY={tooltipY}
          isHome={
            role === 'civilian' &&
            activeTooltipCluster.id === civilianState.home_cluster_id
          }
          canRelocate={
            role === 'civilian' &&
            activeTooltipCluster.type === 'RESIDENTIAL' &&
            activeTooltipCluster.id !== civilianState.home_cluster_id
          }
        />
      )}

      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-wrap items-start justify-between gap-2 p-2.5 sm:p-3">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 border-2 border-[#2C221E] bg-[#FAF7F0] px-3 py-1.5 shadow-[4px_4px_0px_#2C221E]">
          <span className="border-r-2 border-[#2C221E]/25 pr-2.5 font-pixel text-sm font-bold uppercase">
            BLN {cityState.turn}/{maxTurns}
          </span>

          <span className="font-mono text-xs font-bold" title="Kas Kota">
            Rp{cityState.treasury.toFixed(0)}jt
            {role === 'government' && (
              <span
                className={`ml-1 text-[10px] ${
                  cashflowDelta >= 0 ? 'text-[#35643C]' : 'text-[#B23B24]'
                }`}
              >
                ({cashflowDelta >= 0 ? '+' : ''}
                {cashflowDelta})
              </span>
            )}
          </span>

          <span
            className="hidden items-center gap-1 font-mono text-xs sm:inline-flex"
            title="Populasi"
          >
            <Users className="h-3.5 w-3.5 text-[#57534E]" aria-hidden="true" />
            {pop}
          </span>

          <span className="font-mono text-xs" title="Kepuasan Warga">
            Mood <strong>{cityState.student_happiness.toFixed(0)}</strong>
          </span>

          <span
            className={`border border-[#2C221E] px-1.5 py-0.5 font-mono text-[11px] font-bold ${
              cityState.protest_risk >= 60
                ? 'bg-[#D94E34] text-[#FAF7F0]'
                : cityState.protest_risk >= 40
                  ? 'bg-[#E0A526] text-[#2C221E]'
                  : 'bg-[#C3E0BE] text-[#2C221E]'
            }`}
            title="Risiko Demo"
          >
            Demo {cityState.protest_risk.toFixed(0)}%
          </span>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          {role && (
            <span
              className={`inline-flex min-h-[36px] items-center gap-1 border-2 border-[#2C221E] px-2.5 py-1 font-pixel text-xs uppercase shadow-[2px_2px_0px_#2C221E] ${
                role === 'government'
                  ? 'bg-[#2C221E] text-[#FAF7F0]'
                  : 'bg-[#D94E34] text-[#FAF7F0]'
              }`}
            >
              {role === 'government' ? (
                <>
                  <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
                  Wali Kota
                </>
              ) : (
                <>
                  <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
                  Mahasiswa
                </>
              )}
            </span>
          )}

          <span
            className={`hidden border-2 border-[#2C221E] px-2 py-1.5 font-mono text-[10px] font-bold uppercase shadow-[2px_2px_0px_#2C221E] md:inline-block ${
              isOnline
                ? 'bg-[#C3E0BE] text-[#2C221E]'
                : 'bg-[#E8D8B9] text-[#2C221E]'
            }`}
          >
            {isOnline ? 'API' : 'Lokal'}
          </span>

          <button
            type="button"
            onClick={() => sceneRef.current?.resetCamera()}
            title="Pusatkan kamera"
            aria-label="Pusatkan kamera"
            className="flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center border-2 border-[#2C221E] bg-[#FAF7F0] shadow-[2px_2px_0px_#2C221E] hover:bg-[#E8D8B9]"
          >
            <Crosshair className="h-4 w-4" aria-hidden="true" />
          </button>

          {role && (
            <button
              type="button"
              onClick={handleSwitchRole}
              className="min-h-[38px] cursor-pointer border-2 border-[#2C221E] bg-[#FAF7F0] px-2.5 py-1 font-pixel text-xs uppercase shadow-[2px_2px_0px_#2C221E] hover:bg-[#E8D8B9]"
            >
              Ganti Peran
            </button>
          )}

          <Link
            to="/"
            className="inline-flex min-h-[38px] items-center border-2 border-[#2C221E] bg-[#E8D8B9] px-2.5 py-1 font-pixel text-xs uppercase shadow-[2px_2px_0px_#2C221E] hover:bg-[#FAF7F0]"
          >
            Beranda
          </Link>
        </div>
      </header>

      {toast && (
        <div className="pointer-events-none fixed left-1/2 top-16 z-30 -translate-x-1/2 px-3">
          <div
            className={`border-2 border-[#2C221E] px-3 py-1 font-pixel text-xs uppercase shadow-[2px_2px_0px_#2C221E] ${
              toast.tone === 'safe'
                ? 'bg-[#C3E0BE] text-[#2C221E]'
                : toast.tone === 'danger'
                  ? 'bg-[#D94E34] text-[#FAF7F0]'
                  : 'bg-[#FAF7F0] text-[#2C221E]'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      {role === 'government' && taxDrawerOpen && (
        <div
          className="fixed bottom-28 left-1/2 z-30 max-h-[68dvh] w-[min(94vw,430px)] -translate-x-1/2 overflow-y-auto border-2 border-[#2C221E] bg-[#FAF7F0] p-4 shadow-[4px_4px_0px_#2C221E] select-text sm:bottom-32"
          role="dialog"
          aria-label="Pengaturan pajak dan Dewan Penasihat AI"
        >
          <div className="mb-3 flex items-center justify-between border-b-2 border-[#2C221E] pb-2">
            <span className="inline-flex items-center gap-1.5 font-pixel text-sm font-bold uppercase">
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              Pajak &amp; Dewan Penasihat AI
            </span>
            <button
              type="button"
              onClick={() => setTaxDrawerOpen(false)}
              aria-label="Tutup panel pajak"
              className="flex h-8 w-8 cursor-pointer items-center justify-center border-2 border-[#2C221E] bg-[#E8D8B9] hover:bg-[#D94E34] hover:text-[#FAF7F0]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mb-3 space-y-1.5 border-2 border-[#2C221E] bg-[#E8D8B9] p-2.5">
            <label
              htmlFor="gov-ai-goal-input"
              className="block font-pixel text-[11px] uppercase text-[#2C221E]"
            >
              Instruksi ke Dewan Penasihat AI
            </label>
            <div className="flex gap-1.5">
              <input
                id="gov-ai-goal-input"
                type="text"
                value={aiGoalInput}
                onChange={(e) => setAiGoalInput(e.target.value)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Enter' && aiGoalInput.trim().length >= 3) {
                    void handleProposeGovPolicy(aiGoalInput);
                  }
                }}
                placeholder="Contoh: Tambah kas tanpa menaikkan sewa kos..."
                className="min-h-[40px] min-w-0 flex-1 border-2 border-[#2C221E] bg-[#FAF7F0] px-2.5 py-1 text-xs text-[#2C221E] outline-none focus:border-[#D94E34]"
              />
              <button
                type="button"
                disabled={proposing || aiGoalInput.trim().length < 3}
                onClick={() => void handleProposeGovPolicy(aiGoalInput)}
                className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1 border-2 border-[#2C221E] bg-[#2C221E] px-3 py-1 font-pixel text-xs uppercase text-[#FAF7F0] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                Usulkan
              </button>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <label className="block">
              <div className="flex justify-between font-mono">
                <span>PPN (Makan / UMKM)</span>
                <strong>{draftVat.toFixed(0)}%</strong>
              </div>
              <input
                type="range"
                min={5}
                max={25}
                step={1}
                value={draftVat}
                onChange={(e) => setDraftVat(Number(e.target.value))}
                className="mt-1 w-full accent-[#D94E34]"
              />
            </label>

            <label className="block">
              <div className="flex justify-between font-mono">
                <span>Pajak Kos / Properti</span>
                <strong>{draftPropTax.toFixed(0)}%</strong>
              </div>
              <input
                type="range"
                min={1}
                max={20}
                step={1}
                value={draftPropTax}
                onChange={(e) => setDraftPropTax(Number(e.target.value))}
                className="mt-1 w-full accent-[#D94E34]"
              />
            </label>

            <label className="block">
              <div className="flex justify-between font-mono">
                <span>Subsidi Bulanan</span>
                <strong>Rp{draftSubsidy.toFixed(0)} jt</strong>
              </div>
              <input
                type="range"
                min={0}
                max={500}
                step={10}
                value={draftSubsidy}
                onChange={(e) => setDraftSubsidy(Number(e.target.value))}
                className="mt-1 w-full accent-[#35643C]"
              />
            </label>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 border-t-2 border-dashed border-[#2C221E]/40 pt-3 font-mono text-[11px]">
            <div className="border border-[#2C221E] bg-[#E8D8B9] p-1.5 text-center">
              <div className="text-[9px] uppercase text-[#57534E]">Kas</div>
              <div className="font-bold">Rp{projectedCity.treasury.toFixed(0)}jt</div>
            </div>
            <div className="border border-[#2C221E] bg-[#E8D8B9] p-1.5 text-center">
              <div className="text-[9px] uppercase text-[#57534E]">Kos</div>
              <div className="font-bold">
                {(projectedCity.student_kos_cost / 1000).toFixed(2)}jt
              </div>
            </div>
            <div className="border border-[#2C221E] bg-[#E8D8B9] p-1.5 text-center">
              <div className="text-[9px] uppercase text-[#57534E]">Demo</div>
              <div
                className={`font-bold ${
                  projectedCity.protest_risk >= 60 ? 'text-[#B23B24]' : ''
                }`}
              >
                {projectedCity.protest_risk.toFixed(0)}%
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={proposing}
            onClick={() =>
              void handleProposeGovPolicy(
                `Terapkan PPN jadi ${draftVat.toFixed(0)}%, pajak kos jadi ${draftPropTax.toFixed(0)}%, dan subsidi jadi ${draftSubsidy.toFixed(0)} juta.`,
              )
            }
            className="mt-3 min-h-[44px] w-full cursor-pointer border-2 border-[#2C221E] bg-[#D94E34] px-3 py-2 font-pixel text-xs font-bold uppercase text-[#FAF7F0] shadow-[2px_2px_0px_#2C221E] hover:bg-[#B83F28] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {proposing ? 'Menghitung di Dewan AI...' : 'Ajukan Slider ke Gerbang HITL'}
          </button>
        </div>
      )}

      {role === 'government' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-1.5 p-2.5 sm:p-3">
          <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 border-2 border-[#2C221E] bg-[#E8D8B9] px-2.5 py-1.5 shadow-[3px_3px_0px_#2C221E]">
            <span className="font-pixel text-[10px] font-bold uppercase tracking-wider text-[#2C221E]">
              Preset AI (HITL):
            </span>
            {JUDGE_MODE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={gameStatus !== 'active' || proposing}
                onClick={() => void handleProposeGovPolicy(preset.goal)}
                className={`min-h-[36px] cursor-pointer border-2 border-[#2C221E] px-2.5 py-1 font-pixel text-[11px] uppercase shadow-[2px_2px_0px_#2C221E] transition-transform active:translate-y-[1px] disabled:cursor-not-allowed disabled:opacity-50 ${
                  preset.id === 'safe'
                    ? 'bg-[#C3E0BE] text-[#2C221E] hover:bg-[#FAF7F0]'
                    : preset.id === 'high_risk'
                      ? 'bg-[#D94E34] text-[#FAF7F0] hover:bg-[#B83F28]'
                      : 'bg-[#E0A526] text-[#2C221E] hover:bg-[#FAF7F0]'
                }`}
              >
                {proposing ? '...' : preset.shortLabel}
              </button>
            ))}
          </div>

          <div className="pointer-events-auto max-w-full">
            <BuildToolbar
              selectedTool={selectedTool}
              treasury={cityState.treasury}
              disabled={gameStatus !== 'active' || proposing}
              taxOpen={taxDrawerOpen}
              onSelectTool={setSelectedTool}
              onToggleTax={() => setTaxDrawerOpen((v) => !v)}
              onEndTurn={() => void handleProposeGovPolicy()}
            />
          </div>
        </div>
      )}

      {role === 'civilian' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center p-2.5 sm:p-3">
          <div className="pointer-events-auto max-h-[54dvh] w-full max-w-4xl overflow-y-auto border-2 border-[#2C221E] bg-[#FAF7F0] p-3 shadow-[4px_4px_0px_#2C221E] select-text">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <div className="flex items-start gap-3 sm:shrink-0">
                <StudentPortrait mood={civilianState.well_being} />
                <div className="space-y-1 font-mono text-[11px] sm:w-36">
                  <div className="flex items-center justify-between gap-1">
                    <p className="font-pixel text-xs font-bold uppercase leading-none">
                      Rara · Kos
                    </p>
                    {hitlPhase === 'pending_decision' && (
                      <span className="border border-[#2C221E] bg-[#E0A526] px-1 font-pixel text-[9px] font-bold uppercase">
                        HITL
                      </span>
                    )}
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#57534E]">Tabungan</span>
                    <strong
                      className={civilianState.savings < 300 ? 'text-[#B23B24]' : ''}
                    >
                      Rp{(civilianState.savings / 1000).toFixed(2)}jt
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#57534E]">Well-Being</span>
                    <strong
                      className={
                        civilianState.well_being <= 30 ? 'text-[#B23B24]' : ''
                      }
                    >
                      {civilianState.well_being.toFixed(0)}/100
                    </strong>
                  </div>
                  <div className="flex justify-between border-t border-dashed border-[#2C221E]/40 pt-1">
                    <span className="text-[#57534E]">Sisa/bln</span>
                    <strong
                      className={
                        civBudget.netDelta >= 0 ? 'text-[#35643C]' : 'text-[#B23B24]'
                      }
                    >
                      {civBudget.netDelta >= 0 ? '+' : ''}
                      {civBudget.netDelta.toFixed(0)}rb
                    </strong>
                  </div>
                </div>
              </div>

              <div className="min-w-0 flex-1 space-y-2 border-t-2 border-dashed border-[#2C221E]/30 pt-2 sm:border-l-2 sm:border-t-0 sm:pl-3 sm:pt-0">
                <div className="space-y-0.5 border border-[#2C221E]/30 bg-[#F1EBDD] px-2.5 py-1.5 font-mono text-[11px] leading-snug">
                  <p className="break-words text-[#2C221E]">
                    <strong className="font-pixel uppercase text-[#D94E34]">
                      Kebijakan AI Balai Kota:
                    </strong>{' '}
                    {civilianState.last_policy_headline}
                  </p>
                  <p className="truncate text-[10px] text-[#57534E]">
                    {civilianState.last_outcome_narrative}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(['HEMAT', 'NORMAL', 'NYAMAN'] as MealPlan[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      disabled={respondingCivilian}
                      onClick={() => void handleLifestyleChange({ meal_plan: m })}
                      className={`min-h-[36px] cursor-pointer border border-[#2C221E] px-2.5 py-1 font-pixel text-[10px] uppercase ${
                        civilianState.meal_plan === m
                          ? 'bg-[#2C221E] text-[#FAF7F0]'
                          : 'bg-[#E8D8B9] text-[#2C221E] hover:bg-[#FAF7F0]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}

                  <span className="mx-0.5 text-[#2C221E]/30" aria-hidden="true">
                    |
                  </span>

                  {(['KULIAH', 'PART_TIME'] as WorkMode[]).map((w) => (
                    <button
                      key={w}
                      type="button"
                      disabled={respondingCivilian}
                      onClick={() => void handleLifestyleChange({ work_mode: w })}
                      className={`min-h-[36px] cursor-pointer border border-[#2C221E] px-2.5 py-1 font-pixel text-[10px] uppercase ${
                        civilianState.work_mode === w
                          ? 'bg-[#35643C] text-[#FAF7F0]'
                          : 'bg-[#E8D8B9] text-[#2C221E] hover:bg-[#FAF7F0]'
                      }`}
                    >
                      {w === 'KULIAH' ? 'Kuliah' : 'Part-Time'}
                    </button>
                  ))}

                  <span className="mx-0.5 text-[#2C221E]/30" aria-hidden="true">
                    |
                  </span>

                  {CIVIC_ACTIONS.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      disabled={respondingCivilian}
                      onClick={() => handleSelectCivicAction(a.id)}
                      className={`min-h-[36px] cursor-pointer border border-[#2C221E] px-2.5 py-1 font-pixel text-[10px] uppercase ${
                        civilianState.civic_action === a.id &&
                        customActionText.trim() === ''
                          ? 'bg-[#D94E34] text-[#FAF7F0]'
                          : 'bg-[#FAF7F0] text-[#2C221E] hover:bg-[#E8D8B9]'
                      }`}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="custom-action-input"
                    type="text"
                    disabled={respondingCivilian}
                    value={customActionText}
                    onChange={(e) => setCustomActionText(e.target.value)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter') {
                        void handleSubmitCivilianResponse();
                      }
                    }}
                    placeholder="Ketik aksi bebasmu (contoh: patungan masak bareng anak kos)..."
                    aria-label="Aksi bebas mahasiswa"
                    className="min-h-[44px] min-w-0 flex-1 border-2 border-[#2C221E] bg-[#F1EBDD] px-3 py-1.5 text-xs text-[#2C221E] outline-none placeholder:text-[#57534E]/80 focus:border-[#D94E34] focus:bg-[#FAF7F0]"
                  />
                  <button
                    type="button"
                    disabled={gameStatus !== 'active' || respondingCivilian}
                    onClick={() => void handleSubmitCivilianResponse()}
                    className="min-h-[44px] shrink-0 cursor-pointer border-2 border-[#2C221E] bg-[#D94E34] px-4 py-1.5 font-pixel text-xs font-bold uppercase text-[#FAF7F0] shadow-[2px_2px_0px_#2C221E] hover:bg-[#B83F28] active:translate-y-[2px] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {respondingCivilian ? 'AI World Director...' : 'Kirim Respons'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {role && !pendingOutcome && !pendingProposal && (
        <div className="pointer-events-none fixed bottom-32 left-3 z-10 hidden border border-[#2C221E]/50 bg-[#FAF7F0]/85 px-2 py-0.5 font-mono text-[10px] text-[#2C221E] xl:block">
          Drag / WASD geser · Scroll zoom · Hover / Klik bangunan
        </div>
      )}

      {restoringSession && role === null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C221E]/55 p-4">
          <div className="border-2 border-[#2C221E] bg-[#FAF7F0] px-5 py-3 font-pixel text-xs uppercase tracking-wider shadow-[4px_4px_0px_#2C221E]">
            Memulihkan sesi Kota Kampus...
          </div>
        </div>
      )}

      {!restoringSession && role === null && (
        <RoleStartModal
          starting={starting}
          onSelectRole={(r) => void handleStartRole(r)}
        />
      )}

      {pendingProposal && role === 'government' && (
        <ApprovalGateModal
          proposal={pendingProposal}
          fallbackCurrentState={cityState}
          busyAction={hitlBusyAction}
          onApprove={() => void handleApproveProposal()}
          onRevise={(notes) => void handleReviseProposal(notes)}
          onReject={() => void handleRejectProposal()}
        />
      )}

      {pendingOutcome && role && (
        <OutcomeModal
          role={role}
          outcome={pendingOutcome}
          status={gameStatus}
          balanceScore={balanceScore}
          badges={badges}
          onContinue={() => setPendingOutcome(null)}
          onRestart={handleRestart}
          onSwitchRole={handleSwitchRole}
        />
      )}
    </div>
  );
}
