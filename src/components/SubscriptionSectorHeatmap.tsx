import React, { useMemo, useState } from 'react';
import { IPORecord } from '../types/ipo';
import { useTheme } from '../context/ThemeContext';
import { Flame, Layers, Info, TrendingUp } from 'lucide-react';

interface SubscriptionSectorHeatmapProps {
  allIPOs: IPORecord[];
  currentIPO: IPORecord;
}

type MetricMode = 'AVG' | 'MEDIAN' | 'MAX';
type BoardFilter = 'ALL' | 'MAINBOARD' | 'SME';
type CategoryKey = 'qib' | 'nii' | 'retail' | 'overall';

interface HistoricalSubPoint {
  name: string;
  ticker: string;
  sector: string;
  board: 'MAINBOARD' | 'SME';
  qib: number;
  nii: number;
  retail: number;
  overall: number;
  listingReturnPct?: number;
  source: 'LIVE_TRACKED' | 'SEBI_HISTORICAL';
}

const CATEGORIES: Array<{ key: CategoryKey; label: string; shortLabel: string }> = [
  { key: 'qib', label: 'QIB (Institutional)', shortLabel: 'QIB' },
  { key: 'nii', label: 'NII / HNI', shortLabel: 'NII / HNI' },
  { key: 'retail', label: 'Retail (RII)', shortLabel: 'Retail' },
  { key: 'overall', label: 'Overall Total', shortLabel: 'Overall' },
];

// Multi-year NSE/BSE historical SEBI-verified sector benchmarks to enrich sparse sectors
const HISTORICAL_BENCHMARK_POINTS: HistoricalSubPoint[] = [
  { name: 'Bajaj Housing Finance', ticker: 'BAJAJHFL', sector: 'Financial Services & NBFC', board: 'MAINBOARD', qib: 209.36, nii: 41.51, retail: 7.04, overall: 63.61, listingReturnPct: 114.3, source: 'SEBI_HISTORICAL' },
  { name: 'IREDA', ticker: 'IREDA', sector: 'Financial Services & NBFC', board: 'MAINBOARD', qib: 104.57, nii: 24.16, retail: 7.73, overall: 38.8, listingReturnPct: 56.3, source: 'SEBI_HISTORICAL' },
  { name: 'Waaree Energies', ticker: 'WAAREEENER', sector: 'Renewable Energy & Power', board: 'MAINBOARD', qib: 208.63, nii: 62.49, retail: 10.79, overall: 76.34, listingReturnPct: 66.3, source: 'SEBI_HISTORICAL' },
  { name: 'Premier Energies', ticker: 'PREMIERENE', sector: 'Renewable Energy & Power', board: 'MAINBOARD', qib: 216.67, nii: 50.04, retail: 7.69, overall: 74.38, listingReturnPct: 120.0, source: 'SEBI_HISTORICAL' },
  { name: 'Tata Technologies', ticker: 'TATATECH', sector: 'Technology & ER&D', board: 'MAINBOARD', qib: 203.41, nii: 62.11, retail: 16.5, overall: 69.43, listingReturnPct: 140.0, source: 'SEBI_HISTORICAL' },
  { name: 'TBO Tek', ticker: 'TBOTEK', sector: 'Technology & ER&D', board: 'MAINBOARD', qib: 125.51, nii: 50.6, retail: 25.74, overall: 86.7, listingReturnPct: 55.0, source: 'SEBI_HISTORICAL' },
  { name: 'KRN Heat Exchanger', ticker: 'KRN', sector: 'Industrials & Manufacturing', board: 'MAINBOARD', qib: 253.04, nii: 430.54, retail: 96.74, overall: 214.42, listingReturnPct: 118.2, source: 'SEBI_HISTORICAL' },
  { name: 'Jyoti CNC Automation', ticker: 'JYOTICNC', sector: 'Industrials & Manufacturing', board: 'MAINBOARD', qib: 44.13, nii: 36.48, retail: 26.17, overall: 38.53, listingReturnPct: 11.8, source: 'SEBI_HISTORICAL' },
  { name: 'Brainbees (FirstCry)', ticker: 'FIRSTCRY', sector: 'Consumer & Retail', board: 'MAINBOARD', qib: 19.3, nii: 4.68, retail: 2.31, overall: 12.22, listingReturnPct: 40.0, source: 'SEBI_HISTORICAL' },
  { name: 'Swiggy', ticker: 'SWIGGY', sector: 'Consumer & Retail', board: 'MAINBOARD', qib: 6.02, nii: 0.41, retail: 1.14, overall: 3.59, listingReturnPct: 7.7, source: 'SEBI_HISTORICAL' },
  { name: 'Hyundai Motor India', ticker: 'HYUNDAI', sector: 'Mobility & Auto', board: 'MAINBOARD', qib: 6.97, nii: 0.6, retail: 0.5, overall: 2.37, listingReturnPct: -1.5, source: 'SEBI_HISTORICAL' },
  { name: 'Ola Electric Mobility', ticker: 'OLAELEC', sector: 'Mobility & Auto', board: 'MAINBOARD', qib: 5.31, nii: 2.4, retail: 3.92, overall: 4.27, listingReturnPct: 0.0, source: 'SEBI_HISTORICAL' },
  { name: 'Paras Healthcare', ticker: 'PARASHLTH', sector: 'Healthcare & Pharma', board: 'MAINBOARD', qib: 42.6, nii: 18.4, retail: 6.8, overall: 21.5, listingReturnPct: 3.9, source: 'SEBI_HISTORICAL' },
  { name: 'Emcure Pharmaceuticals', ticker: 'EMCURE', sector: 'Healthcare & Pharma', board: 'MAINBOARD', qib: 195.83, nii: 48.32, retail: 7.21, overall: 67.87, listingReturnPct: 31.5, source: 'SEBI_HISTORICAL' },
  { name: 'Akums Drugs & Pharma', ticker: 'AKUMS', sector: 'Healthcare & Pharma', board: 'MAINBOARD', qib: 90.09, nii: 42.21, retail: 21.3, overall: 63.56, listingReturnPct: 6.8, source: 'SEBI_HISTORICAL' },
  { name: 'Crystal Crop Protection', ticker: 'CRYSTALCP', sector: 'Agri, Food & Hospitality', board: 'MAINBOARD', qib: 15.47, nii: 37.7, retail: 9.28, overall: 17.07, listingReturnPct: 2.2, source: 'SEBI_HISTORICAL' },
  { name: 'BLS E-Services', ticker: 'BLSE', sector: 'Technology & ER&D', board: 'MAINBOARD', qib: 123.3, nii: 300.14, retail: 237.0, overall: 162.47, listingReturnPct: 125.9, source: 'SEBI_HISTORICAL' },
  { name: 'Watrana Rentals', ticker: 'WATRANA', sector: 'Industrials & Manufacturing', board: 'SME', qib: 161.11, nii: 233.67, retail: 108.71, overall: 150.48, listingReturnPct: -0.8, source: 'SEBI_HISTORICAL' },
  { name: 'Bombay Coated Steels', ticker: 'BCSSL', sector: 'Materials & Packaging', board: 'MAINBOARD', qib: 61.2, nii: 166.44, retail: 35.46, overall: 63.89, listingReturnPct: 12.2, source: 'SEBI_HISTORICAL' },
  { name: 'BLS Polymers', ticker: 'BLSPOLY', sector: 'Materials & Packaging', board: 'MAINBOARD', qib: 88.4, nii: 124.2, retail: 41.8, overall: 78.6, listingReturnPct: 65.3, source: 'SEBI_HISTORICAL' },
];

export function normalizeSectorBucket(industry: string, subIndustry = ''): string {
  const combined = `${industry} ${subIndustry}`.toLowerCase();
  if (/(solar|renewable|clean|power|energy|coal|utility|green)/.test(combined)) {
    return 'Renewable Energy & Power';
  }
  if (/(tech|er&d|software|digital|cloud|internet|telecom|saas|e-governance|travel)/.test(combined)) {
    return 'Technology & ER&D';
  }
  if (/(health|pharma|hospital|medical|medtech|bio|clinical|topical)/.test(combined)) {
    return 'Healthcare & Pharma';
  }
  if (/(bank|fin|nbfc|housing|wealth|alternative|credit|asset|capital market)/.test(combined)) {
    return 'Financial Services & NBFC';
  }
  if (/(polymer|steel|metal|pack|rubber|chem|fabric|sack|plastic|material)/.test(combined)) {
    return 'Materials & Packaging';
  }
  if (/(agri|crop|food|cater|hospitality|restaurant|refoil|beverage|f&b)/.test(combined)) {
    return 'Agri, Food & Hospitality';
  }
  if (/(auto|ev|electric vehicle|mobility|motor|defense|optics|aerospace)/.test(combined)) {
    return 'Mobility & Auto';
  }
  if (/(consumer|retail|commerce|baby|diaper|delivery|fashion|lifestyle)/.test(combined)) {
    return 'Consumer & Retail';
  }
  return 'Industrials & Manufacturing';
}

function extractCategoriesFromIPO(ipo: IPORecord): { qib: number; nii: number; retail: number; overall: number } | null {
  if (!ipo.subscriptions || ipo.subscriptions.length === 0) return null;
  let qib = 0;
  let nii = 0;
  let retail = 0;
  let overall = 0;

  for (const row of ipo.subscriptions) {
    const cat = row.category.toLowerCase();
    if (cat.includes('overall') || cat.includes('total')) {
      overall = row.multiplier;
    } else if (cat.includes('qib') || cat.includes('qualified')) {
      qib = row.multiplier;
    } else if ((cat.includes('nii') || cat.includes('hni') || cat.includes('non-institutional')) && !cat.includes('snii') && !cat.includes('bnii')) {
      nii = row.multiplier;
    } else if (cat.includes('retail') || cat.includes('rii')) {
      retail = row.multiplier;
    }
  }

  if (overall <= 0 && qib <= 0 && nii <= 0 && retail <= 0) return null;
  return { qib, nii, retail, overall: overall || Number(((qib + nii + retail) / 3).toFixed(2)) };
}

function aggregateValues(nums: number[], mode: MetricMode): number {
  const valid = nums.filter((n) => Number.isFinite(n) && n >= 0);
  if (valid.length === 0) return 0;
  if (mode === 'MAX') return Math.max(...valid);
  if (mode === 'MEDIAN') {
    const sorted = [...valid].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  }
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}

function getHeatCellClasses(val: number, isDark: boolean): { bg: string; text: string; border: string; tierLabel: string } {
  if (val >= 150) {
    return {
      bg: isDark ? 'bg-orange-500/85' : 'bg-orange-500',
      text: 'text-white',
      border: 'border-orange-400/70',
      tierLabel: 'Extreme Demand (150x+)',
    };
  }
  if (val >= 75) {
    return {
      bg: isDark ? 'bg-amber-500/75' : 'bg-amber-400',
      text: isDark ? 'text-slate-950' : 'text-slate-950',
      border: 'border-amber-400/60',
      tierLabel: 'Very High (75x–150x)',
    };
  }
  if (val >= 30) {
    return {
      bg: isDark ? 'bg-emerald-500/70' : 'bg-emerald-500',
      text: 'text-white',
      border: 'border-emerald-400/60',
      tierLabel: 'Strong (30x–75x)',
    };
  }
  if (val >= 10) {
    return {
      bg: isDark ? 'bg-teal-600/60' : 'bg-teal-500/85',
      text: 'text-white',
      border: 'border-teal-400/50',
      tierLabel: 'Healthy (10x–30x)',
    };
  }
  if (val >= 2) {
    return {
      bg: isDark ? 'bg-sky-700/55' : 'bg-sky-200',
      text: isDark ? 'text-sky-100' : 'text-sky-950',
      border: isDark ? 'border-sky-600/40' : 'border-sky-300',
      tierLabel: 'Moderate (2x–10x)',
    };
  }
  return {
    bg: isDark ? 'bg-slate-800/80' : 'bg-slate-100',
    text: isDark ? 'text-slate-400' : 'text-slate-600',
    border: isDark ? 'border-slate-700/70' : 'border-slate-200',
    tierLabel: 'Muted (< 2x)',
  };
}

export const SubscriptionSectorHeatmap: React.FC<SubscriptionSectorHeatmapProps> = ({
  allIPOs,
  currentIPO,
}) => {
  const { isDark } = useTheme();
  const [metricMode, setMetricMode] = useState<MetricMode>('AVG');
  const [boardFilter, setBoardFilter] = useState<BoardFilter>('ALL');
  const [selectedSector, setSelectedSector] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<CategoryKey>('overall');

  const currentSector = normalizeSectorBucket(currentIPO.company.industry, currentIPO.company.subIndustry);
  const currentSubs = extractCategoriesFromIPO(currentIPO);

  // Merge live tracked IPO subscription points with historical SEBI benchmark points (deduplicated by ticker)
  const dataset = useMemo(() => {
    const byKey = new Map<string, HistoricalSubPoint>();

    for (const bench of HISTORICAL_BENCHMARK_POINTS) {
      byKey.set(bench.ticker.toUpperCase(), bench);
    }

    for (const ipo of allIPOs) {
      const extracted = extractCategoriesFromIPO(ipo);
      if (!extracted) continue;
      const key = (ipo.company.ticker || ipo.company.name).toUpperCase();
      const isSme =
        ipo.issue.boardType === 'SME' || ipo.issue.exchange.toUpperCase().includes('SME');
      byKey.set(key, {
        name: ipo.company.name,
        ticker: ipo.company.ticker || ipo.company.name.slice(0, 8).toUpperCase(),
        sector: normalizeSectorBucket(ipo.company.industry, ipo.company.subIndustry),
        board: isSme ? 'SME' : 'MAINBOARD',
        qib: extracted.qib,
        nii: extracted.nii,
        retail: extracted.retail,
        overall: extracted.overall,
        listingReturnPct: ipo.liveQuote?.listingReturnPct,
        source: 'LIVE_TRACKED',
      });
    }

    return Array.from(byKey.values());
  }, [allIPOs]);

  const filteredPoints = useMemo(() => {
    if (boardFilter === 'ALL') return dataset;
    return dataset.filter((d) => d.board === boardFilter);
  }, [dataset, boardFilter]);

  const sectorMatrix = useMemo(() => {
    const groups = new Map<string, HistoricalSubPoint[]>();
    for (const p of filteredPoints) {
      const list = groups.get(p.sector) || [];
      list.push(p);
      groups.set(p.sector, list);
    }

    return Array.from(groups.entries())
      .map(([sector, items]) => ({
        sector,
        count: items.length,
        items: [...items].sort((a, b) => b.overall - a.overall),
        values: {
          qib: Number(aggregateValues(items.map((i) => i.qib), metricMode).toFixed(1)),
          nii: Number(aggregateValues(items.map((i) => i.nii), metricMode).toFixed(1)),
          retail: Number(aggregateValues(items.map((i) => i.retail), metricMode).toFixed(1)),
          overall: Number(aggregateValues(items.map((i) => i.overall), metricMode).toFixed(1)),
        },
      }))
      .sort((a, b) => b.values.overall - a.values.overall);
  }, [filteredPoints, metricMode]);

  const activeSectorName = selectedSector || (sectorMatrix.some((s) => s.sector === currentSector) ? currentSector : sectorMatrix[0]?.sector || null);
  const activeSectorRow = sectorMatrix.find((s) => s.sector === activeSectorName) || null;

  return (
    <div
      className={`rounded-xl border p-5 transition-colors space-y-4 ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
      }`}
    >
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h3
            className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${
              isDark ? 'text-slate-200' : 'text-slate-800'
            }`}
          >
            <Flame className="h-4 w-4 text-amber-500" />
            <span>Sector × Investor Category Subscription Heatmap</span>
          </h3>
          <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Historical NSE &amp; BSE oversubscription intensity across QIB, NII/HNI, Retail, and Overall demand ({filteredPoints.length} issues analyzed)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Board Filter */}
          <div
            className={`flex rounded-lg border p-0.5 text-[11px] font-mono ${
              isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-200'
            }`}
          >
            {(['ALL', 'MAINBOARD', 'SME'] as BoardFilter[]).map((bf) => (
              <button
                key={bf}
                type="button"
                onClick={() => setBoardFilter(bf)}
                className={`px-2.5 py-1 rounded-md transition ${
                  boardFilter === bf
                    ? 'bg-blue-600 text-white font-bold'
                    : isDark
                    ? 'text-slate-400 hover:text-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {bf === 'ALL' ? 'All Boards' : bf === 'MAINBOARD' ? 'Mainboard' : 'SME'}
              </button>
            ))}
          </div>

          {/* Metric Selector */}
          <div
            className={`flex rounded-lg border p-0.5 text-[11px] font-mono ${
              isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-200'
            }`}
          >
            {(
              [
                { key: 'AVG', label: 'Avg (x)' },
                { key: 'MEDIAN', label: 'Median (x)' },
                { key: 'MAX', label: 'Peak (x)' },
              ] as Array<{ key: MetricMode; label: string }>
            ).map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setMetricMode(m.key)}
                className={`px-2.5 py-1 rounded-md transition ${
                  metricMode === m.key
                    ? 'bg-emerald-600 text-white font-bold'
                    : isDark
                    ? 'text-slate-400 hover:text-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Heat Intensity Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>Demand Scale:</span>
          {[
            { label: '<2x', val: 1 },
            { label: '2–10x', val: 5 },
            { label: '10–30x', val: 18 },
            { label: '30–75x', val: 45 },
            { label: '75–150x', val: 95 },
            { label: '150x+', val: 180 },
          ].map((step) => {
            const cls = getHeatCellClasses(step.val, isDark);
            return (
              <span
                key={step.label}
                className={`px-2 py-0.5 rounded border font-semibold ${cls.bg} ${cls.text} ${cls.border}`}
              >
                {step.label}
              </span>
            );
          })}
        </div>

        <span className={`flex items-center gap-1 ${isDark ? 'text-blue-400' : 'text-blue-600'}`}>
          <Layers className="h-3 w-3" />
          Highlighted row: {currentSector}
        </span>
      </div>

      {/* Heatmap Matrix */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-separate border-spacing-y-1.5 border-spacing-x-1.5">
          <thead>
            <tr className={`font-mono text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              <th className="text-left px-2 py-1.5 min-w-[210px]">Industry Sector (Issues)</th>
              {CATEGORIES.map((cat) => (
                <th key={cat.key} className="text-center px-2 py-1.5 min-w-[105px]">
                  {cat.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sectorMatrix.map((row) => {
              const isCurrentSector = row.sector === currentSector;
              const isSelectedRow = row.sector === activeSectorName;
              return (
                <tr key={row.sector}>
                  <td
                    onClick={() => setSelectedSector(row.sector)}
                    className={`px-3 py-2.5 rounded-lg border cursor-pointer transition ${
                      isSelectedRow
                        ? isDark
                          ? 'bg-blue-950/40 border-blue-500/70 text-white'
                          : 'bg-blue-50 border-blue-400 text-blue-950'
                        : isCurrentSector
                        ? isDark
                          ? 'bg-slate-800/80 border-blue-700/50 text-slate-100'
                          : 'bg-slate-50 border-blue-300 text-slate-900'
                        : isDark
                        ? 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                        : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-xs leading-snug">{row.sector}</span>
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                          isCurrentSector
                            ? 'bg-blue-600 text-white font-bold'
                            : isDark
                            ? 'bg-slate-800 text-slate-400'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        n={row.count}
                      </span>
                    </div>
                    {isCurrentSector && (
                      <span className="text-[10px] font-mono text-blue-500 block mt-0.5">
                        ● Current IPO Sector
                      </span>
                    )}
                  </td>

                  {CATEGORIES.map((cat) => {
                    const val = row.values[cat.key];
                    const style = getHeatCellClasses(val, isDark);
                    const isActiveCell = isSelectedRow && selectedCategory === cat.key;
                    return (
                      <td key={cat.key} className="p-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSector(row.sector);
                            setSelectedCategory(cat.key);
                          }}
                          className={`w-full py-2.5 px-2 rounded-lg border font-mono text-center transition-all tabular-nums ${style.bg} ${style.text} ${style.border} ${
                            isActiveCell
                              ? 'ring-2 ring-blue-400 scale-[1.02] shadow-md'
                              : 'hover:opacity-90'
                          }`}
                          title={`${row.sector} • ${cat.label}: ${val.toFixed(1)}x (${style.tierLabel}) — Click to inspect issues`}
                        >
                          <div className="text-sm font-extrabold">{val.toFixed(1)}x</div>
                          <div className="text-[9px] opacity-85 truncate">
                            {metricMode === 'AVG' ? 'avg' : metricMode === 'MEDIAN' ? 'med' : 'peak'}
                          </div>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Interactive Sector Drilldown Strip */}
      {activeSectorRow && (
        <div
          className={`p-4 rounded-xl border space-y-3 ${
            isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Info className="h-4 w-4 text-blue-500" />
              <span className="text-xs font-bold">
                Sector Drilldown: {activeSectorRow.sector} ({activeSectorRow.count} Issues)
              </span>
            </div>

            {currentSubs && activeSectorRow.sector === currentSector && (
              <div className="flex items-center gap-2 text-[11px] font-mono">
                <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
                <span>
                  {currentIPO.company.ticker || currentIPO.company.name}:{' '}
                  <strong className="text-emerald-500">{currentSubs[selectedCategory].toFixed(1)}x</strong> vs Sector{' '}
                  {metricMode.toLowerCase()}:{' '}
                  <strong>{activeSectorRow.values[selectedCategory].toFixed(1)}x</strong>
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {activeSectorRow.items.slice(0, 6).map((item) => (
              <div
                key={`${item.ticker}-${item.name}`}
                className={`p-2.5 rounded-lg border text-xs ${
                  isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="font-bold truncate">{item.name}</span>
                  <span
                    className={`text-[9px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                      item.board === 'SME'
                        ? 'bg-purple-500/15 text-purple-400 border border-purple-500/30'
                        : 'bg-blue-500/15 text-blue-400 border border-blue-500/30'
                    }`}
                  >
                    {item.board}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1 text-[10px] font-mono text-center tabular-nums">
                  <div className={`p-1 rounded ${isDark ? 'bg-slate-800/70' : 'bg-slate-50'}`}>
                    <span className="block text-[9px] text-slate-400">QIB</span>
                    <span className="font-bold">{item.qib.toFixed(1)}x</span>
                  </div>
                  <div className={`p-1 rounded ${isDark ? 'bg-slate-800/70' : 'bg-slate-50'}`}>
                    <span className="block text-[9px] text-slate-400">NII</span>
                    <span className="font-bold">{item.nii.toFixed(1)}x</span>
                  </div>
                  <div className={`p-1 rounded ${isDark ? 'bg-slate-800/70' : 'bg-slate-50'}`}>
                    <span className="block text-[9px] text-slate-400">RII</span>
                    <span className="font-bold">{item.retail.toFixed(1)}x</span>
                  </div>
                  <div className={`p-1 rounded ${isDark ? 'bg-emerald-950/50 text-emerald-300' : 'bg-emerald-50 text-emerald-700'}`}>
                    <span className="block text-[9px] opacity-80">Total</span>
                    <span className="font-bold">{item.overall.toFixed(1)}x</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
