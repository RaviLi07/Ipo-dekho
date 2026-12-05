import React from 'react';
import { IPORecord } from '../../types/ipo';
import { calculateRatios } from '../../services/financialMath';
import { formatIndianCurrency } from '../../services/financialMathEngine';
import { useTheme } from '../../context/ThemeContext';
import { Layers, ShieldAlert, Award, TrendingUp, AlertTriangle, ArrowRight, HelpCircle } from 'lucide-react';

interface RatiosDuPontTabProps {
  ipo: IPORecord;
  scalar: number;
  unitLabel: string;
}

export const RatiosDuPontTab: React.FC<RatiosDuPontTabProps> = ({ ipo, scalar, unitLabel }) => {
  const { isDark } = useTheme();
  const latestFS = ipo.financials?.[ipo.financials.length - 1];

  if (!latestFS) {
    return (
      <div className={`rounded-xl border p-8 text-center text-xs ${
        isDark ? 'bg-slate-900 border-slate-800 text-slate-400' : 'bg-white border-slate-200 text-slate-500'
      }`}>
        Financial ratio calculations require at least one restated financial period.
      </div>
    );
  }

  const ratios = calculateRatios(latestFS);
  const totalDebt = latestFS.longTermBorrowings + latestFS.shortTermBorrowings;
  const totalCash = latestFS.cashAndEquivalents + (latestFS.bankBalancesOther || 0);
  const netDebt = totalDebt - totalCash;
  const capexIntensity = latestFS.revenueOperations > 0 ? `${((latestFS.capex / latestFS.revenueOperations) * 100).toFixed(1)}%` : 'N/A';

  return (
    <div className="space-y-6">
      {/* DuPont 3-Stage Return on Equity Decomposition */}
      <div className={`rounded-xl border p-5 transition-colors ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
      }`}>
        <div className="flex items-center justify-between mb-3">
          <h3 className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${
            isDark ? 'text-slate-200' : 'text-slate-800'
          }`}>
            <Layers className="h-4 w-4 text-purple-500" /> DuPont 3-Stage Return on Equity (ROE) Decomposition
          </h3>
          <span className={`text-[10px] px-2 py-0.5 rounded font-mono border ${
            isDark ? 'bg-purple-950/70 text-purple-300 border-purple-800' : 'bg-purple-50 text-purple-700 border-purple-200 font-semibold'
          }`}>
            DUPONT FORMULA: NET MARGIN × ASSET TURNOVER × EQUITY MULTIPLIER
          </span>
        </div>

        <p className={`text-xs mb-4 leading-relaxed font-sans ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
          Deconstructs reported ROE to identify whether shareholder returns are driven by pricing power (margins),
          efficient asset deployment (turnover), or aggressive balance sheet borrowing (financial leverage).
        </p>

        {/* DuPont Pipeline Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-center">
          {/* Component 1: Net Margin */}
          <div className={`p-4 rounded-xl border text-center transition-colors ${
            isDark ? 'bg-slate-800/60 border-slate-700/60' : 'bg-slate-50 border-slate-200'
          }`}>
            <span className={`text-[10px] uppercase font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>1. Net Profit Margin</span>
            <span className={`text-2xl font-bold font-mono mt-1 block ${isDark ? 'text-white' : 'text-slate-900'}`}>
              {ratios.dupontNetMargin.toFixed(2)}%
            </span>
            <span className={`text-[10px] block mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>PAT / Revenue</span>
            <span className="text-[10px] text-emerald-500 font-semibold block mt-1">Operational Efficiency</span>
          </div>

          {/* Component 2: Asset Turnover */}
          <div className={`p-4 rounded-xl border text-center transition-colors ${
            isDark ? 'bg-slate-800/60 border-slate-700/60' : 'bg-slate-50 border-slate-200'
          }`}>
            <span className={`text-[10px] uppercase font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>2. Asset Turnover</span>
            <span className="text-2xl font-bold text-blue-500 font-mono mt-1 block">
              {ratios.dupontAssetTurnover.toFixed(3)}x
            </span>
            <span className={`text-[10px] block mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Revenue / Total Assets</span>
            <span className="text-[10px] text-blue-500 font-semibold block mt-1">Asset Productivity</span>
          </div>

          {/* Component 3: Equity Multiplier */}
          <div className={`p-4 rounded-xl border text-center transition-colors ${
            isDark ? 'bg-slate-800/60 border-slate-700/60' : 'bg-slate-50 border-slate-200'
          }`}>
            <span className={`text-[10px] uppercase font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>3. Equity Multiplier</span>
            <span className="text-2xl font-bold text-amber-500 font-mono mt-1 block">
              {ratios.dupontEquityMultiplier.toFixed(2)}x
            </span>
            <span className={`text-[10px] block mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Total Assets / Net Worth</span>
            <span className="text-[10px] text-amber-500 font-semibold block mt-1">Financial Leverage</span>
          </div>

          {/* Result: Consolidated ROE */}
          <div className={`p-4 rounded-xl border text-center shadow-md transition-colors ${
            isDark
              ? 'bg-gradient-to-br from-purple-950/70 to-indigo-950/70 border-purple-700/70'
              : 'bg-gradient-to-br from-purple-50 to-indigo-50 border-purple-200 shadow-purple-500/5'
          }`}>
            <span className={`text-[10px] uppercase font-mono font-bold block ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>Consolidated ROE</span>
            <span className={`text-2xl font-extrabold font-mono mt-1 block ${isDark ? 'text-white' : 'text-slate-900'}`}>
              {ratios.dupontRoe.toFixed(2)}%
            </span>
            <span className={`text-[10px] block mt-1 ${isDark ? 'text-purple-300' : 'text-purple-600 font-medium'}`}>1 × 2 × 3</span>
            <span className={`text-[10px] font-semibold block mt-1 ${isDark ? 'text-emerald-300' : 'text-emerald-600'}`}>Reported RHP ROE</span>
          </div>
        </div>

        {/* DuPont Qualitative Verdict */}
        <div className={`mt-4 p-3.5 rounded-lg border text-xs flex items-start gap-2 ${
          isDark
            ? 'bg-slate-800/50 border-slate-700/60 text-slate-200'
            : 'bg-slate-50 border-slate-200 text-slate-800'
        }`}>
          <Award className="h-4 w-4 text-purple-500 flex-shrink-0 mt-0.5" />
          <div>
            <strong className={isDark ? 'text-purple-300' : 'text-purple-700'}>DuPont Return Quality Assessment:</strong> {ratios.dupontInterpretation}
          </div>
        </div>
      </div>

      {/* Complete Financial Ratio Matrix */}
      <div className={`rounded-xl border p-5 transition-colors ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
      }`}>
        <h3 className={`text-sm font-bold uppercase tracking-wider mb-4 flex items-center gap-2 ${
          isDark ? 'text-slate-200' : 'text-slate-800'
        }`}>
          <TrendingUp className="h-4 w-4 text-blue-500" /> Comprehensive Financial Ratios Matrix (Latest Audited Year)
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {/* Column 1: Profitability */}
          <div className={`p-4 rounded-xl border space-y-3 transition-colors ${
            isDark ? 'bg-slate-800/40 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}>
            <h4 className="font-bold text-blue-500 uppercase tracking-wider text-[11px] pb-1 border-b border-slate-200 dark:border-slate-700">
              Profitability & Returns
            </h4>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>EBITDA Margin</span>
              <span className={`font-mono font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>{ratios.ebitdaMarginPct}%</span>
            </div>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>EBIT Margin</span>
              <span className={`font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>{ratios.ebitMarginPct}%</span>
            </div>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>PAT Margin</span>
              <span className="font-mono text-emerald-500 font-bold">{ratios.patMarginPct}%</span>
            </div>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>Return on Capital (ROCE)</span>
              <span className="font-mono text-emerald-500 font-bold">{ratios.rocePct}%</span>
            </div>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>Return on Assets (ROA)</span>
              <span className={`font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>{ratios.roaPct}%</span>
            </div>
          </div>

          {/* Column 2: Liquidity & Solvency */}
          <div className={`p-4 rounded-xl border space-y-3 transition-colors ${
            isDark ? 'bg-slate-800/40 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}>
            <h4 className="font-bold text-emerald-500 uppercase tracking-wider text-[11px] pb-1 border-b border-slate-200 dark:border-slate-700">
              Solvency & Leverage
            </h4>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>Debt-to-Equity (D/E)</span>
              <span className="font-mono text-emerald-500 font-bold">{ratios.debtEquity}x</span>
            </div>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>Net Debt to EBITDA</span>
              <span className="font-mono text-emerald-500 font-bold">{ratios.netDebtToEbitda}x</span>
            </div>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>Interest Coverage</span>
              <span className={`font-mono font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {ratios.interestCoverage > 50 ? '> 50x (Safe)' : `${ratios.interestCoverage}x`}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>Current Ratio</span>
              <span className={`font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>{ratios.currentRatio}x</span>
            </div>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>Quick Ratio</span>
              <span className={`font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>{ratios.quickRatio}x</span>
            </div>
          </div>

          {/* Column 3: Operational Efficiency */}
          <div className={`p-4 rounded-xl border space-y-3 transition-colors ${
            isDark ? 'bg-slate-800/40 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}>
            <h4 className="font-bold text-amber-500 uppercase tracking-wider text-[11px] pb-1 border-b border-slate-200 dark:border-slate-700">
              Working Capital Efficiency
            </h4>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>Receivable Days (DSO)</span>
              <span className={`font-mono font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>{ratios.receivableDays} Days</span>
            </div>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>Inventory Days (DIO)</span>
              <span className={`font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>{ratios.inventoryDays} Days</span>
            </div>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>Payable Days (DPO)</span>
              <span className={`font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>{ratios.payableDays} Days</span>
            </div>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>Cash Conversion Cycle</span>
              <span className="font-mono text-emerald-500 font-bold">{ratios.cashConversionCycle} Days</span>
            </div>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>Asset Turnover</span>
              <span className={`font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>{ratios.assetTurnover}x</span>
            </div>
          </div>

          {/* Column 4: Cash Flow Quality */}
          <div className={`p-4 rounded-xl border space-y-3 transition-colors ${
            isDark ? 'bg-slate-800/40 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}>
            <h4 className="font-bold text-indigo-500 uppercase tracking-wider text-[11px] pb-1 border-b border-slate-200 dark:border-slate-700">
              Cash Flow Quality
            </h4>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>CFO to PAT</span>
              <span
                className={`font-mono font-bold ${
                  ratios.cfoToPat >= 0.7 ? 'text-emerald-500' : 'text-amber-500'
                }`}
              >
                {ratios.cfoToPat}x
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>CFO to EBITDA</span>
              <span className={`font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>{ratios.cfoToEbitda}x</span>
            </div>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>Free Cash Flow (FCF)</span>
              <span className="font-mono text-emerald-500 font-bold">
                {formatIndianCurrency(latestFS.freeCashFlow * scalar, unitLabel)}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>Capex Intensity</span>
              <span className={`font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {capexIntensity}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>Net Debt Status</span>
              <span className={`font-mono font-bold ${netDebt <= 0 ? 'text-emerald-500' : 'text-amber-500'}`}>
                {netDebt <= 0
                  ? `Net Cash (${formatIndianCurrency(Math.abs(netDebt) * scalar, unitLabel)})`
                  : `Net Debt: ${formatIndianCurrency(netDebt * scalar, unitLabel)}`}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Automated Red Flags & Forensic Quality Checks */}
      <div className={`rounded-xl border p-5 transition-colors ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
      }`}>
        <div className="flex items-center justify-between mb-4">
          <h3 className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${
            isDark ? 'text-slate-200' : 'text-slate-800'
          }`}>
            <ShieldAlert className="h-4 w-4 text-red-500" /> Automated Financial Red Flags & Governance Audit
          </h3>
          <span className={`text-xs font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Forensic Screening Engine
          </span>
        </div>

        <div className="space-y-3">
          {ipo.redFlags.map((flag) => (
            <div
              key={flag.id}
              className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-start justify-between gap-3 transition-colors ${
                isDark ? 'bg-slate-800/40 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="space-y-1 max-w-3xl">
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded font-mono font-bold ${
                      flag.severity === 'HIGH'
                        ? 'bg-red-950/80 text-red-400 border border-red-800 dark:border-red-800'
                        : flag.severity === 'MEDIUM'
                        ? 'bg-amber-950/80 text-amber-400 border border-amber-800 dark:border-amber-800'
                        : 'bg-blue-950/80 text-blue-400 border border-blue-800 dark:border-blue-800'
                    }`}
                  >
                    {flag.severity} RISK
                  </span>
                  <span className={`text-[10px] font-mono ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                    [{flag.category}]
                  </span>
                  <h4 className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>{flag.title}</h4>
                </div>
                <p className={`text-xs leading-relaxed font-sans ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>{flag.description}</p>
                <div className={`text-[11px] font-sans ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  <strong className={isDark ? 'text-slate-300' : 'text-slate-700'}>Evidence:</strong> {flag.evidence}
                </div>
              </div>
              <span className={`text-[10px] font-mono px-2 py-1 rounded whitespace-nowrap self-start border ${
                isDark ? 'text-slate-400 bg-slate-800 border-slate-700' : 'text-slate-600 bg-white border-slate-200 shadow-xs'
              }`}>
                {flag.rhpCitation}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
