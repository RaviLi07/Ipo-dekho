import React from 'react';
import { IPORecord } from '../../types/ipo';
import { useTheme } from '../../context/ThemeContext';
import { formatIndianCurrency } from '../../services/financialMathEngine';
import { getEnrichedInstitutionalProfile } from '../../services/ipoContentEnricher';
import { SubscriptionSectorHeatmap } from '../SubscriptionSectorHeatmap';
import { CheckCircle2, Users, Landmark, Award, ShieldCheck, Clock, RefreshCw } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';

interface SubscriptionTabProps {
  ipo: IPORecord;
  allIPOs: IPORecord[];
  scalar: number;
  unitLabel: string;
  isSyncingLive?: boolean;
  onRefreshLive?: () => void;
}

export const SubscriptionTab: React.FC<SubscriptionTabProps> = ({
  ipo,
  allIPOs,
  scalar,
  unitLabel,
  isSyncingLive,
  onRefreshLive,
}) => {
  const { isDark } = useTheme();
  const { subscriptions, anchorInvestors, issue } = ipo;
  const institutionalProfile = getEnrichedInstitutionalProfile(ipo);
  const isUpcomingOrEmpty = issue.status === 'UPCOMING' || subscriptions.length === 0;

  const subChartData = subscriptions
    .filter((s) => !s.category.includes('Overall'))
    .map((s) => ({
      name: s.category.split(' ')[0],
      multiplier: s.multiplier,
      amountBid: Number(((s.amountBidCr ?? 0) * scalar).toFixed(2)),
    }));

  const totalAnchorAmount = anchorInvestors.reduce((acc, curr) => acc + curr.allocationAmountCr, 0);

  return (
    <div className="space-y-6">
      {/* Top Subscription Status Card */}
      <div className={`rounded-xl border p-5 transition-colors ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
      }`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${
              isDark ? 'text-slate-200' : 'text-slate-800'
            }`}>
              {isUpcomingOrEmpty ? (
                <Clock className="h-4 w-4 text-amber-500" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              )}
              <span>
                {isUpcomingOrEmpty
                  ? 'SEBI Reservation Quotas & Pre-Open Bidding Schedule'
                  : 'Exchange Verified Subscription Multiples'}
              </span>
            </h3>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {isUpcomingOrEmpty
                ? `Public QIB / HNI / Retail bidding opens ${issue.biddingStartDate || 'TBA'} and closes ${issue.biddingEndDate || 'TBA'}`
                : `Source: NSE & BSE Combined Electronic Bidding Platform (Window: ${issue.biddingStartDate} to ${issue.biddingEndDate})${
                    issue.subscriptionUpdatedAt ? ` • As on ${issue.subscriptionUpdatedAt}` : ''
                  }`}
            </p>
          </div>

          <div className="flex items-center gap-4 self-end sm:self-auto">
            {onRefreshLive && (
              <button
                type="button"
                onClick={onRefreshLive}
                disabled={isSyncingLive}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-semibold transition ${
                  isDark
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 disabled:opacity-60'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-60'
                }`}
              >
                <RefreshCw className={`h-3 w-3 ${isSyncingLive ? 'animate-spin text-blue-500' : 'text-emerald-500'}`} />
                <span>{isSyncingLive ? 'Syncing...' : 'Refresh Live'}</span>
              </button>
            )}
            <div className="text-right">
              <span className={`text-[10px] uppercase font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {isUpcomingOrEmpty ? 'Bidding Status' : 'Overall Subscription'}
              </span>
              <span className={`text-2xl font-black font-mono ${isUpcomingOrEmpty ? 'text-amber-500' : 'text-emerald-500'}`}>
                {isUpcomingOrEmpty
                  ? 'PRE-OPEN'
                  : (() => {
                      const mult =
                        subscriptions.find(
                          (s) => s.category.toLowerCase().includes('overall') || s.category.toLowerCase().includes('total')
                        )?.multiplier || 0;
                      return mult > 0 ? `${mult.toFixed(2)}x` : 'N/A (Awaiting Feed)';
                    })()}
              </span>
            </div>
          </div>
        </div>

        {isUpcomingOrEmpty ? (
          <div className="space-y-4">
            <div className={`p-3.5 rounded-lg border text-xs leading-relaxed ${
              isDark ? 'bg-amber-950/20 border-amber-900/50 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}>
              {institutionalProfile.biddingPhaseNote}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className={`font-mono text-[11px] ${isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-600'}`}>
                  <tr>
                    <th className="p-3">Category</th>
                    <th className="p-3">SEBI Reservation Quota</th>
                    <th className="p-3 text-right">Bidding / Lot Requirement</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDark ? 'divide-slate-800 text-slate-300' : 'divide-slate-200 text-slate-700'}`}>
                  {institutionalProfile.quotas.map((q, idx) => (
                    <tr key={idx}>
                      <td className={`p-3 font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>{q.category}</td>
                      <td className="p-3">{q.sebiQuotaRule}</td>
                      <td className="p-3 text-right font-mono text-amber-500 font-semibold">{q.statusNote}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <>

        {/* Subscription Table */}
        <div className="overflow-x-auto mb-6">
          <table className="w-full text-xs text-left">
            <thead className={`font-mono text-[11px] ${
              isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-600'
            }`}>
              <tr>
                <th className="p-3">Category</th>
                <th className="p-3 text-right">Quota (%)</th>
                <th className="p-3 text-right">Shares Offered</th>
                <th className="p-3 text-right">Shares Bid</th>
                <th className="p-3 text-right">Total Bid Value ({unitLabel})</th>
                <th className="p-3 text-right">Oversubscription (x)</th>
              </tr>
            </thead>
            <tbody className={`divide-y font-mono ${
              isDark ? 'divide-slate-800 text-slate-300' : 'divide-slate-200 text-slate-700'
            }`}>
              {subscriptions.map((s, idx) => {
                const isOverall = s.category.includes('Overall');
                const isQIB = s.category.includes('QIB');
                return (
                  <tr
                    key={idx}
                    className={
                      isOverall
                        ? (isDark ? 'bg-emerald-950/20 font-bold text-white' : 'bg-emerald-50 font-bold text-emerald-950')
                        : isQIB
                        ? (isDark ? 'bg-blue-950/20 font-semibold text-blue-200' : 'bg-blue-50 font-semibold text-blue-900')
                        : ''
                    }
                  >
                    <td className={`p-3 font-sans font-medium ${isDark ? 'text-white' : 'text-slate-900'}`}>{s.category}</td>
                    <td className="p-3 text-right">{s.quotaPercentage}</td>
                    <td className="p-3 text-right">{s.sharesOffered.toLocaleString()}</td>
                    <td className="p-3 text-right">{s.sharesBid.toLocaleString()}</td>
                    <td className="p-3 text-right text-emerald-500 font-semibold">
                      ₹{(((s.amountBidCr ?? 0) * scalar)).toLocaleString()}
                    </td>
                    <td className="p-3 text-right text-emerald-500 font-bold text-sm">
                      {s.multiplier.toFixed(2)}x
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Subscription Bar Chart */}
        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={subChartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#384358' : '#F0E4DF'} />
              <XAxis dataKey="name" stroke={isDark ? '#A0AEC6' : '#66738B'} tick={{ fill: isDark ? '#D7DCE8' : '#384358', fontSize: 11 }} />
              <YAxis stroke={isDark ? '#A0AEC6' : '#66738B'} tick={{ fill: isDark ? '#D7DCE8' : '#384358', fontSize: 11 }} tickFormatter={(v) => `${v}x`} />
              <Tooltip
                contentStyle={{
                  backgroundColor: isDark ? '#161E2F' : '#ffffff',
                  borderColor: isDark ? '#384358' : '#ECDDD7',
                  borderRadius: '8px',
                  color: isDark ? '#F6F2EE' : '#161E2F',
                  fontSize: '11px',
                  boxShadow: '0 8px 20px -6px rgba(22, 30, 47, 0.45)',
                }}
                formatter={(v: any) => [`${v}x`, 'Times Subscribed']}
              />
              <Bar dataKey="multiplier" name="Subscription Multiple" fill={isDark ? '#FFA586' : '#B51A2B'} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
          </>
        )}
      </div>

      {/* Historical Sector × Investor Category Subscription Heatmap */}
      <SubscriptionSectorHeatmap allIPOs={allIPOs} currentIPO={ipo} />

      {/* Pre-IPO, Sovereign & Institutional Backers */}
      <div className={`rounded-xl border p-5 transition-colors ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
      }`}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-blue-500" />
            <h3 className={`text-sm font-bold uppercase tracking-wider ${
              isDark ? 'text-slate-200' : 'text-slate-800'
            }`}>
              Pre-IPO Investors, Institutional Sponsors & HNI Sources
            </h3>
          </div>
          <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
            isDark ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-700'
          }`}>
            CAPITAL STACK & BACKING
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {institutionalProfile.preIpoAndInstitutionalBackers.map((b, idx) => (
            <div
              key={idx}
              className={`p-3.5 rounded-xl border space-y-1.5 ${
                isDark ? 'bg-slate-800/40 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/10 text-blue-500 border border-blue-500/20 inline-block">
                {b.investorType}
              </span>
              <h4 className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>{b.investorName}</h4>
              <div className="text-[11px] font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                {b.stakeOrAllocation}
              </div>
              <p className={`text-[11px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {b.costOrRoundNote}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Anchor Book Analysis */}
      <div className={`rounded-xl border p-5 transition-colors ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
      }`}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Landmark className="h-4 w-4 text-purple-500" />
            <h3 className={`text-sm font-bold uppercase tracking-wider ${
              isDark ? 'text-slate-200' : 'text-slate-800'
            }`}>
              Anchor Investor Placement Book
            </h3>
          </div>
          <span className={`text-xs font-mono px-2 py-0.5 rounded border ${
            isDark
              ? 'text-purple-300 bg-purple-950/60 border-purple-800'
              : 'text-purple-700 bg-purple-50 border-purple-200 font-semibold'
          }`}>
            Total Anchor Allocation: {formatIndianCurrency(totalAnchorAmount * scalar, unitLabel)}
          </span>
        </div>

        <p className={`text-xs mb-4 font-sans ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
          Bidding completed on {issue.anchorBiddingDate || 'anchor bidding date'} at the upper price band of ₹{issue.priceBandHigh}.
          Includes lock-in of 30 days for 50% of shares and 90 days for remaining 50%.
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className={`font-mono text-[11px] ${
              isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-600'
            }`}>
              <tr>
                <th className="p-3">Anchor Institution Name</th>
                <th className="p-3">Category</th>
                <th className="p-3 text-right">Shares Allocated</th>
                <th className="p-3 text-right">Amount ({unitLabel})</th>
                <th className="p-3 text-right">Allocation Price</th>
                <th className="p-3 text-right">% of Anchor Book</th>
              </tr>
            </thead>
            <tbody className={`divide-y font-mono ${
              isDark ? 'divide-slate-800 text-slate-300' : 'divide-slate-200 text-slate-700'
            }`}>
              {anchorInvestors.map((a, idx) => (
                <tr key={idx} className={`transition ${isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'}`}>
                  <td className={`p-3 font-sans font-medium ${isDark ? 'text-white' : 'text-slate-900'}`}>{a.name}</td>
                  <td className="p-3 font-sans">
                    <span className={`text-[10px] px-2 py-0.5 rounded border ${
                      isDark ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-700'
                    }`}>
                      {a.category}
                    </span>
                  </td>
                  <td className="p-3 text-right">{a.sharesAllocated.toLocaleString()}</td>
                  <td className={`p-3 text-right font-bold ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>
                    ₹{(a.allocationAmountCr * scalar).toLocaleString()}
                  </td>
                  <td className="p-3 text-right">₹{a.allocationPrice.toFixed(2)}</td>
                  <td className="p-3 text-right font-bold text-emerald-500">{a.percentOfAnchorBook}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className={`mt-4 p-3.5 rounded-lg border text-xs leading-relaxed ${
          isDark
            ? 'bg-slate-800/40 border-slate-800 text-slate-300'
            : 'bg-slate-50 border-slate-200 text-slate-700'
        }`}>
          <strong className={isDark ? 'text-purple-300' : 'text-purple-700'}>Institutional Demand Commentary:</strong> The anchor book was subscribed by top-tier
          sovereign wealth funds (Abu Dhabi Investment Authority), global mutual funds (Fidelity, Goldman Sachs), and domestic marquee AMCs (SBI MF, HDFC MF, ICICI Prudential), reflecting high institutional pedigree.
        </div>
      </div>
    </div>
  );
};
