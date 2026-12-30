import { useCallback, useMemo, useState } from 'react';
import { Building2, GraduationCap, Landmark, SlidersHorizontal } from 'lucide-react';
import PhaserGame from '../components/PhaserGame';
import BuildToolbar from '../components/play/BuildToolbar';
import OutcomeModal from '../components/play/OutcomeModal';
import RoleStartModal from '../components/play/RoleStartModal';
import UnitHoverTooltip from '../components/play/UnitHoverTooltip';
import Button from '../components/ui/Button';
import PanelCard from '../components/ui/PanelCard';
import StatusBadge from '../components/ui/StatusBadge';
import type { HoverPayload } from '../game/scenes/CityScene';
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
  MAX_TURNS,
  createInitialClusters,
  roleToActivePov,
  type BuildTool,
  type CityState,
  type CivicAction,
  type CivilianState,
  type ClusterUnit,
  type GameStatus,
  type MealPlan,
  type MonthlyOutcome,
  type RoleMode,
  type WorkMode,
} from '../game/types';
import {
  buildOnGrid,
  relocateHome,
  startSession,
  updateCivilianLifestyle,
} from '../services/api';

const CIVIC_ACTIONS: ReadonlyArray<{
  id: CivicAction;
  label: string;
  desc: string;
}> = [
  { id: 'NONE', label: 'Bertahan', desc: 'Fokus kuliah & atur belanja' },
  { id: 'PETISI', label: 'Petisi', desc: 'Tekan kebijakan lewat suara' },
  { id: 'DEMO', label: 'Demo', desc: 'Aksi besar (+risiko, -energi)' },
  { id: 'KOMUNITAS', label: 'Komunitas', desc: 'Kolaborasi bareng UMKM' },
];

export default function SimulationPage() {
  // Role & connection
  const [role, setRole] = useState<RoleMode | null>(null);
  const [starting, setStarting] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(false);

  // Core world state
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

  // Government interactive controls
  const [selectedTool, setSelectedTool] = useState<BuildTool>('ZONE_R');
  const [taxDrawerOpen, setTaxDrawerOpen] = useState(true);
  const [draftVat, setDraftVat] = useState<number>(INITIAL_CITY_STATE.vat_rate);
  const [draftPropTax, setDraftPropTax] = useState<number>(
    INITIAL_CITY_STATE.property_tax_rate,
  );
  const [draftSubsidy, setDraftSubsidy] = useState<number>(
    INITIAL_CITY_STATE.subsidy_allocation,
  );

  // Civilian free-text action
  const [customActionText, setCustomActionText] = useState('');

  // UI feedback & modals
  const [hoverInfo, setHoverInfo] = useState<HoverPayload | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'safe' | 'danger' | 'neutral' } | null>(null);
  const [pendingOutcome, setPendingOutcome] = useState<MonthlyOutcome | null>(null);

  const showToast = useCallback(
    (text: string, tone: 'safe' | 'danger' | 'neutral' = 'neutral') => {
      setToast({ text, tone });
      window.setTimeout(() => {
        setToast((prev) => (prev?.text === text ? null : prev));
      }, 3200);
    },
    [],
  );

  const handleStartRole = useCallback(
    async (chosenRole: RoleMode) => {
      setStarting(true);
      setPendingOutcome(null);
      setHoverInfo(null);
      setCustomActionText('');
      setSelectedTool(chosenRole === 'government' ? 'ZONE_R' : 'INSPECT');

      try {
        const res = await startSession(chosenRole, 'Kota Kampus');
        setSessionId(res.session_id);
        setIsOnline(true);
        setRole(chosenRole);
        setCityState(res.city_state);
        setCivilianState({
          ...res.civilian_state,
          custom_action_text: res.civilian_state.custom_action_text ?? '',
        });
        setClusters(res.world.clusters);
        setGameStatus('active');
        setBalanceScore(res.balance_score);
        setBadges(res.badges);
        setDraftVat(res.city_state.vat_rate);
        setDraftPropTax(res.city_state.property_tax_rate);
        setDraftSubsidy(res.city_state.subsidy_allocation);
        showToast('Sesi dimulai & terhubung ke backend.', 'safe');
      } catch {
        // Seamless local fallback if backend is offline
        const freshClusters = createInitialClusters();
        setSessionId(null);
        setIsOnline(false);
        setRole(chosenRole);
        setCityState({ ...INITIAL_CITY_STATE });
        setCivilianState({ ...INITIAL_CIVILIAN_STATE });
        setClusters(freshClusters);
        setGameStatus('active');
        setBalanceScore(
          computeBalanceScore(
            INITIAL_CITY_STATE.treasury,
            INITIAL_CITY_STATE.student_happiness,
          ),
        );
        setBadges([]);
        setDraftVat(INITIAL_CITY_STATE.vat_rate);
        setDraftPropTax(INITIAL_CITY_STATE.property_tax_rate);
        setDraftSubsidy(INITIAL_CITY_STATE.subsidy_allocation);
        showToast('Backend offline — berjalan di mode simulasi lokal.', 'neutral');
      } finally {
        setStarting(false);
      }
    },
    [showToast],
  );

  const handleRestart = useCallback(() => {
    if (!role) return;
    void handleStartRole(role);
  }, [role, handleStartRole]);

  const handleSwitchRole = useCallback(() => {
    setPendingOutcome(null);
    setRole(null);
    setHoverInfo(null);
  }, []);

  const handleClusterHover = useCallback((payload: HoverPayload) => {
    setHoverInfo(payload.cluster ? payload : null);
  }, []);

  const handleTileClick = useCallback(
    async (col: number, row: number) => {
      if (!role || gameStatus !== 'active' || pendingOutcome) return;

      if (role === 'government') {
        if (selectedTool === 'INSPECT') {
          const unit = clusters.find((c) => c.col === col && c.row === row);
          if (unit) {
            showToast(`${unit.name} · ${unit.status_badge}`, 'neutral');
          }
          return;
        }

        if (isOnline && sessionId) {
          try {
            const res = await buildOnGrid(sessionId, selectedTool, col, row);
            setClusters(res.world.clusters);
            setCityState(res.city_state);
            showToast(
              selectedTool === 'BULLDOZE'
                ? `Tile (${col},${row}) dibersihkan.`
                : `Berhasil membangun ${res.affected_cluster?.name ?? selectedTool}!`,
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
        showToast(
          selectedTool === 'BULLDOZE'
            ? `Tile (${col},${row}) dibersihkan.`
            : `Berhasil membangun ${local.affected?.name ?? selectedTool}!`,
          'safe',
        );
        return;
      }

      // Civilian POV: clicking another Kosan cluster relocates player
      const clicked = clusters.find((c) => c.col === col && c.row === row);
      if (!clicked || clicked.type !== 'RESIDENTIAL') return;

      if (isOnline && sessionId) {
        try {
          const res = await relocateHome(sessionId, clicked.id);
          setClusters(res.world.clusters);
          setCivilianState({
            ...res.civilian_state,
            custom_action_text: res.civilian_state.custom_action_text ?? '',
          });
          showToast(`Berhasil pindah ke ${clicked.name} (-Rp250rb).`, 'safe');
          return;
        } catch (err) {
          showToast(
            err instanceof Error ? err.message : 'Gagal pindah kos.',
            'danger',
          );
          return;
        }
      }

      const reloc = applyLocalRelocate(clusters, civilianState, clicked.id);
      if (!reloc.ok) {
        showToast(reloc.error ?? 'Gagal pindah kos.', 'danger');
        return;
      }
      setCivilianState(reloc.civilian);
      showToast(`Berhasil pindah ke ${clicked.name} (-Rp250rb).`, 'safe');
    },
    [
      role,
      gameStatus,
      pendingOutcome,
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
          // Keep optimistic local change
        }
      }
    },
    [isOnline, sessionId],
  );

  const handleSelectCivicAction = useCallback((action: CivicAction) => {
    setCivilianState((prev) => ({ ...prev, civic_action: action }));
  }, []);

  const handleEndTurn = useCallback(() => {
    if (!role || gameStatus !== 'active') return;

    const effectiveAction: CivicAction =
      role === 'civilian' && customActionText.trim().length > 0
        ? 'CUSTOM'
        : civilianState.civic_action;

    const result = advanceLocalMonth({
      role,
      city: cityState,
      civilian: civilianState,
      clusters,
      vatRate: role === 'government' ? draftVat : cityState.vat_rate,
      propertyTaxRate:
        role === 'government' ? draftPropTax : cityState.property_tax_rate,
      subsidyAllocation:
        role === 'government' ? draftSubsidy : cityState.subsidy_allocation,
      civicAction: effectiveAction,
      customActionText,
    });

    setCityState(result.cityState);
    setCivilianState(result.civilianState);
    setClusters(result.clusters);
    setGameStatus(result.status);
    setBalanceScore(result.balanceScore);
    setBadges(result.badges);
    setDraftVat(result.cityState.vat_rate);
    setDraftPropTax(result.cityState.property_tax_rate);
    setDraftSubsidy(result.cityState.subsidy_allocation);
    if (role === 'civilian') {
      setCustomActionText('');
    }
    setPendingOutcome(result.outcome);
  }, [
    role,
    gameStatus,
    cityState,
    civilianState,
    clusters,
    draftVat,
    draftPropTax,
    draftSubsidy,
    customActionText,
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

  const civBudget = useMemo(
    () => computeCivilianBudget(cityState, civilianState, clusters),
    [cityState, civilianState, clusters],
  );

  const riskTone =
    cityState.protest_risk >= 60
      ? 'danger'
      : cityState.protest_risk >= 40
        ? 'pending'
        : 'safe';

  return (
    <div className="min-h-screen bg-cream text-ink">
      {/* Top HUD Bar */}
      <header className="border-b-2 border-ink bg-cream">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center border-2 border-ink bg-terracotta text-cream shadow-pixel-sm">
              <Building2 className="h-4 w-4" />
            </span>
            <div>
              <p className="font-pixel text-lg font-bold uppercase leading-none">
                THEOTAX · KOTA KAMPUS
              </p>
              <p className="mt-0.5 font-mono text-xs text-ink-muted">
                Bulan {cityState.turn} / {MAX_TURNS} · POP {pop} · Skor{' '}
                {balanceScore.toFixed(0)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {role && (
              <StatusBadge tone={role === 'government' ? 'ink' : 'danger'}>
                {role === 'government' ? (
                  <>
                    <Landmark className="h-3 w-3" /> Wali Kota
                  </>
                ) : (
                  <>
                    <GraduationCap className="h-3 w-3" /> Mahasiswa
                  </>
                )}
              </StatusBadge>
            )}
            <StatusBadge tone={isOnline ? 'safe' : 'neutral'}>
              {isOnline ? 'API Online' : 'Mode Lokal'}
            </StatusBadge>
            {role && (
              <button
                type="button"
                onClick={handleSwitchRole}
                className="pixel-btn pixel-btn-secondary px-3 py-1.5 text-xs"
              >
                Ganti Peran
              </button>
            )}
            <Button to="/" variant="secondary" size="sm">
              ◀ Beranda
            </Button>
          </div>
        </div>
      </header>

      {/* Main Playable Workspace */}
      <main className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-5 sm:px-6">
        <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
          {/* Isometric 20x20 Phaser Stage */}
          <PanelCard
            title="Peta Isometrik · Grid 20×20"
            meta={
              <StatusBadge tone={activePov === 'government' ? 'ink' : 'danger'}>
                {role === 'government'
                  ? `Tool: ${selectedTool}`
                  : 'Klik kos lain untuk pindah'}
              </StatusBadge>
            }
            bodyClassName="relative p-0"
          >
            <PhaserGame
              cityState={cityState}
              activePov={activePov}
              clusters={clusters}
              homeClusterId={civilianState.home_cluster_id}
              selectedTool={role === 'government' ? selectedTool : 'INSPECT'}
              onClusterHover={handleClusterHover}
              onTileClick={(c, r) => void handleTileClick(c, r)}
            />

            {hoverInfo?.cluster && !pendingOutcome && role && (
              <UnitHoverTooltip
                cluster={hoverInfo.cluster}
                screenX={hoverInfo.screenX}
                screenY={hoverInfo.screenY}
                isHome={
                  role === 'civilian' &&
                  hoverInfo.cluster.id === civilianState.home_cluster_id
                }
                canRelocate={
                  role === 'civilian' &&
                  hoverInfo.cluster.type === 'RESIDENTIAL' &&
                  hoverInfo.cluster.id !== civilianState.home_cluster_id
                }
              />
            )}

            {toast && (
              <div className="pointer-events-none absolute left-4 top-4 z-30">
                <StatusBadge tone={toast.tone} className="shadow-pixel-sm">
                  {toast.text}
                </StatusBadge>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-ink bg-cream px-4 py-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-3 font-mono">
                <span className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 border border-ink bg-ink" />
                  Balai Kota
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 border border-ink bg-terracotta" />
                  Kampus
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 border border-ink bg-mustard" />
                  Kosan
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 border border-ink bg-moss" />
                  UMKM
                </span>
              </div>
              <span className="font-mono text-ink-muted">
                Drag / WASD geser · Scroll zoom · Klik tile
              </span>
            </div>
          </PanelCard>

          {/* Right Sidebar: Role-specific HUD */}
          {role === 'civilian' ? (
            <div className="flex flex-col gap-4">
              <PanelCard title="Dompet Mahasiswa" bodyClassName="space-y-3 p-4">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="border-2 border-ink bg-paper p-2.5">
                    <p className="font-pixel text-[10px] uppercase text-ink-muted">
                      Tabungan
                    </p>
                    <p
                      className={`mt-0.5 font-mono text-sm font-bold ${
                        civilianState.savings < 300 ? 'text-terracotta' : ''
                      }`}
                    >
                      Rp{(civilianState.savings / 1000).toFixed(2)} jt
                    </p>
                  </div>
                  <div className="border-2 border-ink bg-paper p-2.5">
                    <p className="font-pixel text-[10px] uppercase text-ink-muted">
                      Well-Being
                    </p>
                    <p
                      className={`mt-0.5 font-mono text-sm font-bold ${
                        civilianState.well_being <= 30 ? 'text-terracotta' : ''
                      }`}
                    >
                      {civilianState.well_being.toFixed(0)} / 100
                    </p>
                  </div>
                </div>

                <div className="space-y-1 border-t-2 border-dashed border-ink pt-2.5 font-mono text-xs">
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Pemasukan</span>
                    <span>+Rp{civBudget.income.toFixed(0)} rb</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Sewa Kos</span>
                    <span>-Rp{civBudget.kosExpense.toFixed(0)} rb</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Makan ({civilianState.meal_plan})</span>
                    <span>-Rp{civBudget.foodExpense.toFixed(0)} rb</span>
                  </div>
                  <div className="flex justify-between border-t border-ink pt-1 font-bold">
                    <span>Sisa Bulan Ini</span>
                    <span
                      className={
                        civBudget.netDelta >= 0 ? 'text-moss' : 'text-terracotta'
                      }
                    >
                      {civBudget.netDelta >= 0 ? '+' : ''}
                      Rp{civBudget.netDelta.toFixed(0)} rb
                    </span>
                  </div>
                </div>
              </PanelCard>

              <PanelCard title="Gaya Hidup & Aksi Warga" bodyClassName="space-y-3 p-4">
                <div>
                  <p className="font-pixel text-[11px] uppercase text-ink-muted">
                    Pola Makan
                  </p>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    {(['HEMAT', 'NORMAL', 'NYAMAN'] as MealPlan[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => void handleLifestyleChange({ meal_plan: m })}
                        className={`pixel-btn px-2 py-1.5 text-[10px] ${
                          civilianState.meal_plan === m
                            ? 'pixel-btn-primary'
                            : 'pixel-btn-secondary'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="font-pixel text-[11px] uppercase text-ink-muted">
                    Alokasi Waktu
                  </p>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                    {(['KULIAH', 'PART_TIME'] as WorkMode[]).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => void handleLifestyleChange({ work_mode: w })}
                        className={`pixel-btn px-2 py-1.5 text-[10px] ${
                          civilianState.work_mode === w
                            ? 'bg-ink text-cream'
                            : 'pixel-btn-secondary'
                        }`}
                      >
                        {w === 'KULIAH' ? 'Fokus Kuliah' : 'Part-Time +450rb'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="font-pixel text-[11px] uppercase text-ink-muted">
                    Aksi Bulan Ini
                  </p>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                    {CIVIC_ACTIONS.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => handleSelectCivicAction(a.id)}
                        className={`pixel-btn px-2 py-1.5 text-[10px] ${
                          civilianState.civic_action === a.id &&
                          customActionText.trim() === ''
                            ? 'pixel-btn-primary'
                            : 'pixel-btn-secondary'
                        }`}
                        title={a.desc}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="custom-action"
                    className="font-pixel text-[11px] uppercase text-ink-muted"
                  >
                    Atau Ketik Aksi Bebas
                  </label>
                  <textarea
                    id="custom-action"
                    rows={2}
                    value={customActionText}
                    onChange={(e) => setCustomActionText(e.target.value)}
                    placeholder="Contoh: Patungan masak bareng teman kos..."
                    className="mt-1 w-full border-2 border-ink bg-paper px-2.5 py-1.5 text-xs text-ink outline-none focus:border-terracotta"
                  />
                </div>
              </PanelCard>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <PanelCard title="Indikator Kota" bodyClassName="space-y-3 p-4">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="border-2 border-ink bg-paper p-2.5">
                    <p className="font-pixel text-[10px] uppercase text-ink-muted">
                      Kas Kota
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold">
                      Rp{cityState.treasury.toFixed(0)} jt
                    </p>
                  </div>
                  <div className="border-2 border-ink bg-paper p-2.5">
                    <p className="font-pixel text-[10px] uppercase text-ink-muted">
                      Sewa Kos
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold">
                      Rp{(cityState.student_kos_cost / 1000).toFixed(2)} jt
                    </p>
                  </div>
                  <div className="border-2 border-ink bg-paper p-2.5">
                    <p className="font-pixel text-[10px] uppercase text-ink-muted">
                      Makan Bulanan
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold">
                      Rp{(cityState.student_food_cost / 1000).toFixed(2)} jt
                    </p>
                  </div>
                  <div className="border-2 border-ink bg-paper p-2.5">
                    <p className="font-pixel text-[10px] uppercase text-ink-muted">
                      Kepuasan
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold">
                      {cityState.student_happiness.toFixed(0)}/100
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t-2 border-dashed border-ink pt-2.5">
                  <span className="font-pixel text-xs uppercase text-ink-muted">
                    Risiko Demo
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold">
                      {cityState.protest_risk.toFixed(0)}%
                    </span>
                    <StatusBadge tone={riskTone}>
                      {cityState.protest_risk >= 60
                        ? 'Tinggi'
                        : cityState.protest_risk >= 40
                          ? 'Waspada'
                          : 'Aman'}
                    </StatusBadge>
                  </span>
                </div>
              </PanelCard>

              {/* Tax & Subsidy Drawer */}
              <PanelCard
                title={
                  <button
                    type="button"
                    onClick={() => setTaxDrawerOpen((v) => !v)}
                    className="flex w-full items-center gap-2 text-left"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Atur Pajak &amp; Subsidi
                  </button>
                }
                meta={
                  <span className="font-mono text-[10px]">
                    {taxDrawerOpen ? '▲' : '▼'}
                  </span>
                }
                bodyClassName={taxDrawerOpen ? 'space-y-3 p-4' : 'hidden'}
              >
                <div className="space-y-2.5 text-xs">
                  <label className="block">
                    <div className="flex justify-between font-mono">
                      <span>PPN (Makan/UMKM)</span>
                      <span className="font-bold">{draftVat.toFixed(0)}%</span>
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
                      <span className="font-bold">{draftPropTax.toFixed(0)}%</span>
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
                      <span className="font-bold">Rp{draftSubsidy.toFixed(0)} jt</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={500}
                      step={10}
                      value={draftSubsidy}
                      onChange={(e) => setDraftSubsidy(Number(e.target.value))}
                      className="mt-1 w-full accent-[#3F7D4E]"
                    />
                  </label>
                </div>

                <div className="space-y-1 border-t-2 border-dashed border-ink pt-2.5 font-mono text-[11px]">
                  <p className="font-pixel text-[10px] uppercase text-ink-muted">
                    Proyeksi Akhir Bulan
                  </p>
                  <div className="flex justify-between">
                    <span>Kas Kota</span>
                    <span
                      className={
                        projectedCity.treasury >= cityState.treasury
                          ? 'font-bold text-moss'
                          : 'font-bold text-terracotta'
                      }
                    >
                      Rp{projectedCity.treasury.toFixed(0)} jt
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Sewa Kos</span>
                    <span>Rp{(projectedCity.student_kos_cost / 1000).toFixed(2)} jt</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Risiko Demo</span>
                    <span
                      className={
                        projectedCity.protest_risk >= 60
                          ? 'font-bold text-terracotta'
                          : 'font-bold'
                      }
                    >
                      {projectedCity.protest_risk.toFixed(0)}%
                    </span>
                  </div>
                </div>
              </PanelCard>
            </div>
          )}
        </div>

        {/* Bottom Action Bar */}
        {role === 'civilian' ? (
          <div className="pixel-panel flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="max-w-2xl">
              <p className="font-pixel text-[10px] uppercase text-terracotta">
                Kabar Kebijakan Balai Kota · PPN {cityState.vat_rate.toFixed(0)}% · Pajak Kos{' '}
                {cityState.property_tax_rate.toFixed(0)}%
              </p>
              <p className="text-xs font-semibold text-ink">
                {civilianState.last_policy_headline}
              </p>
            </div>
            <button
              type="button"
              disabled={gameStatus !== 'active'}
              onClick={handleEndTurn}
              className="pixel-btn pixel-btn-primary px-5 py-2 text-xs"
            >
              Kirim Respons &amp; Lanjut Bulan ▶
            </button>
          </div>
        ) : (
          <BuildToolbar
            selectedTool={selectedTool}
            treasury={cityState.treasury}
            disabled={!role || gameStatus !== 'active'}
            onSelectTool={setSelectedTool}
            onEndTurn={handleEndTurn}
          />
        )}
      </main>

      {/* POV & Plot Start Modal */}
      {role === null && (
        <RoleStartModal
          starting={starting}
          onSelectRole={(r) => void handleStartRole(r)}
        />
      )}

      {/* Monthly News / Consequence Modal & Game Over / Win Report */}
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
