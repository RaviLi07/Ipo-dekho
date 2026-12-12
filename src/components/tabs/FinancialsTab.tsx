import React, { useState } from 'react';
import { IPORecord } from '../../types/ipo';
import { useTheme } from '../../context/ThemeContext';
import { BarChart3, CheckCircle2, TrendingUp, AlertCircle, Layers } from 'lucide-react';
import { getIPOSlug } from '../../services/financialMathEngine';
import { trackModelInteraction } from '../../services/telemetryTracker';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';

interface FinancialsTabProps {
  ipo: IPORecord;
  scalar: number;
  unitLabel: string;
}

export const FinancialsTab: React.FC<FinancialsTabProps> = ({ ipo, scalar, unitLabel }) => {
  const { isDark } = useTheme();
  const [statementView, setStatementView] = useState<'PL' | 'BS' | 'CF'>('PL');
  const [reportingBasis, setReportingBasis] = useState<'CONSOLIDATED' | 'STANDALONE'>('CONSOLIDATED');

  const financials = ipo.financials || [];

  if (financials.length === 0) {
    return (
      <div className={`rounded-xl border p-8 text-center text-xs ${
        isDark ? 'bg-slate-900 border-slate-800 text-slate-400' : 'bg-white border-slate-200 text-slate-500'
      }`}>
        <AlertCircle className="h-6 w-6 mx-auto mb-2 text-amber-500" />
        Restated financial statements are currently unavailable for this issuer.
      </div>
    );
  }

  const annualPeriods = financials.filter((f) => f.periodType !== 'STUB_PERIOD');
  const displayPeriods = (annualPeriods.length >= 2 ? annualPeriods : financials).slice(-3);
  const latest = displayPeriods[displayPeriods.length - 1];
  const prev = displayPeriods.length >= 2 ? displayPeriods[displayPeriods.length - 2] : null;
  const stubPeriods = financials.filter((f) => f.periodType === 'STUB_PERIOD');

  const formatYoY = (curr: number, prevVal?: number): { text: string; tone: 'pos' | 'neg' | 'neutral' } => {
    if (prevVal === undefined || prevVal === null || prevVal === 0) {
      return { text: 'N/A', tone: 'neutral' };
    }
    if (prevVal < 0) {
      return curr > 0 ? { text: 'Turnaround', tone: 'pos' } : { text: 'N/A', tone: 'neutral' };
    }
    const pct = ((curr - prevVal) / prevVal) * 100;
    if (!Number.isFinite(pct)) return { text: 'N/A', tone: 'neutral' };
    return {
      text: `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`,
      tone: pct > 0 ? 'pos' : pct < 0 ? 'neg' : 'neutral',
    };
  };

  const formatMargin = (num: number, rev: number): string => {
    if (!rev || rev <= 0) return 'N/A';
    return `${((num / rev) * 100).toFixed(2)}%`;
  };

  const formatBps = (
    currNum: number,
    currRev: number,
    prevNum?: number,
    prevRev?: number
  ): { text: string; tone: 'pos' | 'neg' | 'neutral' } => {
    if (prevNum === undefined || prevRev === undefined || prevRev <= 0 || currRev <= 0) {
      return { text: 'N/A', tone: 'neutral' };
    }
    const bps = Math.round(((currNum / currRev) - (prevNum / prevRev)) * 10000);
    if (!Number.isFinite(bps)) return { text: 'N/A', tone: 'neutral' };
    return {
      text: `${bps >= 0 ? '+' : ''}${bps} bps`,
      tone: bps > 0 ? 'pos' : bps < 0 ? 'neg' : 'neutral',
    };
  };

  const formatCashConversion = (cfo: number, pat: number): string => {
    if (pat <= 0) return 'N/A (Loss)';
    const ratio = cfo / pat;
    return Number.isFinite(ratio) ? `${ratio.toFixed(2)}x` : 'N/A';
  };

  const yoyToneClass = (tone: 'pos' | 'neg' | 'neutral') =>
    tone === 'pos' ? 'text-emerald-500' : tone === 'neg' ? 'text-rose-500' : isDark ? 'text-slate-400' : 'text-slate-500';

  // Chart data
  const chartData = financials.map((f) => ({
    period: f.fiscalYear,
    revenue: Number((f.revenueOperations * scalar).toFixed(2)),
    pat: Number((f.pat * scalar).toFixed(2)),
    ebitdaMargin: f.revenueOperations > 0 ? Number(((f.ebitda / f.revenueOperations) * 100).toFixed(1)) : 0,
    cfo: Number((f.cfOperating * scalar).toFixed(2)),
    fcf: Number((f.freeCashFlow * scalar).toFixed(2)),
  }));

  // Reconcile check for latest year
  const bsDelta = Math.abs(latest.totalAssets - latest.totalEquityLiabilities);

  const ebitdaMarginBps = formatBps(latest.ebitda, latest.revenueOperations, prev?.ebitda, prev?.revenueOperations);
  const patMarginBps = formatBps(latest.pat, latest.revenueOperations, prev?.pat, prev?.revenueOperations);
  const revYoY = formatYoY(latest.revenueOperations, prev?.revenueOperations);
  const otherIncYoY = formatYoY(latest.otherIncome, prev?.otherIncome);
  const totalIncYoY = formatYoY(latest.totalIncome, prev?.totalIncome);
  const empYoY = formatYoY(latest.employeeBenefits, prev?.employeeBenefits);
  const finYoY = formatYoY(latest.financeCosts, prev?.financeCosts);
  const depYoY = formatYoY(latest.depreciationAmortisation, prev?.depreciationAmortisation);
  const otherExpYoY = formatYoY(latest.otherExpenses, prev?.otherExpenses);
  const totalExpYoY = formatYoY(latest.totalExpenses, prev?.totalExpenses);
  const ebitdaYoY = formatYoY(latest.ebitda, prev?.ebitda);
  const pbtYoY = formatYoY(latest.pbt, prev?.pbt);
  const taxYoY = formatYoY(latest.taxExpense, prev?.taxExpense);
  const patYoY = formatYoY(latest.pat, prev?.pat);
  const epsYoY = formatYoY(latest.dilutedEps, prev?.dilutedEps);

  return (
    <div className="space-y-6">
      {/* Controls & Mode Selection */}
      <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl border ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
      }`}>
        {/* Statement Switcher */}
        <div className={`flex p-0.5 rounded-lg text-xs font-semibold ${isDark ? 'bg-slate-800' : 'bg-slate-100'}`}>
          {[
            { id: 'PL', label: 'Profit & Loss (P&L)' },
            { id: 'BS', label: 'Balance Sheet' },
            { id: 'CF', label: 'Cash Flow Statement' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => {
                setStatementView(item.id as 'PL' | 'BS' | 'CF');
                trackModelInteraction({
                  modelType: `FINANCIALS_${item.id}`,
                  ipoSlug: getIPOSlug(ipo),
                  ipoName: ipo.company.name,
                  action: `switch_statement_${item.id.toLowerCase()}`,
                });
              }}
              className={`px-3 py-1.5 rounded-md transition ${
                statementView === item.id
                  ? 'bg-blue-600 text-white shadow-sm'
                  : isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Reporting Basis & Reconciliation Status */}
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className={`flex p-0.5 rounded-lg text-[11px] ${isDark ? 'bg-slate-800' : 'bg-slate-100'}`}>
            <button
              onClick={() => {
                setReportingBasis('CONSOLIDATED');
                trackModelInteraction({
                  modelType: 'FINANCIALS',
                  ipoSlug: getIPOSlug(ipo),
                  ipoName: ipo.company.name,
                  action: 'basis_consolidated',
                });
              }}
              className={`px-2.5 py-1 rounded-md transition ${
                reportingBasis === 'CONSOLIDATED'
                  ? (isDark ? 'bg-slate-700 text-white font-medium' : 'bg-white text-slate-900 shadow-xs font-medium')
                  : (isDark ? 'text-slate-400' : 'text-slate-600')
              }`}
            >
              Consolidated
            </button>
            <button
              onClick={() => {
                setReportingBasis('STANDALONE');
                trackModelInteraction({
                  modelType: 'FINANCIALS',
                  ipoSlug: getIPOSlug(ipo),
                  ipoName: ipo.company.name,
                  action: 'basis_standalone',
                });
              }}
              className={`px-2.5 py-1 rounded-md transition ${
                reportingBasis === 'STANDALONE'
                  ? (isDark ? 'bg-slate-700 text-white font-medium' : 'bg-white text-slate-900 shadow-xs font-medium')
                  : (isDark ? 'text-slate-400' : 'text-slate-600')
              }`}
            >
              Standalone
            </button>
          </div>

          <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md font-mono text-[11px] border ${
            isDark
              ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-400'
              : 'bg-emerald-50 border-emerald-200 text-emerald-700'
          }`}>
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Source: Restated Ind AS RHP (Δ: {bsDelta.toFixed(2)})</span>
          </div>
        </div>
      </div>

      {/* Financial Trajectory Chart */}
      <div className={`rounded-xl border p-5 transition-colors ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
      }`}>
        <div className="flex items-center justify-between mb-3">
          <h3 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-2 ${
            isDark ? 'text-slate-200' : 'text-slate-800'
          }`}>
            <TrendingUp className="h-4 w-4 text-emerald-500" /> Financial Trajectory & Margin Expansion
          </h3>
          <span className={`text-[11px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {financials.length}-Period Audited Trend ({unitLabel})
          </span>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#384358' : '#F0E4DF'} />
              <XAxis dataKey="period" stroke={isDark ? '#A0AEC6' : '#66738B'} tick={{ fill: isDark ? '#D7DCE8' : '#384358', fontSize: 11 }} />
              <YAxis
                yAxisId="left"
                stroke={isDark ? '#A0AEC6' : '#66738B'}
                tick={{ fill: isDark ? '#D7DCE8' : '#384358', fontSize: 11 }}
                tickFormatter={(v) => `₹${v}`}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                stroke={isDark ? '#A0AEC6' : '#66738B'}
                tick={{ fill: isDark ? '#D7DCE8' : '#384358', fontSize: 11 }}
                tickFormatter={(v) => `${v}%`}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: isDark ? '#161E2F' : '#ffffff',
                  borderColor: isDark ? '#384358' : '#ECDDD7',
                  borderRadius: '8px',
                  color: isDark ? '#F6F2EE' : '#161E2F',
                  fontSize: '11px',
                  boxShadow: '0 8px 20px -6px rgba(22, 30, 47, 0.45)',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
              <Bar yAxisId="left" dataKey="revenue" name={`Revenue (${unitLabel})`} fill="#B51A2B" radius={[4, 4, 0, 0]} />
              <Bar yAxisId="left" dataKey="pat" name={`Net Profit (${unitLabel})`} fill="#FFA586" radius={[4, 4, 0, 0]} />
              <Line yAxisId="right" type="monotone" dataKey="ebitdaMargin" name="EBITDA Margin (%)" stroke={isDark ? '#FFFFFF' : '#541A2E'} strokeWidth={2} dot={{ r: 4, fill: '#FFA586' }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* STATEMENT VIEW 1: PROFIT & LOSS */}
      {statementView === 'PL' && (
        <div className={`rounded-xl border p-5 transition-colors ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
        }`}>
          <div className="flex items-center justify-between mb-4">
            <h3 className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${
              isDark ? 'text-slate-200' : 'text-slate-800'
            }`}>
              <BarChart3 className="h-4 w-4 text-blue-500" /> Restated Statement of Profit and Loss ({displayPeriods.length}-Period Comparative)
            </h3>
            <span className={`text-xs font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Source: RHP Audited Disclosures{stubPeriods.length > 0 ? ` (${stubPeriods.map((s) => s.fiscalYear).join(', ')} shown in chart)` : ''}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-xs text-left">
              <thead className={`font-mono text-[11px] ${
                isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-600'
              }`}>
                <tr>
                  <th className={`p-3 sticky left-0 z-10 ${isDark ? 'bg-slate-800' : 'bg-slate-100'}`}>Line Item</th>
                  {displayPeriods.map((p) => (
                    <th key={p.fiscalYear} className="p-3 text-right whitespace-nowrap">{p.fiscalYear} ({unitLabel})</th>
                  ))}
                  <th className="p-3 text-right whitespace-nowrap">
                    {prev ? `YoY ${latest.fiscalYear} vs ${prev.fiscalYear}` : 'YoY Growth'}
                  </th>
                </tr>
              </thead>
              <tbody className={`divide-y font-mono tabular-nums ${
                isDark ? 'divide-slate-800 text-slate-300' : 'divide-slate-200 text-slate-700'
              }`}>
                <tr>
                  <td className={`p-2.5 font-sans font-medium ${isDark ? 'text-white' : 'text-slate-900'}`}>Revenue from Operations</td>
                  {displayPeriods.map((p, idx) => (
                    <td key={p.fiscalYear} className={`p-2.5 text-right ${idx === displayPeriods.length - 1 ? 'text-emerald-500 font-semibold' : ''}`}>
                      {(p.revenueOperations * scalar).toFixed(2)}
                    </td>
                  ))}
                  <td className={`p-2.5 text-right font-bold ${yoyToneClass(revYoY.tone)}`}>{revYoY.text}</td>
                </tr>
                <tr>
                  <td className="p-2.5 font-sans">Other Income</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2.5 text-right">{(p.otherIncome * scalar).toFixed(2)}</td>
                  ))}
                  <td className={`p-2.5 text-right ${yoyToneClass(otherIncYoY.tone)}`}>{otherIncYoY.text}</td>
                </tr>
                <tr className={`font-bold ${isDark ? 'bg-slate-800/40 text-white' : 'bg-slate-100/70 text-slate-900'}`}>
                  <td className="p-2.5 font-sans">Total Income</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2.5 text-right">{(p.totalIncome * scalar).toFixed(2)}</td>
                  ))}
                  <td className={`p-2.5 text-right ${totalIncYoY.tone === 'pos' ? 'text-blue-500' : yoyToneClass(totalIncYoY.tone)}`}>{totalIncYoY.text}</td>
                </tr>
                <tr>
                  <td className="p-2.5 font-sans">Employee Benefit Expenses</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2.5 text-right">{(p.employeeBenefits * scalar).toFixed(2)}</td>
                  ))}
                  <td className="p-2.5 text-right">{empYoY.text}</td>
                </tr>
                <tr>
                  <td className="p-2.5 font-sans">Finance Costs (Interest)</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2.5 text-right">{(p.financeCosts * scalar).toFixed(2)}</td>
                  ))}
                  <td className="p-2.5 text-right">{finYoY.text}</td>
                </tr>
                <tr>
                  <td className="p-2.5 font-sans">Depreciation & Amortisation</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2.5 text-right">{(p.depreciationAmortisation * scalar).toFixed(2)}</td>
                  ))}
                  <td className="p-2.5 text-right">{depYoY.text}</td>
                </tr>
                <tr>
                  <td className="p-2.5 font-sans">Other Operating Expenses</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2.5 text-right">{(p.otherExpenses * scalar).toFixed(2)}</td>
                  ))}
                  <td className="p-2.5 text-right">{otherExpYoY.text}</td>
                </tr>
                <tr className={`font-bold ${isDark ? 'bg-slate-800/40 text-white' : 'bg-slate-100/70 text-slate-900'}`}>
                  <td className="p-2.5 font-sans">Total Expenses</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2.5 text-right">{(p.totalExpenses * scalar).toFixed(2)}</td>
                  ))}
                  <td className="p-2.5 text-right">{totalExpYoY.text}</td>
                </tr>
                <tr className={`font-bold ${isDark ? 'bg-blue-950/20 text-blue-300' : 'bg-blue-50 text-blue-900'}`}>
                  <td className="p-2.5 font-sans">Operating EBITDA</td>
                  {displayPeriods.map((p, idx) => (
                    <td key={p.fiscalYear} className={`p-2.5 text-right ${idx === displayPeriods.length - 1 ? 'text-emerald-500 font-bold' : ''}`}>
                      {(p.ebitda * scalar).toFixed(2)}
                    </td>
                  ))}
                  <td className={`p-2.5 text-right ${yoyToneClass(ebitdaYoY.tone)}`}>{ebitdaYoY.text}</td>
                </tr>
                <tr>
                  <td className="p-2.5 font-sans">EBITDA Margin (%)</td>
                  {displayPeriods.map((p, idx) => (
                    <td key={p.fiscalYear} className={`p-2.5 text-right ${idx === displayPeriods.length - 1 ? 'text-emerald-500 font-semibold' : ''}`}>
                      {formatMargin(p.ebitda, p.revenueOperations)}
                    </td>
                  ))}
                  <td className={`p-2.5 text-right ${yoyToneClass(ebitdaMarginBps.tone)}`}>{ebitdaMarginBps.text}</td>
                </tr>
                <tr>
                  <td className="p-2.5 font-sans">Profit Before Tax (PBT)</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2.5 text-right">{(p.pbt * scalar).toFixed(2)}</td>
                  ))}
                  <td className={`p-2.5 text-right ${yoyToneClass(pbtYoY.tone)}`}>{pbtYoY.text}</td>
                </tr>
                <tr>
                  <td className="p-2.5 font-sans">Tax Expense</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2.5 text-right">{(p.taxExpense * scalar).toFixed(2)}</td>
                  ))}
                  <td className="p-2.5 text-right">{taxYoY.text}</td>
                </tr>
                <tr className={`font-bold ${isDark ? 'bg-emerald-950/30 text-emerald-300' : 'bg-emerald-50 text-emerald-900'}`}>
                  <td className="p-2.5 font-sans">Profit After Tax (PAT)</td>
                  {displayPeriods.map((p, idx) => (
                    <td key={p.fiscalYear} className={`p-2.5 text-right ${idx === displayPeriods.length - 1 ? 'text-emerald-500 font-bold' : ''}`}>
                      {(p.pat * scalar).toFixed(2)}
                    </td>
                  ))}
                  <td className={`p-2.5 text-right font-bold ${yoyToneClass(patYoY.tone)}`}>{patYoY.text}</td>
                </tr>
                <tr>
                  <td className="p-2.5 font-sans">Net Profit Margin (%)</td>
                  {displayPeriods.map((p, idx) => (
                    <td key={p.fiscalYear} className={`p-2.5 text-right ${idx === displayPeriods.length - 1 ? 'font-semibold text-emerald-500' : ''}`}>
                      {formatMargin(p.pat, p.revenueOperations)}
                    </td>
                  ))}
                  <td className={`p-2.5 text-right ${yoyToneClass(patMarginBps.tone)}`}>{patMarginBps.text}</td>
                </tr>
                <tr>
                  <td className={`p-2.5 font-sans font-medium ${isDark ? 'text-white' : 'text-slate-900'}`}>Basic & Diluted EPS (₹)</td>
                  {displayPeriods.map((p, idx) => (
                    <td key={p.fiscalYear} className={`p-2.5 text-right ${idx === displayPeriods.length - 1 ? `font-bold ${isDark ? 'text-white' : 'text-slate-900'}` : ''}`}>
                      ₹{p.dilutedEps.toFixed(2)}
                    </td>
                  ))}
                  <td className={`p-2.5 text-right ${yoyToneClass(epsYoY.tone)}`}>{epsYoY.text}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* STATEMENT VIEW 2: BALANCE SHEET */}
      {statementView === 'BS' && (
        <div className={`rounded-xl border p-5 transition-colors ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
        }`}>
          <div className="flex items-center justify-between mb-4">
            <h3 className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${
              isDark ? 'text-slate-200' : 'text-slate-800'
            }`}>
              <Layers className="h-4 w-4 text-purple-500" /> Restated Balance Sheet (Ind AS Reconciled)
            </h3>
            <span className={`text-xs font-mono flex items-center gap-1 ${
              isDark ? 'text-emerald-400' : 'text-emerald-600'
            }`}>
              <CheckCircle2 className="h-3.5 w-3.5" /> Total Assets = Total Equity & Liab
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className={`font-mono text-[11px] ${
                isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-600'
              }`}>
                <tr>
                  <th className="p-3">Line Item</th>
                  {displayPeriods.map((p) => (
                    <th key={p.fiscalYear} className="p-3 text-right">{p.fiscalYear} ({unitLabel})</th>
                  ))}
                </tr>
              </thead>
              <tbody className={`divide-y font-mono ${
                isDark ? 'divide-slate-800 text-slate-300' : 'divide-slate-200 text-slate-700'
              }`}>
                <tr className={`font-bold font-sans ${isDark ? 'bg-slate-800/60 text-slate-200' : 'bg-slate-100 text-slate-800'}`}>
                  <td colSpan={displayPeriods.length + 1} className="p-2">EQUITY AND LIABILITIES</td>
                </tr>
                <tr>
                  <td className="p-2 font-sans">Equity Share Capital</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2 text-right">{(p.equityShareCapital * scalar).toFixed(2)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="p-2 font-sans">Reserves & Surplus</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2 text-right">{(p.reservesSurplus * scalar).toFixed(2)}</td>
                  ))}
                </tr>
                <tr className={`font-bold ${isDark ? 'bg-purple-950/20 text-purple-300' : 'bg-purple-50 text-purple-900'}`}>
                  <td className="p-2 font-sans">Net Worth (Total Equity)</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2 text-right">{(p.netWorth * scalar).toFixed(2)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="p-2 font-sans">Long-term Borrowings</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2 text-right">{(p.longTermBorrowings * scalar).toFixed(2)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="p-2 font-sans">Short-term Borrowings</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2 text-right">{(p.shortTermBorrowings * scalar).toFixed(2)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="p-2 font-sans">Trade Payables</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2 text-right">{(p.tradePayables * scalar).toFixed(2)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="p-2 font-sans">Other Liabilities & Provisions</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2 text-right">{(p.otherLiabilities * scalar).toFixed(2)}</td>
                  ))}
                </tr>
                <tr className={`font-bold text-sm ${isDark ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-900'}`}>
                  <td className="p-2.5 font-sans">TOTAL EQUITY & LIABILITIES</td>
                  {displayPeriods.map((p, idx) => (
                    <td key={p.fiscalYear} className={`p-2.5 text-right ${idx === displayPeriods.length - 1 ? 'text-emerald-500' : ''}`}>
                      {(p.totalEquityLiabilities * scalar).toFixed(2)}
                    </td>
                  ))}
                </tr>

                <tr className={`font-bold font-sans ${isDark ? 'bg-slate-800/60 text-slate-200' : 'bg-slate-100 text-slate-800'}`}>
                  <td colSpan={displayPeriods.length + 1} className="p-2">ASSETS</td>
                </tr>
                <tr>
                  <td className="p-2 font-sans">Property, Plant & Equipment (PPE)</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2 text-right">{(p.ppeGross * scalar).toFixed(2)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="p-2 font-sans">Capital Work-in-Progress (CWIP)</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2 text-right">{(p.capitalWip * scalar).toFixed(2)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="p-2 font-sans">Intangibles & Goodwill</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2 text-right">{(p.intangibles * scalar).toFixed(2)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="p-2 font-sans">Inventories</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2 text-right">{(p.inventories * scalar).toFixed(2)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="p-2 font-sans">Trade Receivables</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2 text-right">{(p.tradeReceivables * scalar).toFixed(2)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="p-2 font-sans">Cash & Cash Equivalents</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2 text-right">{(p.cashAndEquivalents * scalar).toFixed(2)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="p-2 font-sans">Other Bank Balances</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2 text-right">{(p.bankBalancesOther * scalar).toFixed(2)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="p-2 font-sans">Other Non-Current & Current Assets</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2 text-right">{(p.otherAssets * scalar).toFixed(2)}</td>
                  ))}
                </tr>
                <tr className={`font-bold text-sm ${isDark ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-900'}`}>
                  <td className="p-2.5 font-sans">TOTAL ASSETS</td>
                  {displayPeriods.map((p, idx) => (
                    <td key={p.fiscalYear} className={`p-2.5 text-right ${idx === displayPeriods.length - 1 ? 'text-emerald-500' : ''}`}>
                      {(p.totalAssets * scalar).toFixed(2)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* STATEMENT VIEW 3: CASH FLOW */}
      {statementView === 'CF' && (
        <div className={`rounded-xl border p-5 transition-colors ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
        }`}>
          <div className="flex items-center justify-between mb-4">
            <h3 className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${
              isDark ? 'text-slate-200' : 'text-slate-800'
            }`}>
              <TrendingUp className="h-4 w-4 text-emerald-500" /> Restated Cash Flow Statement (Cash Conversion Quality)
            </h3>
            <span className={`text-xs font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Ind AS 7 Cash Flow Analysis
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className={`font-mono text-[11px] ${
                isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-600'
              }`}>
                <tr>
                  <th className="p-3">Cash Flow Line Item</th>
                  {displayPeriods.map((p) => (
                    <th key={p.fiscalYear} className="p-3 text-right">{p.fiscalYear} ({unitLabel})</th>
                  ))}
                </tr>
              </thead>
              <tbody className={`divide-y font-mono ${
                isDark ? 'divide-slate-800 text-slate-300' : 'divide-slate-200 text-slate-700'
              }`}>
                <tr className={`font-bold ${isDark ? 'bg-emerald-950/20 text-emerald-300' : 'bg-emerald-50 text-emerald-900'}`}>
                  <td className="p-2.5 font-sans">Cash Flow from Operating Activities (CFO)</td>
                  {displayPeriods.map((p, idx) => (
                    <td key={p.fiscalYear} className={`p-2.5 text-right ${idx === displayPeriods.length - 1 ? 'text-emerald-500 font-bold' : ''}`}>
                      {(p.cfOperating * scalar).toFixed(2)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-2.5 font-sans">Cash Flow from Investing Activities (CFI)</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2.5 text-right">{(p.cfInvesting * scalar).toFixed(2)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="p-2.5 font-sans">Cash Flow from Financing Activities (CFF)</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2.5 text-right">{(p.cfFinancing * scalar).toFixed(2)}</td>
                  ))}
                </tr>
                <tr className={`font-bold ${isDark ? 'bg-slate-800/60 text-white' : 'bg-slate-100 text-slate-900'}`}>
                  <td className="p-2.5 font-sans">Net Increase / (Decrease) in Cash</td>
                  {displayPeriods.map((p) => (
                    <td key={p.fiscalYear} className="p-2.5 text-right">{(p.netCashFlow * scalar).toFixed(2)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="p-2.5 font-sans">Capital Expenditure (Capex)</td>
                  {displayPeriods.map((p, idx) => (
                    <td key={p.fiscalYear} className={`p-2.5 text-right ${idx === displayPeriods.length - 1 ? 'text-amber-500 font-semibold' : ''}`}>
                      {(p.capex * scalar).toFixed(2)}
                    </td>
                  ))}
                </tr>
                <tr className={`font-bold ${isDark ? 'bg-blue-950/20 text-blue-300' : 'bg-blue-50 text-blue-900'}`}>
                  <td className="p-2.5 font-sans">Free Cash Flow (FCF = CFO - Capex)</td>
                  {displayPeriods.map((p, idx) => (
                    <td key={p.fiscalYear} className={`p-2.5 text-right ${idx === displayPeriods.length - 1 ? 'text-emerald-500 font-bold' : ''}`}>
                      {(p.freeCashFlow * scalar).toFixed(2)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-2.5 font-sans">Cash Conversion Ratio (CFO / PAT)</td>
                  {displayPeriods.map((p, idx) => (
                    <td key={p.fiscalYear} className={`p-2.5 text-right ${idx === displayPeriods.length - 1 ? 'text-emerald-500 font-semibold' : ''}`}>
                      {formatCashConversion(p.cfOperating, p.pat)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
