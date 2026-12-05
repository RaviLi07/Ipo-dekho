import React, { useState, useRef, useEffect } from 'react';
import { Info, Calculator, X } from 'lucide-react';
import { IPORecord } from '../types/ipo';
import { useTheme } from '../context/ThemeContext';
import { getQuantitativeScoreBreakdown } from '../services/financialMathEngine';

interface ScoreMethodologyPopoverProps {
  ipo: IPORecord;
}

export const ScoreMethodologyPopover: React.FC<ScoreMethodologyPopoverProps> = ({ ipo }) => {
  const { isDark } = useTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const breakdown = getQuantitativeScoreBreakdown(ipo);

  return (
    <div className="relative inline-flex items-center" ref={containerRef}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={`p-0.5 rounded-full transition cursor-pointer ${
          isDark ? 'text-slate-400 hover:text-emerald-400 hover:bg-slate-800' : 'text-slate-500 hover:text-blue-600 hover:bg-slate-100'
        }`}
        aria-label="View deterministic Quantitative Financial Score methodology"
        title="View deterministic formula weights"
      >
        <Info className="h-3.5 w-3.5" />
      </button>

      {open && (
        <div
          className={`absolute right-0 top-7 z-50 w-80 sm:w-96 rounded-xl border shadow-2xl p-4 text-left animate-in fade-in ${
            isDark ? 'bg-[#0F172A] border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-700/40">
            <div className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-emerald-500 shrink-0" />
              <div>
                <div className="text-xs font-bold">Quantitative Financial Score Methodology</div>
                <div className="text-[10px] font-mono text-emerald-400">
                  Deterministic TypeScript Engine • Zero LLM Math
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 rounded hover:bg-slate-800/60 text-slate-400 cursor-pointer"
              aria-label="Close score methodology"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="py-3 space-y-2.5">
            {breakdown.pillars.map((pillar) => (
              <div key={pillar.label} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold">
                    {pillar.label}{' '}
                    <span className="font-mono text-[10px] opacity-65">({pillar.weightPct}%)</span>
                  </span>
                  <span className="font-mono font-bold tabular-nums text-emerald-400">
                    {pillar.score.toFixed(1)}/{pillar.maxScore}
                  </span>
                </div>
                <div className={`h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}>
                  <div
                    className="h-full bg-gradient-to-r from-blue-500 to-emerald-500 rounded-full"
                    style={{ width: `${Math.min(100, Math.max(0, (pillar.score / pillar.maxScore) * 100))}%` }}
                  />
                </div>
                <div className={`text-[10px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {pillar.metricSummary}
                </div>
              </div>
            ))}
          </div>

          <div
            className={`pt-2.5 border-t text-[10px] leading-relaxed ${
              isDark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-600'
            }`}
          >
            <div className="flex items-center justify-between font-mono font-bold text-xs mb-1">
              <span>Deterministic Composite</span>
              <span className="text-purple-400">{breakdown.totalScore}/100</span>
            </div>
            {breakdown.methodologyNote}
          </div>
        </div>
      )}
    </div>
  );
};
