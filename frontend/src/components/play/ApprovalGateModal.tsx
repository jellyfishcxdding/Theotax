import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import type { CityState, PolicyProposalPayload } from '../../game/types';
import StatusBadge from '../ui/StatusBadge';

interface ApprovalGateModalProps {
  proposal: PolicyProposalPayload;
  fallbackCurrentState: CityState;
  busyAction: 'approve' | 'revise' | 'reject' | null;
  onApprove: () => void;
  onRevise: (revisionNotes: string) => void;
  onReject: () => void;
}

function CompareRow({
  label,
  beforeText,
  afterText,
  deltaPositiveIsGood,
  deltaVal,
}: {
  label: string;
  beforeText: string;
  afterText: string;
  deltaPositiveIsGood: boolean;
  deltaVal: number;
}) {
  const changed = Math.abs(deltaVal) >= 0.05;
  const isGood = deltaPositiveIsGood ? deltaVal >= 0 : deltaVal <= 0;
  const afterClass = !changed
    ? 'text-[#2C221E]'
    : isGood
      ? 'text-[#35643C]'
      : 'text-[#B23B24]';

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#2C221E]/25 py-1.5 font-mono text-xs last:border-b-0">
      <span className="text-[#57534E]">{label}</span>
      <div className="flex items-center gap-2">
        <span className="text-[#57534E]">{beforeText}</span>
        <span aria-hidden="true" className="text-[#2C221E]/50">
          -&gt;
        </span>
        <strong className={afterClass}>{afterText}</strong>
      </div>
    </div>
  );
}

export default function ApprovalGateModal({
  proposal,
  fallbackCurrentState,
  busyAction,
  onApprove,
  onRevise,
  onReject,
}: ApprovalGateModalProps) {
  const [logsOpen, setLogsOpen] = useState(false);
  const [reviseOpen, setReviseOpen] = useState(false);
  const [revisionNotes, setRevisionNotes] = useState('');

  const before =
    proposal.current_state && typeof proposal.current_state.treasury === 'number'
      ? proposal.current_state
      : fallbackCurrentState;
  const after = proposal.proposed_state;

  const riskTone =
    proposal.risk_level === 'HIGH'
      ? 'danger'
      : proposal.risk_level === 'MEDIUM'
        ? 'pending'
        : 'safe';

  const isBusy = busyAction !== null;

  const handleSubmitRevision = () => {
    const clean = revisionNotes.trim();
    if (clean.length < 3 || isBusy) return;
    onRevise(clean);
    setRevisionNotes('');
    setReviseOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C221E]/65 p-3 sm:p-4 select-text"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hitl-gate-title"
    >
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col border-2 border-[#2C221E] bg-[#FAF7F0] text-[#2C221E] shadow-[4px_4px_0px_#2C221E]">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-[#2C221E] bg-[#2C221E] px-4 py-2.5 text-[#FAF7F0]">
          <span
            id="hitl-gate-title"
            className="inline-flex items-center gap-2 font-pixel text-xs uppercase tracking-wider sm:text-sm"
          >
            <ShieldCheck className="h-4 w-4 text-[#E0A526]" aria-hidden="true" />
            Gerbang HITL · Persetujuan Wali Kota
          </span>
          <div className="flex items-center gap-1.5">
            <StatusBadge tone={proposal.mode === 'gemini' ? 'safe' : 'neutral'}>
              {proposal.mode === 'gemini' ? 'Gemini 2.5' : 'Fallback'}
            </StatusBadge>
            <StatusBadge tone={riskTone}>Risiko {proposal.risk_level}</StatusBadge>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {proposal.user_goal && (
            <div className="border-2 border-[#2C221E] bg-[#E8D8B9] px-3 py-2 text-xs">
              <span className="font-pixel uppercase text-[#57534E]">Instruksi: </span>
              <span className="font-medium text-[#2C221E]">{proposal.user_goal}</span>
            </div>
          )}

          <div>
            <p className="font-pixel text-xs uppercase text-[#D94E34]">
              Ringkasan Dewan Penasihat AI
            </p>
            <p className="mt-1 text-sm leading-relaxed text-[#2C221E]">
              {proposal.ai_summary}
            </p>
          </div>

          <div className="border-2 border-[#2C221E] bg-[#F1EBDD] p-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#2C221E] pb-1.5">
              <span className="font-pixel text-xs font-bold uppercase">
                Sebelum vs. Sesudah Kebijakan
              </span>
              <span className="font-mono text-[10px] text-[#57534E]">
                Token: {proposal.approval_token.slice(0, 10)}...
              </span>
            </div>

            <div className="grid gap-x-6 md:grid-cols-2">
              <div>
                <CompareRow
                  label="Tarif PPN"
                  beforeText={`${before.vat_rate.toFixed(0)}%`}
                  afterText={`${after.vat_rate.toFixed(0)}%`}
                  deltaPositiveIsGood={false}
                  deltaVal={after.vat_rate - before.vat_rate}
                />
                <CompareRow
                  label="Pajak Kos"
                  beforeText={`${before.property_tax_rate.toFixed(0)}%`}
                  afterText={`${after.property_tax_rate.toFixed(0)}%`}
                  deltaPositiveIsGood={false}
                  deltaVal={after.property_tax_rate - before.property_tax_rate}
                />
                <CompareRow
                  label="Subsidi"
                  beforeText={`Rp${before.subsidy_allocation.toFixed(0)}jt`}
                  afterText={`Rp${after.subsidy_allocation.toFixed(0)}jt`}
                  deltaPositiveIsGood={true}
                  deltaVal={after.subsidy_allocation - before.subsidy_allocation}
                />
              </div>

              <div>
                <CompareRow
                  label="Kas Kota"
                  beforeText={`Rp${before.treasury.toFixed(0)}jt`}
                  afterText={`Rp${after.treasury.toFixed(0)}jt`}
                  deltaPositiveIsGood={true}
                  deltaVal={after.treasury - before.treasury}
                />
                <CompareRow
                  label="Sewa Kos"
                  beforeText={`Rp${before.student_kos_cost.toFixed(0)}rb`}
                  afterText={`Rp${after.student_kos_cost.toFixed(0)}rb`}
                  deltaPositiveIsGood={false}
                  deltaVal={after.student_kos_cost - before.student_kos_cost}
                />
                <CompareRow
                  label="Risiko Demo"
                  beforeText={`${before.protest_risk.toFixed(0)}%`}
                  afterText={`${after.protest_risk.toFixed(0)}%`}
                  deltaPositiveIsGood={false}
                  deltaVal={after.protest_risk - before.protest_risk}
                />
              </div>
            </div>
          </div>

          <div className="border-2 border-[#2C221E] bg-[#FAF7F0]">
            <button
              type="button"
              onClick={() => setLogsOpen((v) => !v)}
              aria-expanded={logsOpen}
              className="flex min-h-[44px] w-full cursor-pointer items-center justify-between px-3.5 py-2 text-left font-pixel text-xs uppercase hover:bg-[#E8D8B9]"
            >
              <span>
                Jejak Reasoning &amp; Tool Calling ({proposal.reasoning_steps.length} langkah)
              </span>
              {logsOpen ? (
                <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
            </button>

            {logsOpen && (
              <ol className="max-h-48 space-y-1.5 overflow-y-auto border-t-2 border-[#2C221E] bg-[#F1EBDD] p-3 font-mono text-[11px]">
                {proposal.reasoning_steps.map((s) => (
                  <li
                    key={s.step_number}
                    className="border border-[#2C221E]/30 bg-[#FAF7F0] px-2.5 py-1.5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#57534E]">
                        #{String(s.step_number).padStart(2, '0')}
                      </span>
                      <span className="font-bold text-[#D94E34]">{s.step_type}</span>
                      {s.tool_name && (
                        <span className="border border-[#2C221E] bg-[#E8D8B9] px-1.5 py-0.5 text-[10px]">
                          {s.tool_name}()
                        </span>
                      )}
                    </div>
                    <pre className="mt-1 overflow-x-auto whitespace-pre-wrap break-words text-[10px] text-[#57534E]">
                      {JSON.stringify(s.detail)}
                    </pre>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {reviseOpen && (
            <div className="space-y-2 border-2 border-[#2C221E] bg-[#E8D8B9] p-3">
              <label
                htmlFor="hitl-revision-input"
                className="block font-pixel text-xs uppercase text-[#2C221E]"
              >
                Syarat Revisi untuk Dewan AI
              </label>
              <input
                id="hitl-revision-input"
                type="text"
                value={revisionNotes}
                onChange={(e) => setRevisionNotes(e.target.value)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Enter') {
                    handleSubmitRevision();
                  }
                }}
                placeholder="Contoh: Jangan naikkan pajak kos, tambah subsidi 40 jt saja"
                className="min-h-[44px] w-full border-2 border-[#2C221E] bg-[#FAF7F0] px-3 py-2 text-xs text-[#2C221E] outline-none focus:border-[#D94E34]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setReviseOpen(false)}
                  className="min-h-[40px] cursor-pointer border-2 border-[#2C221E] bg-[#FAF7F0] px-3 py-1 font-pixel text-xs uppercase"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={isBusy || revisionNotes.trim().length < 3}
                  onClick={handleSubmitRevision}
                  className="min-h-[40px] cursor-pointer border-2 border-[#2C221E] bg-[#2C221E] px-3.5 py-1 font-pixel text-xs uppercase text-[#FAF7F0] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busyAction === 'revise' ? 'Merancang Ulang...' : 'Kirim Revisi'}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[#2C221E] bg-[#E8D8B9] px-4 py-3">
          <button
            type="button"
            disabled={isBusy}
            onClick={onReject}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 border-2 border-[#2C221E] bg-[#FAF7F0] px-3.5 py-2 font-pixel text-xs uppercase shadow-[2px_2px_0px_#2C221E] hover:bg-[#F1EBDD] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <XCircle className="h-4 w-4 text-[#B23B24]" aria-hidden="true" />
            {busyAction === 'reject' ? 'Menolak...' : 'Tolak'}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setReviseOpen((v) => !v)}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 border-2 border-[#2C221E] bg-[#E0A526] px-3.5 py-2 font-pixel text-xs uppercase text-[#2C221E] shadow-[2px_2px_0px_#2C221E] hover:bg-[#E0A526]/85 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Revisi
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={onApprove}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 border-2 border-[#2C221E] bg-[#35643C] px-4 py-2 font-pixel text-xs font-bold uppercase text-[#FAF7F0] shadow-[2px_2px_0px_#2C221E] hover:bg-[#2A5030] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              {busyAction === 'approve'
                ? 'AI World Director...'
                : 'Approve & Terapkan'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
