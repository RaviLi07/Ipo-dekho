import React from 'react';
import { IPORecord } from '../types/ipo';
import { useTheme } from '../context/ThemeContext';
import { formatIndianCurrency } from '../services/financialMathEngine';
import { Radio } from 'lucide-react';

interface MarketOverviewStripProps {
  ipos: IPORecord[];
  scalar: number;
  unitLabel: string;
}

export const MarketOverviewStrip: React.FC<MarketOverviewStripProps> = ({ ipos, scalar, unitLabel }) => {
  const { isDark } = useTheme();
  const totalRaised = ipos.reduce((sum, item) => sum + (item.issue.totalIssueSizeCr || 0), 0);
  const openCount = ipos.filter((i) => i.issue.status === 'OPEN').length;
  const upcomingCount = ipos.filter((i) => i.issue.status === 'UPCOMING').length;
  const listedCount = ipos.filter((i) => i.issue.status === 'LISTED').length;
  const awaitingListingCount = ipos.filter(
    (i) => i.issue.status === 'CLOSED' || i.issue.status === 'ALLOTMENT_OUT'
  ).length;
  const closedAndListedCount = listedCount + awaitingListingCount;

  return (
    <div
      className={`border-b px-5 sm:px-6 lg:px-8 py-3 text-xs transition ${
        isDark
          ? 'bg-gradient-to-r from-[#541A2E]/90 via-[#242F49]/95 to-[#161E2F]/95 border-[#384358]'
          : 'bg-gradient-to-r from-[#FFF0EA] via-[#FDF7F4] to-[#F4EFEF] border-[#E9DCD6] text-[#161E2F]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* Metric Strip */}
        <div className="flex flex-wrap items-center gap-4 sm:gap-5">
          <div className="flex items-center gap-2">
            <span className="flex h-2 w-2 rounded-full bg-[#FFA586] animate-ping" />
            <span className={`font-mono text-[11px] uppercase ${isDark ? 'text-[#FFA586]/80' : 'text-[#541A2E]'}`}>
              Market Sentiment:
            </span>
            <span className={`font-bold font-mono text-[11px] ${isDark ? 'text-[#FFA586]' : 'text-[#B51A2B]'}`}>
              ROBUST DEMAND
            </span>
          </div>

          <div className={`pl-4 border-l ${isDark ? 'border-[#384358]' : 'border-[#DFCEC7]'}`}>
            <span className={`text-[11px] ${isDark ? 'text-slate-300/80' : 'text-[#384358]'}`}>Capital Mobilised:</span>{' '}
            <strong className={`font-mono tabular-nums ${isDark ? 'text-white' : 'text-[#161E2F]'}`}>
              {formatIndianCurrency(totalRaised * scalar, unitLabel)}
            </strong>
          </div>

          <div className={`pl-4 border-l hidden sm:block ${isDark ? 'border-[#384358]' : 'border-[#DFCEC7]'}`}>
            <span className={`text-[11px] ${isDark ? 'text-slate-300/80' : 'text-[#384358]'}`}>Upcoming Pipeline:</span>{' '}
            <strong className={`font-mono tabular-nums ${isDark ? 'text-[#FFA586]' : 'text-[#B51A2B]'}`}>
              {upcomingCount} Issues
            </strong>
          </div>

          <div className={`pl-4 border-l hidden md:block ${isDark ? 'border-[#384358]' : 'border-[#DFCEC7]'}`}>
            <span className={`text-[11px] ${isDark ? 'text-slate-300/80' : 'text-[#384358]'}`}>Closed &amp; Listed:</span>{' '}
            <strong className="text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
              {closedAndListedCount} Issues
            </strong>
            <span className={`ml-1.5 font-mono text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              ({listedCount} Listed • {awaitingListingCount} Awaiting Listing)
            </span>
          </div>

          <div className={`pl-4 border-l hidden lg:block ${isDark ? 'border-[#384358]' : 'border-[#DFCEC7]'}`}>
            <span className={`text-[11px] ${isDark ? 'text-slate-300/80' : 'text-[#384358]'}`}>Active / Open:</span>{' '}
            <strong className={`font-mono tabular-nums ${isDark ? 'text-[#FFA586]' : 'text-[#541A2E]'}`}>
              {openCount}
            </strong>
          </div>
        </div>

        {/* Live Exchange Status Indicator */}
        <div className={`flex items-center gap-2 font-mono text-[11px] ${isDark ? 'text-slate-300/80' : 'text-[#384358]'}`}>
          <Radio className="h-3.5 w-3.5 text-[#FFA586] animate-pulse" />
          <span>
            NSE / BSE Primary Market Feed:{' '}
            <strong className={isDark ? 'text-[#FFA586]' : 'text-[#B51A2B]'}>ONLINE</strong>
          </span>
        </div>
      </div>
    </div>
  );
};
