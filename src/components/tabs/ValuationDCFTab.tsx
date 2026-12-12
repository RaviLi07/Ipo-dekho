import React, { useState } from 'react';
import { IPORecord } from '../../types/ipo';
import { runDCFModel } from '../../services/financialMath';
import { formatIndianCurrency, getIPOSlug } from '../../services/financialMathEngine';
import { trackModelInteraction } from '../../services/telemetryTracker';
import { useTheme } from '../../context/ThemeContext';
import {
  TrendingUp,
  Layers,
  CheckCircle2,
  Sliders,
  ShieldCheck,
  Award,
  ArrowUpRight,
  BarChart2,
  Percent,
  Scale,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
  ReferenceLine,
  Legend,
} from 'recharts';

interface ValuationDCFTabProps {
  ipo: IPORecord;
  scalar: number;
  unitLabel: string;
}

type ValuationMetricKey = 'peRatio' | 'evEbitda' | 'priceToBook' | 'evSales' | 'roe' | 'patMargin';

export const ValuationDCFTab: React.FC<ValuationDCFTabProps> = ({ ipo, scalar, unitLabel }) => {
  const { isDark } = useTheme();
  const [explicitGrowth, setExplicitGrowth] = useState<number>(15.0);
  const [wacc, setWacc] = useState<number>(11.5);
  const [terminalGrowth, setTerminalGrowth] = useState<number>(5.0);
  const [scenario, setScenario] = useState<'BASE' | 'BEAR' | 'BULL'>('BASE');
  const [selectedChartMetric, setSelectedChartMetric] = useState<ValuationMetricKey>('peRatio');

  const { issue, financials, peerComparison, scorecard } = ipo;
  const latestFS = financials?.[financials.length - 1];

  const totalDebtCr = latestFS ? latestFS.longTermBorrowings + latestFS.shortTermBorrowings : 0;
  const totalCashCr = latestFS ? latestFS.cashAndEquivalents + (latestFS.bankBalancesOther || 0) : 0;
  const signedNetDebtCr = totalDebtCr - totalCashCr;
  const dcfNetDebtCr = Math.max(0, signedNetDebtCr);

  // Base Free Cash Flow
  const baseFCF = latestFS ? latestFS.cfOperating - latestFS.capex : 0;

  const dcfResult = runDCFModel({
    baseFCF,
    explicitGrowthRate: explicitGrowth,
    wacc,
    terminalGrowthRate: terminalGrowth,
    projectionYears: 5,
    netDebtCr: dcfNetDebtCr,
    dilutedSharesCr: issue.postIssueSharesCr,
  });

  const handleApplyPreset = (type: 'BASE' | 'BEAR' | 'BULL') => {
    setScenario(type);
    trackModelInteraction({
      modelType: 'VALUATION_DCF',
      ipoSlug: getIPOSlug(ipo),
      ipoName: ipo.company.name,
      action: `dcf_preset_${type.toLowerCase()}`,
    });
    if (type === 'BEAR') {
      setExplicitGrowth(9.0);
      setWacc(13.0);
      setTerminalGrowth(4.0);
    } else if (type === 'BASE') {
      setExplicitGrowth(15.0);
      setWacc(11.5);
      setTerminalGrowth(5.0);
    } else if (type === 'BULL') {
      setExplicitGrowth(22.0);
      setWacc(10.5);
      setTerminalGrowth(5.5);
    }
  };

  // Peer medians calculation (excluding target)
  const peersOnly = peerComparison.filter((p) => !p.isTarget);
  const targetPeer = peerComparison.find((p) => p.isTarget) || peerComparison[0];

  const getPeerMetricValue = (peer: (typeof peerComparison)[number] | undefined, key: ValuationMetricKey): number => {
    if (!peer) return 0;
    if (key === 'priceToBook') return Number(peer.priceToBook ?? peer.pbRatio ?? 0);
    return Number(peer[key] ?? 0);
  };

  const getMetricDetails = (key: ValuationMetricKey) => {
    switch (key) {
      case 'peRatio':
        return { label: 'Price-to-Earnings (P/E)', unit: 'x', higherBetter: false };
      case 'evEbitda':
        return { label: 'EV / EBITDA', unit: 'x', higherBetter: false };
      case 'priceToBook':
        return { label: 'Price-to-Book (P/B)', unit: 'x', higherBetter: false };
      case 'evSales':
        return { label: 'EV / Sales', unit: 'x', higherBetter: false };
      case 'roe':
        return { label: 'Return on Equity (ROE)', unit: '%', higherBetter: true };
      case 'patMargin':
        return { label: 'PAT Net Margin', unit: '%', higherBetter: true };
    }
  };

  const currentMetricInfo = getMetricDetails(selectedChartMetric);

  // Compute median for the selected metric
  const peerValues = peersOnly
    .map((p) => getPeerMetricValue(p, selectedChartMetric))
    .filter((v) => !isNaN(v) && v > 0);
  peerValues.sort((a, b) => a - b);
  const targetVal = getPeerMetricValue(targetPeer, selectedChartMetric);
  const peerMedian = peerValues.length > 0 ? peerValues[Math.floor(peerValues.length / 2)] : targetVal;

  const varianceFromMedian = peerMedian > 0 ? ((targetVal - peerMedian) / peerMedian) * 100 : 0;
  const isDiscount = varianceFromMedian < 0;

  // Chart dataset for recharts
  const chartData = peerComparison.map((p) => ({
    name: p.name,
    isTarget: !!p.isTarget,
    value: getPeerMetricValue(p, selectedChartMetric),
    marketCap: p.marketCapCr,
  }));

  // Median P/E for the table
  const validPeerPes = peersOnly.map((p) => p.peRatio).filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  const medianPE = validPeerPes.length > 0 ? validPeerPes[Math.floor(validPeerPes.length / 2)] : (targetPeer?.peRatio || 0);
  const targetPE = targetPeer?.peRatio || 0;
  const discountPct = medianPE > 0 && targetPE > 0 ? ((medianPE - targetPE) / medianPE) * 100 : 0;

  const impliedMcapCr =
    issue.isPriceBandTba || issue.priceBandHigh <= 0
      ? targetPeer?.marketCapCr || 0
      : issue.priceBandHigh * issue.postIssueSharesCr;
  const impliedEvCr = Math.max(0, impliedMcapCr + signedNetDebtCr);

  return (
    <div className="space-y-6">
      {/* Upper Price Band Valuation Metrics Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        <div className={`p-3.5 rounded-lg border transition ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'}`}>
          <span className={`text-[10px] uppercase font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Post-Issue M-Cap</span>
          <span className={`text-base font-bold font-mono mt-1 block ${isDark ? 'text-white' : 'text-slate-900'}`}>
            {impliedMcapCr > 0 ? formatIndianCurrency(impliedMcapCr * scalar, unitLabel) : 'TBA'}
          </span>
          <span className={`text-[10px] font-mono ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
            {issue.isPriceBandTba || issue.priceBandHigh <= 0 ? 'Indicative M-Cap (Band TBA)' : `@₹${issue.priceBandHigh}/share`}
          </span>
        </div>

        <div className={`p-3.5 rounded-lg border transition ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'}`}>
          <span className={`text-[10px] uppercase font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Enterprise Value (EV)</span>
          <span className="text-base font-bold text-blue-500 dark:text-blue-400 font-mono mt-1 block">
            {impliedEvCr > 0 ? formatIndianCurrency(impliedEvCr * scalar, unitLabel) : 'TBA'}
          </span>
          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono">
            {signedNetDebtCr <= 0 ? 'Net Cash Adjusted' : 'Net Debt Adjusted'}
          </span>
        </div>

        <div className={`p-3.5 rounded-lg border transition ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'}`}>
          <span className={`text-[10px] uppercase font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>P/E Multiple (x)</span>
          <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400 font-mono mt-1 block">
            {targetPE > 0 ? `${targetPE}x` : 'N/A'}
          </span>
          <span className={`text-[10px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {targetPE <= 0 ? 'Loss / Pre-Revenue' : discountPct > 0 ? `${discountPct.toFixed(1)}% Discount` : 'Premium to Peers'}
          </span>
        </div>

        <div className={`p-3.5 rounded-lg border transition ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'}`}>
          <span className={`text-[10px] uppercase font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>EV / EBITDA</span>
          <span className={`text-lg font-bold font-mono mt-1 block ${isDark ? 'text-white' : 'text-slate-900'}`}>
            {targetPeer?.evEbitda ? `${targetPeer.evEbitda}x` : 'N/A'}
          </span>
          <span className={`text-[10px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Trailing Multiple</span>
        </div>

        <div className={`p-3.5 rounded-lg border transition ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'}`}>
          <span className={`text-[10px] uppercase font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>EV / Sales</span>
          <span className={`text-lg font-bold font-mono mt-1 block ${isDark ? 'text-white' : 'text-slate-900'}`}>
            {targetPeer?.evSales ? `${targetPeer.evSales}x` : 'N/A'}
          </span>
          <span className={`text-[10px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Revenue Multiple</span>
        </div>

        <div className={`p-3.5 rounded-lg border transition ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'}`}>
          <span className={`text-[10px] uppercase font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Price to Book (P/B)</span>
          <span className={`text-lg font-bold font-mono mt-1 block ${isDark ? 'text-white' : 'text-slate-900'}`}>
            {getPeerMetricValue(targetPeer, 'priceToBook') > 0 ? `${getPeerMetricValue(targetPeer, 'priceToBook')}x` : 'N/A'}
          </span>
          <span className={`text-[10px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Book Multiple</span>
        </div>
      </div>

      {/* RECHARTS VISUAL COMPARISON CHART: Current IPO vs Peer Set */}
      <div className={`rounded-xl border p-5 transition ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <BarChart2 className="h-4 w-4 text-blue-500 dark:text-blue-400" />
              <h3 className={`text-sm font-bold uppercase tracking-wider ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                Visual Peer Multiples Benchmark Chart
              </h3>
            </div>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Compare <strong className={isDark ? 'text-white' : 'text-slate-900'}>{targetPeer?.name || ipo.company.name}</strong> against its listed peer universe.
            </p>
          </div>

          {/* Metric Selector Tabs */}
          <div className={`flex flex-wrap p-1 rounded-lg border text-xs font-semibold ${isDark ? 'bg-slate-800/80 border-slate-700' : 'bg-slate-100 border-slate-200'}`}>
            {[
              { key: 'peRatio', label: 'P/E Ratio (x)' },
              { key: 'evEbitda', label: 'EV/EBITDA (x)' },
              { key: 'priceToBook', label: 'Price to Book (P/B)' },
              { key: 'evSales', label: 'EV/Sales (x)' },
              { key: 'roe', label: 'ROE (%)' },
              { key: 'patMargin', label: 'PAT Margin (%)' },
            ].map((m) => (
              <button
                key={m.key}
                onClick={() => {
                  setSelectedChartMetric(m.key as ValuationMetricKey);
                  trackModelInteraction({
                    modelType: 'VALUATION_DCF',
                    ipoSlug: getIPOSlug(ipo),
                    ipoName: ipo.company.name,
                    action: `peer_metric_${m.key}`,
                  });
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-mono transition ${
                  selectedChartMetric === m.key
                    ? 'bg-blue-600 text-white shadow-sm'
                    : isDark
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Dynamic Valuation Verdict Strip */}
        <div className={`p-3 rounded-lg border mb-5 flex flex-wrap items-center justify-between gap-3 text-xs ${
          isDark ? 'bg-slate-800/40 border-slate-800' : 'bg-slate-50 border-slate-200'
        }`}>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-blue-500 inline-block"></span>
            <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>
              <strong>{targetPeer?.name || ipo.company.name}</strong> ({currentMetricInfo.label}):{' '}
              <span className="font-mono font-bold text-blue-600 dark:text-blue-400 text-sm">
                {targetVal > 0 ? `${targetVal}${currentMetricInfo.unit}` : 'Loss-Making / Neg.'}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="w-3 h-0.5 border-t-2 border-dashed border-amber-500 inline-block"></span>
            <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>
              Peer Median:{' '}
              <span className="font-mono font-bold text-amber-500 text-sm">
                {peerMedian.toFixed(2)}{currentMetricInfo.unit}
              </span>
            </span>
          </div>

          <div>
            {currentMetricInfo.higherBetter ? (
              <span className={`font-mono text-[11px] px-2 py-0.5 rounded font-bold ${
                targetVal >= peerMedian
                  ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800'
                  : 'bg-amber-950/60 text-amber-300 border border-amber-800'
              }`}>
                {targetVal >= peerMedian ? 'Above Peer Median (Superior Return)' : 'Below Peer Median'}
              </span>
            ) : (
              <span className={`font-mono text-[11px] px-2 py-0.5 rounded font-bold ${
                isDiscount
                  ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800'
                  : 'bg-amber-950/60 text-amber-300 border border-amber-800'
              }`}>
                {isDiscount
                  ? `Trading at ${Math.abs(varianceFromMedian).toFixed(1)}% Discount to Peers`
                  : `Trading at ${varianceFromMedian.toFixed(1)}% Premium to Peers`}
              </span>
            )}
          </div>
        </div>

        {/* Recharts Bar Chart */}
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 20, right: 30, left: 10, bottom: 25 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#384358' : '#F0E4DF'} />
              <XAxis
                dataKey="name"
                stroke={isDark ? '#A0AEC6' : '#66738B'}
                tick={{ fill: isDark ? '#D7DCE8' : '#384358', fontSize: 11 }}
                interval={0}
                angle={-15}
                textAnchor="end"
              />
              <YAxis
                stroke={isDark ? '#A0AEC6' : '#66738B'}
                tick={{ fill: isDark ? '#D7DCE8' : '#384358', fontSize: 11 }}
                tickFormatter={(val) => `${val}${currentMetricInfo.unit}`}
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
                formatter={(val: any, name: any, item: any) => [
                  `${val} ${currentMetricInfo.unit}`,
                  item.payload.isTarget ? 'Target IPO Multiple' : 'Peer Multiple',
                ]}
              />
              <ReferenceLine
                y={peerMedian}
                stroke="#FFA586"
                strokeDasharray="4 4"
                label={{
                  value: `Median: ${peerMedian.toFixed(1)}${currentMetricInfo.unit}`,
                  fill: isDark ? '#FFA586' : '#541A2E',
                  fontSize: 10,
                  position: 'top',
                }}
              />
              <Bar dataKey="value" radius={[4, 4, 0, 0]} name={currentMetricInfo.label}>
                {chartData.map((entry, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={
                      entry.isTarget
                        ? '#B51A2B'
                        : isDark
                        ? '#384358'
                        : '#541A2E'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className={`mt-2 flex items-center justify-between text-[11px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-blue-500 inline-block"></span> Target IPO
            </span>
            <span className="flex items-center gap-1.5">
              <span className={`w-2.5 h-2.5 rounded-sm inline-block ${isDark ? 'bg-slate-600' : 'bg-slate-400'}`}></span> Listed Peers
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-amber-500 inline-block"></span> Peer Median
            </span>
          </div>
          <span>Source: Exchange Filings & RHP Page Citations</span>
        </div>
      </div>

      {/* Listed Peer Comparison Matrix Table */}
      <div className={`rounded-xl border p-5 transition ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
        <div className="flex items-center justify-between mb-3">
          <h3 className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
            <Layers className="h-4 w-4 text-blue-500 dark:text-blue-400" /> Listed Peer Relative Valuation Comparison
          </h3>
          <span className={`text-[10px] px-2 py-0.5 rounded font-mono ${isDark ? 'bg-slate-800 text-slate-300 border border-slate-700' : 'bg-slate-100 text-slate-700 border border-slate-300'}`}>
            SECTOR BENCHMARKS (NSE/BSE)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className={`font-mono text-[11px] ${isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-600'}`}>
              <tr>
                <th className="p-3">Company Name</th>
                <th className="p-3 text-right">Market Cap ({unitLabel})</th>
                <th className="p-3 text-right">P/E Ratio (x)</th>
                <th className="p-3 text-right">EV/EBITDA (x)</th>
                <th className="p-3 text-right">ROE (%)</th>
                <th className="p-3 text-right">PAT Margin (%)</th>
                <th className="p-3 text-center">Relative Stance</th>
              </tr>
            </thead>
            <tbody className={`divide-y font-mono ${isDark ? 'divide-slate-800 text-slate-300' : 'divide-slate-200 text-slate-700'}`}>
              {peerComparison.map((peer, i) => (
                <tr
                  key={i}
                  className={peer.isTarget ? (isDark ? 'bg-blue-950/30 font-semibold' : 'bg-blue-50/70 font-semibold') : ''}
                >
                  <td className={`p-3 font-sans font-medium ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {peer.name} {peer.isTarget && '(Target)'}
                  </td>
                  <td className="p-3 text-right">{(peer.marketCapCr * scalar).toLocaleString()}</td>
                  <td className="p-3 text-right text-blue-600 dark:text-blue-400 font-bold">{peer.peRatio > 0 ? `${peer.peRatio}x` : 'N/A'}</td>
                  <td className="p-3 text-right">{peer.evEbitda > 0 ? `${peer.evEbitda}x` : 'N/A'}</td>
                  <td className="p-3 text-right text-emerald-600 dark:text-emerald-400 font-medium">{peer.roe}%</td>
                  <td className="p-3 text-right">{peer.patMargin !== undefined ? `${peer.patMargin}%` : 'N/A'}</td>
                  <td className="p-3 text-center">
                    {peer.isTarget ? (
                      <span className={`text-[10px] px-2 py-0.5 rounded font-mono font-medium ${
                        discountPct > 0
                          ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800'
                          : 'bg-amber-950/60 text-amber-300 border border-amber-800'
                      }`}>
                        {discountPct > 0 ? `~${discountPct.toFixed(0)}% DISCOUNT` : 'AT PAR'}
                      </span>
                    ) : (
                      <span className={`text-[10px] ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>Benchmark Peer</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className={`mt-3 p-3 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
          isDark ? 'bg-slate-800/40 border-slate-700/60 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
        }`}>
          <span>
            <strong>Peer Valuation Median:</strong> Median Listed P/E is{' '}
            <span className={`font-mono font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>{medianPE}x</span>.
          </span>
          <span className="text-emerald-600 dark:text-emerald-400 font-medium">
            {discountPct > 0
              ? `Target IPO offered at an attractive ${discountPct.toFixed(1)}% valuation discount to peers.`
              : 'Target IPO valuation commands a premium reflective of growth leadership.'}
          </span>
        </div>
      </div>

      {/* Interactive DCF Valuation Model */}
      <div className={`rounded-xl border p-5 transition ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
              <TrendingUp className="h-4 w-4 text-emerald-500 dark:text-emerald-400" /> Deterministic DCF Intrinsic Value Engine (FCFF)
            </h3>
            <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              5-Year Explicit Horizon + Gordon Growth Terminal Value. Adjust assumptions or pick presets.
            </p>
          </div>

          {/* Scenario Presets */}
          <div className={`flex p-0.5 rounded-lg text-xs font-semibold self-start sm:self-center border ${
            isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-100 border-slate-200'
          }`}>
            <button
              onClick={() => handleApplyPreset('BEAR')}
              className={`px-3 py-1 rounded-md transition ${
                scenario === 'BEAR' ? 'bg-amber-700 text-white shadow-xs' : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Bear Case
            </button>
            <button
              onClick={() => handleApplyPreset('BASE')}
              className={`px-3 py-1 rounded-md transition ${
                scenario === 'BASE' ? 'bg-blue-600 text-white shadow-xs' : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Base Case
            </button>
            <button
              onClick={() => handleApplyPreset('BULL')}
              className={`px-3 py-1 rounded-md transition ${
                scenario === 'BULL' ? 'bg-emerald-600 text-white shadow-xs' : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Bull Case
            </button>
          </div>
        </div>

        {/* Sliders Grid */}
        <div className={`grid grid-cols-1 md:grid-cols-3 gap-6 p-4 rounded-lg border mb-6 ${
          isDark ? 'bg-slate-800/40 border-slate-800' : 'bg-slate-50 border-slate-200'
        }`}>
          <div>
            <div className={`flex justify-between text-xs mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
              <span>FCFF Growth Rate (Y1-Y5):</span>
              <strong className="text-blue-500 dark:text-blue-400 font-mono text-sm">{explicitGrowth.toFixed(1)}%</strong>
            </div>
            <input
              type="range"
              min="5"
              max="30"
              step="0.5"
              value={explicitGrowth}
              onChange={(e) => setExplicitGrowth(Number(e.target.value))}
              className="w-full accent-blue-500 bg-slate-300 dark:bg-slate-700 h-1.5 rounded appearance-none cursor-pointer"
            />
          </div>

          <div>
            <div className={`flex justify-between text-xs mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
              <span>WACC (Discount Rate):</span>
              <strong className="text-purple-500 dark:text-purple-400 font-mono text-sm">{wacc.toFixed(1)}%</strong>
            </div>
            <input
              type="range"
              min="8.5"
              max="16"
              step="0.5"
              value={wacc}
              onChange={(e) => setWacc(Number(e.target.value))}
              className="w-full accent-purple-500 bg-slate-300 dark:bg-slate-700 h-1.5 rounded appearance-none cursor-pointer"
            />
          </div>

          <div>
            <div className={`flex justify-between text-xs mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
              <span>Terminal Growth Rate:</span>
              <strong className="text-emerald-500 dark:text-emerald-400 font-mono text-sm">{terminalGrowth.toFixed(1)}%</strong>
            </div>
            <input
              type="range"
              min="3"
              max="7"
              step="0.25"
              value={terminalGrowth}
              onChange={(e) => setTerminalGrowth(Number(e.target.value))}
              className="w-full accent-emerald-500 bg-slate-300 dark:bg-slate-700 h-1.5 rounded appearance-none cursor-pointer"
            />
          </div>
        </div>

        {/* DCF Output Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <div className={`p-4 rounded-lg border text-center ${isDark ? 'bg-slate-800/60 border-slate-700/60' : 'bg-slate-50 border-slate-200'}`}>
            <span className={`text-[10px] uppercase font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>PV of Explicit FCFF</span>
            <span className={`text-base font-bold font-mono mt-1 block ${isDark ? 'text-white' : 'text-slate-900'}`}>
              {formatIndianCurrency(dcfResult.pvExplicitCr * scalar, unitLabel)}
            </span>
          </div>

          <div className={`p-4 rounded-lg border text-center ${isDark ? 'bg-slate-800/60 border-slate-700/60' : 'bg-slate-50 border-slate-200'}`}>
            <span className={`text-[10px] uppercase font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>PV of Terminal Value</span>
            <span className={`text-base font-bold font-mono mt-1 block ${isDark ? 'text-white' : 'text-slate-900'}`}>
              {formatIndianCurrency(dcfResult.pvTerminalCr * scalar, unitLabel)}
            </span>
          </div>

          <div className={`p-4 rounded-lg border text-center ${isDark ? 'bg-slate-800/60 border-slate-700/60' : 'bg-slate-50 border-slate-200'}`}>
            <span className={`text-[10px] uppercase font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Enterprise Value (EV)</span>
            <span className="text-base font-bold text-blue-600 dark:text-blue-400 font-mono mt-1 block">
              {formatIndianCurrency(dcfResult.enterpriseValueCr * scalar, unitLabel)}
            </span>
          </div>

          <div className={`p-4 rounded-lg border text-center shadow-lg ${
            isDark
              ? 'bg-gradient-to-br from-emerald-950/60 to-blue-950/60 border-emerald-700/70'
              : 'bg-gradient-to-br from-emerald-50 to-blue-50 border-emerald-300'
          }`}>
            <span className="text-[10px] text-emerald-600 dark:text-emerald-300 uppercase font-mono font-bold block">Intrinsic Value / Share</span>
            <span className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 font-mono mt-1 block">
              ₹{dcfResult.intrinsicValuePerShare.toFixed(2)}
            </span>
            <span className={`text-[10px] font-mono block mt-1 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
              {issue.isPriceBandTba || issue.priceBandHigh <= 0
                ? 'Vs Issue Price: Band TBA'
                : `Vs Issue Price: ₹${issue.priceBandHigh.toFixed(2)} (${dcfResult.intrinsicValuePerShare >= issue.priceBandHigh ? '+' : ''}${(((dcfResult.intrinsicValuePerShare - issue.priceBandHigh) / issue.priceBandHigh) * 100).toFixed(1)}%)`}
            </span>
          </div>
        </div>

        {/* 3x3 Sensitivity Matrix Table */}
        <div>
          <h4 className={`text-xs font-bold uppercase tracking-wider mb-2 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
            Valuation Sensitivity Heatmap (Intrinsic Value per Share in ₹ vs WACC & Terminal Growth)
          </h4>
          <div className="overflow-x-auto">
            <table className={`w-full text-xs text-center border ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
              <thead className={`font-mono text-[11px] ${isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-600'}`}>
                <tr>
                  <th className="p-2.5 text-left">WACC \ Term. Growth</th>
                  {dcfResult.sensitivityMatrix[0].cells.map((c, idx) => (
                    <th key={idx} className="p-2.5">
                      g = {c.terminalGrowth}%
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className={`divide-y font-mono ${isDark ? 'divide-slate-800' : 'divide-slate-200'}`}>
                {dcfResult.sensitivityMatrix.map((row, rIdx) => (
                  <tr key={rIdx}>
                    <td className={`p-2.5 font-bold text-left ${isDark ? 'bg-slate-800/80 text-slate-200' : 'bg-slate-100 text-slate-800'}`}>
                      WACC = {row.wacc}%
                    </td>
                    {row.cells.map((cell, cIdx) => {
                      const isPremium = issue.priceBandHigh > 0 ? cell.intrinsicValue >= issue.priceBandHigh : true;
                      return (
                        <td
                          key={cIdx}
                          className={`p-2.5 font-bold ${
                            isPremium
                              ? isDark ? 'bg-emerald-950/30 text-emerald-400' : 'bg-emerald-50 text-emerald-700'
                              : isDark ? 'bg-amber-950/20 text-amber-300' : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          ₹{cell.intrinsicValue.toFixed(2)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 7-Pillar Institutional Scorecard */}
      <div className={`rounded-xl border p-5 transition ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
        <div className="flex items-center justify-between mb-4">
          <h3 className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
            <Award className="h-4 w-4 text-purple-500 dark:text-purple-400" /> Weighted IPO Fundamental Scorecard (100-Point Framework)
          </h3>
          <div className="flex items-center gap-2">
            <span className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
              {scorecard.totalScore.toFixed(1)}/100
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 text-xs">
          {(() => {
            const pillars = [
              { label: 'Business & Sector', score: scorecard.businessIndustry, weight: '15%', max: 15 },
              { label: 'Growth Profile', score: scorecard.growth, weight: '15%', max: 15 },
              { label: 'Profitability', score: scorecard.profitability, weight: '15%', max: 15 },
              { label: 'Cash Flow & BS', score: scorecard.cashFlowBalanceSheet, weight: '15%', max: 15 },
              { label: 'Valuation Headroom', score: scorecard.valuation, weight: '20%', max: 20 },
              { label: 'Governance & Promoters', score: scorecard.governancePromoters, weight: '10%', max: 10 },
              { label: 'Issue & Anchors', score: scorecard.issueStructureAnchors, weight: '10%', max: 10 },
            ];
            const usesWeightedPoints = pillars.some((p) => p.score > 5);
            return pillars.map((item, idx) => (
              <div key={idx} className={`p-3 rounded-lg border text-center ${
                isDark ? 'bg-slate-800/50 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}>
                <span className={`text-[10px] block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{item.label}</span>
                <span className={`text-sm font-bold font-mono mt-1 block ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {item.score.toFixed(1)}/{usesWeightedPoints ? item.max : '5.0'}
                </span>
                <span className={`text-[10px] font-mono block mt-0.5 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>Wt: {item.weight}</span>
              </div>
            ));
          })()}
        </div>
      </div>
    </div>
  );
};
