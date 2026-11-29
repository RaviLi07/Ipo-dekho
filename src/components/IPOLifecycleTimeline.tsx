import React, { useState } from 'react';
import { IPORecord } from '../types/ipo';
import { useTheme } from '../context/ThemeContext';
import { evaluateIPOLifecycle } from '../services/ipoLifecycleEngine';
import {
  Clock,
  CheckCircle2,
  Calendar,
  Zap,
  TrendingUp,
  Radio,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  Play,
  RotateCcw,
} from 'lucide-react';

interface IPOLifecycleTimelineProps {
  ipo: IPORecord;
}

export const IPOLifecycleTimeline: React.FC<IPOLifecycleTimelineProps> = ({ ipo }) => {
  const { isDark } = useTheme();

  // Test simulation offsets for user to verify automation
  const [simulatedOffsetDays, setSimulatedOffsetDays] = useState<number | null>(null);

  // Compute reference date (real-world calendar or user simulation)
  const referenceDate = new Date();
  if (simulatedOffsetDays !== null) {
    referenceDate.setDate(referenceDate.getDate() + simulatedOffsetDays);
  }

  const { ipo: resolvedIpo, evaluation } = evaluateIPOLifecycle(ipo, referenceDate);

  const status = resolvedIpo.issue.status;
  const isListed = status === 'LISTED';
  const isOpen = status === 'OPEN';
  const isClosed = status === 'CLOSED';
  const isUpcoming = status === 'UPCOMING';

  return (
    <div
      className={`rounded-xl border p-5 transition ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
      }`}
    >
      {/* Top Banner: Real-Time Lifecycle Engine Status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-700/40 dark:border-slate-800">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h3
              className={`text-sm font-bold uppercase tracking-wider flex items-center gap-1.5 ${
                isDark ? 'text-white' : 'text-slate-900'
              }`}
            >
              <Zap className="h-4 w-4 text-amber-400" />
              <span>Automated SEBI T+3 Primary Market Lifecycle</span>
            </h3>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-ping" />
              <span>100% AUTOMATED</span>
            </span>
          </div>
          <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            As calendar time passes through the 3-day bidding window to the T+3 listing date, the terminal
            automatically updates the status, activates live quotes, and calculates debut returns without manual intervention.
          </p>
        </div>

        {/* Current State Pill */}
        <div className="flex items-center gap-2 self-start sm:self-center">
          <span
            className={`text-xs px-3 py-1 rounded-full font-mono font-bold flex items-center gap-1.5 ${
              isListed
                ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                : isOpen
                ? 'bg-blue-950 text-blue-400 border border-blue-800 animate-pulse'
                : isClosed
                ? 'bg-purple-950 text-purple-300 border border-purple-800'
                : 'bg-amber-950 text-amber-300 border border-amber-800'
            }`}
          >
            {isOpen && <Radio className="h-3 w-3 animate-spin" />}
            {isListed && <CheckCircle2 className="h-3.5 w-3.5" />}
            <span>STATUS: {status}</span>
          </span>
        </div>
      </div>

      {/* 4-Stage Visual Milestones Timeline */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-4">
        {/* Stage 1: Anchor Allocation */}
        <div
          className={`p-3.5 rounded-lg border transition ${
            isListed || isClosed || isOpen
              ? isDark
                ? 'bg-emerald-950/20 border-emerald-800/60'
                : 'bg-emerald-50/60 border-emerald-200'
              : isDark
              ? 'bg-slate-800/40 border-slate-700'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-slate-400">
              Stage 1 (T-1)
            </span>
            {isListed || isClosed || isOpen ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            ) : (
              <Clock className="h-4 w-4 text-slate-400" />
            )}
          </div>
          <h4 className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
            Anchor Bidding
          </h4>
          <p className="text-[11px] font-mono mt-1 text-slate-400">
            {ipo.issue.anchorBiddingDate || 'Completed'}
          </p>
          <p className={`text-[11px] mt-1.5 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Institutional anchors (MFs, FPIs, Sovereign Funds) book allocated shares.
          </p>
        </div>

        {/* Stage 2: 3-Day Public Bidding Window */}
        <div
          className={`p-3.5 rounded-lg border transition ${
            isOpen
              ? isDark
                ? 'bg-blue-950/40 border-blue-600 shadow-md shadow-blue-950/30'
                : 'bg-blue-50 border-blue-300 shadow-xs'
              : isListed || isClosed
              ? isDark
                ? 'bg-emerald-950/20 border-emerald-800/60'
                : 'bg-emerald-50/60 border-emerald-200'
              : isDark
              ? 'bg-slate-800/40 border-slate-700'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-slate-400">
              Stage 2 (T to T+2)
            </span>
            {isOpen ? (
              <Radio className="h-4 w-4 text-blue-400 animate-spin" />
            ) : isListed || isClosed ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            ) : (
              <Clock className="h-4 w-4 text-slate-400" />
            )}
          </div>
          <h4
            className={`text-xs font-bold flex items-center gap-1.5 ${
              isOpen ? 'text-blue-500' : isDark ? 'text-white' : 'text-slate-900'
            }`}
          >
            <span>3-Day Bidding Window</span>
            {isOpen && (
              <span className="text-[9px] px-1 py-0.2 rounded bg-blue-600 text-white font-mono">
                LIVE
              </span>
            )}
          </h4>
          <p className="text-[11px] font-mono mt-1 text-slate-400">
            {ipo.issue.biddingStartDate} ➔ {ipo.issue.biddingEndDate}
          </p>
          <p className={`text-[11px] mt-1.5 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {isOpen
              ? 'Public bidding active! ASBA & UPI mandate processing live across QIB, NII and Retail.'
              : 'Public retail and HNI bidding window (ends after 3 trading days).'}
          </p>
        </div>

        {/* Stage 3: Allotment & Refund Finalization */}
        <div
          className={`p-3.5 rounded-lg border transition ${
            isClosed
              ? isDark
                ? 'bg-purple-950/40 border-purple-600'
                : 'bg-purple-50 border-purple-300'
              : isListed
              ? isDark
                ? 'bg-emerald-950/20 border-emerald-800/60'
                : 'bg-emerald-50/60 border-emerald-200'
              : isDark
              ? 'bg-slate-800/40 border-slate-700'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-slate-400">
              Stage 3 (T+1 to T+2)
            </span>
            {isClosed ? (
              <Radio className="h-4 w-4 text-purple-400 animate-pulse" />
            ) : isListed ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            ) : (
              <Clock className="h-4 w-4 text-slate-400" />
            )}
          </div>
          <h4 className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
            Basis of Allotment
          </h4>
          <p className="text-[11px] font-mono mt-1 text-slate-400">
            Registrar: {ipo.issue.registrarName?.split(' ')[0] || 'Link Intime / KFin'}
          </p>
          <p className={`text-[11px] mt-1.5 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {isClosed
              ? 'Issue closed! Registrar finalizing allotment basis and unblocking investor bank funds.'
              : 'Registrar validates bids, finalizes allotment ratio, and executes credit to demat.'}
          </p>
        </div>

        {/* Stage 4: Listing on NSE & BSE */}
        <div
          className={`p-3.5 rounded-lg border transition ${
            isListed
              ? isDark
                ? 'bg-emerald-950/40 border-emerald-600 shadow-md shadow-emerald-950/30'
                : 'bg-emerald-50 border-emerald-400 shadow-xs'
              : isDark
              ? 'bg-slate-800/40 border-slate-700'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-slate-400">
              Stage 4 (T+3)
            </span>
            {isListed ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            ) : (
              <TrendingUp className="h-4 w-4 text-slate-400" />
            )}
          </div>
          <h4
            className={`text-xs font-bold flex items-center gap-1.5 ${
              isListed ? 'text-emerald-400' : isDark ? 'text-white' : 'text-slate-900'
            }`}
          >
            <span>NSE / BSE Listing Day</span>
            {isListed && (
              <span className="text-[9px] px-1 py-0.2 rounded bg-emerald-600 text-white font-mono">
                ACTIVE
              </span>
            )}
          </h4>
          <p className="text-[11px] font-mono mt-1 text-slate-400">
            {ipo.issue.listingDate} ({ipo.issue.exchange})
          </p>
          <p className={`text-[11px] mt-1.5 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {isListed && resolvedIpo.liveQuote
              ? `Listed at ₹${resolvedIpo.liveQuote.listingPrice} (+${resolvedIpo.liveQuote.listingReturnPct.toFixed(1)}%). Trading live at ₹${resolvedIpo.liveQuote.cmp}.`
              : 'Listing occurs strictly within 3 working days of closing under SEBI T+3 timeline.'}
          </p>
        </div>
      </div>

      {/* Dynamic Explanation Footer with Test Interactive Fast-Forward */}
      <div
        className={`mt-4 pt-3 border-t flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs ${
          isDark ? 'border-slate-800 text-slate-400' : 'border-slate-100 text-slate-600'
        }`}
      >
        <div className="flex items-center gap-2">
          <Clock className="h-3.5 w-3.5 text-blue-400 shrink-0" />
          <span>
            <strong>Automation Rule:</strong> {evaluation.message}
          </span>
        </div>

        {/* Interactive Fast-Forward Tester */}
        <div className="flex items-center gap-1.5 self-end md:self-auto font-mono text-[11px]">
          <span className="text-[10px] uppercase text-slate-500 hidden sm:inline">Test Automation:</span>
          <button
            onClick={() => setSimulatedOffsetDays(0)}
            className={`px-2 py-0.5 rounded border transition ${
              simulatedOffsetDays === null || simulatedOffsetDays === 0
                ? 'bg-blue-600 text-white border-blue-500 font-bold'
                : isDark
                ? 'bg-slate-800 border-slate-700 text-slate-300'
                : 'bg-slate-100 border-slate-200 text-slate-700'
            }`}
            title="Evaluate against today's real date"
          >
            Today
          </button>
          <button
            onClick={() => setSimulatedOffsetDays(3)}
            className={`px-2 py-0.5 rounded border transition ${
              simulatedOffsetDays === 3
                ? 'bg-blue-600 text-white border-blue-500 font-bold'
                : isDark
                ? 'bg-slate-800 border-slate-700 text-slate-300'
                : 'bg-slate-100 border-slate-200 text-slate-700'
            }`}
            title="Fast forward 3 days (simulates bidding close / allotment)"
          >
            +3 Days
          </button>
          <button
            onClick={() => setSimulatedOffsetDays(7)}
            className={`px-2 py-0.5 rounded border transition ${
              simulatedOffsetDays === 7
                ? 'bg-blue-600 text-white border-blue-500 font-bold'
                : isDark
                ? 'bg-slate-800 border-slate-700 text-slate-300'
                : 'bg-slate-100 border-slate-200 text-slate-700'
            }`}
            title="Fast forward 7 days (simulates listing day debut)"
          >
            +7 Days (Listing)
          </button>
        </div>
      </div>
    </div>
  );
};
