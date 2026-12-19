import React, { useMemo, useState } from 'react';
import {
  Globe2,
  RefreshCw,
  Search,
  ExternalLink,
  Wrench,
  Radio,
  TrendingUp,
  Layers,
  Database,
  CheckCircle2,
} from 'lucide-react';
import { IPORecord } from '../../types/ipo';
import { LivePrimaryMarketMeta } from '../../services/livePrimaryMarketFeed';
import { formatDebutReturnPct, inferProvenanceTag, PROVENANCE_LABELS } from '../../types/admin';
import { formatIndianCurrency, getValuationMultipleSummary, isGmpQuoteAvailable } from '../../services/financialMathEngine';

interface AdminLivePagesPanelProps {
  publicIPOs: IPORecord[];
  allIPOs: IPORecord[];
  liveMeta: LivePrimaryMarketMeta | null;
  lastLiveSyncAt: string;
  isSyncingLive: boolean;
  onForceLiveSync: () => Promise<void>;
  onInspectPublicIPO: (ipo: IPORecord) => void;
  onJumpToHotfix: (cin: string) => void;
  currencyUnit: 'CR' | 'LAKH';
}

export const AdminLivePagesPanel: React.FC<AdminLivePagesPanelProps> = ({
  publicIPOs,
  allIPOs,
  liveMeta,
  lastLiveSyncAt,
  isSyncingLive,
  onForceLiveSync,
  onInspectPublicIPO,
  onJumpToHotfix,
  currencyUnit,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | 'UPCOMING' | 'CLOSED' | 'LISTED'>('ALL');
  const [boardFilter, setBoardFilter] = useState<'ALL' | 'MAINBOARD' | 'SME'>('ALL');
  const [query, setQuery] = useState('');

  const scalar = currencyUnit === 'CR' ? 1 : 100;
  const unitLabel = currencyUnit === 'CR' ? '₹ Cr' : '₹ Lakhs';

  const statusCounts = useMemo(() => {
    const counts = { OPEN: 0, UPCOMING: 0, CLOSED: 0, LISTED: 0 };
    for (const item of publicIPOs) {
      if (item.issue.status === 'OPEN') counts.OPEN += 1;
      else if (item.issue.status === 'UPCOMING') counts.UPCOMING += 1;
      else if (item.issue.status === 'CLOSED' || item.issue.status === 'ALLOTMENT_OUT') counts.CLOSED += 1;
      else if (item.issue.status === 'LISTED') counts.LISTED += 1;
    }
    return counts;
  }, [publicIPOs]);

  const hiddenOrDraftCount = Math.max(0, allIPOs.length - publicIPOs.length);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return publicIPOs.filter((item) => {
      if (statusFilter === 'OPEN' && item.issue.status !== 'OPEN') return false;
      if (statusFilter === 'UPCOMING' && item.issue.status !== 'UPCOMING') return false;
      if (statusFilter === 'CLOSED' && item.issue.status !== 'CLOSED' && item.issue.status !== 'ALLOTMENT_OUT')
        return false;
      if (statusFilter === 'LISTED' && item.issue.status !== 'LISTED') return false;

      const isSme = item.issue.boardType === 'SME' || /sme|emerge/i.test(item.issue.exchange);
      if (boardFilter === 'MAINBOARD' && isSme) return false;
      if (boardFilter === 'SME' && !isSme) return false;

      if (q) {
        return (
          item.company.name.toLowerCase().includes(q) ||
          item.company.legalName.toLowerCase().includes(q) ||
          item.company.cin.toLowerCase().includes(q) ||
          (item.company.ticker && item.company.ticker.toLowerCase().includes(q)) ||
          item.company.industry.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [publicIPOs, statusFilter, boardFilter, query]);

  const syncTimestampIst = useMemo(() => {
    const raw = liveMeta?.lastSyncedAt || lastLiveSyncAt;
    if (!raw) return 'Syncing...';
    const d = new Date(raw);
    if (isNaN(d.getTime())) return raw;
    return (
      d.toLocaleTimeString('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }) + ' IST'
    );
  }, [liveMeta?.lastSyncedAt, lastLiveSyncAt]);

  return (
    <div className="space-y-5">
      {/* Top Header & Feed Telemetry Controls */}
      <div className="bg-[#111827] border border-slate-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Globe2 className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-bold text-white tracking-tight">
              Live Public Pages Data &amp; Exchange Feed Registry
            </h2>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-950/70 border border-emerald-700/60 text-emerald-300 inline-flex items-center gap-1">
              <Radio className="h-2.5 w-2.5 animate-pulse" />
              LIVE MIRROR
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5 font-mono">
            Exact live data currently published across Homepage, Watchboard &amp; IPO Dossier pages · Last synced {syncTimestampIst}
          </p>
        </div>

        <button
          type="button"
          disabled={isSyncingLive}
          onClick={() => void onForceLiveSync()}
          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-mono font-semibold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-55 self-start md:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isSyncingLive ? 'animate-spin' : ''}`} />
          <span>{isSyncingLive ? 'Syncing NSE/BSE...' : 'Refresh Live Feeds'}</span>
        </button>
      </div>

      {/* Live Public Registry & Feed Health KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-3.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Layers className="h-3 w-3 text-emerald-400" /> Live Public IPOs
          </div>
          <div className="text-xl font-mono font-bold text-white tabular-nums mt-1">
            {publicIPOs.length}
          </div>
          <div className="text-[10.5px] font-mono text-slate-400 mt-1">
            {hiddenOrDraftCount} draft/demo isolated
          </div>
        </div>

        <div className="bg-[#111827] border border-emerald-500/35 rounded-xl p-3.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-400">
            Open For Bidding
          </div>
          <div className="text-xl font-mono font-bold text-emerald-300 tabular-nums mt-1">
            {statusCounts.OPEN}
          </div>
          <div className="text-[10.5px] font-mono text-slate-400 mt-1">
            Active ASBA / UPI issues
          </div>
        </div>

        <div className="bg-[#111827] border border-amber-500/35 rounded-xl p-3.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-amber-400">
            Upcoming Pipeline
          </div>
          <div className="text-xl font-mono font-bold text-amber-300 tabular-nums mt-1">
            {statusCounts.UPCOMING}
          </div>
          <div className="text-[10.5px] font-mono text-slate-400 mt-1">
            Scheduled RHP / DRHP
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-xl p-3.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-sky-400">
            Closed &amp; Listed
          </div>
          <div className="text-xl font-mono font-bold text-sky-300 tabular-nums mt-1">
            {statusCounts.CLOSED + statusCounts.LISTED}
          </div>
          <div className="text-[10.5px] font-mono text-slate-400 mt-1">
            {statusCounts.CLOSED} allotment · {statusCounts.LISTED} listed
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-xl p-3.5 col-span-2 lg:col-span-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-purple-300 flex items-center gap-1">
            <Database className="h-3 w-3" /> Feed Rows Parsed
          </div>
          <div className="text-xl font-mono font-bold text-white tabular-nums mt-1">
            {liveMeta ? liveMeta.calendarRowsFetched : publicIPOs.length}
          </div>
          <div className="text-[10.5px] font-mono text-slate-400 mt-1">
            {liveMeta
              ? `${liveMeta.subscriptionRowsFetched} sub · ${liveMeta.gmpRowsFetched} GMP`
              : 'Live NSE/BSE stream active'}
          </div>
        </div>
      </div>

      {/* Live Source Attribution Pills */}
      {liveMeta?.sources && liveMeta.sources.length > 0 && (
        <div className="bg-[#111827] border border-slate-800 rounded-xl px-4 py-2.5 flex flex-wrap items-center gap-2 text-[11px] font-mono">
          <span className="text-emerald-400 font-semibold inline-flex items-center gap-1">
            <CheckCircle2 className="h-3.5 w-3.5" /> Active Upstream Feeds:
          </span>
          {liveMeta.sources.map((src) => (
            <span
              key={src}
              className="px-2 py-0.5 rounded bg-[#0B0F19] border border-slate-800 text-slate-300"
            >
              {src}
            </span>
          ))}
          <span className="ml-auto text-slate-400">
            +{liveMeta.liveInjectedCount} live-discovered · {liveMeta.liveUpdatedCount} updated
          </span>
        </div>
      )}

      {/* Filter Bar + Full Live Page Table */}
      <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
            {(
              [
                { key: 'ALL', label: `All (${publicIPOs.length})` },
                { key: 'OPEN', label: `Open (${statusCounts.OPEN})` },
                { key: 'UPCOMING', label: `Upcoming (${statusCounts.UPCOMING})` },
                { key: 'CLOSED', label: `Closed (${statusCounts.CLOSED})` },
                { key: 'LISTED', label: `Listed (${statusCounts.LISTED})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`px-2.5 py-1 rounded border transition cursor-pointer ${
                  statusFilter === tab.key
                    ? 'bg-emerald-600 border-emerald-500 text-white font-bold'
                    : 'bg-[#0B0F19] border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg bg-[#0B0F19] border border-slate-800 p-0.5 text-[11px] font-mono">
              {(['ALL', 'MAINBOARD', 'SME'] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setBoardFilter(b)}
                  className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                    boardFilter === b ? 'bg-slate-700 text-white font-semibold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {b === 'ALL' ? 'All Boards' : b}
                </button>
              ))}
            </div>

            <div className="relative flex-1 sm:w-64">
              <Search className="h-3.5 w-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter live IPOs, ticker, sector..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-[#0B0F19] text-[10px] font-mono uppercase tracking-wider text-slate-400 border-b border-slate-800 sticky top-0 z-10">
              <tr>
                <th className="py-2.5 px-4">Issuer / Board</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Price Band</th>
                <th className="py-2.5 px-3 text-right">Issue Size</th>
                <th className="py-2.5 px-3 text-right">Live GMP</th>
                <th className="py-2.5 px-3 text-right">Sub (Total / QIB)</th>
                <th className="py-2.5 px-3 text-right">Valuation / CMP</th>
                <th className="py-2.5 px-3">Provenance</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400 font-sans">
                    No live IPOs match the current filter.
                  </td>
                </tr>
              ) : (
                filteredRows.map((ipo) => {
                  const isSme = ipo.issue.boardType === 'SME' || /sme|emerge/i.test(ipo.issue.exchange);
                  const isTba = !!ipo.issue.isPriceBandTba || ipo.issue.priceBandHigh <= 0;
                  const primaryGmpQuote = ipo.gmpQuotes[0];
                  const hasGmpQuote = isGmpQuoteAvailable(primaryGmpQuote);
                  const gmp = primaryGmpQuote?.gmp ?? 0;
                  const gmpPct = hasGmpQuote && !isTba && ipo.issue.priceBandHigh > 0 ? (gmp / ipo.issue.priceBandHigh) * 100 : null;
                  const totalSub =
                    ipo.subscriptions.find(
                      (s) => s.category.toLowerCase().includes('overall') || s.category.toLowerCase().includes('total')
                    )?.multiplier || 0;
                  const qibSub =
                    ipo.subscriptions.find(
                      (s) => s.category.toLowerCase().includes('qib') || s.category.toLowerCase().includes('qualified')
                    )?.multiplier || 0;
                  const val = getValuationMultipleSummary(ipo);
                  const prov = inferProvenanceTag(ipo);

                  return (
                    <tr key={ipo.company.cin} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 px-4 font-sans min-w-[200px]">
                        <div className="font-semibold text-white">{ipo.company.name}</div>
                        <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                          {isSme ? 'SME' : 'Mainboard'} · {ipo.company.ticker || ipo.company.cin.slice(0, 12)}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${
                            ipo.issue.status === 'OPEN'
                              ? 'bg-emerald-950/70 border-emerald-700 text-emerald-300'
                              : ipo.issue.status === 'UPCOMING'
                              ? 'bg-amber-950/70 border-amber-700 text-amber-300'
                              : ipo.issue.status === 'LISTED'
                              ? 'bg-sky-950/70 border-sky-700 text-sky-300'
                              : 'bg-purple-950/70 border-purple-700 text-purple-300'
                          }`}
                        >
                          {ipo.issue.status}
                        </span>
                      </td>

                      <td className="py-2.5 px-3 text-right whitespace-nowrap text-slate-200">
                        {isTba ? 'TBA' : `₹${ipo.issue.priceBandLow}–₹${ipo.issue.priceBandHigh}`}
                        <div className="text-[10px] text-slate-500">
                          {ipo.issue.lotSize > 0 ? `${ipo.issue.lotSize} sh` : 'Lot TBA'}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 text-right whitespace-nowrap text-slate-200">
                        {ipo.issue.totalIssueSizeCr > 0
                          ? formatIndianCurrency(ipo.issue.totalIssueSizeCr * scalar, unitLabel)
                          : 'TBA'}
                      </td>

                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {hasGmpQuote ? (
                          <div>
                            <span className={gmp > 0 ? 'text-emerald-300 font-bold' : gmp < 0 ? 'text-rose-300 font-bold' : 'text-slate-300 font-bold'}>
                              {gmp > 0 ? `+₹${gmp}` : gmp < 0 ? `-₹${Math.abs(gmp)}` : '₹0'}
                            </span>
                            {gmpPct !== null && (
                              <div className="text-[10px] text-slate-400">
                                {gmp > 0 ? '+' : ''}
                                {gmpPct.toFixed(1)}%
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-500" title="Numeric GMP unavailable from upstream public feed">
                            N/A
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {totalSub > 0 ? (
                          <div>
                            <span className="text-emerald-300 font-bold">{totalSub.toFixed(2)}x</span>
                            {qibSub > 0 && <div className="text-[10px] text-slate-400">QIB {qibSub.toFixed(1)}x</div>}
                          </div>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {ipo.issue.status === 'LISTED' && ipo.liveQuote ? (
                          <div>
                            <span className="text-white font-semibold">₹{ipo.liveQuote.cmp.toFixed(1)}</span>
                            <div
                              className={`text-[10px] ${
                                ipo.liveQuote.listingReturnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {formatDebutReturnPct(ipo.liveQuote.listingReturnPct)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-300">
                            {val.issuePe !== null ? `${val.issuePe.toFixed(1)}x P/E` : val.valuationMultipleLabel}
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                          {PROVENANCE_LABELS[prov]}
                        </span>
                      </td>

                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 font-sans">
                          <button
                            type="button"
                            onClick={() => onInspectPublicIPO(ipo)}
                            className="px-2 py-1 rounded bg-slate-800 hover:bg-emerald-950/80 border border-slate-700 hover:border-emerald-600/60 text-[10.5px] font-medium text-slate-200 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
                            title="Open this IPO's live public terminal page"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>Live Page</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onJumpToHotfix(ipo.company.cin)}
                            className="px-2 py-1 rounded bg-amber-950/50 hover:bg-amber-900/70 border border-amber-700/50 text-[10.5px] font-medium text-amber-300 inline-flex items-center gap-1 cursor-pointer"
                            title="Open in Emergency Data Override"
                          >
                            <Wrench className="h-3 w-3" />
                            <span>Hotfix</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-2.5 bg-[#0B0F19] border-t border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400">
          <span>
            Showing {filteredRows.length} of {publicIPOs.length} live public IPOs
          </span>
          <span className="inline-flex items-center gap-1 text-emerald-400">
            <TrendingUp className="h-3 w-3" /> Synced automatically with Public Terminal &amp; SSE Feed
          </span>
        </div>
      </div>
    </div>
  );
};
