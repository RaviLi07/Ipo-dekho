import React, { useState, useEffect, useCallback, useRef } from 'react';
import { IPORecord, LiveStockQuote } from '../types/ipo';
import { useTheme } from '../context/ThemeContext';
import { usePriceAlerts } from '../context/PriceAlertContext';
import { formatIndianCurrency } from '../services/financialMathEngine';
import {
  TrendingUp,
  TrendingDown,
  Activity,
  RefreshCw,
  Globe,
  Radio,
  ExternalLink,
  Zap,
  Bell,
  BellRing,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';

interface LiveStockTrackerProps {
  ipo: IPORecord;
  scalar: number;
  unitLabel: string;
  onQuoteUpdate?: (cin: string, quote: LiveStockQuote) => void;
}

type TimeframeKey = '1D' | '5D' | '1M' | '6M' | '1Y';

const TIMEFRAME_LABELS: Record<TimeframeKey, string> = {
  '1D': 'Intraday Trading Session',
  '5D': '5-Day Exchange Trend',
  '1M': '1-Month Price History',
  '6M': '6-Month Price History',
  '1Y': '1-Year Price History',
};

export const LiveStockTracker: React.FC<LiveStockTrackerProps> = ({
  ipo,
  scalar,
  unitLabel,
  onQuoteUpdate,
}) => {
  const { isDark } = useTheme();
  const { openAlertModal, getAlertsForCin, removeAlert, rearmAlert } = usePriceAlerts();
  const [timeframe, setTimeframe] = useState<TimeframeKey>('1D');
  const [liveData, setLiveData] = useState<LiveStockQuote | null>(ipo.liveQuote || null);
  const [isAutoRefresh, setIsAutoRefresh] = useState<boolean>(true);
  const [isRefreshingQuote, setIsRefreshingQuote] = useState<boolean>(false);
  const [tickFlash, setTickFlash] = useState<'up' | 'down' | null>(null);
  const [webIntelligenceLoading, setWebIntelligenceLoading] = useState(false);
  const [webIntelligence, setWebIntelligence] = useState<{
    text: string;
    sources: { title: string; uri: string }[];
  } | null>(null);

  const lastCmpRef = useRef<number | null>(ipo.liveQuote?.cmp ?? null);

  const basePrice = ipo.liveQuote?.cmp || ipo.issue.priceBandHigh;
  const issuePrice = ipo.issue.priceBandHigh;
  const isListed = ipo.issue.status === 'LISTED';

  // Fetch real live NSE / BSE exchange quote & chart data from backend
  const fetchRealExchangeQuote = useCallback(
    async (tf: TimeframeKey, forceRefresh = false) => {
      if (!isListed) return;
      setIsRefreshingQuote(true);
      try {
        const params = new URLSearchParams({
          cin: ipo.company.cin,
          ticker: ipo.company.ticker || '',
          name: ipo.company.name,
          exchange: ipo.issue.exchange,
          bseCode: ipo.issue.bseCode || '',
          timeframe: tf,
          issuePrice: String(issuePrice || 0),
          postIssueSharesCr: String(ipo.issue.postIssueSharesCr || 0),
        });
        if (forceRefresh) params.set('refresh', '1');

        const url = `/api/v1/quotes/stock?${params.toString()}`;
        let res: Response;
        try {
          res = await fetch(url, { cache: 'no-store' });
        } catch {
          await new Promise((resolve) => setTimeout(resolve, 1500));
          res = await fetch(url, { cache: 'no-store' });
        }
        if (!res.ok) return;
        const payload = await res.json();
        if (!payload?.success || !payload.data) return;

        const fresh: LiveStockQuote = payload.data;
        const prevCmp = lastCmpRef.current;
        if (prevCmp !== null && fresh.cmp !== prevCmp) {
          setTickFlash(fresh.cmp > prevCmp ? 'up' : 'down');
          setTimeout(() => setTickFlash(null), 900);
        }
        lastCmpRef.current = fresh.cmp;
        setLiveData(fresh);

        if (tf === '1D' && onQuoteUpdate) {
          onQuoteUpdate(ipo.company.cin, fresh);
        }
      } catch {
        console.warn('Live NSE/BSE quote refresh temporarily unavailable; keeping last known quote.');
      } finally {
        setIsRefreshingQuote(false);
      }
    },
    [
      isListed,
      ipo.company.cin,
      ipo.company.ticker,
      ipo.company.name,
      ipo.issue.exchange,
      ipo.issue.bseCode,
      ipo.issue.postIssueSharesCr,
      issuePrice,
      onQuoteUpdate,
    ]
  );

  // Sync baseline quote when switching stocks
  useEffect(() => {
    setWebIntelligence(null);
    setTimeframe('1D');
    if (ipo.liveQuote) {
      lastCmpRef.current = ipo.liveQuote.cmp;
      setLiveData(ipo.liveQuote);
    } else {
      const fallbackCmp = basePrice;
      lastCmpRef.current = fallbackCmp;
      setLiveData({
        cmp: Number(fallbackCmp.toFixed(2)),
        change: 0,
        changePct: 0,
        open: Number(fallbackCmp.toFixed(2)),
        dayHigh: Number(fallbackCmp.toFixed(2)),
        dayLow: Number(fallbackCmp.toFixed(2)),
        previousClose: Number(fallbackCmp.toFixed(2)),
        week52High: Number(fallbackCmp.toFixed(2)),
        week52Low: Number(fallbackCmp.toFixed(2)),
        volumeShares: 0,
        turnoverCr: 0,
        vwap: Number(fallbackCmp.toFixed(2)),
        marketCapCr: Number((fallbackCmp * ipo.issue.postIssueSharesCr).toFixed(2)),
        listingPrice: fallbackCmp,
        listingReturnPct: 0,
        exchangeName: ipo.issue.exchange.toUpperCase().includes('BSE') && !ipo.issue.exchange.toUpperCase().includes('NSE') ? 'BSE' : 'NSE',
        exchangeSymbol: ipo.company.ticker || '',
        lastUpdated: isListed ? 'Fetching live exchange quote...' : 'Pre-Listing Primary Issue',
        isSimulatedLive: true,
        intradaySeries: [
          { time: '09:15', price: fallbackCmp, volume: 0 },
          { time: '15:30', price: fallbackCmp, volume: 0 },
        ],
      });
    }
  }, [ipo.company.cin]);

  // Keep local state updated if parent receives a fresh 1D batch quote
  useEffect(() => {
    if (timeframe === '1D' && ipo.liveQuote && !ipo.liveQuote.isSimulatedLive) {
      lastCmpRef.current = ipo.liveQuote.cmp;
      setLiveData(ipo.liveQuote);
    }
  }, [ipo.liveQuote, timeframe]);

  // Fetch server-cached live quote on stock/timeframe change & refresh every 5 min (SSE pushes live ticks in between)
  useEffect(() => {
    if (!isListed) return;
    void fetchRealExchangeQuote(timeframe, false);

    if (!isAutoRefresh) return;
    const interval = setInterval(() => {
      void fetchRealExchangeQuote(timeframe, false);
    }, 300_000);

    return () => clearInterval(interval);
  }, [isListed, timeframe, isAutoRefresh, fetchRealExchangeQuote]);

  // Fetch real-time web intelligence using Gemini + Google Search Grounding
  const fetchLiveWebIntelligence = async () => {
    setWebIntelligenceLoading(true);
    try {
      const res = await fetch('/api/v1/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cin: ipo.company.cin,
          message: `Provide the latest live stock market performance, current trading price trends on NSE/BSE, 52-week range, and any major news or announcements in the last few weeks for ${ipo.company.name} (${ipo.company.ticker || ''}). Include specific numbers and listing return comparison.`,
          enableSearchGrounding: true,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setWebIntelligence({
          text: data.answer,
          sources: data.groundingSources || [],
        });
      } else {
        setWebIntelligence({
          text: data.error || 'Unable to retrieve live web intelligence at the moment.',
          sources: [],
        });
      }
    } catch (err) {
      console.error('Failed to fetch live web intelligence:', err);
      setWebIntelligence({
        text: 'Network error while retrieving live Google Search grounding data.',
        sources: [],
      });
    } finally {
      setWebIntelligenceLoading(false);
    }
  };

  if (!liveData) return null;

  const isPositive = liveData.change >= 0;
  const stockAlerts = getAlertsForCin(ipo.company.cin);
  const activeStockAlerts = stockAlerts.filter((a) => a.status === 'ACTIVE');
  const triggeredStockAlerts = stockAlerts.filter((a) => a.status === 'TRIGGERED');
  const exchangeLabel = liveData.exchangeName || (ipo.issue.exchange.toUpperCase().includes('SME') ? 'NSE SME' : ipo.issue.exchange.toUpperCase().includes('BSE') && !ipo.issue.exchange.toUpperCase().includes('NSE') ? 'BSE' : 'NSE');
  const displaySymbol = liveData.exchangeSymbol || ipo.company.ticker || 'MAINBOARD';
  const rangeSpan = Math.max(0.01, liveData.week52High - liveData.week52Low);
  const rangePositionPct = Math.min(
    100,
    Math.max(0, ((liveData.cmp - liveData.week52Low) / rangeSpan) * 100)
  );

  return (
    <div
      className={`rounded-xl border p-4 sm:p-5 transition-all shadow-sm ${
        isDark
          ? 'bg-gradient-to-b from-slate-900 to-slate-900/90 border-slate-800'
          : 'bg-gradient-to-b from-white to-slate-50/70 border-slate-200'
      }`}
    >
      {/* Top Bar: Exchange Feed Status & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-700/40 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-blue-600/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
            <Radio className={`h-3 w-3 ${isListed ? 'animate-pulse text-emerald-500' : 'text-amber-500'}`} />
            <span>{exchangeLabel}: {displaySymbol}</span>
          </div>

          <span
            className={`text-xs font-mono px-2 py-0.5 rounded border ${
              isListed
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30'
            }`}
          >
            {isListed
              ? liveData.isSimulatedLive
                ? 'LISTED (SYNCING LIVE)'
                : 'LIVE EXCHANGE FEED'
              : 'PRIMARY MARKET BIDDING'}
          </span>

          <span className={`text-[11px] font-mono hidden md:inline ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {liveData.lastUpdated}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isListed && (
            <>
              <button
                onClick={() => void fetchRealExchangeQuote(timeframe, true)}
                disabled={isRefreshingQuote}
                className={`flex items-center gap-1 text-[11px] font-mono px-2.5 py-1 rounded transition border ${
                  isDark
                    ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                    : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                }`}
                title="Fetch latest live price from NSE/BSE"
              >
                <RefreshCw className={`h-3 w-3 ${isRefreshingQuote ? 'animate-spin text-blue-500' : ''}`} />
                <span>{isRefreshingQuote ? 'Updating...' : 'Refresh Live'}</span>
              </button>

              <button
                onClick={() => openAlertModal(ipo, 'CREATE')}
                className={`flex items-center gap-1.5 text-[11px] font-mono font-semibold px-2.5 py-1 rounded transition border ${
                  triggeredStockAlerts.length > 0
                    ? isDark
                      ? 'bg-amber-950/60 hover:bg-amber-900/70 text-amber-300 border-amber-600'
                      : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-400'
                    : isDark
                    ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/40'
                    : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                }`}
                title="Set target entry or exit price alert for this listed stock"
              >
                {triggeredStockAlerts.length > 0 ? (
                  <BellRing className="h-3 w-3 text-amber-500 animate-pulse" />
                ) : (
                  <Bell className="h-3 w-3 text-amber-500" />
                )}
                <span>Set Price Alert</span>
                {stockAlerts.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-amber-500 text-slate-950 font-bold">
                    {stockAlerts.length}
                  </span>
                )}
              </button>

              <button
                onClick={() => setIsAutoRefresh(!isAutoRefresh)}
                className={`flex items-center gap-1 text-[11px] font-mono px-2.5 py-1 rounded transition border ${
                  isAutoRefresh
                    ? isDark
                      ? 'bg-emerald-950/40 text-emerald-300 border-emerald-800'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : isDark
                    ? 'bg-slate-800 text-slate-400 border-slate-700'
                    : 'bg-slate-100 text-slate-500 border-slate-300'
                }`}
                title="Toggle 30-second live NSE/BSE auto-refresh"
              >
                <Zap className={`h-3 w-3 ${isAutoRefresh ? 'text-emerald-500 animate-pulse' : ''}`} />
                <span>{isAutoRefresh ? 'Auto: 30s' : 'Auto: Off'}</span>
              </button>
            </>
          )}

          <button
            onClick={fetchLiveWebIntelligence}
            disabled={webIntelligenceLoading}
            className={`flex items-center gap-1 text-[11px] font-mono px-2.5 py-1 rounded transition border ${
              isDark
                ? 'bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border-blue-500/40'
                : 'bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200'
            }`}
          >
            <Globe className={`h-3 w-3 ${webIntelligenceLoading ? 'animate-spin' : 'text-blue-500'}`} />
            <span>{webIntelligenceLoading ? 'Grounding...' : 'Live Web Intel (Google Search)'}</span>
          </button>
        </div>
      </div>

      {/* Main Stock Price & Return Display */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-4">
        {/* Left Column: Big Price, Gain/Loss & Return Metrics */}
        <div className="lg:col-span-5 space-y-4">
          <div>
            <span className={`text-[11px] uppercase tracking-wider font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {isListed ? `Current Market Price (${exchangeLabel})` : 'Indicative Issue Band Upper Price'}
            </span>
            <div className="flex items-baseline gap-3 mt-1">
              <span
                className={`text-3xl sm:text-4xl font-extrabold font-mono tracking-tight transition-colors duration-300 ${
                  tickFlash === 'up'
                    ? 'text-emerald-500 dark:text-emerald-400 scale-105'
                    : tickFlash === 'down'
                    ? 'text-rose-500 dark:text-rose-400 scale-105'
                    : isDark
                    ? 'text-white'
                    : 'text-slate-900'
                }`}
              >
                {!isListed && liveData.cmp <= 0
                  ? 'TBA'
                  : `₹${liveData.cmp.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
              </span>

              {(isListed || liveData.cmp > 0) && (
                <div
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-mono font-bold ${
                    isPositive
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30'
                  }`}
                >
                  {isPositive ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
                  <span>
                    {isPositive ? '+' : '-'}
                    ₹{Math.abs(liveData.change).toFixed(2)} ({isPositive ? '+' : ''}
                    {liveData.changePct.toFixed(2)}%)
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Listing Gain / Return Summary Card */}
          <div
            className={`p-3 rounded-lg border flex items-center justify-between gap-3 text-xs ${
              isDark ? 'bg-slate-800/70 border-slate-700/70' : 'bg-slate-100/80 border-slate-200'
            }`}
          >
            <div>
              <span className={`text-[10px] uppercase font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Issue Price vs CMP
              </span>
              <span className={`font-mono font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                {issuePrice > 0 ? `Allotment: ₹${issuePrice.toFixed(2)}` : 'Price Band: TBA'}
              </span>
            </div>

            <div className="text-right">
              <span className={`text-[10px] uppercase font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Net Return Since Allotment
              </span>
              <span
                className={`font-mono font-bold text-sm ${
                  !isListed && issuePrice <= 0
                    ? isDark ? 'text-slate-400' : 'text-slate-500'
                    : liveData.listingReturnPct >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {!isListed && issuePrice <= 0
                  ? 'Pre-Listing (TBA)'
                  : `${liveData.listingReturnPct >= 0 ? '+' : ''}${liveData.listingReturnPct.toFixed(2)}%`}
              </span>
            </div>
          </div>

          {/* 52-Week High & Low Range Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] font-mono">
              <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>
                52W L: <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{liveData.week52Low > 0 ? `₹${liveData.week52Low.toFixed(2)}` : 'TBA'}</strong>
              </span>
              <span className="text-[10px] uppercase text-blue-500 font-semibold">52-Week Range</span>
              <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>
                52W H: <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{liveData.week52High > 0 ? `₹${liveData.week52High.toFixed(2)}` : 'TBA'}</strong>
              </span>
            </div>

            <div className="relative h-2 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="absolute top-0 bottom-0 left-0 bg-gradient-to-r from-blue-500 via-indigo-500 to-emerald-500 rounded-full"
                style={{ width: `${liveData.week52High > 0 ? rangePositionPct : 0}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] font-mono text-slate-500">
              <span>Day Low: {liveData.dayLow > 0 ? `₹${liveData.dayLow.toFixed(2)}` : 'TBA'}</span>
              <span>Prev Close: {liveData.previousClose > 0 ? `₹${liveData.previousClose.toFixed(2)}` : 'TBA'}</span>
              <span>Day High: {liveData.dayHigh > 0 ? `₹${liveData.dayHigh.toFixed(2)}` : 'TBA'}</span>
            </div>
          </div>

          {/* Key Trading Stats Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs pt-1">
            <div className={`p-2 rounded border ${isDark ? 'bg-slate-800/40 border-slate-700/50' : 'bg-slate-50 border-slate-200'}`}>
              <span className={`text-[10px] block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Volume</span>
              <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                {liveData.volumeShares > 0 ? (
                  `${(liveData.volumeShares / 100000).toFixed(2)} L`
                ) : (
                  <span className="text-[10px] font-sans font-normal text-slate-400">N/A (Awaiting Exchange Feed)</span>
                )}
              </span>
            </div>
            <div className={`p-2 rounded border ${isDark ? 'bg-slate-800/40 border-slate-700/50' : 'bg-slate-50 border-slate-200'}`}>
              <span className={`text-[10px] block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Turnover</span>
              <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                {liveData.turnoverCr > 0 ? (
                  formatIndianCurrency(liveData.turnoverCr, 'Cr')
                ) : (
                  <span className="text-[10px] font-sans font-normal text-slate-400">N/A (Awaiting Exchange Feed)</span>
                )}
              </span>
            </div>
            <div className={`p-2 rounded border ${isDark ? 'bg-slate-800/40 border-slate-700/50' : 'bg-slate-50 border-slate-200'}`}>
              <span className={`text-[10px] block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>VWAP</span>
              <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                {liveData.vwap > 0 ? (
                  `₹${liveData.vwap.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                ) : (
                  <span className="text-[10px] font-sans font-normal text-slate-400">N/A (Awaiting Exchange Feed)</span>
                )}
              </span>
            </div>
            <div className={`p-2 rounded border ${isDark ? 'bg-slate-800/40 border-slate-700/50' : 'bg-slate-50 border-slate-200'}`}>
              <span className={`text-[10px] block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Market Cap</span>
              <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                {liveData.marketCapCr > 0 ? (
                  formatIndianCurrency(liveData.marketCapCr * scalar, unitLabel)
                ) : (
                  <span className="text-[10px] font-sans font-normal text-slate-400">N/A (Awaiting Exchange Feed)</span>
                )}
              </span>
            </div>
          </div>
        </div>

        {/* Right Column: Live Exchange Price Trend Chart */}
        <div className="lg:col-span-7 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className={`text-xs font-semibold flex items-center gap-1.5 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
              <Activity className="h-3.5 w-3.5 text-blue-500" />
              {TIMEFRAME_LABELS[timeframe]} ({exchangeLabel})
            </span>

            {/* Timeframe selector */}
            <div className="flex rounded border border-slate-300 dark:border-slate-700 p-0.5 text-[10px] font-mono">
              {(['1D', '5D', '1M', '6M', '1Y'] as const).map((tf) => (
                <button
                  key={tf}
                  onClick={() => setTimeframe(tf)}
                  className={`px-2 py-0.5 rounded transition ${
                    timeframe === tf
                      ? 'bg-blue-600 text-white font-bold'
                      : isDark
                      ? 'text-slate-400 hover:text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>

          {/* Area Chart */}
          <div className="h-44 sm:h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={liveData.intradaySeries} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="stockColor" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={isPositive ? '#10b981' : '#f43f5e'} stopOpacity={0.4} />
                    <stop offset="95%" stopColor={isPositive ? '#10b981' : '#f43f5e'} stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="time" tick={{ fontSize: 10 }} stroke={isDark ? '#64748b' : '#94a3b8'} />
                <YAxis
                  domain={['auto', 'auto']}
                  tick={{ fontSize: 10 }}
                  stroke={isDark ? '#64748b' : '#94a3b8'}
                  tickFormatter={(val) => `₹${val}`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? '#0f172a' : '#ffffff',
                    borderColor: isDark ? '#334155' : '#e2e8f0',
                    fontSize: '11px',
                    borderRadius: '8px',
                  }}
                  formatter={(value: any) => [`₹${Number(value).toFixed(2)}`, 'Price']}
                />
                <Area
                  type="monotone"
                  dataKey="price"
                  stroke={isPositive ? '#10b981' : '#f43f5e'}
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#stockColor)"
                />
                {activeStockAlerts.map((alert) => (
                  <ReferenceLine
                    key={alert.id}
                    y={alert.targetPrice}
                    stroke={alert.alertType === 'ENTRY' ? '#10b981' : '#f59e0b'}
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                    label={{
                      value: `${alert.alertType === 'ENTRY' ? 'Entry' : 'Exit'} ₹${alert.targetPrice.toFixed(0)}`,
                      position: 'insideTopRight',
                      fill: alert.alertType === 'ENTRY' ? '#10b981' : '#f59e0b',
                      fontSize: 10,
                      fontWeight: 700,
                    }}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Stock-Specific Active & Triggered Price Alerts Strip */}
      {isListed && stockAlerts.length > 0 && (
        <div
          className={`mt-4 pt-3 border-t flex flex-wrap items-center gap-2 ${
            isDark ? 'border-slate-800' : 'border-slate-200'
          }`}
        >
          <span className={`text-[10px] font-mono uppercase font-bold tracking-wider flex items-center gap-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            <Bell className="h-3 w-3 text-amber-500" />
            Price Targets:
          </span>

          {stockAlerts.map((alert) => {
            const isTriggered = alert.status === 'TRIGGERED';
            return (
              <div
                key={alert.id}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono tabular-nums ${
                  isTriggered
                    ? isDark
                      ? 'bg-amber-950/50 border-amber-600/80 text-amber-300'
                      : 'bg-amber-50 border-amber-400 text-amber-800'
                    : alert.alertType === 'ENTRY'
                    ? isDark
                      ? 'bg-emerald-950/35 border-emerald-800/70 text-emerald-300'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : isDark
                    ? 'bg-slate-800/70 border-slate-700 text-amber-300'
                    : 'bg-slate-100 border-slate-300 text-amber-800'
                }`}
              >
                <span className="font-bold">
                  {alert.alertType} {isTriggered ? 'HIT' : alert.condition === 'ABOVE_OR_EQUAL' ? '≥' : '≤'} ₹{alert.targetPrice.toFixed(2)}
                </span>
                {alert.note && (
                  <span className={`hidden sm:inline text-[10px] max-w-[140px] truncate ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    • {alert.note}
                  </span>
                )}
                {isTriggered && (
                  <button
                    type="button"
                    onClick={() => rearmAlert(alert.id)}
                    className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10"
                    title="Re-arm price alert"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => removeAlert(alert.id)}
                  className="p-0.5 rounded hover:text-rose-500"
                  title="Remove price alert"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Web Intelligence Dropdown if fetched */}
      {webIntelligence && (
        <div
          className={`mt-4 p-4 rounded-xl border text-xs space-y-2 animate-in fade-in transition ${
            isDark ? 'bg-slate-950/80 border-blue-900/40 text-slate-200' : 'bg-blue-50/60 border-blue-200 text-slate-800'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="font-bold flex items-center gap-1.5 text-blue-600 dark:text-blue-400 font-mono text-[11px] uppercase">
              <Globe className="h-3.5 w-3.5" />
              Real-Time Search Grounded Intelligence
            </span>
            <button
              onClick={() => setWebIntelligence(null)}
              className="text-[10px] text-slate-400 hover:text-slate-600"
            >
              Dismiss
            </button>
          </div>
          <p className="leading-relaxed whitespace-pre-line font-sans">{webIntelligence.text}</p>
          {webIntelligence.sources.length > 0 && (
            <div className="pt-2 border-t border-slate-700/30 flex flex-wrap gap-2 items-center">
              <span className="text-[10px] uppercase font-mono text-slate-400">Cited Web Sources:</span>
              {webIntelligence.sources.slice(0, 4).map((src, i) => (
                <a
                  key={i}
                  href={src.uri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 transition"
                >
                  <span>{src.title}</span>
                  <ExternalLink className="h-2.5 w-2.5" />
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
