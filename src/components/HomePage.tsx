import React, { useState, useRef, useEffect } from 'react';
import { IPORecord } from '../types/ipo';
import { useTheme } from '../context/ThemeContext';
import { usePriceAlerts } from '../context/PriceAlertContext';
import { INDIAN_STOCK_MASTER_DIRECTORY, StockMasterItem } from '../data/indianStockMasterIndex';
import { hydrateStockRecord } from '../services/stockHydrator';
import {
  Building2,
  Layers,
  Award,
  ChevronRight,
  Search,
  Globe2,
  ListFilter,
  Clock,
  Bell,
  BellRing,
  RefreshCw,
  Sparkles,
  Zap,
  Loader2,
  AlertTriangle,
} from 'lucide-react';
import { getCurrentISTClock, getIndianMarketSessionStatus, getLiveCountdownLabel } from '../services/ipoLifecycleEngine';
import {
  formatBrlmDisplay,
  formatGmpContextLabel,
  formatIndianCurrency,
  getValuationMultipleSummary,
  isGmpQuoteAvailable,
} from '../services/financialMathEngine';
import { SentimentIndexPopover } from './SentimentIndexPopover';
import { trackModelInteraction, trackSearchAndFilter } from '../services/telemetryTracker';
import type { LiveCellDelta } from '../App';

interface HomePageProps {
  ipos: IPORecord[];
  onSelectIPO: (ipo: IPORecord) => void;
  onStockFetched?: (ipo: IPORecord) => void;
  onOpenAllotmentChecker?: (cin: string) => void;
  scalar: number;
  unitLabel: string;
  lastLiveSyncAt?: string;
  isSyncingLive?: boolean;
  syncError?: string | null;
  syncRetryCount?: number;
  nowTick?: number;
  liveDeltaMap?: Record<string, LiveCellDelta>;
  onRefreshLive?: () => void;
}

function formatShortDate(dateStr?: string): string {
  if (!dateStr) return 'TBA';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  const d = new Date(Date.UTC(year, month, day));
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function formatShortSubTime(raw?: string): string {
  if (!raw) return '';
  return raw.replace(/-20\d{2}/g, '').replace(/\s+IST$/i, '').trim();
}

function getBoardCategory(ipo: IPORecord): 'MAINBOARD' | 'SME' {
  if (ipo.issue.boardType) return ipo.issue.boardType;
  const ex = ipo.issue.exchange.toUpperCase();
  return ex.includes('SME') || ex.includes('EMERGE') ? 'SME' : 'MAINBOARD';
}

function getBoardLabel(ipo: IPORecord): string {
  const ex = ipo.issue.exchange.toUpperCase();
  if (ex.includes('NSE') && (ex.includes('SME') || ex.includes('EMERGE'))) return 'NSE SME';
  if (ex.includes('BSE') && ex.includes('SME')) return 'BSE SME';
  if (ex.includes('SME') || ex.includes('EMERGE')) return 'SME';
  return 'Mainboard';
}

export const HomePage: React.FC<HomePageProps> = ({
  ipos,
  onSelectIPO,
  onStockFetched,
  onOpenAllotmentChecker,
  scalar,
  unitLabel,
  lastLiveSyncAt,
  isSyncingLive,
  syncError = null,
  syncRetryCount = 0,
  nowTick,
  liveDeltaMap = {},
  onRefreshLive,
}) => {
  const { isDark } = useTheme();
  const { openAlertModal, getAlertsForCin } = usePriceAlerts();
  const nowDate = nowTick ? new Date(nowTick) : new Date();
  const istClock = getCurrentISTClock(nowDate);
  const marketSession = getIndianMarketSessionStatus(nowDate);
  const lastBoardSearchLogRef = useRef<string>('');

  // Primary View Switcher: Live IPO Board (ipopremium.in layout), Screener Directory, or IPO Dossier Cards
  const [activeMainSection, setActiveMainSection] = useState<'IPO_BOARD' | 'ALL_SCREENER' | 'IPO_DOSSIERS'>(
    'IPO_BOARD'
  );

  // ipopremium.in Live Board Filters
  const [boardStatusFilter, setBoardStatusFilter] = useState<'ALL' | 'OPEN' | 'UPCOMING' | 'CLOSED'>('ALL');
  const [boardTypeFilter, setBoardTypeFilter] = useState<'ALL' | 'MAINBOARD' | 'SME'>('ALL');
  const [boardSearch, setBoardSearch] = useState('');
  const [boardEntriesLimit, setBoardEntriesLimit] = useState<number>(100);

  // Screener Directory Category Filter
  const [screenerCategory, setScreenerCategory] = useState<
    'ALL' | 'NIFTY_50' | 'RECENT_IPO' | 'UPCOMING_IPO' | 'DEFENSE_CAPGOODS' | 'TECH_FINTECH' | 'BANKING'
  >('ALL');
  const [directorySearch, setDirectorySearch] = useState('');

  // Primary IPO Cards Filter
  const [ipoFilter, setIpoFilter] = useState<'ALL' | 'UPCOMING' | 'LISTED'>('ALL');

  // Hero Search & Quick Lookup State
  const [heroQuery, setHeroQuery] = useState('');
  const [heroDropdownOpen, setHeroDropdownOpen] = useState(false);
  const [heroSearchingRemote, setHeroSearchingRemote] = useState(false);
  const [heroError, setHeroError] = useState<string | null>(null);
  const heroSearchContainerRef = useRef<HTMLDivElement>(null);
  const heroSectionRef = useRef<HTMLElement>(null);

  const handleHeroMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const el = heroSectionRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
    el.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
  };

  const handleHeroMouseLeave = () => {
    const el = heroSectionRef.current;
    if (!el) return;
    el.style.setProperty('--spot-x', '78%');
    el.style.setProperty('--spot-y', '22%');
  };

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (heroSearchContainerRef.current && !heroSearchContainerRef.current.contains(e.target as Node)) {
        setHeroDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleSelectMasterStock = (item: StockMasterItem) => {
    const existing = ipos.find(
      (i) =>
        i.company.ticker?.toUpperCase() === item.ticker.toUpperCase() ||
        i.company.cin.toUpperCase() === item.cin.toUpperCase()
    );

    if (existing) {
      onSelectIPO(existing);
    } else {
      const hydrated = hydrateStockRecord(item);
      if (onStockFetched) {
        onStockFetched(hydrated);
      }
      onSelectIPO(hydrated);
    }
  };

  // Filter & deterministically sort Live IPO Board rows (OPEN -> UPCOMING -> CLOSED -> LISTED)
  const boardStatusRank: Record<string, number> = { OPEN: 0, UPCOMING: 1, CLOSED: 2, LISTED: 3 };
  const filteredBoardIPOs = ipos
    .filter((item) => {
      if (boardStatusFilter === 'OPEN' && item.issue.status !== 'OPEN') return false;
      if (boardStatusFilter === 'UPCOMING' && item.issue.status !== 'UPCOMING') return false;
      if (boardStatusFilter === 'CLOSED' && item.issue.status !== 'CLOSED' && item.issue.status !== 'LISTED')
        return false;

      const board = getBoardCategory(item);
      if (boardTypeFilter !== 'ALL' && board !== boardTypeFilter) return false;

      if (boardSearch.trim()) {
        const q = boardSearch.toLowerCase();
        return (
          item.company.name.toLowerCase().includes(q) ||
          item.company.legalName.toLowerCase().includes(q) ||
          (item.company.ticker && item.company.ticker.toLowerCase().includes(q)) ||
          item.issue.registrarName.toLowerCase().includes(q) ||
          item.issue.brlms.some((b) => b.toLowerCase().includes(q))
        );
      }
      return true;
    })
    .sort((a, b) => {
      const rA = boardStatusRank[a.issue.status] ?? 4;
      const rB = boardStatusRank[b.issue.status] ?? 4;
      if (rA !== rB) return rA - rB;
      if (a.issue.status === 'OPEN' || a.issue.status === 'UPCOMING') {
        return (a.issue.biddingStartDate || '9999-12-31').localeCompare(b.issue.biddingStartDate || '9999-12-31');
      }
      return (b.issue.listingDate || '0000-01-01').localeCompare(a.issue.listingDate || '0000-01-01');
    })
    .slice(0, boardEntriesLimit);

  // Synchronize Screener Directory items with live lifecycle-resolved IPO statuses + include newly live-ingested IPOs
  const masterBase = INDIAN_STOCK_MASTER_DIRECTORY.map((item) => {
    const matched = ipos.find(
      (i) =>
        i.company.cin.toUpperCase() === item.cin.toUpperCase() ||
        (i.company.ticker && i.company.ticker.toUpperCase() === item.ticker.toUpperCase())
    );
    if (!matched) return item;
    const liveStatus = matched.issue.status;
    const dynamicCategory: StockMasterItem['category'] =
      liveStatus === 'UPCOMING' || liveStatus === 'OPEN'
        ? 'UPCOMING_IPO'
        : item.category === 'UPCOMING_IPO' && (liveStatus === 'LISTED' || liveStatus === 'CLOSED')
        ? 'RECENT_IPO'
        : item.category;
    return {
      ...item,
      status: liveStatus === 'LISTED' ? ('LISTED' as const) : ('UPCOMING' as const),
      displayStatus: liveStatus,
      category: dynamicCategory,
      cmp: matched.liveQuote?.cmp || item.cmp,
      changePct: matched.liveQuote?.changePct ?? item.changePct,
    };
  });

  const existingMasterKeys = new Set(
    masterBase.flatMap((m) => [m.cin.toUpperCase(), m.ticker.toUpperCase()])
  );
  const liveInjectedMasterExtras: (StockMasterItem & { displayStatus?: string })[] = ipos
    .filter(
      (ipo) =>
        (ipo.issue.status === 'OPEN' || ipo.issue.status === 'UPCOMING' || ipo.issue.status === 'CLOSED') &&
        !existingMasterKeys.has(ipo.company.cin.toUpperCase()) &&
        !(ipo.company.ticker && existingMasterKeys.has(ipo.company.ticker.toUpperCase()))
    )
    .map((ipo) => {
      const upper = ipo.issue.priceBandHigh || 0;
      const gmp = ipo.gmpQuotes[0]?.gmp || 0;
      const gmpPct = upper > 0 ? Number(((gmp / upper) * 100).toFixed(1)) : 0;
      const marketCapCr = ipo.liveQuote?.marketCapCr || Math.round((ipo.issue.totalIssueSizeCr || 200) * 3.5);
      const isTba = !!ipo.issue.isPriceBandTba || upper <= 0;
      return {
        ticker: ipo.company.ticker || ipo.company.cin.slice(0, 10),
        bseCode: ipo.issue.bseCode,
        name: ipo.company.name,
        legalName: ipo.company.legalName,
        cin: ipo.company.cin,
        industry: ipo.company.industry,
        subIndustry: ipo.company.subIndustry,
        category: ipo.issue.status === 'CLOSED' ? 'RECENT_IPO' : 'UPCOMING_IPO',
        marketCapTier: marketCapCr >= 20000 ? 'LARGE_CAP' : marketCapCr >= 5000 ? 'MID_CAP' : 'SMALL_CAP',
        status: ipo.issue.status === 'OPEN' ? 'OPEN' : 'UPCOMING',
        displayStatus: ipo.issue.status,
        exchange: ipo.issue.exchange,
        priceBand: isTba ? 'TBA' : `₹${ipo.issue.priceBandLow} - ₹${upper}`,
        cmp: upper,
        changePct: gmpPct,
        marketCapCr,
        listingDate: ipo.issue.listingDate || 'TBA',
        description: ipo.company.businessSummary,
      };
    });

  const resolvedMasterStocks = [...liveInjectedMasterExtras, ...masterBase];

  // Filter master directory items
  const filteredMasterStocks = resolvedMasterStocks.filter((item) => {
    if (screenerCategory === 'NIFTY_50' && item.category !== 'NIFTY_50') return false;
    if (screenerCategory === 'RECENT_IPO' && item.category !== 'RECENT_IPO') return false;
    if (screenerCategory === 'UPCOMING_IPO' && item.category !== 'UPCOMING_IPO') return false;
    if (
      screenerCategory === 'DEFENSE_CAPGOODS' &&
      !item.industry.toLowerCase().includes('defense') &&
      !item.industry.toLowerCase().includes('capital') &&
      !item.industry.toLowerCase().includes('shipbuilding') &&
      !item.subIndustry.toLowerCase().includes('defense') &&
      !item.subIndustry.toLowerCase().includes('submarines') &&
      !item.subIndustry.toLowerCase().includes('radar')
    )
      return false;
    if (
      screenerCategory === 'TECH_FINTECH' &&
      !item.industry.toLowerCase().includes('technology') &&
      !item.industry.toLowerCase().includes('fintech') &&
      !item.industry.toLowerCase().includes('internet') &&
      !item.industry.toLowerCase().includes('electronic') &&
      !item.subIndustry.toLowerCase().includes('food delivery') &&
      !item.subIndustry.toLowerCase().includes('cloud')
    )
      return false;
    if (
      screenerCategory === 'BANKING' &&
      !item.industry.toLowerCase().includes('banking') &&
      !item.industry.toLowerCase().includes('financial') &&
      !item.subIndustry.toLowerCase().includes('bank') &&
      !item.subIndustry.toLowerCase().includes('lending')
    )
      return false;

    if (directorySearch.trim()) {
      const q = directorySearch.toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        item.legalName.toLowerCase().includes(q) ||
        item.ticker.toLowerCase().includes(q) ||
        (item.bseCode && item.bseCode.includes(q)) ||
        item.industry.toLowerCase().includes(q) ||
        item.subIndustry.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    }

    return true;
  });

  // Filter primary IPO dossier cards
  const filteredIPOs = ipos.filter((item) => {
    if (ipoFilter === 'UPCOMING' && item.issue.status !== 'UPCOMING' && item.issue.status !== 'OPEN') return false;
    if (ipoFilter === 'LISTED' && item.issue.status !== 'LISTED' && item.issue.status !== 'CLOSED') return false;
    return true;
  });

  const openIPOs = ipos.filter((i) => i.issue.status === 'OPEN');
  const upcomingIPOs = ipos.filter((i) => i.issue.status === 'UPCOMING');
  const closedAwaitingIPOs = ipos.filter((i) => i.issue.status === 'CLOSED' || i.issue.status === 'ALLOTMENT_OUT');
  const listedIPOs = ipos.filter((i) => i.issue.status === 'LISTED');

  const openCount = openIPOs.length;
  const upcomingCount = upcomingIPOs.length;
  const closedOrListedCount = closedAwaitingIPOs.length + listedIPOs.length;

  // Hero Autocomplete matches (IPOs + Master Stock Directory)
  const heroSearchTrimmed = heroQuery.trim().toLowerCase();
  const heroMatchedIPOs = heroSearchTrimmed
    ? ipos
        .filter(
          (i) =>
            i.company.name.toLowerCase().includes(heroSearchTrimmed) ||
            i.company.legalName.toLowerCase().includes(heroSearchTrimmed) ||
            (i.company.ticker && i.company.ticker.toLowerCase().includes(heroSearchTrimmed)) ||
            i.company.industry.toLowerCase().includes(heroSearchTrimmed)
        )
        .slice(0, 5)
    : [];
  const heroMatchedMaster = heroSearchTrimmed
    ? resolvedMasterStocks
        .filter(
          (s) =>
            !heroMatchedIPOs.some((ip) => ip.company.cin.toUpperCase() === s.cin.toUpperCase()) &&
            (s.name.toLowerCase().includes(heroSearchTrimmed) ||
              s.ticker.toLowerCase().includes(heroSearchTrimmed) ||
              s.legalName.toLowerCase().includes(heroSearchTrimmed))
        )
        .slice(0, 5)
    : [];

  const handleHeroQuickLookup = (label: string) => {
    const q = label.toLowerCase();
    const matchedIpo = ipos.find(
      (i) =>
        i.company.name.toLowerCase().includes(q) ||
        i.company.legalName.toLowerCase().includes(q) ||
        (i.company.ticker && i.company.ticker.toLowerCase() === q)
    );
    if (matchedIpo) {
      trackSearchAndFilter({ query: label, resultCount: 1, activeFilters: { surface: 'hero_quick_lookup' } });
      onSelectIPO(matchedIpo);
      return;
    }
    const matchedStock = resolvedMasterStocks.find(
      (s) => s.name.toLowerCase().includes(q) || s.ticker.toLowerCase() === q
    );
    if (matchedStock) {
      trackSearchAndFilter({ query: label, resultCount: 1, activeFilters: { surface: 'hero_quick_lookup' } });
      handleSelectMasterStock(matchedStock);
      return;
    }
    setHeroQuery(label);
    setHeroDropdownOpen(true);
  };

  const handleHeroSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = heroQuery.trim();
    if (!q) return;
    setHeroError(null);

    if (heroMatchedIPOs.length > 0) {
      trackSearchAndFilter({ query: q, resultCount: heroMatchedIPOs.length, activeFilters: { surface: 'hero_search' } });
      setHeroDropdownOpen(false);
      onSelectIPO(heroMatchedIPOs[0]);
      return;
    }
    if (heroMatchedMaster.length > 0) {
      trackSearchAndFilter({ query: q, resultCount: heroMatchedMaster.length, activeFilters: { surface: 'hero_search' } });
      setHeroDropdownOpen(false);
      handleSelectMasterStock(heroMatchedMaster[0]);
      return;
    }

    setHeroSearchingRemote(true);
    try {
      const resp = await fetch(`/api/v1/market/lookup?q=${encodeURIComponent(q)}`);
      if (!resp.ok) {
        throw new Error('No matching NSE/BSE company found.');
      }
      const payload = await resp.json();
      const remoteRecord: IPORecord | undefined = payload?.data || payload?.ipo;
      if (remoteRecord) {
        trackSearchAndFilter({ query: q, resultCount: 1, activeFilters: { surface: 'hero_search_remote' } });
        if (onStockFetched) onStockFetched(remoteRecord);
        setHeroDropdownOpen(false);
        onSelectIPO(remoteRecord);
      } else {
        trackSearchAndFilter({ query: q, resultCount: 0, activeFilters: { surface: 'hero_search' } });
        setHeroError(`No NSE/BSE issuer found for "${q}".`);
      }
    } catch {
      trackSearchAndFilter({ query: q, resultCount: 0, activeFilters: { surface: 'hero_search' } });
      setHeroError(`No NSE/BSE issuer found for "${q}". Try another ticker or company name.`);
    } finally {
      setHeroSearchingRemote(false);
    }
  };

  // Debounced telemetry for watchboard table search (captures zero-result queries too)
  useEffect(() => {
    const q = boardSearch.trim();
    if (q.length < 2) return;
    const timer = window.setTimeout(() => {
      const sig = `${q.toLowerCase()}::${filteredBoardIPOs.length}::${boardStatusFilter}::${boardTypeFilter}`;
      if (lastBoardSearchLogRef.current === sig) return;
      lastBoardSearchLogRef.current = sig;
      trackSearchAndFilter({
        query: q,
        resultCount: filteredBoardIPOs.length,
        activeFilters: {
          surface: 'ipo_board',
          status: boardStatusFilter,
          board: boardTypeFilter,
        },
      });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [boardSearch, filteredBoardIPOs.length, boardStatusFilter, boardTypeFilter]);

  const handleStatusFilterChange = (nextStatus: 'ALL' | 'OPEN' | 'UPCOMING' | 'CLOSED') => {
    setBoardStatusFilter(nextStatus);
    trackSearchAndFilter({
      query: boardSearch.trim(),
      resultCount: filteredBoardIPOs.length,
      activeFilters: { surface: 'ipo_board', status: nextStatus, board: boardTypeFilter },
    });
  };

  const handleBoardTypeFilterChange = (nextBoard: 'ALL' | 'MAINBOARD' | 'SME') => {
    setBoardTypeFilter(nextBoard);
    trackSearchAndFilter({
      query: boardSearch.trim(),
      resultCount: filteredBoardIPOs.length,
      activeFilters: { surface: 'ipo_board', status: boardStatusFilter, board: nextBoard },
    });
  };

  const heroQuickLookups = [
    'Watrana Rentals',
    'Mahanadi Coalfields',
    'Jio Platforms',
    'Waaree Energies',
    'Reliance',
    'TCS',
    'HDFC Bank',
    'Zomato',
  ];

  return (
    <div className="space-y-5 pb-10">
      {/* Signature Interactive Sunset-Spotlight Institutional Hero Section */}
      <section
        ref={heroSectionRef}
        onMouseMove={handleHeroMouseMove}
        onMouseLeave={handleHeroMouseLeave}
        aria-label="IPO Dekho Research Terminal Hero"
        className={`hero-spotlight relative rounded-2xl border p-5 sm:p-7 lg:p-8 transition overflow-visible ${
          isDark
            ? 'bg-gradient-to-br from-[#161E2F] via-[#1B2438] to-[#241B29] border-[#384358] shadow-lg'
            : 'bg-gradient-to-br from-white via-[#FFFDFC] to-[#FFF4EE] border-[#EFE0D9] shadow-sm'
        }`}
      >
        {/* Clipped Background Layer: Cursor-Tracking Spotlight + Drifting Aurora Orbs + Top Energy Beam */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-2xl overflow-hidden"
        >
          <div className="energy-beam w-full h-1" />
          <div
            className={`aurora-orb-a absolute -top-24 right-[4%] h-72 w-72 rounded-full blur-3xl ${
              isDark ? 'bg-[#FFA586]/20' : 'bg-[#FFA586]/40'
            }`}
          />
          <div
            className={`aurora-orb-b absolute -bottom-24 left-[52%] h-64 w-64 rounded-full blur-3xl ${
              isDark ? 'bg-[#B51A2B]/24' : 'bg-[#B51A2B]/14'
            }`}
          />
          <div className="hero-spotlight-glow" />
        </div>

        <div className="relative z-10 space-y-5">
          {/* Eyebrow + Display Title + Live Pipeline Summary */}
          <div className="max-w-4xl space-y-3">
            <div className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-mono font-semibold tracking-tight text-[#B51A2B] dark:text-[#FFA586]">
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>Indian Stock Market Equity &amp; IPO Research Terminal</span>
            </div>

            <h1
              className={`font-display text-2xl sm:text-3xl lg:text-[40px] font-extrabold tracking-tight leading-[1.12] ${
                isDark ? 'text-white' : 'text-[#161E2F]'
              }`}
            >
              Live NSE/BSE IPO Tracker, GMP
              <br />
              Watchboard{' '}
              <span className={isDark ? 'text-[#FFA586]' : 'text-[#B51A2B]'}>
                &amp; Institutional RHP Models
              </span>
            </h1>

            <p
              className={`text-xs sm:text-[13.5px] leading-relaxed font-sans ${
                isDark ? 'text-slate-300' : 'text-[#475569]'
              }`}
            >
              Track live open issues{' '}
              {openIPOs.length > 0 && (
                <>
                  (
                  <span className={`font-semibold ${isDark ? 'text-[#FFA586]' : 'text-[#B51A2B]'}`}>
                    {openIPOs
                      .slice(0, 8)
                      .map((i) => i.company.name)
                      .join(', ')}
                  </span>
                  ),{' '}
                </>
              )}
              {upcomingIPOs.length > 0 && (
                <>
                  upcoming issues (
                  <span className={`font-semibold ${isDark ? 'text-amber-200' : 'text-[#541A2E]'}`}>
                    {upcomingIPOs
                      .slice(0, 10)
                      .map((i) => i.company.name)
                      .join(', ')}
                  </span>
                  ),{' '}
                </>
              )}
              {closedAwaitingIPOs.length > 0 && (
                <>
                  awaiting allotment &amp; listing (
                  <span className={`font-semibold ${isDark ? 'text-amber-200' : 'text-[#541A2E]'}`}>
                    {closedAwaitingIPOs
                      .slice(0, 10)
                      .map((i) => i.company.name)
                      .join(', ')}
                  </span>
                  ),{' '}
                </>
              )}
              {listedIPOs.length > 0 && (
                <>
                  recent listings (
                  <span className={`font-semibold ${isDark ? 'text-white' : 'text-[#161E2F]'}`}>
                    {listedIPOs
                      .slice(0, 8)
                      .map((i) => i.company.name)
                      .join(', ')}
                  </span>
                  ),{' '}
                </>
              )}
              and benchmark NSE/BSE equities with 3-year Ind AS statements, DuPont ROE, and downloadable Excel models.
            </p>
          </div>

          {/* Full-Width Search & Quick Lookup Card */}
          <div
            ref={heroSearchContainerRef}
            className={`relative rounded-2xl border p-3.5 sm:p-4 space-y-3 shadow-xs ${
              isDark
                ? 'bg-[#111827]/95 border-[#384358]'
                : 'bg-white/95 border-[#E9DCD6]'
            }`}
          >
            <form onSubmit={handleHeroSearchSubmit} className="relative">
              <div
                className={`flex items-center rounded-xl border px-3 py-1.5 transition focus-within:ring-2 ${
                  isDark
                    ? 'bg-[#0B111E] border-[#384358] focus-within:border-[#FFA586] focus-within:ring-[#FFA586]/20'
                    : 'bg-white border-[#E4D5CE] focus-within:border-[#B51A2B] focus-within:ring-[#B51A2B]/15'
                }`}
              >
                <Search className={`h-4 w-4 shrink-0 mr-2.5 ${isDark ? 'text-slate-400' : 'text-slate-400'}`} />
                <input
                  type="text"
                  value={heroQuery}
                  onFocus={() => setHeroDropdownOpen(true)}
                  onChange={(e) => {
                    setHeroQuery(e.target.value);
                    setHeroError(null);
                    setHeroDropdownOpen(true);
                  }}
                  placeholder="Search any Indian IPO, NSE/BSE ticker, or company (e.g. Watrana, Reliance, TCS, HDFC Bank)..."
                  className={`w-full bg-transparent text-xs sm:text-sm outline-none py-1.5 ${
                    isDark ? 'text-white placeholder:text-slate-500' : 'text-[#161E2F] placeholder:text-slate-400'
                  }`}
                />
                <button
                  type="submit"
                  disabled={heroSearchingRemote}
                  className={`ml-2 shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-60 ${
                    isDark
                      ? 'bg-[#B51A2B] hover:bg-[#9E1625] text-white'
                      : 'bg-[#161E2F] hover:bg-[#242F49] text-white'
                  }`}
                >
                  {heroSearchingRemote ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <span>Search ↵</span>
                  )}
                </button>
              </div>

              {/* Instant Autocomplete Dropdown */}
              {heroDropdownOpen && heroSearchTrimmed.length > 0 && (
                <div
                  className={`absolute left-0 right-0 top-full mt-1.5 z-40 rounded-xl border shadow-xl overflow-hidden max-h-72 overflow-y-auto ${
                    isDark ? 'bg-[#161E2F] border-[#384358]' : 'bg-white border-[#E4D5CE]'
                  }`}
                >
                  {heroMatchedIPOs.length === 0 && heroMatchedMaster.length === 0 ? (
                    <div className={`px-4 py-3 text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      Press <span className="font-mono font-bold">Enter</span> to look up &ldquo;{heroQuery.trim()}&rdquo; across NSE/BSE live market feeds.
                    </div>
                  ) : (
                    <div className={`divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-100'}`}>
                      {heroMatchedIPOs.map((ipoItem) => (
                        <button
                          key={ipoItem.company.cin}
                          type="button"
                          onClick={() => {
                            setHeroDropdownOpen(false);
                            onSelectIPO(ipoItem);
                          }}
                          className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 text-xs transition cursor-pointer ${
                            isDark ? 'hover:bg-slate-800/70' : 'hover:bg-[#FAF5F2]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className={`font-semibold truncate ${isDark ? 'text-white' : 'text-[#161E2F]'}`}>
                              {ipoItem.company.name}
                            </div>
                            <div className={`text-[10.5px] font-mono truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                              {ipoItem.company.ticker || ipoItem.company.cin} · {ipoItem.company.industry}
                            </div>
                          </div>
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
                            {ipoItem.issue.status}
                          </span>
                        </button>
                      ))}
                      {heroMatchedMaster.map((stock) => (
                        <button
                          key={stock.cin}
                          type="button"
                          onClick={() => {
                            setHeroDropdownOpen(false);
                            handleSelectMasterStock(stock);
                          }}
                          className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 text-xs transition cursor-pointer ${
                            isDark ? 'hover:bg-slate-800/70' : 'hover:bg-[#FAF5F2]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className={`font-semibold truncate ${isDark ? 'text-white' : 'text-[#161E2F]'}`}>
                              {stock.name}
                            </div>
                            <div className={`text-[10.5px] font-mono truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                              {stock.ticker} · {stock.industry}
                            </div>
                          </div>
                          <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-slate-500/15 text-slate-600 dark:text-slate-300 shrink-0">
                            NSE/BSE
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </form>

            {heroError && (
              <p className="text-[11px] font-mono text-rose-600 dark:text-rose-400">{heroError}</p>
            )}

            {/* Quick Lookup Chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 text-[10.5px] font-mono font-bold uppercase tracking-wider mr-1 ${
                  isDark ? 'text-[#FFA586]' : 'text-[#B51A2B]'
                }`}
              >
                <Zap className="h-3 w-3" />
                <span>Quick Lookup:</span>
              </span>
              {heroQuickLookups.map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => handleHeroQuickLookup(label)}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-mono font-medium transition cursor-pointer ${
                    isDark
                      ? 'bg-[#1A2438] border-[#384358] text-slate-200 hover:border-[#FFA586] hover:text-white'
                      : 'bg-[#FCF9F7] border-[#E8DBD4] text-[#384358] hover:border-[#B51A2B] hover:text-[#B51A2B]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* 3-Column Bold Status Action Cards (Crimson · Peach · Deep Navy) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Card 1: Open For Bidding (Crimson) */}
            <button
              type="button"
              onClick={() => {
                setActiveMainSection('IPO_BOARD');
                handleStatusFilterChange('OPEN');
              }}
              className="dynamic-card group text-left rounded-xl px-5 py-4 bg-gradient-to-r from-[#B51A2B] to-[#C81E32] hover:from-[#9F1524] hover:to-[#B51A2B] text-white shadow-sm transition flex items-center justify-between cursor-pointer"
            >
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-white/80 font-semibold">
                  Open For Bidding
                </div>
                <div className="font-display text-lg sm:text-xl font-extrabold tracking-tight mt-0.5 tabular-nums">
                  {openCount} Live IPOs
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-white/80 group-hover:translate-x-0.5 transition shrink-0" />
            </button>

            {/* Card 2: Upcoming Pipeline (Warm Peach) */}
            <button
              type="button"
              onClick={() => {
                setActiveMainSection('IPO_BOARD');
                handleStatusFilterChange('UPCOMING');
              }}
              className="dynamic-card group text-left rounded-xl px-5 py-4 bg-gradient-to-r from-[#FFA586] to-[#FFB499] hover:from-[#FF9673] hover:to-[#FFA586] text-[#161E2F] border border-[#F59272]/50 shadow-sm transition flex items-center justify-between cursor-pointer"
            >
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-[#541A2E]/85 font-semibold">
                  Upcoming Pipeline
                </div>
                <div className="font-display text-lg sm:text-xl font-extrabold tracking-tight mt-0.5 tabular-nums">
                  {upcomingCount} Scheduled
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[#541A2E]/80 group-hover:translate-x-0.5 transition shrink-0" />
            </button>

            {/* Card 3: Listed & Closed (Deep Navy) */}
            <button
              type="button"
              onClick={() => {
                setActiveMainSection('IPO_BOARD');
                handleStatusFilterChange('CLOSED');
              }}
              className="dynamic-card group text-left rounded-xl px-5 py-4 bg-gradient-to-r from-[#161E2F] to-[#202B42] hover:from-[#1E2940] hover:to-[#273552] text-white border border-[#2C374C] shadow-sm transition flex items-center justify-between cursor-pointer"
            >
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-slate-300/85 font-semibold">
                  Listed &amp; Closed
                </div>
                <div className="font-display text-lg sm:text-xl font-extrabold tracking-tight mt-0.5 tabular-nums">
                  {closedOrListedCount} Tracked
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[#FFA586] group-hover:translate-x-0.5 transition shrink-0" />
            </button>
          </div>
        </div>
      </section>

      {/* Main Mode Navigation */}
      <div
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3 ${
          isDark ? 'border-[#384358]' : 'border-[#E9DCD6]'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setActiveMainSection('IPO_BOARD');
              trackModelInteraction({
                modelType: 'HOMEPAGE_WATCHBOARD',
                ipoSlug: 'homepage-watchboard',
                ipoName: 'Live Watchboard',
                action: 'section_switch',
              });
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
              activeMainSection === 'IPO_BOARD'
                ? 'bg-gradient-to-r from-[#B51A2B] to-[#541A2E] text-white shadow-md shadow-[#541A2E]/40'
                : isDark
                ? 'bg-[#242F49] border border-[#384358] text-slate-200 hover:text-[#FFA586] hover:border-[#FFA586]/50'
                : 'bg-white border border-[#E4D5CE] text-[#384358] hover:text-[#B51A2B] hover:border-[#FFA586] shadow-2xs'
            }`}
          >
            <ListFilter className="h-4 w-4" />
            <span>Upcoming, Live &amp; Past IPOs ({ipos.length})</span>
          </button>

          <button
            onClick={() => {
              setActiveMainSection('ALL_SCREENER');
              trackModelInteraction({
                modelType: 'SCREENER_DIRECTORY',
                ipoSlug: 'screener-directory',
                ipoName: 'Screener Directory',
                action: 'section_switch',
              });
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
              activeMainSection === 'ALL_SCREENER'
                ? 'bg-gradient-to-r from-[#B51A2B] to-[#541A2E] text-white shadow-md shadow-[#541A2E]/40'
                : isDark
                ? 'bg-[#242F49] border border-[#384358] text-slate-200 hover:text-[#FFA586] hover:border-[#FFA586]/50'
                : 'bg-white border border-[#E4D5CE] text-[#384358] hover:text-[#B51A2B] hover:border-[#FFA586] shadow-2xs'
            }`}
          >
            <Globe2 className="h-4 w-4" />
            <span>Screener Directory ({INDIAN_STOCK_MASTER_DIRECTORY.length}+ Listed Equities)</span>
          </button>

          <button
            onClick={() => {
              setActiveMainSection('IPO_DOSSIERS');
              trackModelInteraction({
                modelType: 'HOMEPAGE_WATCHBOARD',
                ipoSlug: 'deep-dossier-cards',
                ipoName: 'Deep Dossier Cards',
                action: 'section_switch',
              });
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
              activeMainSection === 'IPO_DOSSIERS'
                ? 'bg-gradient-to-r from-[#B51A2B] to-[#541A2E] text-white shadow-md shadow-[#541A2E]/40'
                : isDark
                ? 'bg-[#242F49] border border-[#384358] text-slate-200 hover:text-[#FFA586] hover:border-[#FFA586]/50'
                : 'bg-white border border-[#E4D5CE] text-[#384358] hover:text-[#B51A2B] hover:border-[#FFA586] shadow-2xs'
            }`}
          >
            <Layers className="h-4 w-4" />
            <span>Deep Dossier Cards ({ipos.length})</span>
          </button>
        </div>

        <div
          className={`flex items-center gap-2 text-xs font-mono ${isDark ? 'text-slate-300/80' : 'text-[#384358]'}`}
          title={
            marketSession.isOpen
              ? 'Statuses transition automatically per official SEBI/NSE/BSE IST market hours: 9:15 AM–5:00 PM IST, with 30-second live primary & secondary market sync.'
              : marketSession.reason
          }
        >
          <Clock className={`h-3.5 w-3.5 ${marketSession.isOpen ? 'text-[#FFA586]' : 'text-amber-500'}`} />
          <span>
            IST {istClock.dateStr} • {istClock.formattedTime} —{' '}
            {marketSession.isOpen ? (
              <span className={`font-bold ${isDark ? 'text-[#FFA586]' : 'text-[#B51A2B]'}`}>AUTO-SYNC 30s</span>
            ) : (
              <span className={`font-bold ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                {marketSession.label.toUpperCase()}
              </span>
            )}
          </span>
        </div>
      </div>

      {/* SECTION 1: LIVE & UPCOMING IPO BOARD */}
      {activeMainSection === 'IPO_BOARD' && (
        <div
          className={`energy-beam rounded-xl border overflow-hidden transition ${
            isDark ? 'bg-[#242F49]/92 border-[#384358] shadow-xl shadow-black/35' : 'bg-white border-[#E9DCD6] shadow-sm'
          }`}
        >
          {/* Board Header & Status/Board Filters */}
          <div className={`p-4 sm:p-5 border-b space-y-4 ${isDark ? 'border-[#384358]' : 'border-[#F0E4DF]'}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <ListFilter className={`h-4 w-4 ${isDark ? 'text-[#FFA586]' : 'text-[#B51A2B]'}`} />
                <h2 className={`font-display text-base sm:text-lg font-bold tracking-tight ${isDark ? 'text-white' : 'text-[#161E2F]'}`}>
                  Upcoming, Live and Past IPOs, Live GMP, Subscription &amp; Allotment Tracker
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {syncError && (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-mono ${
                      isDark
                        ? 'bg-rose-950/70 border-rose-800 text-rose-300'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                    }`}
                    title={syncError}
                  >
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    <span className="truncate max-w-[200px]">
                      Sync failed{syncRetryCount > 0 ? ` (Retry #${syncRetryCount})` : ''}
                    </span>
                  </span>
                )}
                {lastLiveSyncAt && (() => {
                  const syncedTimeStr = `${new Date(lastLiveSyncAt).toLocaleTimeString('en-IN', {
                    timeZone: 'Asia/Kolkata',
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                    hour12: true,
                  })} IST`;
                  return !marketSession.isOpen ? (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-mono ${
                        isDark
                          ? 'bg-amber-950/60 border-amber-800/80 text-amber-300'
                          : 'bg-amber-50 border-amber-200 text-amber-800'
                      }`}
                      title={marketSession.reason}
                    >
                      <Clock className="h-3 w-3 shrink-0" />
                      <span>
                        Market Closed — showing last update from {syncedTimeStr}
                      </span>
                    </span>
                  ) : (
                    <span className={`text-[11px] font-mono ${isDark ? 'text-emerald-400/90' : 'text-emerald-700'}`}>
                      Synced {syncedTimeStr}
                    </span>
                  );
                })()}
                {!lastLiveSyncAt && !marketSession.isOpen && (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-mono ${
                      isDark
                        ? 'bg-amber-950/60 border-amber-800/80 text-amber-300'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                    title={marketSession.reason}
                  >
                    <Clock className="h-3 w-3 shrink-0" />
                    <span>{marketSession.label}</span>
                  </span>
                )}
                {onRefreshLive && (
                  <button
                    type="button"
                    onClick={() => {
                      trackModelInteraction({
                        modelType: 'HOMEPAGE_WATCHBOARD',
                        ipoSlug: 'homepage-watchboard',
                        ipoName: 'Live Watchboard',
                        action: 'refresh_live_feeds',
                      });
                      onRefreshLive();
                    }}
                    disabled={isSyncingLive}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold transition ${
                      syncError && !isSyncingLive
                        ? isDark
                          ? 'bg-rose-950/70 border-rose-700 text-rose-200 hover:bg-rose-900/70'
                          : 'bg-rose-50 border-rose-300 text-rose-700 hover:bg-rose-100'
                        : isDark
                        ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 disabled:opacity-60'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-60 shadow-2xs'
                    }`}
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${
                        isSyncingLive
                          ? 'animate-spin text-blue-500'
                          : syncError
                          ? 'text-rose-500'
                          : 'text-emerald-500'
                      }`}
                    />
                    <span>{isSyncingLive ? 'Syncing...' : syncError ? 'Retry Sync' : 'Refresh Live'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Status Tabs (Left) + Board Type Segmented Toggle (Right) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className={`flex items-center gap-1 border-b sm:border-b-0 overflow-x-auto no-scrollbar`}>
                {[
                  { key: 'ALL', label: `All (${ipos.length})`, dot: 'bg-slate-400' },
                  { key: 'OPEN', label: `Open (${openCount})`, dot: 'bg-emerald-500' },
                  { key: 'UPCOMING', label: `Upcoming (${upcomingCount})`, dot: 'bg-amber-500' },
                  { key: 'CLOSED', label: `Closed / Listed (${closedOrListedCount})`, dot: 'bg-rose-500' },
                ].map((tab) => {
                  const isActive = boardStatusFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      onClick={() => handleStatusFilterChange(tab.key as any)}
                      className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 whitespace-nowrap transition ${
                        isActive
                          ? isDark
                            ? 'border-[#FFA586] text-[#FFA586]'
                            : 'border-[#B51A2B] text-[#B51A2B]'
                          : isDark
                          ? 'border-transparent text-slate-300/75 hover:text-white'
                          : 'border-transparent text-[#384358] hover:text-[#161E2F]'
                      }`}
                    >
                      <span className={`h-2 w-2 rounded-full ${tab.dot}`} />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Right Board Segmented Control (All | Mainboard | SME) */}
              <div
                className={`inline-flex rounded-lg border p-0.5 self-start sm:self-auto ${
                  isDark ? 'bg-[#161E2F] border-[#384358]' : 'bg-[#F8F1ED] border-[#E4D5CE]'
                }`}
              >
                {[
                  { key: 'ALL', label: 'All' },
                  { key: 'MAINBOARD', label: 'Mainboard' },
                  { key: 'SME', label: 'SME' },
                ].map((b) => (
                  <button
                    key={b.key}
                    onClick={() => handleBoardTypeFilterChange(b.key as any)}
                    className={`px-3 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition ${
                      boardTypeFilter === b.key
                        ? 'bg-[#B51A2B] text-white shadow-xs'
                        : isDark
                        ? 'text-slate-300 hover:text-[#FFA586]'
                        : 'text-[#384358] hover:text-[#161E2F]'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Show Entries + Search Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className={`flex items-center gap-2 text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                <span>Show</span>
                <select
                  value={boardEntriesLimit}
                  onChange={(e) => setBoardEntriesLimit(Number(e.target.value))}
                  className={`rounded-md border px-2 py-1 text-xs font-mono focus:outline-none ${
                    isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                  }`}
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                  <option value={200}>200</option>
                </select>
                <span>entries</span>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Search:</span>
                <div className="relative flex-1 sm:w-64">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
                  <input
                    type="text"
                    value={boardSearch}
                    onChange={(e) => setBoardSearch(e.target.value)}
                    placeholder="Company, BRLM, registrar..."
                    className={`w-full rounded-md pl-8 pr-3 py-1.5 text-xs border focus:outline-none focus:border-blue-500 ${
                      isDark
                        ? 'bg-slate-800 border-slate-700 text-white placeholder-slate-500'
                        : 'bg-white border-slate-300 text-slate-900 placeholder-slate-400'
                    }`}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* ipopremium.in Institutional IPO Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead
                className={`text-[11px] uppercase tracking-wider font-semibold border-b ${
                  isDark
                    ? 'bg-[#161E2F]/95 border-[#384358] text-[#FFA586]/90'
                    : 'bg-[#F8F1ED] border-[#E9DCD6] text-[#541A2E]'
                }`}
              >
                <tr>
                  <th
                    className={`py-3.5 px-4 sticky left-0 z-20 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.28)] ${
                      isDark ? 'bg-[#161E2F]' : 'bg-[#F8F1ED]'
                    }`}
                  >
                    Company
                  </th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">
                    Live GMP <span className={isDark ? 'text-[#FFA586]' : 'text-[#B51A2B]'}>*</span>
                  </th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Sub (x)</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">P/E (x)</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Sentiment</th>
                  <th className="py-3 px-3 whitespace-nowrap">Issue Dates</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Price Band</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Lot</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Issue Size</th>
                  <th className="py-3 px-3 whitespace-nowrap">Lead Managers</th>
                  <th className="py-3 px-3 whitespace-nowrap">Allotment</th>
                  <th className="py-3 px-3 whitespace-nowrap">Listing</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Status / Check</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isDark ? 'divide-[#384358]/60' : 'divide-[#F0E4DF]'}`}>
                {filteredBoardIPOs.map((ipo) => {
                  const isUpcomingOrOpen = ipo.issue.status === 'UPCOMING' || ipo.issue.status === 'OPEN';
                  const isTba = !!ipo.issue.isPriceBandTba || ipo.issue.priceBandHigh === 0;
                  const primaryGmpQuote = ipo.gmpQuotes[0];
                  const latestGmp = primaryGmpQuote?.gmp ?? 0;
                  const hasLiveGmpQuote = isGmpQuoteAvailable(primaryGmpQuote);
                  const gmpPct =
                    hasLiveGmpQuote && !isTba && ipo.issue.priceBandHigh > 0
                      ? (latestGmp / ipo.issue.priceBandHigh) * 100
                      : null;
                  const overallSub =
                    ipo.subscriptions.find(
                      (s) => s.category.toLowerCase().includes('overall') || s.category.toLowerCase().includes('total')
                    )?.multiplier || 0;
                  const qibSub =
                    ipo.subscriptions.find(
                      (s) => s.category.toLowerCase().includes('qib') || s.category.toLowerCase().includes('qualified')
                    )?.multiplier || 0;
                  const retailSub =
                    ipo.subscriptions.find(
                      (s) => s.category.toLowerCase().includes('retail') || s.category.toLowerCase().includes('rii')
                    )?.multiplier || 0;
                  const countdown = getLiveCountdownLabel(ipo, nowDate);
                  const delta = liveDeltaMap[ipo.company.cin.toUpperCase()];
                  const boardLabel = getBoardLabel(ipo);
                  const brlmDisplay = formatBrlmDisplay(ipo.issue.brlms);
                  const primaryBrlm = brlmDisplay.primary;
                  const extraBrlmsCount = brlmDisplay.extraCount;
                  const shortSubTime = formatShortSubTime(ipo.issue.subscriptionUpdatedAt);
                  const stickyCellBg =
                    ipo.issue.status === 'OPEN'
                      ? isDark
                        ? 'bg-[#2E1928]'
                        : 'bg-[#FFF0EA]'
                      : isUpcomingOrOpen
                      ? isDark
                        ? 'bg-[#20293E]'
                        : 'bg-[#FFF8F5]'
                      : isDark
                      ? 'bg-[#1B2437]'
                      : 'bg-white';

                  return (
                    <tr
                      key={ipo.company.cin}
                      onClick={() => onSelectIPO(ipo)}
                      className={`group cursor-pointer transition-colors duration-150 ${
                        ipo.issue.status === 'OPEN'
                          ? isDark
                            ? 'bg-[#541A2E]/40 hover:bg-[#541A2E]/65'
                            : 'bg-[#FFF0EA]/85 hover:bg-[#FFE4D9]'
                          : isUpcomingOrOpen
                          ? isDark
                            ? 'bg-[#384358]/28 hover:bg-[#384358]/55'
                            : 'bg-[#FFF8F5] hover:bg-[#FCEEE7]'
                          : isDark
                          ? 'hover:bg-[#384358]/40'
                          : 'hover:bg-[#FAF3EF]'
                      }`}
                    >
                      {/* Company + Mainboard/SME tag (Sticky on horizontal mobile scroll) */}
                      <td
                        className={`py-3.5 px-4 align-top min-w-[185px] sm:min-w-[200px] sticky left-0 z-10 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.25)] transition-colors ${stickyCellBg}`}
                      >
                        <div className={`font-bold text-xs sm:text-[13px] ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          {ipo.company.name}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-block text-[10px] font-medium px-2 py-0.5 rounded border ${
                              isDark
                                ? 'bg-slate-800 border-slate-700 text-slate-300'
                                : 'bg-white border-slate-300 text-slate-600'
                            }`}
                          >
                            {boardLabel}
                          </span>
                          {ipo.issue.status === 'OPEN' && (
                            <span
                              className={`inline-block text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                                isDark
                                  ? 'bg-emerald-950/80 border-emerald-700 text-emerald-300'
                                  : 'bg-emerald-50 border-emerald-300 text-emerald-700'
                              }`}
                            >
                              OPEN NOW
                            </span>
                          )}
                          {ipo.issue.status === 'CLOSED' && (
                            <span
                              className={`inline-block text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border ${
                                isDark
                                  ? 'bg-purple-950/70 border-purple-800 text-purple-300'
                                  : 'bg-purple-50 border-purple-200 text-purple-700'
                              }`}
                            >
                              CLOSED
                            </span>
                          )}
                          {ipo.issue.hasAnchorBook !== undefined && (
                            <span
                              className={`inline-block text-[10px] font-mono font-medium px-1.5 py-0.5 rounded border ${
                                ipo.issue.hasAnchorBook
                                  ? isDark
                                    ? 'bg-emerald-950/50 border-emerald-800/70 text-emerald-300'
                                    : 'bg-emerald-50/80 border-emerald-200 text-emerald-700'
                                  : isDark
                                  ? 'bg-slate-800/80 border-slate-700 text-slate-400'
                                  : 'bg-slate-100 border-slate-200 text-slate-500'
                              }`}
                              title={
                                ipo.issue.hasAnchorBook
                                  ? 'Anchor investor book allocated'
                                  : 'No anchor investor tranche disclosed'
                              }
                            >
                              {ipo.issue.hasAnchorBook ? 'Anchor' : 'No Anchor'}
                            </span>
                          )}
                          {ipo.issue.syncError && (
                            <span
                              className={`inline-flex items-center gap-0.5 text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border ${
                                isDark
                                  ? 'bg-rose-950/70 border-rose-800 text-rose-300'
                                  : 'bg-rose-50 border-rose-200 text-rose-700'
                              }`}
                              title={`Isolated feed error: ${ipo.issue.syncError}`}
                            >
                              <AlertTriangle className="h-2.5 w-2.5" />
                              Feed Err
                            </span>
                          )}
                          {ipo.liveQuote && ipo.issue.status === 'LISTED' && (
                            <span
                              className={`text-[10px] font-mono font-semibold tabular-nums rounded px-1 transition-colors ${
                                delta?.cmpDir === 'up'
                                  ? 'bg-emerald-500/20 text-emerald-400'
                                  : delta?.cmpDir === 'down'
                                  ? 'bg-rose-500/20 text-rose-400'
                                  : ipo.liveQuote.listingReturnPct >= 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-500'
                              }`}
                            >
                              CMP ₹{ipo.liveQuote.cmp.toFixed(1)}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Live GMP */}
                      <td
                        className={`py-3.5 px-3 text-right align-top font-mono tabular-nums whitespace-nowrap transition-colors ${
                          delta?.gmpDir === 'up'
                            ? 'bg-emerald-500/15'
                            : delta?.gmpDir === 'down'
                            ? 'bg-rose-500/15'
                            : ''
                        }`}
                      >
                        {hasLiveGmpQuote ? (
                          <div>
                            <div
                              className={`font-bold inline-flex items-center justify-end gap-0.5 ${
                                latestGmp > 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : latestGmp < 0
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : isDark
                                  ? 'text-slate-300'
                                  : 'text-slate-600'
                              }`}
                            >
                              <span>
                                {latestGmp > 0 ? `+₹${latestGmp}` : latestGmp < 0 ? `-₹${Math.abs(latestGmp)}` : '₹0'}
                              </span>
                              {ipo.issue.gmpTrend === 'UP' && (
                                <span className="text-[10px] text-emerald-500" title="GMP trending up">
                                  ↑
                                </span>
                              )}
                              {ipo.issue.gmpTrend === 'DOWN' && (
                                <span className="text-[10px] text-rose-500" title="GMP trending down">
                                  ↓
                                </span>
                              )}
                            </div>
                            {gmpPct !== null && (
                              <div
                                className={`text-[10px] ${
                                  latestGmp > 0
                                    ? 'text-emerald-600/90 dark:text-emerald-400/90'
                                    : latestGmp < 0
                                    ? 'text-rose-500'
                                    : isDark
                                    ? 'text-slate-400'
                                    : 'text-slate-500'
                                }`}
                              >
                                {latestGmp > 0 ? '+' : ''}
                                {gmpPct.toFixed(1)}%
                                {ipo.issue.gmpRange && ipo.issue.gmpRange.high > ipo.issue.gmpRange.low && (
                                  <span className={`ml-1 text-[9px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                    (₹{ipo.issue.gmpRange.low}–{ipo.issue.gmpRange.high})
                                  </span>
                                )}
                              </div>
                            )}
                            <div className={`text-[9px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                              {formatGmpContextLabel(ipo.issue.status, primaryGmpQuote?.lastUpdated, isTba)}
                            </div>
                          </div>
                        ) : (
                          <div
                            title="Numeric GMP is not published by upstream public trackers right now. Displayed as N/A rather than ₹0."
                          >
                            <div className={`font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>N/A</div>
                            {ipo.issue.gmpRating && ipo.issue.gmpRating > 0 ? (
                              <div className="text-[9px] mt-0.5 tracking-tighter" title={`Upstream rating: ${ipo.issue.gmpRating}/5`}>
                                {'🔥'.repeat(Math.min(5, Math.max(1, ipo.issue.gmpRating)))}
                              </div>
                            ) : null}
                            <div className={`text-[9px] mt-0.5 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                              {formatGmpContextLabel(ipo.issue.status, primaryGmpQuote?.lastUpdated, isTba)}
                            </div>
                          </div>
                        )}
                      </td>

                      {/* Live Subscription (x) */}
                      <td
                        className={`py-3.5 px-3 text-right align-top font-mono tabular-nums whitespace-nowrap transition-colors ${
                          delta?.subDir === 'up'
                            ? 'bg-emerald-500/15'
                            : delta?.subDir === 'down'
                            ? 'bg-rose-500/15'
                            : ''
                        }`}
                      >
                        {overallSub > 0 ? (
                          <div>
                            <span
                              className={`inline-block font-bold px-1.5 py-0.5 rounded text-[11px] ${
                                overallSub >= 25
                                  ? isDark
                                    ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-800/80'
                                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : overallSub >= 1
                                  ? isDark
                                    ? 'bg-blue-950/70 text-blue-300 border border-blue-800/80'
                                    : 'bg-blue-50 text-blue-700 border border-blue-200'
                                  : isDark
                                  ? 'bg-slate-800 text-slate-300 border border-slate-700'
                                  : 'bg-slate-100 text-slate-700 border border-slate-200'
                              }`}
                            >
                              {overallSub.toFixed(2)}x
                            </span>
                            {(qibSub > 0 || retailSub > 0) && (
                              <div className={`text-[9px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                {qibSub > 0 ? `QIB ${qibSub.toFixed(1)}x` : ''}
                                {qibSub > 0 && retailSub > 0 ? ' • ' : ''}
                                {retailSub > 0 ? `RII ${retailSub.toFixed(1)}x` : ''}
                              </div>
                            )}
                            {shortSubTime && (ipo.issue.status === 'OPEN' || ipo.issue.status === 'CLOSED') && (
                              <div className={`text-[9px] ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                                {shortSubTime}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className={isDark ? 'text-slate-500' : 'text-slate-400'}>–</span>
                        )}
                      </td>

                      {/* Valuation Multiple (P/E vs Peer Median) */}
                      <td className="py-3.5 px-3 text-right align-top font-mono tabular-nums whitespace-nowrap">
                        {(() => {
                          const val = getValuationMultipleSummary(ipo);
                          return (
                            <div>
                              <div className={`font-semibold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                                {val.issuePe !== null ? `${val.issuePe.toFixed(1)}x` : val.valuationMultipleLabel}
                              </div>
                              {val.peerSpreadPct !== null ? (
                                <div
                                  className={`text-[9.5px] mt-0.5 ${
                                    val.peerSpreadPct <= -5
                                      ? 'text-emerald-500'
                                      : val.peerSpreadPct >= 15
                                      ? 'text-rose-500'
                                      : isDark
                                      ? 'text-slate-400'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {val.peerSpreadPct > 0 ? `+${val.peerSpreadPct.toFixed(0)}%` : `${val.peerSpreadPct.toFixed(0)}%`} vs peers
                                </div>
                              ) : (
                                <div className={`text-[9.5px] mt-0.5 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                                  Ind AS
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </td>

                      {/* Proprietary IPO Dekho Sentiment Index */}
                      <td className="py-3.5 px-3 text-right align-top whitespace-nowrap">
                        <SentimentIndexPopover ipo={ipo} isDark={isDark} compact />
                      </td>

                      {/* Open - Close + Countdown */}
                      <td className="py-3.5 px-3 align-top whitespace-nowrap">
                        <div className={`font-medium tabular-nums ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                          {ipo.issue.biddingStartDate || ipo.issue.biddingEndDate
                            ? `${formatShortDate(ipo.issue.biddingStartDate)} – ${formatShortDate(ipo.issue.biddingEndDate)}`
                            : 'Dates TBA'}
                        </div>
                        <div
                          className={`text-[10px] mt-0.5 font-medium ${
                            ipo.issue.status === 'OPEN'
                              ? 'text-blue-600 dark:text-blue-400'
                              : isUpcomingOrOpen
                              ? 'text-amber-700 dark:text-amber-300'
                              : isDark
                              ? 'text-slate-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {countdown}
                        </div>
                      </td>

                      {/* Price */}
                      <td
                        className={`py-3.5 px-3 text-right align-top font-mono tabular-nums whitespace-nowrap ${
                          isDark ? 'text-slate-200' : 'text-slate-800'
                        }`}
                      >
                        {isTba ? (
                          <span className={`text-[10px] font-sans font-medium ${isDark ? 'text-amber-300/90' : 'text-amber-700'}`}>
                            Price Band Awaited
                          </span>
                        ) : ipo.issue.priceBandLow === ipo.issue.priceBandHigh ? (
                          `₹${ipo.issue.priceBandHigh.toLocaleString('en-IN')}`
                        ) : (
                          `₹${ipo.issue.priceBandLow.toLocaleString('en-IN')}–${ipo.issue.priceBandHigh.toLocaleString('en-IN')}`
                        )}
                      </td>

                      {/* Lot */}
                      <td
                        className={`py-3.5 px-3 text-right align-top font-mono tabular-nums whitespace-nowrap ${
                          isDark ? 'text-slate-200' : 'text-slate-800'
                        }`}
                      >
                        {ipo.issue.lotSize > 0 ? (
                          ipo.issue.lotSize.toLocaleString('en-IN')
                        ) : (
                          <span className={`text-[10px] font-sans ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            Lot Size Awaited
                          </span>
                        )}
                      </td>

                      {/* Issue Size */}
                      <td
                        className={`py-3.5 px-3 text-right align-top font-mono tabular-nums whitespace-nowrap ${
                          isDark ? 'text-slate-200' : 'text-slate-800'
                        }`}
                      >
                        {ipo.issue.totalIssueSizeCr > 0 ? (
                          formatIndianCurrency(ipo.issue.totalIssueSizeCr * scalar, unitLabel)
                        ) : ipo.company.cin === 'U65990MH1999PLC120918' ||
                          ipo.company.ticker === 'JIOFIN' ||
                          /demerg/i.test(ipo.company.businessSummary || '') ? (
                          <span className={`text-[11px] font-sans ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            N/A (Demerger)
                          </span>
                        ) : (
                          'Awaited'
                        )}
                      </td>

                      {/* Lead Managers */}
                      <td
                        className="py-3.5 px-3 align-top max-w-[180px]"
                        title={brlmDisplay.list.join(', ')}
                      >
                        <div className={`font-medium truncate ${isDark ? 'text-[#FFA586]' : 'text-[#B51A2B]'}`}>{primaryBrlm}</div>
                        {extraBrlmsCount > 0 && (
                          <div className={`text-[10px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            +{extraBrlmsCount} more
                          </div>
                        )}
                      </td>

                      {/* Allotment */}
                      <td
                        className={`py-3.5 px-3 align-top tabular-nums whitespace-nowrap ${
                          isDark ? 'text-slate-300' : 'text-slate-700'
                        }`}
                      >
                        {formatShortDate(ipo.issue.allotmentDate || ipo.issue.biddingEndDate)}
                      </td>

                      {/* Listing */}
                      <td
                        className={`py-3.5 px-3 align-top tabular-nums whitespace-nowrap ${
                          isDark ? 'text-slate-300' : 'text-slate-700'
                        }`}
                      >
                        {formatShortDate(ipo.issue.listingDate)}
                      </td>

                      {/* Check Allotment & Set Price Alert Actions */}
                      <td className="py-3.5 px-4 text-right align-top whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {(() => {
                            const rowAlerts = getAlertsForCin(ipo.company.cin);
                            const hasTriggered = rowAlerts.some((a) => a.status === 'TRIGGERED');
                            return (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openAlertModal(ipo, 'CREATE');
                                }}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-semibold whitespace-nowrap transition cursor-pointer ${
                                  hasTriggered
                                    ? isDark
                                      ? 'bg-amber-950/70 border-amber-500 text-amber-300'
                                      : 'bg-amber-50 border-amber-400 text-amber-800'
                                    : rowAlerts.length > 0
                                    ? isDark
                                      ? 'bg-blue-950/60 border-blue-700 text-blue-300 hover:bg-blue-900/60'
                                      : 'bg-blue-50 border-blue-300 text-blue-700 hover:bg-blue-100'
                                    : isDark
                                    ? 'bg-slate-800 border-slate-700 text-amber-300 hover:bg-amber-950/60 hover:border-amber-600'
                                    : 'bg-white border-slate-300 text-amber-700 hover:bg-amber-50 hover:border-amber-400 shadow-2xs'
                                }`}
                                title="Set QIB Surge, GMP Threshold, Allotment, or Listed Price Alert"
                              >
                                {hasTriggered ? (
                                  <BellRing className="h-3 w-3 animate-pulse" />
                                ) : (
                                  <Bell className="h-3 w-3" />
                                )}
                                <span>Alert{rowAlerts.length > 0 ? ` (${rowAlerts.length})` : ''}</span>
                              </button>
                            );
                          })()}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (onOpenAllotmentChecker) {
                                onOpenAllotmentChecker(ipo.company.cin);
                              } else {
                                onSelectIPO(ipo);
                              }
                            }}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold whitespace-nowrap transition ${
                              isDark
                                ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-blue-600 hover:border-blue-500 hover:text-white'
                                : 'bg-white border-slate-300 text-slate-700 hover:bg-blue-50 hover:border-blue-400 hover:text-blue-700 shadow-2xs'
                            }`}
                          >
                            <Search className="h-3 w-3" />
                            <span>Check</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {filteredBoardIPOs.length === 0 && (
              <div className="p-10 text-center text-xs text-slate-500">
                No IPOs match the active status, board, or search filter.
              </div>
            )}
          </div>

          {/* Footnote disclaimer */}
          <div
            className={`px-4 py-2.5 border-t text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
              isDark ? 'bg-[#161E2F]/90 border-[#384358] text-slate-300/80' : 'bg-[#F8F1ED] border-[#E9DCD6] text-[#384358]'
            }`}
          >
            <span>
              * Live GMP reflects indicative unofficial grey market indicators for educational reference only — never exchange-verified by NSE/BSE/SEBI.
            </span>
            <span className="font-mono whitespace-nowrap">
              Showing {filteredBoardIPOs.length} of {ipos.length} tracked IPOs
            </span>
          </div>
        </div>
      )}

      {/* SECTION 2: SCREENER DIRECTORY (ALL INDIAN EQUITIES) */}
      {activeMainSection === 'ALL_SCREENER' && (
        <div className="space-y-6">
          <div
            className={`p-4 rounded-xl border flex flex-col md:flex-row md:items-center justify-between gap-3 ${
              isDark ? 'bg-[#242F49]/95 border-[#384358]' : 'bg-white border-[#E9DCD6] shadow-xs'
            }`}
          >
            <div className="flex flex-wrap gap-1.5 text-xs font-medium">
              {[
                { key: 'ALL', label: `All Equities (${INDIAN_STOCK_MASTER_DIRECTORY.length})` },
                { key: 'NIFTY_50', label: 'NIFTY 50 Bluechips' },
                { key: 'RECENT_IPO', label: 'Recent IPOs' },
                { key: 'UPCOMING_IPO', label: 'Upcoming & Open IPOs' },
                { key: 'DEFENSE_CAPGOODS', label: 'Defense & Industrials' },
                { key: 'TECH_FINTECH', label: 'Tech & FinTech' },
                { key: 'BANKING', label: 'Banking & NBFCs' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => {
                    const nextCat = tab.key as any;
                    setScreenerCategory(nextCat);
                    trackSearchAndFilter({
                      query: directorySearch.trim(),
                      resultCount: filteredMasterStocks.length,
                      activeFilters: { surface: 'screener_directory', category: String(nextCat) },
                    });
                  }}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-mono whitespace-nowrap transition ${
                    screenerCategory === tab.key
                      ? 'bg-[#B51A2B] text-white font-bold shadow-xs'
                      : isDark
                      ? 'bg-[#161E2F] text-slate-200 hover:text-[#FFA586] hover:bg-[#384358]'
                      : 'bg-[#F8F1ED] text-[#384358] hover:text-[#B51A2B] hover:bg-[#F2E4DD]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative min-w-[240px]">
              <Search
                className={`absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 pointer-events-none ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              />
              <input
                type="text"
                value={directorySearch}
                onChange={(e) => setDirectorySearch(e.target.value)}
                placeholder="Filter by name, ticker, sector..."
                className={`w-full rounded-lg pl-9 pr-3 py-1.5 text-xs focus:outline-none transition ${
                  isDark
                    ? 'bg-[#161E2F] border border-[#384358] text-white placeholder-slate-400 focus:border-[#FFA586]'
                    : 'bg-[#FBF7F5] border border-[#DFCEC7] text-[#161E2F] placeholder-slate-400 focus:border-[#B51A2B]'
                }`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredMasterStocks.map((stock) => {
              const isPos = stock.changePct >= 0;

              return (
                <div
                  key={stock.ticker}
                  onClick={() => handleSelectMasterStock(stock)}
                  className={`dynamic-card border rounded-xl p-5 cursor-pointer flex flex-col justify-between group space-y-3.5 ${
                    isDark
                      ? 'bg-[#242F49]/92 border-[#384358] hover:border-[#FFA586]/65'
                      : 'bg-white border-[#E9DCD6] hover:border-[#B51A2B]/55'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <h2
                          className={`font-display text-base font-bold transition ${
                            isDark ? 'text-white group-hover:text-[#FFA586]' : 'text-[#161E2F] group-hover:text-[#B51A2B]'
                          }`}
                        >
                          {stock.name}
                        </h2>
                        <p className={`text-[11px] font-sans ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          {stock.industry}
                        </p>
                      </div>

                      <span
                        className={`text-[10px] px-2 py-0.5 rounded font-mono font-bold whitespace-nowrap ${
                          (stock as any).displayStatus === 'OPEN'
                            ? isDark
                              ? 'bg-blue-950 text-blue-300 border border-blue-800'
                              : 'bg-blue-50 text-blue-700 border border-blue-200'
                            : (stock as any).displayStatus === 'CLOSED'
                            ? isDark
                              ? 'bg-purple-950 text-purple-300 border border-purple-800'
                              : 'bg-purple-50 text-purple-700 border border-purple-200'
                            : stock.status === 'LISTED'
                            ? isDark
                              ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : isDark
                            ? 'bg-amber-950 text-amber-300 border border-amber-800'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {(stock as any).displayStatus || stock.status}
                      </span>
                    </div>

                    <div
                      className={`mt-3 p-3 rounded-lg border text-xs font-mono ${
                        isDark ? 'bg-slate-800/60 border-slate-700/70' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                              isDark
                                ? 'bg-slate-800 text-blue-300 border border-slate-700'
                                : 'bg-blue-50 text-blue-700 border border-blue-200'
                            }`}
                          >
                            NSE: {stock.ticker}
                          </span>
                          {stock.bseCode && (
                            <span
                              className={`px-1.5 py-0.2 rounded text-[10px] ${
                                isDark
                                  ? 'bg-slate-800 text-slate-400 border border-slate-700'
                                  : 'bg-slate-100 text-slate-600 border border-slate-200'
                              }`}
                            >
                              BSE: {stock.bseCode}
                            </span>
                          )}
                        </div>
                        <span className={`text-[10px] font-bold tabular-nums ${isPos ? 'text-emerald-500' : 'text-rose-500'}`}>
                          {isPos ? '+' : ''}
                          {stock.changePct.toFixed(2)}%
                        </span>
                      </div>

                      <div className="flex items-baseline justify-between">
                        <div>
                          <span className={`text-[10px] block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            {stock.status === 'LISTED' ? 'Live Price' : 'Offer Price Band'}
                          </span>
                          <span className={`text-base font-extrabold tabular-nums ${isDark ? 'text-white' : 'text-slate-900'}`}>
                            {stock.cmp > 0 ? `₹${stock.cmp.toLocaleString()}` : stock.priceBand || 'TBA'}
                          </span>
                        </div>

                        <div className="text-right">
                          <span className={`text-[10px] block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            Market Cap
                          </span>
                          <span className="text-xs font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                            ₹{Math.round(stock.marketCapCr).toLocaleString()} Cr
                          </span>
                        </div>
                      </div>
                    </div>

                    <p
                      className={`text-[11px] mt-2.5 line-clamp-2 leading-relaxed ${
                        isDark ? 'text-slate-400' : 'text-slate-600'
                      }`}
                    >
                      {stock.description}
                    </p>
                  </div>

                  <div
                    className={`pt-3 border-t flex items-center justify-between text-xs ${
                      isDark ? 'border-slate-800/80' : 'border-slate-100'
                    }`}
                  >
                    <span className={`text-[10px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      {stock.subIndustry}
                    </span>

                    <div className="flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400 group-hover:translate-x-1 transition text-xs">
                      <span>Open Terminal</span>
                      <ChevronRight className="h-4 w-4" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {filteredMasterStocks.length === 0 && (
            <div
              className={`p-12 text-center rounded-xl border ${
                isDark ? 'bg-slate-900 border-slate-800 text-slate-400' : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              <Building2 className="h-10 w-10 mx-auto mb-3 opacity-40" />
              <h3 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                No matching company in this filter
              </h3>
              <p className="text-xs mt-1">
                Try clearing search terms or use the top search bar to fetch any NSE/BSE listed stock live!
              </p>
            </div>
          )}
        </div>
      )}

      {/* SECTION 3: PRIMARY IPO DOSSIER CARDS */}
      {activeMainSection === 'IPO_DOSSIERS' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex gap-2">
              {[
                { key: 'ALL', label: `All Issues (${ipos.length})` },
                { key: 'UPCOMING', label: `Upcoming & Open (${upcomingCount + openCount})` },
                { key: 'LISTED', label: `Closed & Listed (${closedOrListedCount})` },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setIpoFilter(tab.key as any)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-mono whitespace-nowrap transition ${
                    ipoFilter === tab.key
                      ? 'bg-[#B51A2B] text-white font-bold shadow-xs'
                      : isDark
                      ? 'bg-[#242F49] border border-[#384358] text-slate-200 hover:text-[#FFA586]'
                      : 'bg-white border border-[#E9DCD6] text-[#384358] hover:text-[#B51A2B]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <span className={`text-xs font-mono ${isDark ? 'text-slate-300/80' : 'text-[#384358]'}`}>
              Showing {filteredIPOs.length} verified issue prospectuses
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredIPOs.map((ipo) => {
              const qibSub =
                ipo.subscriptions.find((s) => s.category.includes('QIB') || s.category.includes('Qualified'))
                  ?.multiplier || 0;
              const primaryGmpQuote = ipo.gmpQuotes[0];
              const hasGmpQuote = isGmpQuoteAvailable(primaryGmpQuote);
              const latestGmp = primaryGmpQuote?.gmp ?? 0;
              const isTba = !!ipo.issue.isPriceBandTba || ipo.issue.priceBandHigh === 0;
              const gmpPremiumPct =
                hasGmpQuote && !isTba && ipo.issue.priceBandHigh > 0
                  ? (latestGmp / ipo.issue.priceBandHigh) * 100
                  : null;
              const latestFs = ipo.financials[ipo.financials.length - 1];
              const roe = latestFs && latestFs.netWorth ? (latestFs.pat / latestFs.netWorth) * 100 : 0;
              const isUpcoming = ipo.issue.status === 'UPCOMING' || ipo.issue.status === 'OPEN';

              return (
                <div
                  key={ipo.company.cin}
                  onClick={() => onSelectIPO(ipo)}
                  className={`dynamic-card border rounded-xl p-5 cursor-pointer flex flex-col justify-between group space-y-4 ${
                    isDark
                      ? 'bg-[#242F49]/92 border-[#384358] hover:border-[#FFA586]/65'
                      : 'bg-white border-[#E9DCD6] hover:border-[#B51A2B]/55'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <h2
                          className={`font-display text-base font-bold transition ${
                            isDark ? 'text-white group-hover:text-[#FFA586]' : 'text-[#161E2F] group-hover:text-[#B51A2B]'
                          }`}
                        >
                          {ipo.company.name}
                        </h2>
                        <p className={`text-[11px] font-sans mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          {ipo.company.industry}
                        </p>
                      </div>

                      <span
                        className={`text-[10px] px-2 py-0.5 rounded font-mono font-bold whitespace-nowrap ${
                          ipo.issue.status === 'LISTED'
                            ? isDark
                              ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : ipo.issue.status === 'OPEN'
                            ? 'bg-blue-950 text-blue-400 border border-blue-800'
                            : ipo.issue.status === 'CLOSED'
                            ? isDark
                              ? 'bg-purple-950 text-purple-300 border border-purple-800'
                              : 'bg-purple-50 text-purple-700 border border-purple-200'
                            : isDark
                            ? 'bg-amber-950 text-amber-300 border border-amber-800'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {ipo.issue.status}
                      </span>
                    </div>

                    {ipo.liveQuote && ipo.issue.status === 'LISTED' ? (
                      <div
                        className={`p-2.5 rounded-lg border text-xs font-mono mb-3 ${
                          isDark ? 'bg-slate-800/60 border-slate-700/70' : 'bg-slate-100/90 border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] text-emerald-500 font-bold uppercase truncate">
                            Live CMP ({ipo.liveQuote.exchangeName || 'NSE'}: {ipo.liveQuote.exchangeSymbol || ipo.company.ticker || 'LISTED'})
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] text-blue-600 dark:text-blue-400 font-bold tabular-nums">
                              IPO: {ipo.liveQuote.listingReturnPct >= 0 ? '+' : ''}
                              {ipo.liveQuote.listingReturnPct.toFixed(1)}%
                            </span>
                            {(() => {
                              const cardAlerts = getAlertsForCin(ipo.company.cin);
                              const hasHit = cardAlerts.some((a) => a.status === 'TRIGGERED');
                              return (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openAlertModal(ipo, 'CREATE');
                                  }}
                                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10px] font-semibold transition ${
                                    hasHit
                                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                                      : cardAlerts.length > 0
                                      ? isDark
                                        ? 'bg-amber-950/60 text-amber-300 border-amber-700'
                                        : 'bg-amber-50 text-amber-800 border-amber-300'
                                      : isDark
                                      ? 'bg-slate-900/80 text-amber-400 border-slate-700 hover:border-amber-500'
                                      : 'bg-white text-amber-700 border-slate-300 hover:border-amber-400'
                                  }`}
                                  title="Set target entry/exit price alert"
                                >
                                  {hasHit ? <BellRing className="h-2.5 w-2.5" /> : <Bell className="h-2.5 w-2.5" />}
                                  <span>{cardAlerts.length > 0 ? cardAlerts.length : 'Alert'}</span>
                                </button>
                              );
                            })()}
                          </div>
                        </div>
                        <div className="flex items-baseline justify-between mt-1 tabular-nums">
                          <span className={`text-base font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                            ₹{ipo.liveQuote.cmp.toFixed(2)}
                          </span>
                          <span
                            className={`text-xs font-bold ${
                              ipo.liveQuote.change >= 0 ? 'text-emerald-500' : 'text-rose-500'
                            }`}
                          >
                            {ipo.liveQuote.change >= 0 ? '+' : ''}
                            {ipo.liveQuote.change.toFixed(2)} ({ipo.liveQuote.change >= 0 ? '+' : ''}
                            {ipo.liveQuote.changePct.toFixed(2)}%)
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div
                        className={`grid grid-cols-2 gap-2 p-2.5 rounded-lg border text-xs font-mono mb-3 ${
                          isDark ? 'bg-slate-800/50 border-slate-800' : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div>
                          <span className={`text-[10px] block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            Price Band
                          </span>
                          <span className={`font-bold tabular-nums ${isDark ? 'text-white' : 'text-slate-900'}`}>
                            {isTba ? 'TBA' : `₹${ipo.issue.priceBandLow} - ₹${ipo.issue.priceBandHigh}`}
                          </span>
                        </div>
                        <div>
                          <span className={`text-[10px] block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            Issue Size
                          </span>
                          <span className="text-blue-600 dark:text-blue-400 font-bold tabular-nums">
                            {ipo.issue.totalIssueSizeCr > 0
                              ? formatIndianCurrency(ipo.issue.totalIssueSizeCr * scalar, unitLabel)
                              : `${ipo.issue.ofsSharesCr} Cr Shares OFS`}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between items-center">
                        <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>Structure:</span>
                        <span
                          className={`font-mono text-[11px] font-medium ${
                            isDark ? 'text-slate-200' : 'text-slate-700'
                          }`}
                        >
                          {ipo.issue.freshIssueAmountCr === 0
                            ? '100% OFS (₹0 Fresh)'
                            : `Fresh: ₹${ipo.issue.freshIssueAmountCr} Cr | OFS: ₹${ipo.issue.ofsAmountCr} Cr`}
                        </span>
                      </div>

                      <div className="flex justify-between items-center">
                        <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>
                          {isUpcoming ? 'Bidding Dates:' : 'Institutional QIB Bids:'}
                        </span>
                        <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {isUpcoming
                            ? `${formatShortDate(ipo.issue.biddingStartDate)} – ${formatShortDate(ipo.issue.biddingEndDate)}`
                            : `${qibSub}x`}
                        </span>
                      </div>

                      <div className="flex justify-between items-center">
                        <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>Latest Restated ROE:</span>
                        <span className={`font-mono font-bold tabular-nums ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          {roe.toFixed(2)}%
                        </span>
                      </div>

                      <div className="flex justify-between items-center">
                        <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>Reported Unofficial GMP:</span>
                        {hasGmpQuote ? (
                          <span className={`font-mono font-bold tabular-nums ${
                            latestGmp < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : latestGmp > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : isDark
                              ? 'text-slate-300'
                              : 'text-slate-600'
                          }`}>
                            {latestGmp > 0 ? '+' : latestGmp < 0 ? '-' : ''}₹{Math.abs(latestGmp)}
                            {gmpPremiumPct !== null
                              ? ` (${gmpPremiumPct > 0 ? '+' : ''}${gmpPremiumPct.toFixed(1)}%)`
                              : ipo.issue.status === 'LISTED'
                              ? ' (Post-Listing)'
                              : ipo.issue.status === 'CLOSED' || ipo.issue.status === 'ALLOTMENT_OUT'
                              ? ' (Final GMP)'
                              : ' (Price Band Awaited)'}
                          </span>
                        ) : (
                          <span
                            className={`font-mono font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}
                            title="Numeric GMP not published by upstream tracker"
                          >
                            N/A
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div
                    className={`pt-3 border-t flex items-center justify-between ${
                      isDark ? 'border-slate-800/80' : 'border-slate-100'
                    }`}
                  >
                    <div
                      className={`flex items-center gap-1.5 text-[11px] font-mono ${
                        isDark ? 'text-slate-400' : 'text-slate-500'
                      }`}
                    >
                      <Award className="h-3.5 w-3.5 text-purple-500 dark:text-purple-400" />
                      <span>
                        Score:{' '}
                        <strong className={isDark ? 'text-white' : 'text-slate-900'}>
                          {ipo.scorecard.totalScore}/100
                        </strong>
                      </span>
                    </div>

                    <div className={`flex items-center gap-1 text-xs font-semibold group-hover:translate-x-1 transition ${isDark ? 'text-[#FFA586]' : 'text-[#B51A2B]'}`}>
                      <span>Open Terminal</span>
                      <ChevronRight className="h-4 w-4" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

function currencyUnitLabelShort(unitLabel: string): string {
  return unitLabel.includes('Lakh') ? 'L' : 'cr';
}
