import React, { useState, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import { ALL_IPOS } from './data/ipoData';
import { IPORecord, LiveStockQuote } from './types/ipo';
import { formatDebutReturnPct, isPubliclyVisibleIPO } from './types/admin';
import { Header } from './components/Header';
import { MarketOverviewStrip } from './components/MarketOverviewStrip';
import { MarketTickerTape } from './components/MarketTickerTape';
import { HomePage } from './components/HomePage';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { AdminProvider, useAdmin } from './context/AdminContext';
import { AdminAuthModal } from './components/admin/AdminAuthModal';
import {
  Building2,
  Layers,
  BarChart3,
  TrendingUp,
  Users,
  ShieldAlert,
  Bell,
  Sparkles,
  Award,
  AlertTriangle,
} from 'lucide-react';

import { PriceAlertToastStack } from './components/PriceAlertToastStack';
import { PriceAlertProvider, usePriceAlerts } from './context/PriceAlertContext';
import { autoResolveAllIPOs, evaluateIPOLifecycle } from './services/ipoLifecycleEngine';
import { applyPageSEO } from './services/seoManager';
import { formatIndianCurrency, getIPOSlug } from './services/financialMathEngine';
import { LegalComplianceModal, LegalTabKey } from './components/LegalComplianceModal';
import { ScoreMethodologyPopover } from './components/ScoreMethodologyPopover';

export interface LiveCellDelta {
  gmpDir?: 'up' | 'down';
  subDir?: 'up' | 'down';
  cmpDir?: 'up' | 'down';
  statusChanged?: boolean;
  updatedAt: number;
}

// Code-split heavy chart/research tabs & modals so initial homepage stays ultra-light and instant
const OverviewTab = lazy(() => import('./components/tabs/OverviewTab').then((m) => ({ default: m.OverviewTab })));
const ReviewsTab = lazy(() => import('./components/tabs/ReviewsTab').then((m) => ({ default: m.ReviewsTab })));
const FinancialsTab = lazy(() => import('./components/tabs/FinancialsTab').then((m) => ({ default: m.FinancialsTab })));
const RatiosDuPontTab = lazy(() => import('./components/tabs/RatiosDuPontTab').then((m) => ({ default: m.RatiosDuPontTab })));
const ValuationDCFTab = lazy(() => import('./components/tabs/ValuationDCFTab').then((m) => ({ default: m.ValuationDCFTab })));
const SubscriptionTab = lazy(() => import('./components/tabs/SubscriptionTab').then((m) => ({ default: m.SubscriptionTab })));
const GmpTrackerTab = lazy(() => import('./components/tabs/GmpTrackerTab').then((m) => ({ default: m.GmpTrackerTab })));
const RhpRisksTab = lazy(() => import('./components/tabs/RhpRisksTab').then((m) => ({ default: m.RhpRisksTab })));
const AnnouncementsTab = lazy(() => import('./components/tabs/AnnouncementsTab').then((m) => ({ default: m.AnnouncementsTab })));
const AIAssistantTab = lazy(() => import('./components/tabs/AIAssistantTab').then((m) => ({ default: m.AIAssistantTab })));
const AllotmentCheckerModal = lazy(() =>
  import('./components/AllotmentCheckerModal').then((m) => ({ default: m.AllotmentCheckerModal }))
);
const PriceAlertModal = lazy(() =>
  import('./components/PriceAlertModal').then((m) => ({ default: m.PriceAlertModal }))
);
const AdminConsole = lazy(() =>
  import('./components/admin/AdminConsole').then((m) => ({ default: m.AdminConsole }))
);

function AppContent() {
  const { isDark } = useTheme();
  const { evaluateAgainstIPOs, isModalOpen: isPriceAlertModalOpen } = usePriceAlerts();
  const { isAdminView, isAuthenticated, complianceConfig } = useAdmin();
  const initialResolved = autoResolveAllIPOs(ALL_IPOS).ipos;
  const [allIPOs, setAllIPOs] = useState<IPORecord[]>(initialResolved);
  const allIPOsRef = useRef<IPORecord[]>(initialResolved);
  allIPOsRef.current = allIPOs;
  const [selectedIPO, setSelectedIPO] = useState<IPORecord | null>(null);
  const [currencyUnit, setCurrencyUnit] = useState<'CR' | 'LAKH'>('CR');
  const [isAllotmentOpen, setIsAllotmentOpen] = useState(false);
  const [allotmentSelectedCin, setAllotmentSelectedCin] = useState<string | undefined>(undefined);
  const [legalModalState, setLegalModalState] = useState<{ open: boolean; tab: LegalTabKey }>({
    open: false,
    tab: 'SEBI_DISCLAIMER',
  });
  const [lastLiveSyncAt, setLastLiveSyncAt] = useState<string>('');
  const [isSyncingLive, setIsSyncingLive] = useState<boolean>(false);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [liveDeltaMap, setLiveDeltaMap] = useState<Record<string, LiveCellDelta>>({});
  const sseConnectedRef = useRef<boolean>(false);
  const [activeTab, setActiveTab] = useState<
    | 'OVERVIEW'
    | 'REVIEWS'
    | 'FINANCIALS'
    | 'RATIOS_DUPONT'
    | 'VALUATION_DCF'
    | 'SUBSCRIPTION'
    | 'GMP_TRACKER'
    | 'RHP_RISKS'
    | 'ANNOUNCEMENTS'
    | 'AI_ASSISTANT'
  >('OVERVIEW');

  const applyRemoteRegistry = useCallback((remoteIpos: IPORecord[], syncedAt?: string) => {
    if (!Array.isArray(remoteIpos) || remoteIpos.length === 0) return;

    const remoteByCin = new Map<string, IPORecord>(
      remoteIpos.map((item) => [item.company.cin.toUpperCase(), item])
    );
    const statusRank: Record<string, number> = {
      OPEN: 0,
      UPCOMING: 1,
      CLOSED: 2,
      ALLOTMENT_OUT: 3,
      LISTED: 4,
      DEFERRED: 5,
      WITHDRAWN: 6,
    };
    const now = Date.now();

    const getOverallSub = (rec: IPORecord) =>
      rec.subscriptions.find(
        (s) => s.category.toLowerCase().includes('overall') || s.category.toLowerCase().includes('total')
      )?.multiplier || 0;

    // Compute cell change deltas against latest snapshot OUTSIDE setAllIPOs updater (pure React 19 state updates)
    const prevSnapshot = allIPOsRef.current;
    const prevByCin = new Map<string, IPORecord>(prevSnapshot.map((item) => [item.company.cin.toUpperCase(), item]));
    const nextDeltas: Record<string, LiveCellDelta> = {};

    for (const fresh of remoteIpos) {
      const key = fresh.company.cin.toUpperCase();
      const old = prevByCin.get(key);
      if (!old) continue;

      const oldGmp = old.gmpQuotes[0]?.gmp ?? 0;
      const newGmp = fresh.gmpQuotes[0]?.gmp ?? 0;
      const oldSub = getOverallSub(old);
      const newSub = getOverallSub(fresh);
      const oldCmp = old.liveQuote?.cmp ?? 0;
      const newCmp = fresh.liveQuote?.cmp ?? 0;

      const delta: LiveCellDelta = { updatedAt: now };
      let changed = false;

      if (newGmp !== oldGmp) {
        delta.gmpDir = newGmp > oldGmp ? 'up' : 'down';
        changed = true;
      }
      if (Math.abs(newSub - oldSub) >= 0.01) {
        delta.subDir = newSub > oldSub ? 'up' : 'down';
        changed = true;
      }
      if (fresh.issue.status === 'LISTED' && oldCmp > 0 && newCmp > 0 && Math.abs(newCmp - oldCmp) >= 0.01) {
        delta.cmpDir = newCmp > oldCmp ? 'up' : 'down';
        changed = true;
      }
      if (old.issue.status !== fresh.issue.status) {
        delta.statusChanged = true;
        changed = true;
      }
      if (changed) {
        nextDeltas[key] = delta;
      }
    }

    if (Object.keys(nextDeltas).length > 0) {
      setLiveDeltaMap((prevMap) => ({ ...prevMap, ...nextDeltas }));
    }

    setAllIPOs((prev) => {
      // Keep any custom user-ingested/searched stocks not in remote list
      const customExtras = prev.filter((item) => !remoteByCin.has(item.company.cin.toUpperCase()));
      const resolved = autoResolveAllIPOs([...remoteIpos, ...customExtras]).ipos;
      return resolved.sort((a, b) => {
        const rA = statusRank[a.issue.status] ?? 4;
        const rB = statusRank[b.issue.status] ?? 4;
        if (rA !== rB) return rA - rB;
        if (a.issue.status === 'OPEN' || a.issue.status === 'UPCOMING') {
          return (a.issue.biddingStartDate || '9999-12-31').localeCompare(b.issue.biddingStartDate || '9999-12-31');
        }
        return (b.issue.listingDate || '0000-01-01').localeCompare(a.issue.listingDate || '0000-01-01');
      });
    });

    setSelectedIPO((current) => {
      if (!current) return current;
      const fresh = remoteByCin.get(current.company.cin.toUpperCase());
      return fresh ? evaluateIPOLifecycle(fresh).ipo : current;
    });

    setLastLiveSyncAt(syncedAt || new Date().toISOString());
    setNowTick(now);
  }, []);

  // Expire brief cell change flashes after 5 seconds
  React.useEffect(() => {
    if (Object.keys(liveDeltaMap).length === 0) return;
    const timer = setTimeout(() => {
      const cutoff = Date.now() - 4800;
      setLiveDeltaMap((prev) => {
        const next: Record<string, LiveCellDelta> = {};
        for (const [k, v] of Object.entries(prev)) {
          if (v.updatedAt > cutoff) next[k] = v;
        }
        return next;
      });
    }, 5000);
    return () => clearTimeout(timer);
  }, [liveDeltaMap]);

  // Automated real-time IST market-hour lifecycle audit & countdown clock (every 15 seconds)
  React.useEffect(() => {
    const interval = setInterval(() => {
      const now = new Date();
      setNowTick(now.getTime());
      setAllIPOs((prev) => autoResolveAllIPOs(prev, now).ipos);
      setSelectedIPO((current) => (current ? evaluateIPOLifecycle(current, now).ipo : current));
    }, 15_000);
    return () => clearInterval(interval);
  }, []);

  // Fetch full live-synced IPO registry (upcoming/open NSE/BSE issues + live subscriptions + live GMP + listed prices)
  const fetchLiveRegistry = useCallback(
    async (forceRefresh = false, signal?: AbortSignal) => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      setIsSyncingLive(true);
      const url = forceRefresh ? '/api/v1/ipo/full?refresh=1' : '/api/v1/ipo/full';

      const attemptFetch = async (): Promise<Response> => {
        return fetch(url, { signal, cache: 'no-store' });
      };

      try {
        let res: Response;
        try {
          res = await attemptFetch();
        } catch {
          if (signal?.aborted) return;
          await new Promise((resolve) => setTimeout(resolve, 1500));
          if (signal?.aborted) return;
          res = await attemptFetch();
        }

        if (!res.ok) return;
        const payload = await res.json();
        if (signal?.aborted) return;
        if (!payload?.success || !Array.isArray(payload.data) || payload.data.length === 0) return;

        applyRemoteRegistry(payload.data, payload.syncedAt);
      } catch (err) {
        if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) return;
        console.warn('Live NSE/BSE IPO registry sync temporarily unavailable; using cached data.');
      } finally {
        if (!signal?.aborted) {
          setIsSyncingLive(false);
        }
      }
    },
    [applyRemoteRegistry]
  );

  // Real-time SSE push stream + 30s resilient polling fallback + instant refresh on tab return
  React.useEffect(() => {
    const controller = new AbortController();
    void fetchLiveRegistry(false, controller.signal);

    let eventSource: EventSource | null = null;
    if (typeof window !== 'undefined' && typeof EventSource !== 'undefined') {
      try {
        eventSource = new EventSource('/api/v1/ipo/stream');
        const handleStreamPayload = (evt: MessageEvent) => {
          try {
            const payload = JSON.parse(evt.data);
            if (payload?.success && Array.isArray(payload.data)) {
              sseConnectedRef.current = true;
              applyRemoteRegistry(payload.data, payload.syncedAt);
            }
          } catch {
            // Ignore malformed SSE event
          }
        };
        eventSource.addEventListener('snapshot', handleStreamPayload as EventListener);
        eventSource.addEventListener('update', handleStreamPayload as EventListener);
        eventSource.onerror = () => {
          sseConnectedRef.current = false;
          // Close cleanly on proxy drop to prevent noisy browser reconnect error loops; 5-minute cached fetch covers updates
          if (eventSource && eventSource.readyState === EventSource.CLOSED) {
            eventSource.close();
          }
        };
      } catch {
        sseConnectedRef.current = false;
      }
    }

    const liveInterval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      // Rely on SSE push stream; only use 5-minute server-cached backstop when SSE is disconnected
      if (!sseConnectedRef.current) {
        void fetchLiveRegistry(false, controller.signal);
      }
    }, 300_000);

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        void fetchLiveRegistry(false, controller.signal);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      controller.abort();
      if (eventSource) eventSource.close();
      sseConnectedRef.current = false;
      clearInterval(liveInterval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchLiveRegistry, applyRemoteRegistry]);

  // Evaluate active price alerts whenever live NSE/BSE quotes refresh
  React.useEffect(() => {
    evaluateAgainstIPOs(allIPOs);
  }, [allIPOs, evaluateAgainstIPOs]);

  // Propagate single-stock live quote updates from LiveStockTracker
  const handleQuoteUpdate = useCallback((cin: string, quote: LiveStockQuote) => {
    setAllIPOs((prev) =>
      prev.map((ipo) =>
        ipo.company.cin === cin ? { ...ipo, liveQuote: quote } : ipo
      )
    );
    setSelectedIPO((current) =>
      current && current.company.cin === cin ? { ...current, liveQuote: quote } : current
    );
  }, []);

  // Resolve clean /ipo/[slug] path or legacy ?ticker= / ?cin= deep link (including browser back/forward)
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const resolveFromLocation = () => {
      const pathname = window.location.pathname;
      if (pathname.startsWith('/admin')) return;
      const slugMatch = pathname.match(/^\/ipo\/([^/?#]+)/i);
      if (slugMatch?.[1]) {
        const targetSlug = decodeURIComponent(slugMatch[1]).toLowerCase();
        const found = allIPOs.find(
          (i) =>
            getIPOSlug(i) === targetSlug ||
            i.company.ticker?.toLowerCase() === targetSlug ||
            i.company.cin.toLowerCase() === targetSlug
        );
        if (found) {
          setSelectedIPO(found);
          return;
        }
      }
      const params = new URLSearchParams(window.location.search);
      const cinParam = params.get('cin');
      const tickerParam = params.get('ticker');
      if (cinParam) {
        const found = allIPOs.find((i) => i.company.cin.toUpperCase() === cinParam.toUpperCase());
        if (found) setSelectedIPO(found);
      } else if (tickerParam) {
        const found = allIPOs.find((i) => i.company.ticker?.toUpperCase() === tickerParam.toUpperCase());
        if (found) setSelectedIPO(found);
      } else if (pathname === '/' || pathname === '') {
        setSelectedIPO(null);
      }
    };

    resolveFromLocation();
    window.addEventListener('popstate', resolveFromLocation);
    return () => window.removeEventListener('popstate', resolveFromLocation);
  }, [allIPOs.length]);

  // Keep dynamic page title, meta description, OpenGraph, canonical /ipo/[slug] URL, and JSON-LD in sync
  React.useEffect(() => {
    if (isAdminView) {
      document.title = 'Admin Operations Console | IPO Dekho Terminal';
      return;
    }
    applyPageSEO(selectedIPO);
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/admin')) {
      const targetPath = selectedIPO ? `/ipo/${encodeURIComponent(getIPOSlug(selectedIPO))}` : '/';
      if (window.location.pathname !== targetPath || window.location.search) {
        window.history.replaceState({}, '', targetPath);
      }
    }
  }, [isAdminView, selectedIPO?.company.cin, selectedIPO?.liveQuote?.cmp, selectedIPO?.issue.status]);

  // Enforce strict data provenance isolation: only RHP_VERIFIED / DRHP_FILED records reach the public watchboard
  const publicIPOs = useMemo(() => allIPOs.filter(isPubliclyVisibleIPO), [allIPOs]);

  const scalar = currencyUnit === 'CR' ? 1 : 100;
  const unitLabel = currencyUnit === 'CR' ? '₹ Cr' : '₹ Lakhs';

  const handleIPOUploaded = useCallback((newIpo: IPORecord) => {
    setAllIPOs((prev) => [newIpo, ...prev.filter((i) => i.company.cin !== newIpo.company.cin)]);
    if (isPubliclyVisibleIPO(newIpo)) {
      setSelectedIPO(newIpo);
    }
  }, []);

  const handleAdminUpdateIPO = useCallback((updated: IPORecord) => {
    const resolved = evaluateIPOLifecycle(updated).ipo;
    setAllIPOs((prev) => {
      const exists = prev.some((i) => i.company.cin.toUpperCase() === resolved.company.cin.toUpperCase());
      if (exists) {
        return prev.map((i) =>
          i.company.cin.toUpperCase() === resolved.company.cin.toUpperCase() ? resolved : i
        );
      }
      return [resolved, ...prev];
    });
    setSelectedIPO((current) => {
      if (!current) return current;
      if (current.company.cin.toUpperCase() !== resolved.company.cin.toUpperCase()) return current;
      return isPubliclyVisibleIPO(resolved) ? resolved : null;
    });
  }, []);

  const handleAdminAddIPO = useCallback((newIpo: IPORecord) => {
    const resolved = evaluateIPOLifecycle(newIpo).ipo;
    setAllIPOs((prev) => [
      resolved,
      ...prev.filter((i) => i.company.cin.toUpperCase() !== resolved.company.cin.toUpperCase()),
    ]);
  }, []);

  const handleAdminReplaceAllIPOs = useCallback((nextList: IPORecord[]) => {
    const resolved = autoResolveAllIPOs(nextList).ipos;
    setAllIPOs(resolved);
    setSelectedIPO((current) => {
      if (!current) return null;
      const match = resolved.find((i) => i.company.cin.toUpperCase() === current.company.cin.toUpperCase());
      return match && isPubliclyVisibleIPO(match) ? match : null;
    });
  }, []);

  const handleSyncCompleted = async (syncedData?: IPORecord[], syncedAt?: string) => {
    if (Array.isArray(syncedData) && syncedData.length > 0) {
      applyRemoteRegistry(syncedData, syncedAt);
      return;
    }
    await fetchLiveRegistry(true);
  };

  const tabs = [
    { key: 'OVERVIEW', label: 'Company Overview & Objects', icon: Building2 },
    { key: 'REVIEWS', label: 'Expert Reviews & Blogs', icon: Award },
    { key: 'FINANCIALS', label: '3-Year Financials (Ind AS)', icon: BarChart3 },
    { key: 'RATIOS_DUPONT', label: 'DuPont Analysis & Red Flags', icon: Layers },
    { key: 'VALUATION_DCF', label: 'Peer Multiples & DCF Model', icon: TrendingUp },
    { key: 'SUBSCRIPTION', label: 'Institutional Demand & Anchors', icon: Users },
    { key: 'GMP_TRACKER', label: 'Unofficial GMP Tracker', icon: TrendingUp },
    { key: 'RHP_RISKS', label: 'RHP Risk Factors', icon: ShieldAlert },
    { key: 'ANNOUNCEMENTS', label: 'Regulatory Filings & News', icon: Bell },
    { key: 'AI_ASSISTANT', label: 'AI Equity Research Desk', icon: Sparkles },
  ];

  // Institutional Admin Operations Console (/admin) wired directly to shared live store
  if (isAdminView && isAuthenticated) {
    return (
      <>
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#0B0F19] text-slate-300 flex items-center justify-center font-mono text-xs">
              Loading Admin Operations Console...
            </div>
          }
        >
          <AdminConsole
            allIPOs={allIPOs}
            onUpdateIPO={handleAdminUpdateIPO}
            onAddIPO={handleAdminAddIPO}
            onReplaceAllIPOs={handleAdminReplaceAllIPOs}
            onInspectPublicIPO={(ipo) => {
              setSelectedIPO(ipo);
              setActiveTab('OVERVIEW');
            }}
            currencyUnit={currencyUnit}
            setCurrencyUnit={setCurrencyUnit}
            lastLiveSyncAt={lastLiveSyncAt}
            isSyncingLive={isSyncingLive}
            onForceLiveSync={() => fetchLiveRegistry(true)}
          />
        </Suspense>
        <AdminAuthModal />
      </>
    );
  }

  return (
    <div className={`min-h-screen font-sans antialiased flex flex-col transition-colors duration-200 selection:bg-[#B51A2B] selection:text-white ${
      isDark ? 'app-canvas-dark text-[#F4F1EE]' : 'app-canvas-light text-[#161E2F]'
    }`}>
      {/* 6-Color Palette Architectural Ribbon */}
      <div className="palette-spectrum-bar shrink-0" aria-hidden="true" />

      {/* Top Header */}
      <Header
        selectedIPO={selectedIPO}
        allIPOs={publicIPOs}
        onSelectIPO={setSelectedIPO}
        currencyUnit={currencyUnit}
        setCurrencyUnit={setCurrencyUnit}
        onIPOUploaded={handleIPOUploaded}
        onSyncCompleted={handleSyncCompleted}
      />

      {/* Global Regulatory Compliance Warning Banner (Controlled from Admin Tab 5) */}
      {complianceConfig.showWarningBanner && complianceConfig.warningBannerText && (
        <div
          className={`border-b px-4 lg:px-6 py-2 text-xs flex items-center justify-center gap-2 ${
            isDark
              ? 'bg-amber-950/90 border-amber-700/70 text-amber-200'
              : 'bg-amber-50 border-amber-300 text-amber-900'
          }`}
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
          <span className="font-medium text-center">{complianceConfig.warningBannerText}</span>
        </div>
      )}

      {/* Market Overview Live Strip */}
      <MarketOverviewStrip ipos={publicIPOs} scalar={scalar} unitLabel={unitLabel} />

      {/* Continuous Live Streaming Ticker Tape */}
      <MarketTickerTape ipos={publicIPOs} onSelectIPO={setSelectedIPO} selectedIPO={selectedIPO} />

      {/* Main Container */}
      {!selectedIPO ? (
        <main className="flex-1 max-w-7xl w-full mx-auto p-4 lg:p-6">
          <HomePage
            ipos={publicIPOs}
            onSelectIPO={setSelectedIPO}
            onStockFetched={handleIPOUploaded}
            onOpenAllotmentChecker={(cin) => {
              setAllotmentSelectedCin(cin);
              setIsAllotmentOpen(true);
            }}
            scalar={scalar}
            unitLabel={unitLabel}
            lastLiveSyncAt={lastLiveSyncAt}
            isSyncingLive={isSyncingLive}
            nowTick={nowTick}
            liveDeltaMap={liveDeltaMap}
            onRefreshLive={() => fetchLiveRegistry(true)}
          />
        </main>
      ) : (
        <div className="flex-1 flex flex-col">
          {/* Sub-Header Analytical Strip for Selected IPO */}
          <div className={`border-b px-4 lg:px-6 py-4 shadow-xs transition ${
            isDark ? 'bg-[#242F49]/95 border-[#384358]' : 'bg-white/95 border-[#E9DCD6]'
          }`}>
            <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              {/* Company Identity */}
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className={`text-xl sm:text-2xl font-bold tracking-tight font-display ${
                    isDark ? 'text-white' : 'text-[#161E2F]'
                  }`}>
                    {selectedIPO.company.name}
                  </h1>
                  {selectedIPO.company.ticker && (
                    <span className={`text-xs px-2 py-0.5 rounded font-mono font-medium ${
                      isDark ? 'bg-slate-800 text-blue-300 border border-slate-700' : 'bg-blue-50 text-blue-700 border border-blue-200'
                    }`}>
                      {selectedIPO.company.ticker}
                    </span>
                  )}
                  <span
                    className={`text-xs px-2.5 py-0.5 rounded font-mono font-medium ${
                      selectedIPO.issue.status === 'LISTED'
                        ? isDark ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : selectedIPO.issue.status === 'OPEN'
                        ? 'bg-blue-950 text-blue-400 border border-blue-800 animate-pulse'
                        : selectedIPO.issue.status === 'CLOSED'
                        ? isDark ? 'bg-purple-950 text-purple-300 border border-purple-800' : 'bg-purple-50 text-purple-700 border border-purple-200'
                        : selectedIPO.issue.status === 'ALLOTMENT_OUT'
                        ? isDark ? 'bg-cyan-950 text-cyan-300 border border-cyan-800' : 'bg-cyan-50 text-cyan-700 border border-cyan-200'
                        : selectedIPO.issue.status === 'DEFERRED' || selectedIPO.issue.status === 'WITHDRAWN'
                        ? isDark ? 'bg-rose-950 text-rose-300 border border-rose-800' : 'bg-rose-50 text-rose-700 border border-rose-200'
                        : isDark ? 'bg-amber-950 text-amber-300 border border-amber-800' : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}
                  >
                    {selectedIPO.issue.status}
                  </span>
                  <span className={`text-xs px-2 py-0.5 rounded font-mono border ${
                    isDark ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}>
                    {selectedIPO.issue.exchange}
                  </span>
                </div>
                <p className={`text-xs mt-1 font-mono ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}>
                  CIN: {selectedIPO.company.cin} | Sector: {selectedIPO.company.industry}
                </p>
              </div>

              {/* Primary Financial Key Metrics */}
              <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-right">
                <div>
                  <span className={`text-[10px] uppercase tracking-wider font-semibold block ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}>
                    Price Band
                  </span>
                  <span className={`text-sm font-bold font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {selectedIPO.issue.isPriceBandTba || selectedIPO.issue.priceBandHigh === 0
                      ? 'TBA'
                      : `₹${selectedIPO.issue.priceBandLow} - ₹${selectedIPO.issue.priceBandHigh}`}
                  </span>
                  <span className={`text-[10px] font-mono block ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                    Lot: {selectedIPO.issue.lotSize > 0 ? `${selectedIPO.issue.lotSize} Shares` : 'Lot Size Awaited'}
                  </span>
                </div>

                <div className={`pl-4 sm:pl-6 border-l ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                  <span className={`text-[10px] uppercase tracking-wider font-semibold block ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}>
                    Total Issue Size
                  </span>
                  <span className="text-sm font-bold text-blue-600 dark:text-blue-400 font-mono tabular-nums">
                    {selectedIPO.issue.totalIssueSizeCr > 0
                      ? formatIndianCurrency(selectedIPO.issue.totalIssueSizeCr * scalar, unitLabel)
                      : `${selectedIPO.issue.ofsSharesCr} Cr Shares (Awaited)`}
                  </span>
                  <span className="text-[10px] text-amber-500 font-mono block font-semibold">
                    {selectedIPO.issue.freshIssueAmountCr === 0
                      ? '100% OFS'
                      : `Fresh: ${formatIndianCurrency(selectedIPO.issue.freshIssueAmountCr * scalar, unitLabel)}`}
                  </span>
                </div>

                <div className={`pl-4 sm:pl-6 border-l ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                  <span className={`text-[10px] uppercase tracking-wider font-semibold block ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}>
                    QIB Subscription
                  </span>
                  {(() => {
                    const qibMult =
                      selectedIPO.subscriptions.find(
                        (s) => s.category.includes('QIB') || s.category.includes('Qualified')
                      )?.multiplier || 0;
                    const totMult =
                      selectedIPO.subscriptions.find(
                        (s) => s.category.toLowerCase().includes('overall') || s.category.toLowerCase().includes('total')
                      )?.multiplier || 0;
                    return (
                      <>
                        <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                          {qibMult > 0 ? `${qibMult.toFixed(2)}x` : 'N/A (Awaiting Feed)'}
                        </span>
                        <span className={`text-[10px] font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          Total: {totMult > 0 ? `${totMult.toFixed(2)}x` : 'N/A (Awaiting Feed)'}
                        </span>
                      </>
                    );
                  })()}
                </div>

                {selectedIPO.liveQuote && selectedIPO.issue.status === 'LISTED' ? (
                  <div className={`pl-4 sm:pl-6 border-l ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                    <span className="flex items-center justify-end gap-1 text-[10px] uppercase tracking-wider font-semibold text-emerald-500">
                      Live CMP ({selectedIPO.liveQuote.exchangeName || 'NSE/BSE'})
                    </span>
                    <span className={`text-sm font-extrabold font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      ₹{selectedIPO.liveQuote.cmp.toFixed(2)}
                    </span>
                    <span
                      className={`text-[10px] font-mono block font-semibold tabular-nums ${
                        selectedIPO.liveQuote.listingReturnPct >= 0 ? 'text-emerald-500' : 'text-rose-500'
                      }`}
                    >
                      {formatDebutReturnPct(selectedIPO.liveQuote.listingReturnPct)} vs Allotment
                    </span>
                  </div>
                ) : (
                  <div className={`pl-4 sm:pl-6 border-l ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                    <span className={`text-[10px] uppercase tracking-wider font-semibold block ${
                      isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}>
                      Reported GMP
                    </span>
                    <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                      +₹{selectedIPO.gmpQuotes[0]?.gmp || 0}
                    </span>
                    <span className={`text-[10px] font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      {!selectedIPO.issue.isPriceBandTba && selectedIPO.issue.priceBandHigh > 0
                        ? `+${(((selectedIPO.gmpQuotes[0]?.gmp || 0) / selectedIPO.issue.priceBandHigh) * 100).toFixed(1)}% Est.`
                        : 'Price Band Awaited'}
                    </span>
                  </div>
                )}

                <div className={`pl-4 sm:pl-6 border-l hidden sm:block ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                  <div className="flex items-center justify-end gap-1">
                    <span className={`text-[10px] uppercase tracking-wider font-semibold ${
                      isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}>
                      Fundamental Score
                    </span>
                    <ScoreMethodologyPopover ipo={selectedIPO} />
                  </div>
                  <span className="text-sm font-bold text-purple-600 dark:text-purple-400 font-mono">
                    {selectedIPO.scorecard.totalScore}/100
                  </span>
                  <span className={`text-[10px] font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Quantitative Score (Historical Only)
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Tab Navigation Strip */}
          <div className={`border-b px-4 lg:px-6 sticky top-14 z-30 overflow-x-auto no-scrollbar transition ${
            isDark ? 'bg-[#161E2F]/95 border-[#384358] backdrop-blur-md' : 'bg-white/95 border-[#E9DCD6] shadow-2xs backdrop-blur-md'
          }`}>
            <div className="max-w-7xl mx-auto flex space-x-6 text-xs font-semibold whitespace-nowrap">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key as any)}
                    className={`py-3 border-b-2 transition flex items-center gap-1.5 font-sans ${
                      isActive
                        ? isDark
                          ? 'border-[#FFA586] text-[#FFA586] font-bold'
                          : 'border-[#B51A2B] text-[#B51A2B] font-bold'
                        : isDark
                        ? 'border-transparent text-slate-300/80 hover:text-white'
                        : 'border-transparent text-[#384358] hover:text-[#161E2F]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Tab Research Panel (Code-split for instant initial load) */}
          <main className="flex-1 max-w-7xl w-full mx-auto p-4 lg:p-6 space-y-6">
            <Suspense
              fallback={
                <div
                  className={`rounded-xl border p-8 animate-pulse space-y-4 ${
                    isDark ? 'bg-[#242F49]/70 border-[#384358]' : 'bg-white border-[#E9DCD6]'
                  }`}
                >
                  <div className={`h-5 w-48 rounded ${isDark ? 'bg-[#384358]' : 'bg-[#EFE4DF]'}`} />
                  <div className={`h-32 w-full rounded-lg ${isDark ? 'bg-[#161E2F]/70' : 'bg-[#FAF3F0]'}`} />
                </div>
              }
            >
              {activeTab === 'OVERVIEW' && (
                <OverviewTab
                  ipo={selectedIPO}
                  scalar={scalar}
                  unitLabel={unitLabel}
                  onQuoteUpdate={handleQuoteUpdate}
                />
              )}

              {activeTab === 'REVIEWS' && <ReviewsTab ipo={selectedIPO} />}

              {activeTab === 'FINANCIALS' && (
                <FinancialsTab ipo={selectedIPO} scalar={scalar} unitLabel={unitLabel} />
              )}

              {activeTab === 'RATIOS_DUPONT' && (
                <RatiosDuPontTab ipo={selectedIPO} scalar={scalar} unitLabel={unitLabel} />
              )}

              {activeTab === 'VALUATION_DCF' && (
                <ValuationDCFTab ipo={selectedIPO} scalar={scalar} unitLabel={unitLabel} />
              )}

              {activeTab === 'SUBSCRIPTION' && (
                <SubscriptionTab
                  ipo={selectedIPO}
                  allIPOs={publicIPOs}
                  scalar={scalar}
                  unitLabel={unitLabel}
                  isSyncingLive={isSyncingLive}
                  onRefreshLive={() => fetchLiveRegistry(true)}
                />
              )}

              {activeTab === 'GMP_TRACKER' && (
                <GmpTrackerTab
                  ipo={selectedIPO}
                  allIPOs={publicIPOs}
                  onSelectIPO={setSelectedIPO}
                  onOpenAllotmentModal={() => {
                    setAllotmentSelectedCin(selectedIPO.company.cin);
                    setIsAllotmentOpen(true);
                  }}
                  isSyncingLive={isSyncingLive}
                  lastLiveSyncAt={lastLiveSyncAt}
                  onRefreshLive={() => fetchLiveRegistry(true)}
                />
              )}

              {activeTab === 'RHP_RISKS' && <RhpRisksTab ipo={selectedIPO} />}

              {activeTab === 'ANNOUNCEMENTS' && <AnnouncementsTab ipo={selectedIPO} />}

              {activeTab === 'AI_ASSISTANT' && <AIAssistantTab ipo={selectedIPO} />}
            </Suspense>
          </main>
        </div>
      )}

      {/* Direct Registrar Allotment Status Modal (Lazy-loaded on demand) */}
      {isAllotmentOpen && (
        <Suspense fallback={null}>
          <AllotmentCheckerModal
            isOpen={isAllotmentOpen}
            onClose={() => setIsAllotmentOpen(false)}
            ipos={publicIPOs}
            initialSelectedCin={allotmentSelectedCin || selectedIPO?.company.cin}
          />
        </Suspense>
      )}

      {/* Listed IPO Price Alerts Modal (Lazy-loaded only when opened) & Real-Time Toast Prompts */}
      {isPriceAlertModalOpen && (
        <Suspense fallback={null}>
          <PriceAlertModal allIPOs={publicIPOs} onSelectIPO={setSelectedIPO} />
        </Suspense>
      )}
      <PriceAlertToastStack allIPOs={publicIPOs} onSelectIPO={setSelectedIPO} />

      {/* RBAC Admin Operations Login Gate */}
      <AdminAuthModal />

      {/* Legal & SEBI / DPDP Regulatory Disclosures Modal */}
      <LegalComplianceModal
        isOpen={legalModalState.open}
        initialTab={legalModalState.tab}
        onClose={() => setLegalModalState((prev) => ({ ...prev, open: false }))}
        sebiDisclaimerText={complianceConfig.sebiDisclaimerText}
        gmpDisclaimerText={complianceConfig.gmpDisclaimerText}
      />

      {/* Institutional Legal & Regulatory Footer */}
      <div className="palette-spectrum-bar shrink-0 mt-auto" aria-hidden="true" />
      <footer className={`px-4 lg:px-6 py-6 text-xs transition ${
        isDark ? 'bg-[#161E2F]/95 text-slate-300/80' : 'bg-white/95 text-[#384358]'
      }`}>
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row items-center justify-between gap-4">
          <div className="space-y-1 text-center lg:text-left">
            <p className={`font-bold not-italic no-underline font-display tracking-tight ${isDark ? 'text-[#FFA586]' : 'text-[#541A2E]'}`}>
              IPO DEKHO RESEARCH TERMINAL – REGULATORY DATA GOVERNANCE FRAMEWORK
            </p>
            <p className="text-[11px] leading-relaxed">
              {complianceConfig.sebiDisclaimerText} {complianceConfig.gmpDisclaimerText}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 font-mono text-[11px] whitespace-nowrap">
            <button
              type="button"
              onClick={() => setLegalModalState({ open: true, tab: 'TERMS' })}
              className="underline decoration-dotted hover:text-emerald-400 transition cursor-pointer"
            >
              Terms of Use
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => setLegalModalState({ open: true, tab: 'PRIVACY' })}
              className="underline decoration-dotted hover:text-emerald-400 transition cursor-pointer"
            >
              Privacy Policy (DPDP 2023)
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => setLegalModalState({ open: true, tab: 'SEBI_DISCLAIMER' })}
              className="underline decoration-dotted hover:text-emerald-400 transition cursor-pointer"
            >
              SEBI &amp; Exchange Disclaimer
            </button>
            <span className="hidden sm:inline">•</span>
            <span className="hidden sm:inline">INR ({currencyUnit === 'CR' ? '₹ Crores' : '₹ Lakhs'})</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AdminProvider>
        <PriceAlertProvider>
          <AppContent />
        </PriceAlertProvider>
      </AdminProvider>
    </ThemeProvider>
  );
}
