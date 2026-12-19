import React, { useState } from 'react';
import { IPORecord } from '../../types/ipo';
import { useTheme } from '../../context/ThemeContext';
import { formatGmpContextLabel, isGmpQuoteAvailable } from '../../services/financialMathEngine';
import {
  AlertTriangle,
  ExternalLink,
  ShieldAlert,
  TrendingUp,
  Info,
  Flame,
  ArrowUpRight,
  ShieldCheck,
  Search,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';

interface GmpTrackerTabProps {
  ipo: IPORecord;
  allIPOs?: IPORecord[];
  onSelectIPO?: (ipo: IPORecord) => void;
  onOpenAllotmentModal?: () => void;
  isSyncingLive?: boolean;
  lastLiveSyncAt?: string;
  onRefreshLive?: () => void;
}

export const GmpTrackerTab: React.FC<GmpTrackerTabProps> = ({
  ipo,
  allIPOs = [],
  onSelectIPO,
  onOpenAllotmentModal,
  isSyncingLive,
  lastLiveSyncAt,
  onRefreshLive,
}) => {
  const { isDark } = useTheme();
  const { gmpQuotes, gmpHistory, issue } = ipo;
  const [boardSearch, setBoardSearch] = useState('');

  const filteredBoardIPOs = allIPOs.filter((item) =>
    boardSearch.trim()
      ? item.company.name.toLowerCase().includes(boardSearch.toLowerCase()) ||
        item.company.ticker?.toLowerCase().includes(boardSearch.toLowerCase())
      : true
  );

  return (
    <div className="space-y-6">
      {/* STATUTORY MANDATORY DISCLAIMER BANNER */}
      <div
        className={`p-4 rounded-xl border leading-relaxed text-xs shadow-sm ${
          isDark ? 'bg-red-950/30 border-red-800/80 text-red-200' : 'bg-red-50 border-red-200 text-red-900'
        }`}
      >
        <div className="flex items-center gap-2 font-bold text-sm mb-1.5">
          <ShieldAlert className="h-5 w-5 text-red-500 flex-shrink-0" />
          <span className={isDark ? 'text-red-300' : 'text-red-800'}>
            STATUTORY REGULATORY DISCLAIMER – GREY MARKET PREMIUM (GMP)
          </span>
        </div>
        <p className={isDark ? 'text-red-200' : 'text-red-800'}>
          Grey Market Premium (GMP) is an <strong>unofficial, unregulated, and privately transacted OTC metric</strong> collected
          from third-party aggregator desks (IPO Premium, InvestorGain, Chittorgarh). GMP is <strong>NEVER published or verified
          by NSE, BSE, or SEBI</strong>. It does not constitute a guaranteed listing price or investment advice. Investors must evaluate IPOs strictly using audited Offer Documents (RHP).
        </p>
      </div>

      {/* Multi-Source Comparison Table for Selected Company */}
      <div
        className={`rounded-xl border p-5 transition-colors ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h3
              className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${
                isDark ? 'text-slate-200' : 'text-slate-800'
              }`}
            >
              <TrendingUp className="h-4 w-4 text-emerald-500" /> Multi-Source Grey Market Premium (GMP) Tracking Matrix
            </h3>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Independent aggregator reports for {ipo.company.name}
              {lastLiveSyncAt
                ? ` • Auto-synced ${new Date(lastLiveSyncAt).toLocaleTimeString('en-IN', {
                    timeZone: 'Asia/Kolkata',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: true,
                  })} IST`
                : ' (Source link verification attached)'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onRefreshLive && (
              <button
                type="button"
                onClick={onRefreshLive}
                disabled={isSyncingLive}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
                  isDark
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 disabled:opacity-60'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-60'
                }`}
              >
                <RefreshCw className={`h-3 w-3 ${isSyncingLive ? 'animate-spin text-blue-500' : 'text-emerald-500'}`} />
                <span>{isSyncingLive ? 'Syncing...' : 'Refresh GMP'}</span>
              </button>
            )}
            {onOpenAllotmentModal && (
              <button
                onClick={onOpenAllotmentModal}
                className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Verify Allotment Status</span>
              </button>
            )}
            <span
              className={`text-[10px] px-2 py-0.5 rounded font-mono border ${
                isDark ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              TIER 3 INDICATORS
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead
              className={`font-mono text-[11px] ${
                isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-600'
              }`}
            >
              <tr>
                <th className="p-3">Source Platform</th>
                <th className="p-3 text-right">Reported GMP</th>
                <th className="p-3 text-right">Kostak (₹)</th>
                <th className="p-3 text-right">Subject to Sauda (₹)</th>
                <th className="p-3 text-right">Indicative Listing Price</th>
                <th className="p-3 text-right">Estimated Premium (%)</th>
                <th className="p-3 text-right">Last Verified</th>
              </tr>
            </thead>
            <tbody
              className={`divide-y font-mono ${
                isDark ? 'divide-slate-800 text-slate-300' : 'divide-slate-200 text-slate-700'
              }`}
            >
              {gmpQuotes.length === 0 ? (
                <tr>
                  <td colSpan={7} className={`p-4 text-center font-sans ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    No grey market aggregator quotes reported for this issue.
                  </td>
                </tr>
              ) : (
                gmpQuotes.map((q, idx) => {
                  const isTba = !!issue.isPriceBandTba || issue.priceBandHigh <= 0;
                  const gmpAvail = isGmpQuoteAvailable(q);
                  const estListingPrice = isTba || !gmpAvail ? 0 : issue.priceBandHigh + q.gmp;
                  const estPremiumPct = isTba || !gmpAvail ? 0 : (q.gmp / issue.priceBandHigh) * 100;

                  return (
                    <tr key={idx} className={`transition ${isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'}`}>
                      <td className={`p-3 font-sans font-medium flex items-center gap-2 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        <span>{q.source}</span>
                        <a
                          href={q.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={isDark ? 'text-slate-500 hover:text-blue-400' : 'text-slate-400 hover:text-blue-600'}
                          title="Source link"
                        >
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </td>
                      <td
                        className={`p-3 text-right font-bold text-sm ${
                          !gmpAvail
                            ? isDark
                              ? 'text-slate-400'
                              : 'text-slate-500'
                            : q.gmp >= 0
                            ? 'text-emerald-500'
                            : 'text-rose-500'
                        }`}
                      >
                        {!gmpAvail ? 'N/A' : `${q.gmp >= 0 ? '+' : '-'}₹${Math.abs(q.gmp).toFixed(2)}`}
                      </td>
                      <td className="p-3 text-right">{q.kostak ? `₹${q.kostak}` : '-'}</td>
                      <td className="p-3 text-right">{q.subjectToSauda ? `₹${q.subjectToSauda}` : '-'}</td>
                      <td className={`p-3 text-right font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {isTba ? 'TBA' : !gmpAvail ? 'N/A' : `₹${estListingPrice.toFixed(2)}`}
                      </td>
                      <td
                        className={`p-3 text-right font-bold ${
                          !gmpAvail
                            ? isDark
                              ? 'text-slate-400'
                              : 'text-slate-500'
                            : estPremiumPct >= 0
                            ? 'text-emerald-500'
                            : 'text-rose-500'
                        }`}
                      >
                        {isTba ? '–' : !gmpAvail ? 'N/A' : `${estPremiumPct >= 0 ? '+' : ''}${estPremiumPct.toFixed(1)}%`}
                      </td>
                      <td className={`p-3 text-right text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        {formatGmpContextLabel(issue.status, q.lastUpdated, isTba)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Historical Movement Chart */}
      {gmpHistory.length > 0 && (
        <div
          className={`rounded-xl border p-5 transition-colors ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
          }`}
        >
          <h3
            className={`text-xs font-bold uppercase tracking-wider mb-3 flex items-center gap-2 ${
              isDark ? 'text-slate-200' : 'text-slate-800'
            }`}
          >
            <TrendingUp className="h-4 w-4 text-blue-500" /> Pre-Listing GMP Trajectory (Bidding Window)
          </h3>

          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={gmpHistory} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="gmpGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#FFA586" stopOpacity={0.5} />
                    <stop offset="55%" stopColor="#B51A2B" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#541A2E" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#384358' : '#F0E4DF'} />
                <XAxis dataKey="date" stroke={isDark ? '#A0AEC6' : '#66738B'} tick={{ fill: isDark ? '#D7DCE8' : '#384358', fontSize: 11 }} />
                <YAxis stroke={isDark ? '#A0AEC6' : '#66738B'} tick={{ fill: isDark ? '#D7DCE8' : '#384358', fontSize: 11 }} tickFormatter={(v) => `₹${v}`} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? '#161E2F' : '#ffffff',
                    borderColor: isDark ? '#384358' : '#ECDDD7',
                    borderRadius: '8px',
                    color: isDark ? '#F6F2EE' : '#161E2F',
                    fontSize: '11px',
                    boxShadow: '0 8px 20px -6px rgba(22, 30, 47, 0.45)',
                  }}
                  formatter={(v: any) => [`₹${v}`, 'Reported GMP']}
                />
                <Area type="monotone" dataKey="gmp" stroke={isDark ? '#FFA586' : '#B51A2B'} fillOpacity={1} fill="url(#gmpGrad)" strokeWidth={2.5} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* ALL-INDIA LIVE GMP & LISTING GAIN BOARD (Inspired by ipopremium.in) */}
      {allIPOs.length > 0 && (
        <div
          className={`rounded-xl border p-5 transition-colors ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h3
                className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${
                  isDark ? 'text-slate-100' : 'text-slate-900'
                }`}
              >
                <Flame className="h-4 w-4 text-amber-500 animate-pulse" />
                Live GMP & Estimated Listing Gain Board (Inspired by IPO Premium)
              </h3>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Cross-market comparison of unofficial Grey Market Premiums, estimated debut prices, and retail lot sizes
              </p>
            </div>

            {/* Filter Search */}
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={boardSearch}
                onChange={(e) => setBoardSearch(e.target.value)}
                placeholder="Filter IPOs on board..."
                className={`w-full rounded-lg pl-8 pr-3 py-1.5 text-xs font-sans border focus:outline-none focus:border-blue-500 ${
                  isDark ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-900'
                }`}
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead
                className={`font-mono text-[11px] ${
                  isDark ? 'bg-slate-800/80 text-slate-400' : 'bg-slate-100 text-slate-600'
                }`}
              >
                <tr>
                  <th className="p-3">Company Name</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Price Band</th>
                  <th className="p-3 text-right">Lot Size</th>
                  <th className="p-3 text-right">Reported GMP</th>
                  <th className="p-3 text-right">Est. Listing Price</th>
                  <th className="p-3 text-right">Est. Gain (%)</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody
                className={`divide-y font-mono ${
                  isDark ? 'divide-slate-800 text-slate-300' : 'divide-slate-200 text-slate-700'
                }`}
              >
                {filteredBoardIPOs.map((item) => {
                  const high = item.issue.priceBandHigh;
                  const isTba = !!item.issue.isPriceBandTba || high <= 0;
                  const gmpVal = item.gmpQuotes[0]?.gmp || 0;
                  const estPrice = isTba ? 0 : high + gmpVal;
                  const gainPct = isTba ? 0 : (gmpVal / high) * 100;
                  const isCurrent = item.company.cin === ipo.company.cin;

                  return (
                    <tr
                      key={item.company.cin}
                      className={`transition ${
                        isCurrent
                          ? isDark
                            ? 'bg-blue-950/30 font-semibold'
                            : 'bg-blue-50/60 font-semibold'
                          : isDark
                          ? 'hover:bg-slate-800/40'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="p-3 font-sans">
                        <div className="flex items-center gap-2">
                          <span className={`font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                            {item.company.name}
                          </span>
                          {item.company.ticker && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-300 border border-slate-700 font-mono">
                              {item.company.ticker}
                            </span>
                          )}
                        </div>
                        <span className={`text-[10px] block font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          Registrar: {item.issue.registrarName}
                        </span>
                      </td>

                      <td className="p-3">
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded font-mono font-bold ${
                            item.issue.status === 'LISTED'
                              ? isDark ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : item.issue.status === 'OPEN'
                              ? 'bg-blue-950 text-blue-400 border border-blue-800 animate-pulse'
                              : item.issue.status === 'CLOSED'
                              ? isDark ? 'bg-purple-950 text-purple-300 border border-purple-800' : 'bg-purple-50 text-purple-700 border border-purple-200'
                              : isDark ? 'bg-amber-950 text-amber-300 border border-amber-800' : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {item.issue.status}
                        </span>
                      </td>

                      <td className="p-3 text-right">
                        {isTba ? 'TBA' : `₹${item.issue.priceBandLow} - ₹${item.issue.priceBandHigh}`}
                      </td>

                      <td className="p-3 text-right">
                        {isTba || item.issue.lotSize <= 0
                          ? 'Lot Size Awaited'
                          : `${item.issue.lotSize} (₹${(item.issue.lotSize * item.issue.priceBandHigh).toLocaleString('en-IN')})`}
                      </td>

                      <td className={`p-3 text-right font-bold ${gmpVal >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                        {gmpVal >= 0 ? '+' : '-'}₹{Math.abs(gmpVal)}
                      </td>

                      <td className={`p-3 text-right font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {isTba ? '–' : `₹${estPrice.toFixed(1)}`}
                      </td>

                      <td className={`p-3 text-right font-bold ${gainPct >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                        {isTba ? '–' : `${gainPct >= 0 ? '+' : ''}${gainPct.toFixed(1)}%`}
                      </td>

                      <td className="p-3 text-right">
                        {onSelectIPO && !isCurrent ? (
                          <button
                            onClick={() => onSelectIPO(item)}
                            className="text-blue-500 hover:text-blue-400 text-xs font-semibold flex items-center gap-0.5 ml-auto font-sans"
                          >
                            <span>Open</span>
                            <ArrowUpRight className="h-3 w-3" />
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-400 font-mono">Viewing</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
