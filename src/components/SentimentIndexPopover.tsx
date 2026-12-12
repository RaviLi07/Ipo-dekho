import React, { useState, useRef, useEffect } from 'react';
import { Activity, ShieldAlert, X, Database } from 'lucide-react';
import { IPORecord } from '../types/ipo';
import { computeIPOSentimentIndex, getIPOSlug } from '../services/financialMathEngine';
import { trackModelInteraction } from '../services/telemetryTracker';

interface SentimentIndexPopoverProps {
  ipo: IPORecord;
  isDark: boolean;
  compact?: boolean;
}

export const SentimentIndexPopover: React.FC<SentimentIndexPopoverProps> = ({
  ipo,
  isDark,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const sentiment = computeIPOSentimentIndex(ipo);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const toneClass =
    sentiment.score >= 78
      ? isDark
        ? 'text-emerald-300 border-emerald-700/60 bg-emerald-950/50'
        : 'text-emerald-800 border-emerald-300 bg-emerald-50'
      : sentiment.score >= 62
      ? isDark
        ? 'text-sky-300 border-sky-700/60 bg-sky-950/50'
        : 'text-sky-800 border-sky-300 bg-sky-50'
      : sentiment.score >= 46
      ? isDark
        ? 'text-amber-300 border-amber-700/60 bg-amber-950/50'
        : 'text-amber-800 border-amber-300 bg-amber-50'
      : isDark
      ? 'text-rose-300 border-rose-700/60 bg-rose-950/50'
      : 'text-rose-800 border-rose-300 bg-rose-50';

  const barColor =
    sentiment.score >= 78
      ? 'bg-emerald-500'
      : sentiment.score >= 62
      ? 'bg-sky-500'
      : sentiment.score >= 46
      ? 'bg-amber-500'
      : 'bg-rose-500';

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = !open;
    setOpen(next);
    if (next) {
      trackModelInteraction({
        modelType: 'SENTIMENT_INDEX',
        ipoSlug: getIPOSlug(ipo),
        ipoName: ipo.company.name,
        action: 'open_methodology_audit',
      });
    }
  };

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={handleToggle}
        className={`inline-flex items-center gap-1.5 rounded border font-mono transition cursor-pointer ${toneClass} ${
          compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
        }`}
        title="Inspect IPO Dekho Sentiment Index methodology, weights & live sources"
        aria-expanded={open}
      >
        <Activity className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'} />
        <span className="font-bold tabular-nums">{sentiment.score}</span>
        <span className="opacity-70 text-[10px]">/100</span>
        {!compact && (
          <span className="hidden sm:inline text-[10px] font-semibold tracking-wide uppercase pl-1 border-l border-current/25">
            {sentiment.band}
          </span>
        )}
      </button>

      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`absolute z-50 top-full right-0 mt-2 w-[340px] sm:w-[390px] rounded-xl border p-4 shadow-2xl text-left ${
            isDark
              ? 'bg-[#0F172A] border-slate-700 text-slate-100'
              : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-700/40">
            <div>
              <div className="flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-emerald-500" />
                <span className="text-[11px] font-mono uppercase tracking-wider font-bold text-emerald-500">
                  IPO Dekho Sentiment Index
                </span>
              </div>
              <h4 className="text-sm font-bold mt-0.5">
                {sentiment.score}/100 · <span className="font-mono text-xs">{sentiment.band}</span>
              </h4>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
              }}
              className={`p-1 rounded transition ${
                isDark ? 'text-slate-400 hover:bg-slate-800 hover:text-white' : 'text-slate-500 hover:bg-slate-100'
              }`}
              aria-label="Close Sentiment Index Audit"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-3 space-y-2.5">
            {sentiment.pillars.map((p) => {
              const pct = Math.min(100, Math.round((p.score / p.maxScore) * 100));
              return (
                <div key={p.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-semibold">
                      {p.label}{' '}
                      <span className="text-[10px] font-mono opacity-65">({p.weightPct}%)</span>
                    </span>
                    <span className="font-mono font-bold tabular-nums shrink-0">
                      {p.score}/{p.maxScore}
                    </span>
                  </div>
                  <div className={`h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}>
                    <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono opacity-75">
                    <span className="truncate">{p.metricSummary}</span>
                  </div>
                  <div className="text-[9.5px] font-mono opacity-55 flex items-center gap-1">
                    <Database className="h-2.5 w-2.5 shrink-0" />
                    <span>{p.sourceLabel}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div
            className={`mt-3 pt-2.5 border-t flex items-start gap-2 text-[10.5px] leading-relaxed ${
              isDark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-600'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
            <span>{sentiment.methodologyNote}</span>
          </div>
        </div>
      )}
    </div>
  );
};
