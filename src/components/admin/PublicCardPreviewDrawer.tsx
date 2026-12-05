import React from 'react';
import { X, Eye, ShieldAlert, CheckCircle2, ExternalLink, TrendingUp, TrendingDown } from 'lucide-react';
import { IPORecord } from '../../types/ipo';
import {
  PROVENANCE_LABELS,
  formatDebutReturnPct,
  inferProvenanceTag,
  isPubliclyVisibleIPO,
  isSafeHttpUrl,
} from '../../types/admin';

interface PublicCardPreviewDrawerProps {
  ipo: IPORecord | null;
  isOpen: boolean;
  onClose: () => void;
  onInspectInPublicTerminal: (ipo: IPORecord) => void;
}

export const PublicCardPreviewDrawer: React.FC<PublicCardPreviewDrawerProps> = ({
  ipo,
  isOpen,
  onClose,
  onInspectInPublicTerminal,
}) => {
  if (!isOpen || !ipo) return null;

  const provenance = inferProvenanceTag(ipo);
  const isVisibleOnPublic = isPubliclyVisibleIPO(ipo);
  const upper = ipo.issue.priceBandHigh || 0;
  const low = ipo.issue.priceBandLow || 0;
  const gmp = ipo.gmpQuotes[0]?.gmp || 0;
  const gmpPct = upper > 0 ? (gmp / upper) * 100 : 0;
  const estListing = upper > 0 ? upper + gmp : 0;
  const minTicket = upper > 0 && ipo.issue.lotSize > 0 ? upper * ipo.issue.lotSize : 0;

  const qibSub =
    ipo.subscriptions.find((s) => s.category.toLowerCase().includes('qib') || s.category.toLowerCase().includes('qualified'))
      ?.multiplier || 0;
  const riiSub =
    ipo.subscriptions.find((s) => s.category.toLowerCase().includes('retail') || s.category.toLowerCase().includes('rii'))
      ?.multiplier || 0;
  const totalSub =
    ipo.subscriptions.find((s) => s.category.toLowerCase().includes('overall') || s.category.toLowerCase().includes('total'))
      ?.multiplier || 0;

  const lq = ipo.liveQuote;
  const formattedDebutPct = lq ? formatDebutReturnPct(lq.listingReturnPct) : '0.0%';

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#050811]/75 backdrop-blur-xs">
      <div className="w-full sm:max-w-xl h-full bg-[#0B0F19] border-l border-slate-800 text-slate-100 flex flex-col shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 bg-[#111827] border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Eye className="h-4 w-4 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">Preview Public Terminal Card</h3>
              <p className="text-[11px] sm:text-xs text-slate-400 truncate">
                Verify live watchboard rendering & debut formatting
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer shrink-0"
            aria-label="Close preview drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Drawer Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 sm:space-y-6">
          {/* Provenance Gate Status */}
          <div
            className={`rounded-lg border p-3.5 flex items-start gap-3 text-xs ${
              isVisibleOnPublic
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
            }`}
          >
            {isVisibleOnPublic ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5">
              <p className="font-semibold">
                Provenance: {PROVENANCE_LABELS[provenance]} ({provenance})
              </p>
              <p className="text-[11px] opacity-90">
                {isVisibleOnPublic
                  ? 'This record is currently eligible to appear on the public Live Watchboard and Ticker Tape.'
                  : 'Quarantined from public Watchboard. Change provenance to RHP_VERIFIED or DRHP_FILED in Tab 1 to publish.'}
              </p>
            </div>
          </div>

          {/* 1. Public Watchboard Card Preview */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-400">Live Watchboard Row Preview</p>
            <div className="rounded-xl border border-slate-800 bg-[#111827] p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-400 font-mono">
                    {ipo.company.ticker || 'TBA'} · {ipo.issue.boardType || (ipo.issue.exchange.toUpperCase().includes('SME') ? 'SME' : 'MAINBOARD')} · {ipo.issue.exchange}
                  </div>
                  <h4 className="text-base font-bold text-white mt-0.5">{ipo.company.name}</h4>
                  <p className="text-xs text-slate-400 mt-0.5">{ipo.company.industry}</p>
                </div>
                <span
                  className={`text-xs font-mono font-semibold px-2.5 py-1 rounded border shrink-0 ${
                    ipo.issue.status === 'OPEN'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                      : ipo.issue.status === 'LISTED'
                      ? 'bg-blue-500/15 text-blue-300 border-blue-500/40'
                      : ipo.issue.status === 'WITHDRAWN' || ipo.issue.status === 'DEFERRED'
                      ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                      : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                  }`}
                >
                  {ipo.issue.status.replace('_', ' ')}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-800 font-mono tabular-nums">
                <div>
                  <span className="text-[11px] text-slate-400 block font-sans">Price Band</span>
                  <span className="text-sm font-bold text-white">
                    {ipo.issue.isPriceBandTba || upper <= 0 ? 'TBA' : `₹${low}–₹${upper}`}
                  </span>
                  <span className="text-[11px] text-slate-400 block">
                    {minTicket > 0 ? `Min ₹${minTicket.toLocaleString('en-IN')}` : 'Lot TBA'}
                  </span>
                </div>

                <div>
                  <span className="text-[11px] text-slate-400 block font-sans">Issue Size</span>
                  <span className="text-sm font-bold text-white">
                    {ipo.issue.totalIssueSizeCr > 0 ? `₹${ipo.issue.totalIssueSizeCr.toLocaleString('en-IN')} Cr` : 'TBA'}
                  </span>
                  <span className="text-[11px] text-slate-400 block">
                    F: ₹{ipo.issue.freshIssueAmountCr} · OFS: ₹{ipo.issue.ofsAmountCr}
                  </span>
                </div>

                <div>
                  <span className="text-[11px] text-slate-400 block font-sans">Subscription</span>
                  <span className="text-sm font-bold text-emerald-400">{totalSub.toFixed(2)}x</span>
                  <span className="text-[11px] text-slate-400 block">
                    QIB {qibSub.toFixed(2)}x · RII {riiSub.toFixed(2)}x
                  </span>
                </div>

                <div>
                  <span className="text-[11px] text-slate-400 block font-sans">Unofficial GMP</span>
                  <span className={`text-sm font-bold ${gmp >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {gmp >= 0 ? '+' : ''}₹{gmp} ({gmpPct >= 0 ? '+' : ''}
                    {gmpPct.toFixed(1)}%)
                  </span>
                  <span className="text-[11px] text-slate-400 block">
                    {estListing > 0 ? `Est. ₹${estListing}` : 'Est. TBA'}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 font-mono">
                <span>
                  Bidding: {ipo.issue.biddingStartDate || 'TBA'} → {ipo.issue.biddingEndDate || 'TBA'}
                </span>
                <span>Listing: {ipo.issue.listingDate || 'TBA'}</span>
              </div>
            </div>
          </div>

          {/* 2. Live Ticker Tape Segment Preview */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-400">Market Ticker Tape Preview (Guardrail Active)</p>
            <div className="rounded-lg border border-slate-800 bg-[#161E2F] px-4 py-3 font-mono text-xs flex flex-wrap items-center gap-3 tabular-nums">
              <span className="font-bold text-white">{ipo.company.ticker || ipo.company.name.split(' ')[0]}</span>
              <span className="text-slate-300">
                {ipo.issue.status === 'LISTED' && lq
                  ? `₹${lq.cmp.toFixed(2)}`
                  : ipo.issue.isPriceBandTba || upper <= 0
                  ? 'TBA'
                  : ipo.issue.status === 'CLOSED' || ipo.issue.status === 'ALLOTMENT_OUT'
                  ? `₹${upper}`
                  : `₹${upper} (Band)`}
              </span>
              {ipo.issue.status === 'LISTED' && lq && (
                <>
                  <span className={`inline-flex items-center gap-1 font-bold ${lq.changePct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {lq.changePct >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                    {lq.changePct >= 0 ? '+' : ''}
                    {lq.changePct.toFixed(2)}%
                  </span>
                  <span className="text-slate-400">(IPO: {formattedDebutPct})</span>
                </>
              )}
              {ipo.issue.status !== 'LISTED' && (
                <span className="text-amber-300">{ipo.issue.status.replace('_', ' ')}</span>
              )}
            </div>
          </div>

          {/* 3. Key Governance & Link Checks */}
          <div className="rounded-xl border border-slate-800 bg-[#111827] p-4 space-y-2 text-xs">
            <p className="font-semibold text-slate-200">Governance & Settlement Metadata</p>
            <div className="grid grid-cols-2 gap-y-1.5 text-slate-400">
              <span>CIN</span>
              <span className="font-mono text-slate-200 text-right truncate">{ipo.company.cin}</span>
              <span>Registrar</span>
              <span className="text-slate-200 text-right truncate">{ipo.issue.registrarName}</span>
              <span>Fundamental Score</span>
              <span className="font-mono text-emerald-400 text-right">{ipo.scorecard.totalScore}/100</span>
              <span>Manual Lifecycle Lock</span>
              <span className="font-mono text-slate-200 text-right">
                {ipo.issue.manualStatusOverride ? 'LOCKED (ADMIN)' : 'AUTO (IST ENGINE)'}
              </span>
              <span>Excel Workbook</span>
              <span className="font-mono text-slate-200 text-right">
                {ipo.excelModelMeta?.status === 'ANALYST_VERIFIED' ? 'Analyst Verified' : 'Auto-Generated'}
              </span>
            </div>
            {ipo.issue.allotmentCheckUrl && isSafeHttpUrl(ipo.issue.allotmentCheckUrl) && (
              <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
                <span className="text-slate-400">Registrar Allotment Link</span>
                <a
                  href={ipo.issue.allotmentCheckUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-400 hover:underline inline-flex items-center gap-1 font-mono"
                >
                  Open Link <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-[#111827] border-t border-slate-800 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
          >
            Back to Admin Editor
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onInspectInPublicTerminal(ipo);
            }}
            className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            Open Dossier on Public Terminal
          </button>
        </div>
      </div>
    </div>
  );
};
