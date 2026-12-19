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
  BarChart3,
  TrendingUp,
  Users,
  Sparkles,
  Award,
  AlertTriangle,
  FileText,
  FileSpreadsheet,
  Download,
  Lock,
  Database,
} from 'lucide-react';

import { PriceAlertToastStack } from './components/PriceAlertToastStack';
import { PriceAlertProvider, usePriceAlerts } from './context/PriceAlertContext';
import { autoResolveAllIPOs, evaluateIPOLifecycle } from './services/ipoLifecycleEngine';
import { applyPageSEO } from './services/seoManager';
import { formatIndianCurrency, getIPOSlug, getValuationMultipleSummary } from './services/financialMathEngine';
import { LegalComplianceModal, LegalTabKey } from './components/LegalComplianceModal';
import { ScoreMethodologyPopover } from './components/ScoreMethodologyPopover';
import { SentimentIndexPopover } from './components/SentimentIndexPopover';
import { trackDownloadAsset, trackEvent, trackModelInteraction } from './services/telemetryTracker';
import { isSafeHttpUrl } from './types/admin';
import type { LivePrimaryMarketMeta } from './services/livePrimaryMarketFeed';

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
const ValuationDuPontTab = lazy(() =>
  import('./components/tabs/ValuationDuPontTab').then((m) => ({ default: m.ValuationDuPontTab }))
);
const SubscriptionTab = lazy(() => import('./components/tabs/SubscriptionTab').then((m) => ({ default: m.SubscriptionTab })));
const MarketSignalsHubTab = lazy(() =>
  import('./components/tabs/MarketSignalsHubTab').then((m) => ({ default: m.MarketSignalsHubTab }))
);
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
  const { isAdminView, isAuthenticated, complianceConfig, openAdminConsole, session } = useAdmin();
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
  const [liveMeta, setLiveMeta] = useState<LivePrimaryMarketMeta | null>(null);
  const [isSyncingLive, setIsSyncingLive] = useState<boolean>(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncRetryCount, setSyncRetryCount] = useState<number>(0);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [liveDeltaMap, setLiveDeltaMap] = useState<Record<string, LiveCellDelta>>({});
  const sseConnectedRef = useRef<boolean>(false);
  const syncInFlightRef = useRef<boolean>(false);
  const activeSyncAbortRef = useRef<AbortController | null>(null);
  const activeSyncIdRef = useRef<number>(0);
  const [activeTab, setActiveTab] = useState<
    | 'OVERVIEW'
    | 'REVIEWS'
    | 'FINANCIALS'
    | 'VALUATION_DUPONT'
    | 'SUBSCRIPTION'
    | 'SIGNALS_RISKS_AI'
  >('OVERVIEW');

  // Track dwell-time telemetry whenever user views homepage, switches analytical tabs, hides tab, or enters Admin
  const tabStartRef = useRef<{ tab: string; ipoSlug: string; ipoName: string; startedAt: number } | null>(null);
  const flushCurrentDwell = useCallback((resetStart = false) => {
    const prev = tabStartRef.current;
    if (!prev) return;
    const now = Date.now();
    const durationSec = Math.max(1, Math.round((now - prev.startedAt) / 1000));
    trackModelInteraction({
      modelType: prev.tab,
      ipoSlug: prev.ipoSlug,
      ipoName: prev.ipoName,
      action: 'tab_dwell',
      durationSec,
    });
    if (resetStart) {
      tabStartRef.current = { ...prev, startedAt: now };
    } else {
      tabStartRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    flushCurrentDwell(false);
    if (isAdminView) {
      return;
    }
    const now = Date.now();
    if (selectedIPO) {
      const slug = getIPOSlug(selectedIPO);
      tabStartRef.current = {
        tab: activeTab,
        ipoSlug: slug,
        ipoName: selectedIPO.company.name,
        startedAt: now,
      };
      trackModelInteraction({
        modelType: activeTab,
        ipoSlug: slug,
        ipoName: selectedIPO.company.name,
        action: 'tab_open',
        durationSec: 0,
      });
    } else {
      tabStartRef.current = {
        tab: 'HOMEPAGE_WATCHBOARD',
        ipoSlug: 'homepage-watchboard',
        ipoName: 'Live Watchboard',
        startedAt: now,
      };
      trackModelInteraction({
        modelType: 'HOMEPAGE_WATCHBOARD',
        ipoSlug: 'homepage-watchboard',
        ipoName: 'Live Watchboard',
        action: 'page_view',
        durationSec: 0,
      });
    }
  }, [isAdminView, selectedIPO?.company.cin, activeTab, flushCurrentDwell]);

  React.useEffect(() => {
    const handleVisibilityOrHide = () => {
      if (document.visibilityState === 'hidden') {
        flushCurrentDwell(true);
      }
    };
    const handlePageHide = () => {
      flushCurrentDwell(false);
    };
    document.addEventListener('visibilitychange', handleVisibilityOrHide);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrHide);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [flushCurrentDwell]);

  // Discrete Ctrl+Shift+A / Cmd+Shift+A shortcut for authorized operators to open Admin Console
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        openAdminConsole();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openAdminConsole]);

  const handleDownloadAnchorListCsv = (ipo: IPORecord) => {
    const anchors = ipo.anchorInvestors || [];
    const header = ['Investor Name', 'Category', 'Allotted Amount (INR Cr)', '% of Anchor Book', '30-Day Lock-in', '90-Day Lock-in'];
    const rows = anchors.map((a) => [
      `"${String(a.name || '').replace(/"/g, '""')}"`,
      `"${String(a.category || '').replace(/"/g, '""')}"`,
      String(a.allocationAmountCr ?? 0),
      String(a.percentOfAnchorBook ?? 0),
      `"${String(a.lockIn30DayDate || '30 Days Post-Allotment').replace(/"/g, '""')}"`,
      `"${String(a.lockIn90DayDate || '90 Days Post-Allotment').replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${ipo.company.name.replace(/\s+/g, '_')}_Anchor_Book.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    trackDownloadAsset({
      ipoSlug: getIPOSlug(ipo),
      ipoName: ipo.company.name,
      ipoCin: ipo.company.cin,
      assetType: 'ANCHOR_LIST',
    });
  };

  const handleQuickPdfDownload = async (ipo: IPORecord) => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const { downloadIPOResearchPDF } = await import('./services/pdfExport');
      downloadIPOResearchPDF(ipo);
      trackDownloadAsset({
        ipoSlug: getIPOSlug(ipo),
        ipoName: ipo.company.name,
        ipoCin: ipo.company.cin,
        assetType: 'RHP',
      });
    } catch (err) {
      console.error('Quick PDF export failed:', err);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleQuickExcelDownload = async (ipo: IPORecord) => {
    const slug = getIPOSlug(ipo);
    trackEvent({
      event_name: 'paywall_cta_click',
      ipo_slug: slug,
      ipo_name: ipo.company.name,
      ipo_cin: ipo.company.cin,
      tier_selected: 'excel_model_download',
    });
    try {
      const { generateExcelWorkbook } = await import('./services/excelExport');
      const blob = await generateExcelWorkbook(ipo);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${ipo.company.name.replace(/\s+/g, '_')}_Financial_Model.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      trackDownloadAsset({
        ipoSlug: slug,
        ipoName: ipo.company.name,
        ipoCin: ipo.company.cin,
        assetType: 'EXCEL_MODEL',
      });
    } catch (err) {
      console.error('Quick Excel download failed:', err);
    }
  };

  const applyRemoteRegistry = useCallback(
    (remoteIpos: IPORecord[], syncedAt?: string, meta?: LivePrimaryMarketMeta | null) => {
      if (meta) {
        setLiveMeta(meta);
      }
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
    },
    []
  );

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

  // Fetch full live-synced IPO registry with 12s AbortController timeout, overlap protection, and guaranteed cleanup
  const fetchLiveRegistry = useCallback(
    async (forceRefresh = false, parentSignal?: AbortSignal) => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setSyncError('Offline — showing cached data.');
        return;
      }
      // Avoid overlapping Auto Sync ticks; manual forceRefresh skips only if a manual refresh is literally finishing
      if (syncInFlightRef.current) {
        if (!forceRefresh) return;
        activeSyncAbortRef.current?.abort();
      }

      const syncId = ++activeSyncIdRef.current;
      const reqController = new AbortController();
      activeSyncAbortRef.current = reqController;
      syncInFlightRef.current = true;
      setIsSyncingLive(true);

      const onParentAbort = () => reqController.abort();
      parentSignal?.addEventListener('abort', onParentAbort, { once: true });

      const timeoutMs = 12_000;
      const timeoutHandle = window.setTimeout(() => {
        reqController.abort(new DOMException('Live sync timed out after 12s', 'TimeoutError'));
      }, timeoutMs);

      const url = forceRefresh ? '/api/v1/ipo/full?refresh=1' : '/api/v1/ipo/full';

      try {
        const res = await fetch(url, { signal: reqController.signal, cache: 'no-store' });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} from /api/v1/ipo/full`);
        }
        const payload = await res.json();
        if (parentSignal?.aborted || activeSyncIdRef.current !== syncId) return;
        if (!payload?.success || !Array.isArray(payload.data) || payload.data.length === 0) {
          throw new Error('Server returned an empty IPO payload');
        }

        applyRemoteRegistry(payload.data, payload.syncedAt, payload.liveMeta);
        setSyncError(
          Array.isArray(payload.syncErrors) && payload.syncErrors.length > 0
            ? payload.syncErrors[0]
            : null
        );
        setSyncRetryCount(0);
      } catch (err: any) {
        if (parentSignal?.aborted || activeSyncIdRef.current !== syncId) return;
        const isTimeout = err?.name === 'TimeoutError' || /timed out/i.test(String(err?.message || ''));
        const isAbort = err?.name === 'AbortError';
        if (isAbort && !isTimeout) return;

        const message = isTimeout
          ? 'Sync timed out (12s) — showing last cached update'
          : err?.message || 'Live feed temporarily unavailable';
        console.warn('[AutoSync] Fetch failed:', message);
        setSyncError(message);
        setSyncRetryCount((c) => c + 1);
      } finally {
        window.clearTimeout(timeoutHandle);
        parentSignal?.removeEventListener('abort', onParentAbort);
        if (activeSyncIdRef.current === syncId) {
          syncInFlightRef.current = false;
          activeSyncAbortRef.current = null;
          setIsSyncingLive(false);
        }
      }
    },
    [applyRemoteRegistry]
  );

  // Real-time SSE push stream + 30s Auto Sync interval (skips overlaps; pauses fast polling when market is closed)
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
              applyRemoteRegistry(payload.data, payload.syncedAt, payload.liveMeta);
              setSyncError(null);
              setSyncRetryCount(0);
            }
          } catch {
            // Ignore malformed SSE event
          }
        };
        eventSource.addEventListener('snapshot', handleStreamPayload as EventListener);
        eventSource.addEventListener('update', handleStreamPayload as EventListener);
        eventSource.onerror = () => {
          sseConnectedRef.current = false;
          if (eventSource && eventSource.readyState === EventSource.CLOSED) {
            eventSource.close();
          }
        };
      } catch {
        sseConnectedRef.current = false;
      }
    }

    // 30-second Auto Sync tick: skips when already in flight, tab hidden, or SSE already delivering fresh updates
    const liveInterval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (syncInFlightRef.current) return;
      if (!sseConnectedRef.current) {
        void fetchLiveRegistry(false, controller.signal);
      }
    }, 30_000);

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden && !syncInFlightRef.current) {
        void fetchLiveRegistry(false, controller.signal);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      controller.abort();
      activeSyncAbortRef.current?.abort();
      syncInFlightRef.current = false;
      setIsSyncingLive(false);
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
    { key: 'VALUATION_DUPONT', label: 'Valuation & DuPont', icon: TrendingUp },
    { key: 'SUBSCRIPTION', label: 'Institutional Demand & Anchors', icon: Users },
    { key: 'SIGNALS_RISKS_AI', label: 'GMP, Risks, News & AI', icon: Sparkles },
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
            publicIPOs={publicIPOs}
            liveMeta={liveMeta}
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
            syncError={syncError}
            syncRetryCount={syncRetryCount}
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
                  {selectedIPO.company.ticker && (
                    <span className={`text-xs px-2 py-0.5 rounded font-mono font-bold border ${
                      isDark ? 'bg-slate-800 text-sky-300 border-slate-700' : 'bg-slate-100 text-slate-800 border-slate-300'
                    }`}>
                      {selectedIPO.company.ticker}
                    </span>
                  )}
                  <span className={`text-xs px-2 py-0.5 rounded font-mono border ${
                    isDark ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}>
                    {selectedIPO.issue.boardType === 'SME' || /sme|emerge/i.test(selectedIPO.issue.exchange)
                      ? 'SME'
                      : 'Mainboard'}{' '}
                    · {selectedIPO.issue.exchange}
                  </span>
                </div>
                <p className={`text-xs mt-1 font-mono ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}>
                  CIN: {selectedIPO.company.cin} · Sector: {selectedIPO.company.industry}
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

                <div className={`pl-4 sm:pl-6 border-l ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                  <span className={`text-[10px] uppercase tracking-wider font-semibold block ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}>
                    Valuation (P/E)
                  </span>
                  {(() => {
                    const val = getValuationMultipleSummary(selectedIPO);
                    return (
                      <>
                        <span className={`text-sm font-bold font-mono tabular-nums ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          {val.valuationMultipleLabel}
                        </span>
                        <span
                          className={`text-[10px] font-mono block ${
                            val.peerSpreadPct !== null && val.peerSpreadPct <= -5
                              ? 'text-emerald-500'
                              : val.peerSpreadPct !== null && val.peerSpreadPct >= 15
                              ? 'text-rose-500'
                              : isDark
                              ? 'text-slate-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {val.peerSpreadLabel}
                        </span>
                      </>
                    );
                  })()}
                </div>

                <div className={`pl-4 sm:pl-6 border-l ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                  <span className={`text-[10px] uppercase tracking-wider font-semibold block mb-0.5 ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}>
                    Sentiment Index
                  </span>
                  <div className="flex justify-end">
                    <SentimentIndexPopover ipo={selectedIPO} isDark={isDark} />
                  </div>
                </div>

                <div className={`pl-4 sm:pl-6 border-l hidden xl:block ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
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
                    Historical Ind AS Only
                  </span>
                </div>
              </div>
            </div>

            {/* Institutional Source Attribution & Tracked Primary Filing Downloads Strip */}
            <div
              className={`max-w-7xl mx-auto mt-3 pt-2.5 border-t flex flex-col md:flex-row md:items-center justify-between gap-2 text-[11px] font-mono ${
                isDark ? 'border-[#2C374C] text-slate-400' : 'border-[#EFE4DF] text-slate-500'
              }`}
            >
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Database className="h-3 w-3 text-emerald-500 shrink-0" />
                  <span>Data Source: SEBI RHP &amp; NSE/BSE Live Feed</span>
                </span>
                <span className="opacity-40">·</span>
                <span>GMP: Market Aggregator (Indicative)</span>
                {lastLiveSyncAt && (
                  <>
                    <span className="opacity-40">·</span>
                    <span>
                      Last Updated:{' '}
                      {new Date(lastLiveSyncAt).toLocaleTimeString('en-IN', {
                        timeZone: 'Asia/Kolkata',
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: false,
                      })}{' '}
                      IST
                    </span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {selectedIPO.issue.rhpUrl && isSafeHttpUrl(selectedIPO.issue.rhpUrl) && (
                  <a
                    href={selectedIPO.issue.rhpUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      trackDownloadAsset({
                        ipoSlug: getIPOSlug(selectedIPO),
                        ipoName: selectedIPO.company.name,
                        ipoCin: selectedIPO.company.cin,
                        assetType: selectedIPO.provenanceTag === 'DRHP_FILED' ? 'DRHP' : 'RHP',
                      })
                    }
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10.5px] font-semibold transition ${
                      isDark
                        ? 'bg-slate-800/80 border-slate-700 text-slate-200 hover:border-blue-500 hover:text-blue-300'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-blue-400 hover:text-blue-700'
                    }`}
                  >
                    <FileText className="h-3 w-3 text-blue-500" />
                    <span>{selectedIPO.provenanceTag === 'DRHP_FILED' ? 'DRHP PDF' : 'RHP PDF'}</span>
                  </a>
                )}

                {(selectedIPO.anchorInvestors?.length || 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => handleDownloadAnchorListCsv(selectedIPO)}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10.5px] font-semibold transition cursor-pointer ${
                      isDark
                        ? 'bg-slate-800/80 border-slate-700 text-slate-200 hover:border-amber-500 hover:text-amber-300'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-amber-400 hover:text-amber-800'
                    }`}
                  >
                    <Download className="h-3 w-3 text-amber-500" />
                    <span>Anchor CSV ({selectedIPO.anchorInvestors.length})</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleQuickPdfDownload(selectedIPO)}
                  disabled={isExportingPdf}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10.5px] font-semibold transition cursor-pointer disabled:opacity-60 ${
                    isDark
                      ? 'bg-rose-950/60 border-rose-700/60 text-rose-300 hover:bg-rose-900/60'
                      : 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100'
                  }`}
                  title="Download one-click PDF research summary for this IPO"
                >
                  <FileText className="h-3 w-3 text-rose-500" />
                  <span>{isExportingPdf ? 'Building PDF...' : 'PDF Summary'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleQuickExcelDownload(selectedIPO)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10.5px] font-semibold transition cursor-pointer ${
                    isDark
                      ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300 hover:bg-emerald-900/60'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                  }`}
                >
                  <FileSpreadsheet className="h-3 w-3 text-emerald-500" />
                  <span>Excel Model (.xlsx)</span>
                </button>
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
                  currencyUnit={currencyUnit}
                  setCurrencyUnit={setCurrencyUnit}
                  onQuoteUpdate={handleQuoteUpdate}
                />
              )}

              {activeTab === 'REVIEWS' && <ReviewsTab ipo={selectedIPO} />}

              {activeTab === 'FINANCIALS' && (
                <FinancialsTab ipo={selectedIPO} scalar={scalar} unitLabel={unitLabel} />
              )}

              {activeTab === 'VALUATION_DUPONT' && (
                <ValuationDuPontTab ipo={selectedIPO} scalar={scalar} unitLabel={unitLabel} />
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

              {activeTab === 'SIGNALS_RISKS_AI' && (
                <MarketSignalsHubTab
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
            <span>•</span>
            <button
              type="button"
              onClick={openAdminConsole}
              className={`inline-flex items-center gap-1 underline decoration-dotted transition cursor-pointer ${
                isAuthenticated
                  ? 'text-emerald-500 font-semibold'
                  : isDark
                  ? 'text-slate-400 hover:text-slate-200'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
              title={
                isAuthenticated
                  ? `Open Admin Operations Console (${session?.operatorName}) · Shortcut: Ctrl+Shift+A`
                  : 'Restricted Admin Operations & Telemetry Console (/admin · Ctrl+Shift+A)'
              }
            >
              <Lock className="h-3 w-3" />
              <span>{isAuthenticated ? 'Admin Console (Active)' : 'Admin Operations'}</span>
            </button>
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
