import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { IPORecord } from '../../types/ipo';
import { useTheme } from '../../context/ThemeContext';
import { TrendingUp, ShieldAlert, Bell, Sparkles } from 'lucide-react';
import { getIPOSlug } from '../../services/financialMathEngine';
import { trackModelInteraction } from '../../services/telemetryTracker';

const GmpTrackerTab = lazy(() =>
  import('./GmpTrackerTab').then((m) => ({ default: m.GmpTrackerTab }))
);
const RhpRisksTab = lazy(() =>
  import('./RhpRisksTab').then((m) => ({ default: m.RhpRisksTab }))
);
const AnnouncementsTab = lazy(() =>
  import('./AnnouncementsTab').then((m) => ({ default: m.AnnouncementsTab }))
);
const AIAssistantTab = lazy(() =>
  import('./AIAssistantTab').then((m) => ({ default: m.AIAssistantTab }))
);

interface MarketSignalsHubTabProps {
  ipo: IPORecord;
  allIPOs: IPORecord[];
  onSelectIPO: (ipo: IPORecord) => void;
  onOpenAllotmentModal: () => void;
  isSyncingLive?: boolean;
  lastLiveSyncAt?: string;
  onRefreshLive?: () => void;
}

/**
 * Lightweight IntersectionObserver wrapper so below-the-fold sections only mount when scrolled
 * into view (or jumped to), keeping initial tab transitions ultra-fast and light on memory.
 */
const DeferredSection: React.FC<{
  id: string;
  forceMount: boolean;
  skeleton: React.ReactNode;
  children: React.ReactNode;
}> = ({ id, forceMount, skeleton, children }) => {
  const containerRef = useRef<HTMLElement | null>(null);
  const [mounted, setMounted] = useState(forceMount);

  useEffect(() => {
    if (forceMount) {
      setMounted(true);
      return;
    }
    if (mounted) return;
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setMounted(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setMounted(true);
          observer.disconnect();
        }
      },
      { rootMargin: '360px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [forceMount, mounted]);

  return (
    <section id={id} ref={containerRef} className="scroll-mt-28">
      {mounted ? <Suspense fallback={skeleton}>{children}</Suspense> : skeleton}
    </section>
  );
};

export const MarketSignalsHubTab: React.FC<MarketSignalsHubTabProps> = ({
  ipo,
  allIPOs,
  onSelectIPO,
  onOpenAllotmentModal,
  isSyncingLive,
  lastLiveSyncAt,
  onRefreshLive,
}) => {
  const { isDark } = useTheme();
  const [forcedIds, setForcedIds] = useState<Record<string, boolean>>({});

  const jumpTo = (
    id: string,
    modelType: 'GMP_TRACKER' | 'RHP_RISKS' | 'ANNOUNCEMENTS' | 'AI_RESEARCH'
  ) => {
    trackModelInteraction({
      modelType,
      ipoSlug: getIPOSlug(ipo),
      ipoName: ipo.company.name,
      action: 'sub_section_jump',
    });
    setForcedIds((prev) => ({ ...prev, [id]: true }));
    requestAnimationFrame(() => {
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const skeleton = (
    <div
      className={`rounded-lg border p-6 animate-pulse space-y-3 ${
        isDark ? 'bg-[#111827] border-[#263248]' : 'bg-white border-slate-200'
      }`}
    >
      <div className={`h-4 w-44 rounded ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
      <div className={`h-24 w-full rounded ${isDark ? 'bg-slate-800/60' : 'bg-slate-100'}`} />
    </div>
  );

  const sectionDivider = `pt-5 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`;
  const sectionLabel = `text-[11px] font-mono font-bold uppercase tracking-wider mb-3 flex items-center gap-1.5 ${
    isDark ? 'text-slate-300' : 'text-slate-700'
  }`;

  return (
    <div className="space-y-6">
      {/* Compact Sequential Quick-Jump Bar */}
      <div
        className={`rounded-lg border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 ${
          isDark ? 'bg-[#111827] border-[#263248]' : 'bg-white border-slate-200'
        }`}
      >
        <span className={`text-xs font-bold tracking-tight ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
          GMP, Risks, Filings &amp; AI Research
        </span>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
          <button
            type="button"
            onClick={() => jumpTo('hub-gmp-tracker', 'GMP_TRACKER')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border font-semibold transition cursor-pointer ${
              isDark
                ? 'bg-slate-800/80 border-slate-700 text-slate-200 hover:border-emerald-500'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-emerald-400'
            }`}
          >
            <TrendingUp className="h-3 w-3 text-emerald-500" />
            <span>1. GMP Tracker</span>
          </button>
          <button
            type="button"
            onClick={() => jumpTo('hub-rhp-risks', 'RHP_RISKS')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border font-semibold transition cursor-pointer ${
              isDark
                ? 'bg-slate-800/80 border-slate-700 text-slate-200 hover:border-rose-500'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-rose-400'
            }`}
          >
            <ShieldAlert className="h-3 w-3 text-rose-500" />
            <span>2. RHP Risks</span>
          </button>
          <button
            type="button"
            onClick={() => jumpTo('hub-filings-news', 'ANNOUNCEMENTS')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border font-semibold transition cursor-pointer ${
              isDark
                ? 'bg-slate-800/80 border-slate-700 text-slate-200 hover:border-amber-500'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-amber-400'
            }`}
          >
            <Bell className="h-3 w-3 text-amber-500" />
            <span>3. Filings &amp; News</span>
          </button>
          <button
            type="button"
            onClick={() => jumpTo('hub-ai-desk', 'AI_RESEARCH')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border font-semibold transition cursor-pointer ${
              isDark
                ? 'bg-slate-800/80 border-slate-700 text-slate-200 hover:border-sky-500'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-sky-400'
            }`}
          >
            <Sparkles className="h-3 w-3 text-sky-500" />
            <span>4. AI Research Desk</span>
          </button>
        </div>
      </div>

      {/* 1. Unofficial GMP Tracker (Immediate mount) */}
      <section id="hub-gmp-tracker" className="scroll-mt-28">
        <div className={sectionLabel}>
          <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
          <span>1. Unofficial GMP Tracker</span>
        </div>
        <Suspense fallback={skeleton}>
          <GmpTrackerTab
            ipo={ipo}
            allIPOs={allIPOs}
            onSelectIPO={onSelectIPO}
            onOpenAllotmentModal={onOpenAllotmentModal}
            isSyncingLive={isSyncingLive}
            lastLiveSyncAt={lastLiveSyncAt}
            onRefreshLive={onRefreshLive}
          />
        </Suspense>
      </section>

      {/* 2. RHP Risk Factors (Deferred on scroll / jump) */}
      <div className={sectionDivider}>
        <div className={sectionLabel}>
          <ShieldAlert className="h-3.5 w-3.5 text-rose-500" />
          <span>2. RHP Risk Factors</span>
        </div>
        <DeferredSection id="hub-rhp-risks" forceMount={!!forcedIds['hub-rhp-risks']} skeleton={skeleton}>
          <RhpRisksTab ipo={ipo} />
        </DeferredSection>
      </div>

      {/* 3. Regulatory Filings & News (Deferred on scroll / jump) */}
      <div className={sectionDivider}>
        <div className={sectionLabel}>
          <Bell className="h-3.5 w-3.5 text-amber-500" />
          <span>3. Regulatory Filings &amp; News</span>
        </div>
        <DeferredSection id="hub-filings-news" forceMount={!!forcedIds['hub-filings-news']} skeleton={skeleton}>
          <AnnouncementsTab ipo={ipo} />
        </DeferredSection>
      </div>

      {/* 4. AI Equity Research Desk (Deferred on scroll / jump) */}
      <div className={sectionDivider}>
        <div className={sectionLabel}>
          <Sparkles className="h-3.5 w-3.5 text-sky-500" />
          <span>4. AI Equity Research Desk</span>
        </div>
        <DeferredSection id="hub-ai-desk" forceMount={!!forcedIds['hub-ai-desk']} skeleton={skeleton}>
          <AIAssistantTab ipo={ipo} />
        </DeferredSection>
      </div>
    </div>
  );
};
