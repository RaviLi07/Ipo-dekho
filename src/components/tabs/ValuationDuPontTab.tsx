import React, { lazy, Suspense } from 'react';
import { IPORecord } from '../../types/ipo';
import { useTheme } from '../../context/ThemeContext';
import { Layers, TrendingUp } from 'lucide-react';
import { getIPOSlug } from '../../services/financialMathEngine';
import { trackModelInteraction } from '../../services/telemetryTracker';

const RatiosDuPontTab = lazy(() =>
  import('./RatiosDuPontTab').then((m) => ({ default: m.RatiosDuPontTab }))
);
const ValuationDCFTab = lazy(() =>
  import('./ValuationDCFTab').then((m) => ({ default: m.ValuationDCFTab }))
);

interface ValuationDuPontTabProps {
  ipo: IPORecord;
  scalar: number;
  unitLabel: string;
}

export const ValuationDuPontTab: React.FC<ValuationDuPontTabProps> = ({ ipo, scalar, unitLabel }) => {
  const { isDark } = useTheme();

  const scrollToSection = (id: string, modelType: 'RATIOS_DUPONT' | 'VALUATION_DCF') => {
    trackModelInteraction({
      modelType,
      ipoSlug: getIPOSlug(ipo),
      ipoName: ipo.company.name,
      action: 'sub_section_jump',
    });
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const skeleton = (
    <div
      className={`rounded-lg border p-6 animate-pulse space-y-3 ${
        isDark ? 'bg-[#111827] border-[#263248]' : 'bg-white border-slate-200'
      }`}
    >
      <div className={`h-4 w-48 rounded ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
      <div className={`h-28 w-full rounded ${isDark ? 'bg-slate-800/60' : 'bg-slate-100'}`} />
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Compact Institutional Quick-Jump Strip */}
      <div
        className={`rounded-lg border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 ${
          isDark ? 'bg-[#111827] border-[#263248]' : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex items-center gap-2 text-xs font-bold tracking-tight">
          <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
          <span className={isDark ? 'text-slate-100' : 'text-slate-900'}>
            Valuation &amp; DuPont Terminal
          </span>
          <span className={`hidden sm:inline text-[11px] font-mono font-normal ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            · Combined DuPont ROE, Financial Ratios, Peer Multiples &amp; Interactive DCF
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
          <button
            type="button"
            onClick={() => scrollToSection('section-dupont-ratios', 'RATIOS_DUPONT')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border font-semibold transition cursor-pointer ${
              isDark
                ? 'bg-slate-800/80 border-slate-700 text-slate-200 hover:border-purple-500'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-purple-400'
            }`}
          >
            <Layers className="h-3 w-3 text-purple-500" />
            <span>1. DuPont &amp; Ratios</span>
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('section-valuation-dcf', 'VALUATION_DCF')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border font-semibold transition cursor-pointer ${
              isDark
                ? 'bg-slate-800/80 border-slate-700 text-slate-200 hover:border-emerald-500'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-emerald-400'
            }`}
          >
            <TrendingUp className="h-3 w-3 text-emerald-500" />
            <span>2. Peers &amp; DCF Model</span>
          </button>
        </div>
      </div>

      {/* Section 1: DuPont ROE Decomposition & Financial Ratios */}
      <section id="section-dupont-ratios" className="scroll-mt-28 space-y-2">
        <Suspense fallback={skeleton}>
          <RatiosDuPontTab ipo={ipo} scalar={scalar} unitLabel={unitLabel} />
        </Suspense>
      </section>

      {/* Section 2: Peer Multiples & Interactive 5-Year DCF Valuation Model */}
      <section id="section-valuation-dcf" className="scroll-mt-28 pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
        <div className="flex items-center justify-between pt-2">
          <h3 className={`text-xs font-mono font-bold uppercase tracking-wider flex items-center gap-1.5 ${
            isDark ? 'text-slate-300' : 'text-slate-700'
          }`}>
            <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
            <span>Peer Relative Valuation &amp; Interactive 5-Year DCF Model</span>
          </h3>
        </div>
        <Suspense fallback={skeleton}>
          <ValuationDCFTab ipo={ipo} scalar={scalar} unitLabel={unitLabel} />
        </Suspense>
      </section>
    </div>
  );
};
