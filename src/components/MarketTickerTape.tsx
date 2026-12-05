import React from 'react';
import { IPORecord } from '../types/ipo';
import { formatDebutReturnPct } from '../types/admin';
import { useTheme } from '../context/ThemeContext';
import { TrendingUp, TrendingDown } from 'lucide-react';

interface MarketTickerTapeProps {
  ipos: IPORecord[];
  onSelectIPO: (ipo: IPORecord) => void;
  selectedIPO: IPORecord | null;
}

export const MarketTickerTape: React.FC<MarketTickerTapeProps> = ({
  ipos,
  onSelectIPO,
  selectedIPO,
}) => {
  const { isDark } = useTheme();

  // Stream all active, recent listings, and dynamically ingested stocks
  const tickerItems = ipos;

  return (
    <div
      className={`border-b overflow-x-auto no-scrollbar py-1.5 px-4 text-xs font-mono transition-colors ${
        isDark
          ? 'bg-[#161E2F] border-[#384358] text-slate-200'
          : 'bg-[#161E2F] border-[#242F49] text-slate-200'
      }`}
    >
      <div className="flex items-center space-x-6 min-w-max">
        {/* Market Badge */}
        <div className="flex items-center gap-1.5 pr-3 border-r border-[#384358] font-bold text-[11px] text-[#FFA586]">
          <span className="flex h-2 w-2 rounded-full bg-[#B51A2B] animate-ping" />
          <span>NSE/BSE LIVE</span>
        </div>

        {/* Stock Items */}
        {tickerItems.map((item) => {
          const lq = item.liveQuote;
          const isSelected = selectedIPO?.company.cin === item.company.cin;
          const cmp = lq ? lq.cmp : item.issue.priceBandHigh;
          const chg = lq ? lq.change : 0;
          const chgPct = lq ? lq.changePct : 0;
          const isPos = chg >= 0;
          const isListed = item.issue.status === 'LISTED';

          return (
            <button
              key={item.company.cin}
              onClick={() => onSelectIPO(item)}
              title={
                isListed && lq
                  ? `${item.company.name} • ${lq.exchangeName || 'NSE/BSE'} (${lq.exchangeSymbol || item.company.ticker || ''}) • ${lq.lastUpdated}`
                  : item.company.name
              }
              className={`flex items-center gap-2 px-2.5 py-1 rounded transition text-left group ${
                isSelected
                  ? 'bg-[#541A2E] border border-[#FFA586]/60 text-white'
                  : 'hover:bg-[#242F49]'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <span className="font-bold tracking-tight text-white group-hover:text-[#FFA586] transition">
                  {item.company.ticker || item.company.name.split(' ')[0]}
                </span>
                {isListed && lq?.exchangeName && (
                  <span className="text-[9px] px-1 rounded bg-[#242F49] text-[#FFA586]/90 border border-[#384358]">
                    {lq.exchangeName}
                  </span>
                )}
                <span className="text-[10px] text-slate-300 tabular-nums">
                  {isListed
                    ? '₹' + cmp.toFixed(2)
                    : item.issue.isPriceBandTba || item.issue.priceBandHigh <= 0
                    ? 'TBA'
                    : item.issue.status === 'CLOSED' || item.issue.status === 'ALLOTMENT_OUT'
                    ? '₹' + item.issue.priceBandHigh
                    : '₹' + item.issue.priceBandHigh + ' (Band)'}
                </span>
              </div>

              {isListed ? (
                <div
                  className={`flex items-center gap-0.5 text-[10px] font-bold tabular-nums ${
                    isPos ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {isPos ? (
                    <TrendingUp className="h-3 w-3" />
                  ) : (
                    <TrendingDown className="h-3 w-3" />
                  )}
                  <span>
                    {isPos ? '+' : ''}
                    {chgPct.toFixed(2)}%
                  </span>
                </div>
              ) : (
                <span
                  className={`text-[9px] px-1.5 py-0.2 rounded border ${
                    item.issue.status === 'OPEN'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                      : item.issue.status === 'CLOSED'
                      ? 'bg-purple-500/20 text-purple-300 border-purple-500/30'
                      : item.issue.status === 'ALLOTMENT_OUT'
                      ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30'
                      : item.issue.status === 'DEFERRED' || item.issue.status === 'WITHDRAWN'
                      ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                  }`}
                >
                  {item.issue.status === 'ALLOTMENT_OUT' ? 'ALLOTMENT' : item.issue.status}
                </span>
              )}

              {lq && lq.listingReturnPct !== 0 && (
                <span className="text-[9px] text-slate-400 hidden sm:inline tabular-nums">
                  (IPO: {formatDebutReturnPct(lq.listingReturnPct)})
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
