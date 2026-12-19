import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Download,
  RefreshCw,
  SearchX,
  Flame,
  Clock,
  FileSpreadsheet,
  FileText,
  Trash2,
  PlusCircle,
  Radio,
  CheckCircle2,
  Filter,
  IndianRupee,
  Lock,
  TrendingUp,
  Globe2,
  ExternalLink,
  Wrench,
  Eye,
} from 'lucide-react';
import { AdminRole, AuditLogEntry, canRoleIngestIPO } from '../../types/admin';
import { IPORecord } from '../../types/ipo';
import { LivePrimaryMarketMeta } from '../../services/livePrimaryMarketFeed';
import { AdminAnalyticsSummary, AssetDownloadType, TelemetryEventType } from '../../types/telemetry';
import { isGmpQuoteAvailable } from '../../services/financialMathEngine';

export type AnalyticsWorkspaceView = 'OVERVIEW' | 'DOWNLOADS' | 'SEARCH_GAPS' | 'STREAM';

interface AdminTab6AnalyticsProps {
  authToken: string;
  role: AdminRole;
  viewMode: AnalyticsWorkspaceView;
  publicIPOs: IPORecord[];
  liveMeta: LivePrimaryMarketMeta | null;
  isSyncingLive: boolean;
  onForceLiveSync: () => Promise<void>;
  onInspectPublicIPO: (ipo: IPORecord) => void;
  onOpenLivePages: () => void;
  onJumpToHotfix: (cin: string) => void;
  onOpenIngestModal: () => void;
  onJumpToEmergencyOverride?: () => void;
  onAuditAppended: (entry: AuditLogEntry) => void;
  onNotify: (toast: { tone: 'success' | 'error' | 'warning' | 'info'; title: string; detail?: string }) => void;
}

const ASSET_LABELS: Record<AssetDownloadType, { label: string; tone: string }> = {
  RHP: { label: 'RHP PDF', tone: 'text-sky-300 bg-sky-950/60 border-sky-700/60' },
  DRHP: { label: 'DRHP PDF', tone: 'text-indigo-300 bg-indigo-950/60 border-indigo-700/60' },
  ANCHOR_LIST: { label: 'Anchor CSV', tone: 'text-amber-300 bg-amber-950/60 border-amber-700/60' },
  EXCEL_MODEL: { label: 'Excel (.xlsx)', tone: 'text-emerald-300 bg-emerald-950/60 border-emerald-700/60' },
};

const TIER_LABELS: Record<string, string> = {
  single_ipo_149: 'Single IPO Pass (₹149)',
  annual_pro_2999: 'Annual Terminal Pro (₹2,999/yr)',
  excel_model_download: 'Download .xlsx Model',
};

function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '0s';
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${s}s`;
}

export const AdminTab6Analytics: React.FC<AdminTab6AnalyticsProps> = ({
  authToken,
  role,
  viewMode,
  publicIPOs,
  liveMeta,
  isSyncingLive,
  onForceLiveSync,
  onInspectPublicIPO,
  onOpenLivePages,
  onJumpToHotfix,
  onOpenIngestModal,
  onAuditAppended,
  onNotify,
}) => {
  const [range, setRange] = useState<'24h' | '7d' | '30d' | 'all'>('7d');
  const [summary, setSummary] = useState<AdminAnalyticsSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [assetFilter, setAssetFilter] = useState<'ALL' | AssetDownloadType>('ALL');
  const [eventStreamFilter, setEventStreamFilter] = useState<'ALL' | TelemetryEventType>('ALL');
  const [resolvingQuery, setResolvingQuery] = useState<string | null>(null);

  const canResolveGaps = canRoleIngestIPO(role);

  const fetchAnalytics = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/v1/admin/analytics?range=${encodeURIComponent(range)}`, {
          headers: {
            Authorization: `Bearer ${authToken}`,
          },
        });
        const payload = await res.json();
        if (!res.ok || !payload?.success) {
          throw new Error(payload?.error || 'Unable to fetch analytics summary.');
        }
        setSummary(payload.data as AdminAnalyticsSummary);
      } catch (err: any) {
        setError(err?.message || 'Network error loading live analytics.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [authToken, range]
  );

  useEffect(() => {
    void fetchAnalytics(false);
  }, [fetchAnalytics]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => {
      void fetchAnalytics(true);
    }, 15_000);
    return () => window.clearInterval(id);
  }, [autoRefresh, fetchAnalytics]);

  const filteredLeaderboard = useMemo(() => {
    if (!summary) return [];
    if (assetFilter === 'ALL') return summary.downloadLeaderboard;
    return summary.downloadLeaderboard.filter((item) => item.assetType === assetFilter);
  }, [summary, assetFilter]);

  const filteredEvents = useMemo(() => {
    if (!summary) return [];
    if (eventStreamFilter === 'ALL') return summary.recentEvents;
    return summary.recentEvents.filter((ev) => ev.eventType === eventStreamFilter);
  }, [summary, eventStreamFilter]);

  const handleResolveSearchGap = async (query: string) => {
    if (!canResolveGaps) return;
    setResolvingQuery(query);
    try {
      const res = await fetch('/api/v1/admin/analytics/search-gap', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ query }),
      });
      const payload = await res.json();
      if (!res.ok || !payload?.success) {
        throw new Error(payload?.error || 'Failed to resolve search gap.');
      }
      if (payload.auditEntry) onAuditAppended(payload.auditEntry);
      onNotify({
        tone: 'success',
        title: 'Search gap resolved',
        detail: `Cleared ${payload.removed} zero-result log(s) for "${query}".`,
      });
      await fetchAnalytics(true);
    } catch (err: any) {
      onNotify({ tone: 'error', title: 'Could not clear search gap', detail: err?.message });
    } finally {
      setResolvingQuery(null);
    }
  };

  const handleExportAnalyticsCsv = () => {
    if (!summary) return;
    const rows: string[][] = [
      ['Section', 'Item', 'Category / Model', 'Count', 'Secondary Metric', 'Last Activity IST'],
      ...(summary.paywallAnalytics?.topPaywallIpos || []).map((p) => [
        'PAYWALL_FUNNEL',
        p.ipoName,
        p.ipoSlug,
        String(p.totalClicks),
        `₹149:${p.singleIpoClicks} | Pro:${p.annualProClicks} | .xlsx:${p.excelCtaClicks}`,
        p.lastClickedIst,
      ]),
      ...summary.downloadLeaderboard.map((d) => [
        'DOWNLOAD_LEADERBOARD',
        d.ipoName,
        d.assetType,
        String(d.downloads),
        `${d.sharePct}% share`,
        d.lastDownloadedIst,
      ]),
      ...summary.engagementHeatmap.map((h) => [
        'ENGAGEMENT_HEATMAP',
        h.label,
        h.modelType,
        String(h.interactions),
        `Avg ${h.avgDurationSec}s / Heat ${h.heatScore}%`,
        h.lastUsedIst,
      ]),
      ...summary.searchGapReport.map((g) => [
        'SEARCH_GAP_REPORT',
        g.query,
        g.lastFiltersSummary,
        String(g.count),
        '0 Results',
        g.lastSearchedIst,
      ]),
    ];
    const csv = rows
      .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `IPO_Dekho_UserBehavior_Analytics_${range}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const paywall = summary?.paywallAnalytics || {
    totalPaywallClicks: 0,
    singleIpoClicks: 0,
    annualProClicks: 0,
    excelCtaClicks: 0,
    estimatedIntentValueInr: 0,
    topPaywallIpos: [],
  };

  const liveCounts = useMemo(() => {
    const open: IPORecord[] = [];
    const upcoming: IPORecord[] = [];
    let closed = 0;
    let listed = 0;
    for (const item of publicIPOs) {
      if (item.issue.status === 'OPEN') open.push(item);
      else if (item.issue.status === 'UPCOMING') upcoming.push(item);
      else if (item.issue.status === 'CLOSED' || item.issue.status === 'ALLOTMENT_OUT') closed += 1;
      else if (item.issue.status === 'LISTED') listed += 1;
    }
    return {
      open,
      upcoming,
      closed,
      listed,
      activeHighlight: [...open, ...upcoming].slice(0, 8),
    };
  }, [publicIPOs]);

  const viewTitles: Record<AnalyticsWorkspaceView, { title: string; subtitle: string }> = {
    OVERVIEW: {
      title: 'Live Terminal Data & User Behavior Intelligence',
      subtitle: 'Live NSE/BSE IPO watchboard status combined with real-time user behavior, dwell time & heatmaps',
    },
    DOWNLOADS: {
      title: 'High-Intent Asset Downloads & Document Demand',
      subtitle: 'Live leaderboard of most-downloaded RHPs, DRHPs, Anchor Books & 5-Tab Excel Models',
    },
    SEARCH_GAPS: {
      title: 'Investor Search Gaps & Unmet IPO Discovery',
      subtitle: 'Queries returning 0 results ranked by demand so you know exactly which DRHPs to onboard next',
    },
    STREAM: {
      title: 'Real-Time User Telemetry Event Stream',
      subtitle: 'Granular structured events: model_interaction · download_asset · search_and_filter · paywall_cta_click',
    },
  };

  return (
    <div className="space-y-5">
      {/* Unified Analytics Control Header */}
      <div className="bg-[#111827] border border-slate-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-bold text-white tracking-tight">{viewTitles[viewMode].title}</h2>
          </div>
          <p className="text-xs text-slate-400 mt-0.5 font-mono">
            {viewTitles[viewMode].subtitle}
            {summary?.generatedAtIst ? ` · Synced ${summary.generatedAtIst}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg bg-[#0B0F19] border border-slate-800 p-0.5 text-[11px] font-mono">
            {(
              [
                { id: '24h', label: '24H' },
                { id: '7d', label: '7D' },
                { id: '30d', label: '30D' },
                { id: 'all', label: 'ALL' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                  range === opt.id ? 'bg-emerald-600 text-white font-bold' : 'text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-mono inline-flex items-center gap-1.5 transition cursor-pointer ${
              autoRefresh
                ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300'
                : 'bg-[#0B0F19] border-slate-700 text-slate-400 hover:text-white'
            }`}
          >
            <Radio className={`h-3 w-3 ${autoRefresh ? 'text-emerald-400 animate-pulse' : 'text-slate-500'}`} />
            <span>{autoRefresh ? 'Live 15s' : 'Paused'}</span>
          </button>

          <button
            type="button"
            onClick={() => void fetchAnalytics(false)}
            disabled={loading}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-mono text-slate-200 inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin text-emerald-400' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleExportAnalyticsCsv}
            disabled={!summary}
            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-mono font-semibold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            <Download className="h-3 w-3" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/50 bg-rose-950/40 p-3.5 text-xs text-rose-200 font-mono">
          {error}
        </div>
      )}

      {/* Always-Visible Executive Behavior KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-3.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
            Total Behavior Events
          </div>
          <div className="text-xl font-mono font-bold text-white tabular-nums mt-1">
            {(summary?.kpis.totalEvents ?? 0).toLocaleString('en-IN')}
          </div>
          <div className="text-[10.5px] font-mono text-slate-400 mt-1">
            {summary?.kpis.uniqueIposAccessed ?? 0} unique IPOs analyzed
          </div>
        </div>

        <div className="bg-[#111827] border border-amber-500/35 rounded-xl p-3.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-amber-400 flex items-center gap-1">
            <Lock className="h-3 w-3" /> Paywall CTA Clicks
          </div>
          <div className="text-xl font-mono font-bold text-amber-300 tabular-nums mt-1">
            {paywall.totalPaywallClicks.toLocaleString('en-IN')}
          </div>
          <div className="text-[10.5px] font-mono text-slate-400 mt-1">
            Est. Intent: ₹{paywall.estimatedIntentValueInr.toLocaleString('en-IN')}
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-xl p-3.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-400">
            Asset Downloads
          </div>
          <div className="text-xl font-mono font-bold text-emerald-300 tabular-nums mt-1">
            {(summary?.kpis.totalDownloads ?? 0).toLocaleString('en-IN')}
          </div>
          <div className="text-[10.5px] font-mono text-slate-400 mt-1">
            RHP {summary?.downloadsByType.RHP ?? 0} · .xlsx {summary?.downloadsByType.EXCEL_MODEL ?? 0}
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-xl p-3.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-sky-400">
            Avg Model Dwell Time
          </div>
          <div className="text-xl font-mono font-bold text-sky-300 tabular-nums mt-1">
            {formatDuration(summary?.kpis.avgModelDwellSec ?? 0)}
          </div>
          <div className="text-[10.5px] font-mono text-slate-400 mt-1">
            {(summary?.kpis.totalModelInteractions ?? 0).toLocaleString('en-IN')} model views
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-xl p-3.5 col-span-2 lg:col-span-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-rose-400">
            Search Gap Rate
          </div>
          <div className="text-xl font-mono font-bold text-rose-300 tabular-nums mt-1">
            {(summary?.kpis.zeroResultRatePct ?? 0).toFixed(1)}%
          </div>
          <div className="text-[10.5px] font-mono text-slate-400 mt-1">
            {summary?.kpis.zeroResultSearches ?? 0} missed / {summary?.kpis.totalSearches ?? 0} searches
          </div>
        </div>
      </div>

      {/* VIEW 1: OVERVIEW (Live Page Data Snapshot + User Behavior & Heatmap) */}
      {viewMode === 'OVERVIEW' && (
        <div className="space-y-5">
          {/* Live Public Terminal Data Strip */}
          <div className="bg-[#111827] border border-emerald-500/30 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
                  <Globe2 className="h-4 w-4 text-emerald-400" />
                  Live Public Terminal Data Snapshot ({publicIPOs.length} Published IPOs)
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5 font-mono">
                  Open {liveCounts.open.length} · Upcoming {liveCounts.upcoming.length} · Closed/Allotment {liveCounts.closed} · Listed {liveCounts.listed}
                  {liveMeta
                    ? ` · Exchange Feed: ${liveMeta.calendarRowsFetched} calendar / ${liveMeta.subscriptionRowsFetched} sub / ${liveMeta.gmpRowsFetched} GMP`
                    : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isSyncingLive}
                  onClick={() => void onForceLiveSync()}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-mono text-emerald-300 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-55"
                >
                  <RefreshCw className={`h-3 w-3 ${isSyncingLive ? 'animate-spin' : ''}`} />
                  <span>{isSyncingLive ? 'Syncing...' : 'Sync Live Feeds'}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenLivePages}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-mono font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Globe2 className="h-3 w-3" />
                  <span>Inspect All {publicIPOs.length} Live Issues</span>
                </button>
              </div>
            </div>

            {liveCounts.activeHighlight.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-[#0B0F19] text-[10px] font-mono uppercase tracking-wider text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2 px-4">Active Live Issue on Public Page</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3 text-right">Price Band</th>
                      <th className="py-2 px-3 text-right">Live GMP</th>
                      <th className="py-2 px-3 text-right">Total Sub</th>
                      <th className="py-2 px-4 text-right">Quick Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                    {liveCounts.activeHighlight.map((ipo) => {
                      const isTba = !!ipo.issue.isPriceBandTba || ipo.issue.priceBandHigh <= 0;
                      const primaryGmpQuote = ipo.gmpQuotes[0];
                      const hasGmpQuote = isGmpQuoteAvailable(primaryGmpQuote);
                      const gmp = primaryGmpQuote?.gmp ?? 0;
                      const gmpPct =
                        hasGmpQuote && !isTba && ipo.issue.priceBandHigh > 0
                          ? (gmp / ipo.issue.priceBandHigh) * 100
                          : null;
                      const totalSub =
                        ipo.subscriptions.find(
                          (s) =>
                            s.category.toLowerCase().includes('overall') ||
                            s.category.toLowerCase().includes('total')
                        )?.multiplier || 0;

                      return (
                        <tr key={ipo.company.cin} className="hover:bg-slate-800/35">
                          <td className="py-2 px-4 font-sans font-semibold text-slate-100">
                            {ipo.company.name}
                            <span className="ml-2 text-[10px] font-mono font-normal text-slate-400">
                              {ipo.issue.boardType === 'SME' || /sme|emerge/i.test(ipo.issue.exchange)
                                ? 'SME'
                                : 'Mainboard'}
                            </span>
                          </td>
                          <td className="py-2 px-3">
                            <span
                              className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${
                                ipo.issue.status === 'OPEN'
                                  ? 'bg-emerald-950/70 border-emerald-700 text-emerald-300'
                                  : 'bg-amber-950/70 border-amber-700 text-amber-300'
                              }`}
                            >
                              {ipo.issue.status}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right text-slate-200">
                            {isTba ? 'TBA' : `₹${ipo.issue.priceBandLow}–₹${ipo.issue.priceBandHigh}`}
                          </td>
                          <td className="py-2 px-3 text-right">
                            {hasGmpQuote ? (
                              <span className={gmp > 0 ? 'text-emerald-300 font-bold' : gmp < 0 ? 'text-rose-300 font-bold' : 'text-slate-300 font-bold'}>
                                {gmp > 0 ? `+₹${gmp}` : gmp < 0 ? `-₹${Math.abs(gmp)}` : '₹0'}
                                {gmpPct !== null ? ` (${gmp > 0 ? '+' : ''}${gmpPct.toFixed(1)}%)` : ''}
                              </span>
                            ) : (
                              <span className="text-slate-500" title="Numeric GMP unavailable from upstream public feed">
                                N/A
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right">
                            {totalSub > 0 ? (
                              <span className="text-emerald-300 font-bold">{totalSub.toFixed(2)}x</span>
                            ) : (
                              <span className="text-slate-500">—</span>
                            )}
                          </td>
                          <td className="py-2 px-4 text-right whitespace-nowrap font-sans">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onInspectPublicIPO(ipo)}
                                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-emerald-950/80 border border-slate-700 text-[10px] text-slate-200 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <ExternalLink className="h-2.5 w-2.5" />
                                View
                              </button>
                              <button
                                type="button"
                                onClick={() => onJumpToHotfix(ipo.company.cin)}
                                className="px-2 py-0.5 rounded bg-amber-950/50 hover:bg-amber-900/70 border border-amber-700/50 text-[10px] text-amber-300 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Wrench className="h-2.5 w-2.5" />
                                Hotfix
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* Most Viewed & Analyzed Live IPOs */}
            <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden flex flex-col">
              <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
                    <Eye className="h-4 w-4 text-emerald-400" />
                    Most Viewed &amp; Analyzed Live IPOs
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Real user page opens, analytical dwell time &amp; document exports across live pages
                  </p>
                </div>
                {paywall.totalPaywallClicks > 0 && (
                  <span className="text-[10.5px] font-mono font-bold text-amber-300 px-2 py-0.5 rounded bg-amber-950/60 border border-amber-700/60 tabular-nums">
                    <IndianRupee className="h-3 w-3 inline mr-0.5" />
                    {paywall.estimatedIntentValueInr.toLocaleString('en-IN')} CTA Intent
                  </span>
                )}
              </div>

              <div className="overflow-x-auto flex-1">
                {(summary?.topAnalyzedIpos || []).length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400 space-y-1.5">
                    <TrendingUp className="h-6 w-6 mx-auto text-slate-600" />
                    <p className="font-semibold text-slate-300">No individual IPO page visits recorded in this window</p>
                    <p className="text-[11px] text-slate-500">
                      Open any IPO from the public Watchboard or Hero Search and browse Financials, DuPont, or GMP tabs to capture live behavior here.
                    </p>
                  </div>
                ) : (
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#0B0F19] text-[10px] font-mono uppercase tracking-wider text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="py-2 px-4">Issuer</th>
                        <th className="py-2 px-3 text-right">Tab Opens</th>
                        <th className="py-2 px-3 text-right">Downloads</th>
                        <th className="py-2 px-3 text-right">Dwell Time</th>
                        <th className="py-2 px-4 text-right">Last Activity</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                      {(summary?.topAnalyzedIpos || []).map((row) => (
                        <tr key={row.ipoSlug} className="hover:bg-slate-800/40">
                          <td className="py-2.5 px-4 font-sans font-semibold text-slate-100">{row.ipoName}</td>
                          <td className="py-2.5 px-3 text-right text-sky-300 font-bold">{row.views}</td>
                          <td className="py-2.5 px-3 text-right text-emerald-300">{row.downloads}</td>
                          <td className="py-2.5 px-3 text-right text-slate-200">{formatDuration(row.totalDwellSec)}</td>
                          <td className="py-2.5 px-4 text-right text-[10.5px] text-slate-400 whitespace-nowrap">
                            {row.lastActivityIst}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

          {/* Feature Engagement Heatmap */}
          <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden flex flex-col">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
                  <Flame className="h-4 w-4 text-amber-400" />
                  Feature Engagement Heatmap
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Analytical modules ranked by interaction frequency &amp; average user dwell time
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-400">
                <span>Cold</span>
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-800 border border-slate-700" />
                <span className="w-2.5 h-2.5 rounded-xs bg-sky-900" />
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-700" />
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
                <span>Hot</span>
              </div>
            </div>

            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(summary?.engagementHeatmap || []).map((cell) => {
                const heatTone =
                  cell.heatScore >= 80
                    ? 'bg-amber-500/18 border-amber-500/60'
                    : cell.heatScore >= 50
                    ? 'bg-emerald-500/15 border-emerald-500/50'
                    : cell.heatScore >= 20
                    ? 'bg-sky-500/12 border-sky-500/40'
                    : 'bg-[#0B0F19] border-slate-800';
                const barTone =
                  cell.heatScore >= 80
                    ? 'bg-amber-400'
                    : cell.heatScore >= 50
                    ? 'bg-emerald-400'
                    : cell.heatScore >= 20
                    ? 'bg-sky-400'
                    : 'bg-slate-700';

                return (
                  <div key={cell.modelType} className={`rounded-lg border p-3 transition ${heatTone}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate" title={cell.label}>
                          {cell.label}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 mt-0.5">{cell.modelType}</div>
                      </div>
                      <span className="text-xs font-mono font-bold text-white tabular-nums shrink-0">
                        {cell.heatScore}%
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full rounded-full bg-slate-900/90 overflow-hidden">
                      <div className={`h-full rounded-full ${barTone}`} style={{ width: `${cell.heatScore}%` }} />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[10px] font-mono text-slate-300 tabular-nums">
                      <span>{cell.interactions} events</span>
                      <span className="inline-flex items-center gap-1 text-slate-400">
                        <Clock className="h-2.5 w-2.5" />
                        Avg {formatDuration(cell.avgDurationSec)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          </div>
        </div>
      )}

      {/* VIEW 2: DOWNLOADS LEADERBOARD */}
      {viewMode === 'DOWNLOADS' && (
        <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
                Most-Downloaded RHPs, Anchor Books &amp; Excel Financial Models
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                RHP {summary?.downloadsByType.RHP ?? 0} · DRHP {summary?.downloadsByType.DRHP ?? 0} · Anchor CSV{' '}
                {summary?.downloadsByType.ANCHOR_LIST ?? 0} · Excel Models {summary?.downloadsByType.EXCEL_MODEL ?? 0}
              </p>
            </div>
            <div className="flex flex-wrap gap-1 text-[10px] font-mono">
              {(['ALL', 'RHP', 'DRHP', 'ANCHOR_LIST', 'EXCEL_MODEL'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setAssetFilter(t)}
                  className={`px-2.5 py-1 rounded border transition cursor-pointer ${
                    assetFilter === t
                      ? 'bg-emerald-600 border-emerald-500 text-white font-semibold'
                      : 'bg-[#0B0F19] border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {t === 'ALL' ? 'All Assets' : ASSET_LABELS[t].label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            {filteredLeaderboard.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-400 space-y-1.5">
                <FileText className="h-6 w-6 mx-auto text-slate-600" />
                <p className="font-semibold text-slate-300">No asset downloads captured in this timeframe yet</p>
                <p className="text-[11px] text-slate-500">
                  Downloads of RHP PDFs, Anchor CSVs, and 5-Tab `.xlsx` models appear here live.
                </p>
              </div>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="bg-[#0B0F19] text-[10px] font-mono uppercase tracking-wider text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2.5 px-4">#</th>
                    <th className="py-2.5 px-3">Issuer</th>
                    <th className="py-2.5 px-3">Asset Type</th>
                    <th className="py-2.5 px-3 text-right">Downloads</th>
                    <th className="py-2.5 px-3 text-right">Share</th>
                    <th className="py-2.5 px-4 text-right">Last Downloaded (IST)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                  {filteredLeaderboard.map((row, idx) => {
                    const meta = ASSET_LABELS[row.assetType];
                    return (
                      <tr key={row.key} className="hover:bg-slate-800/40">
                        <td className="py-2.5 px-4 text-slate-500">{idx + 1}</td>
                        <td className="py-2.5 px-3 font-sans font-semibold text-slate-100">{row.ipoName}</td>
                        <td className="py-2.5 px-3">
                          <span className={`text-[10px] px-1.5 py-0.5 rounded border ${meta.tone}`}>
                            {meta.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-emerald-300">{row.downloads}</td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <div className="w-16 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                              <div
                                className="h-full bg-emerald-500 rounded-full"
                                style={{ width: `${Math.min(100, row.sharePct)}%` }}
                              />
                            </div>
                            <span className="text-[10px] text-slate-400 w-10">{row.sharePct}%</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right text-[10.5px] text-slate-400 whitespace-nowrap">
                          {row.lastDownloadedIst}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* VIEW 3: SEARCH GAP REPORT */}
      {viewMode === 'SEARCH_GAPS' && (
        <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
                <SearchX className="h-4 w-4 text-rose-400" />
                Search Gap Report (Queries Returning Zero Results)
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Prioritize missing issuers for DRHP/RHP ingestion inside Emergency Data Override
              </p>
            </div>
            {canResolveGaps && (
              <button
                type="button"
                onClick={onOpenIngestModal}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer self-start sm:self-auto"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                <span>Ingest Missing IPO</span>
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            {!summary || summary.searchGapReport.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-400 flex flex-col items-center gap-1.5">
                <CheckCircle2 className="h-6 w-6 text-emerald-500/80" />
                <span className="font-semibold text-slate-200">Zero unfulfilled search gaps in this window</span>
                <span className="text-[11px] text-slate-500">
                  Any investor query on the public header or watchboard that returns 0 companies will automatically appear here.
                </span>
              </div>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="bg-[#0B0F19] text-[10px] font-mono uppercase tracking-wider text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2.5 px-4">Missed Query</th>
                    <th className="py-2.5 px-4 text-right">Search Count</th>
                    <th className="py-2.5 px-4">Filter Context</th>
                    <th className="py-2.5 px-4 text-right">Last Searched (IST)</th>
                    {canResolveGaps && <th className="py-2.5 px-4 text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono">
                  {summary.searchGapReport.map((gap) => (
                    <tr key={gap.normalizedQuery} className="hover:bg-slate-800/40">
                      <td className="py-2.5 px-4 font-sans font-semibold text-rose-300">“{gap.query}”</td>
                      <td className="py-2.5 px-4 text-right font-bold text-white tabular-nums">{gap.count}</td>
                      <td className="py-2.5 px-4 text-[11px] text-slate-400">{gap.lastFiltersSummary}</td>
                      <td className="py-2.5 px-4 text-right text-[11px] text-slate-400 whitespace-nowrap">
                        {gap.lastSearchedIst}
                      </td>
                      {canResolveGaps && (
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={onOpenIngestModal}
                              className="px-2 py-1 rounded bg-emerald-950/60 hover:bg-emerald-900/70 border border-emerald-700/60 text-[10px] text-emerald-300 cursor-pointer"
                            >
                              + Ingest
                            </button>
                            <button
                              type="button"
                              disabled={resolvingQuery === gap.query}
                              onClick={() => void handleResolveSearchGap(gap.query)}
                              className="px-2 py-1 rounded bg-slate-800 hover:bg-rose-950/70 border border-slate-700 hover:border-rose-600/60 text-[10px] text-slate-300 hover:text-rose-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>Resolve</span>
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* VIEW 4: LIVE TELEMETRY EVENT STREAM */}
      {viewMode === 'STREAM' && (
        <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-sky-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Live User Behavior Stream ({filteredEvents.length})
              </h3>
            </div>
            <div className="flex flex-wrap gap-1 text-[10px] font-mono">
              {(
                [
                  { id: 'ALL', label: 'All Events' },
                  { id: 'paywall_cta_click', label: 'paywall_cta_click' },
                  { id: 'download_asset', label: 'download_asset' },
                  { id: 'model_interaction', label: 'model_interaction' },
                  { id: 'search_and_filter', label: 'search_and_filter' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setEventStreamFilter(f.id)}
                  className={`px-2.5 py-1 rounded border transition cursor-pointer ${
                    eventStreamFilter === f.id
                      ? 'bg-sky-600 border-sky-500 text-white font-semibold'
                      : 'bg-[#0B0F19] border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
            {filteredEvents.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 font-mono">
                Waiting for incoming user behavior events...
              </div>
            ) : (
              <table className="w-full text-xs text-left font-mono">
                <thead className="bg-[#0B0F19] text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800 sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3">Timestamp (IST)</th>
                    <th className="py-2.5 px-3">Event Name</th>
                    <th className="py-2.5 px-3">Issuer / Query</th>
                    <th className="py-2.5 px-3">Structured Behavior Payload</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-[11px]">
                  {filteredEvents.map((ev) => (
                    <tr key={ev.id} className="hover:bg-slate-800/35">
                      <td className="py-2.5 px-3 text-slate-400 whitespace-nowrap">{ev.timestampIst}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] ${
                            ev.eventType === 'paywall_cta_click'
                              ? 'bg-rose-950/60 border-rose-700/60 text-rose-300'
                              : ev.eventType === 'download_asset'
                              ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300'
                              : ev.eventType === 'model_interaction'
                              ? 'bg-sky-950/60 border-sky-700/60 text-sky-300'
                              : 'bg-amber-950/60 border-amber-700/60 text-amber-300'
                          }`}
                        >
                          {ev.eventName || ev.eventType}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-200 font-sans font-medium">
                        {ev.ipoName || ev.query || 'Terminal Filter'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-400">
                        {ev.eventType === 'paywall_cta_click' && (
                          <span>
                            tier_selected={ev.tierSelected ? TIER_LABELS[ev.tierSelected] || ev.tierSelected : '—'} ·
                            ipo_slug={ev.ipoSlug || '—'}
                          </span>
                        )}
                        {ev.eventType === 'download_asset' && (
                          <span>
                            asset_type={ev.assetType} · ipo_slug={ev.ipoSlug}
                          </span>
                        )}
                        {ev.eventType === 'model_interaction' && (
                          <span>
                            model={ev.modelType}
                            {ev.action ? ` · action=${ev.action}` : ''}
                            {typeof ev.durationSec === 'number' && ev.durationSec > 0
                              ? ` · dwell=${ev.durationSec}s`
                              : ''}
                          </span>
                        )}
                        {ev.eventType === 'search_and_filter' && (
                          <span>
                            results={ev.resultCount ?? 0}
                            {ev.query ? ` · q="${ev.query}"` : ''}
                            {ev.activeFilters && Object.keys(ev.activeFilters).length > 0
                              ? ` · filters=${JSON.stringify(ev.activeFilters)}`
                              : ''}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
