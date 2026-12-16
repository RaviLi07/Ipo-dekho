import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { IPORecord } from '../src/types/ipo.ts';
import { AuditLogEntry, DEFAULT_COMPLIANCE_CONFIG, GlobalComplianceConfig, formatCurrentISTTimestamp } from '../src/types/admin.ts';
import {
  AdminAnalyticsSummary,
  AnalyzedIpoEntry,
  AssetDownloadType,
  DownloadLeaderboardEntry,
  FeatureEngagementCell,
  PaywallIpoDemandEntry,
  SearchGapEntry,
  TelemetryEventRecord,
} from '../src/types/telemetry.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_FILE = path.resolve(DATA_DIR, 'registry_store.json');

export type UserAlertTriggerType =
  | 'PRICE_ENTRY'
  | 'PRICE_EXIT'
  | 'QIB_DAY3_SURGE'
  | 'GMP_THRESHOLD'
  | 'ALLOTMENT_OUT';

export interface PersistedUserAlert {
  id: string;
  cin: string;
  companyName: string;
  ticker: string;
  triggerType: UserAlertTriggerType;
  channel: 'EMAIL' | 'WEB_PUSH' | 'BOTH';
  email?: string;
  condition: 'ABOVE_OR_EQUAL' | 'BELOW_OR_EQUAL' | 'EVENT';
  thresholdValue: number;
  note?: string;
  status: 'ACTIVE' | 'TRIGGERED';
  createdAtIso: string;
  triggeredAtIso?: string;
  triggeredMetricLabel?: string;
}

/**
 * Normalized server-side persistence schema mirroring:
 * - ipos (admin overrides & published/draft records)
 * - ipo_financials_ind_as (indexed by cin -> statements)
 * - anchor_investors (indexed by cin -> anchors)
 * - user_alerts (server-evaluated alerts & subscriptions)
 * - admin_audit_logs (immutable IST audit trail)
 */
export interface NormalizedRegistryStore {
  schemaVersion: number;
  updatedAtIso: string;
  ipos: Record<string, IPORecord>;
  ipo_financials_ind_as: Record<string, IPORecord['financials']>;
  anchor_investors: Record<string, IPORecord['anchorInvestors']>;
  user_alerts: PersistedUserAlert[];
  admin_audit_logs: AuditLogEntry[];
  compliance_config: GlobalComplianceConfig;
  telemetry_events: TelemetryEventRecord[];
}

function createEmptyStore(): NormalizedRegistryStore {
  return {
    schemaVersion: 2,
    updatedAtIso: new Date().toISOString(),
    ipos: {},
    ipo_financials_ind_as: {},
    anchor_investors: {},
    user_alerts: [],
    admin_audit_logs: [],
    compliance_config: { ...DEFAULT_COMPLIANCE_CONFIG },
    telemetry_events: [],
  };
}

let cachedStore: NormalizedRegistryStore | null = null;

export function loadPersistedStore(): NormalizedRegistryStore {
  if (cachedStore) return cachedStore;
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        cachedStore = {
          schemaVersion: 1,
          updatedAtIso: typeof parsed.updatedAtIso === 'string' ? parsed.updatedAtIso : new Date().toISOString(),
          ipos: parsed.ipos && typeof parsed.ipos === 'object' ? parsed.ipos : {},
          ipo_financials_ind_as:
            parsed.ipo_financials_ind_as && typeof parsed.ipo_financials_ind_as === 'object'
              ? parsed.ipo_financials_ind_as
              : {},
          anchor_investors:
            parsed.anchor_investors && typeof parsed.anchor_investors === 'object' ? parsed.anchor_investors : {},
          user_alerts: Array.isArray(parsed.user_alerts) ? parsed.user_alerts : [],
          admin_audit_logs: Array.isArray(parsed.admin_audit_logs) ? parsed.admin_audit_logs : [],
          compliance_config:
            parsed.compliance_config && typeof parsed.compliance_config === 'object'
              ? { ...DEFAULT_COMPLIANCE_CONFIG, ...parsed.compliance_config }
              : { ...DEFAULT_COMPLIANCE_CONFIG },
          telemetry_events: Array.isArray(parsed.telemetry_events) ? parsed.telemetry_events : [],
        };
        return cachedStore;
      }
    }
  } catch (err) {
    console.warn('Could not load persisted registry store; initializing clean store:', err);
  }
  cachedStore = createEmptyStore();
  return cachedStore;
}

function flushStoreAtomically(store: NormalizedRegistryStore): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const resolvedTarget = path.resolve(STORE_FILE);
    if (!resolvedTarget.startsWith(DATA_DIR + path.sep)) {
      throw new Error('Invalid store file path boundary');
    }
    store.updatedAtIso = new Date().toISOString();
    const tmpFile = `${resolvedTarget}.tmp.${process.pid}`;
    fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmpFile, resolvedTarget);
  } catch (err) {
    console.warn('Failed to flush persisted registry store:', err);
  }
}

export function persistIPOOverride(record: IPORecord, deleteOldKey?: string): void {
  const store = loadPersistedStore();
  const key = record.company.cin.toUpperCase();
  if (deleteOldKey && deleteOldKey !== key) {
    delete store.ipos[deleteOldKey];
    delete store.ipo_financials_ind_as[deleteOldKey];
    delete store.anchor_investors[deleteOldKey];
  }
  store.ipos[key] = record;
  store.ipo_financials_ind_as[key] = record.financials || [];
  store.anchor_investors[key] = record.anchorInvestors || [];
  flushStoreAtomically(store);
}

export function persistAuditEntries(entries: AuditLogEntry[]): void {
  if (!entries.length) return;
  const store = loadPersistedStore();
  for (let i = entries.length - 1; i >= 0; i--) {
    store.admin_audit_logs.unshift(entries[i]);
  }
  if (store.admin_audit_logs.length > 500) {
    store.admin_audit_logs.length = 500;
  }
  flushStoreAtomically(store);
}

export function persistComplianceConfig(config: GlobalComplianceConfig): void {
  const store = loadPersistedStore();
  store.compliance_config = config;
  flushStoreAtomically(store);
}

export function listPersistedAlerts(): PersistedUserAlert[] {
  return loadPersistedStore().user_alerts;
}

export function upsertPersistedAlert(alert: PersistedUserAlert): PersistedUserAlert {
  const store = loadPersistedStore();
  const idx = store.user_alerts.findIndex((a) => a.id === alert.id);
  if (idx >= 0) {
    store.user_alerts[idx] = alert;
  } else {
    store.user_alerts.unshift(alert);
  }
  if (store.user_alerts.length > 500) {
    store.user_alerts.length = 500;
  }
  flushStoreAtomically(store);
  return alert;
}

export function deletePersistedAlert(id: string): boolean {
  const store = loadPersistedStore();
  const before = store.user_alerts.length;
  store.user_alerts = store.user_alerts.filter((a) => a.id !== id);
  if (store.user_alerts.length !== before) {
    flushStoreAtomically(store);
    return true;
  }
  return false;
}

/**
 * Server-side cron evaluator for primary & secondary market alert triggers:
 * - QIB_DAY3_SURGE (QIB multiplier >= threshold, default 5x)
 * - GMP_THRESHOLD (GMP ₹ >= or <= threshold)
 * - ALLOTMENT_OUT (status transitions to ALLOTMENT_OUT or LISTED)
 * - PRICE_ENTRY / PRICE_EXIT (Listed CMP crosses target ₹)
 */
export function evaluatePersistedAlertsAgainstRegistry(ipos: IPORecord[]): PersistedUserAlert[] {
  const store = loadPersistedStore();
  if (store.user_alerts.length === 0) return [];
  const byCin = new Map<string, IPORecord>(ipos.map((i) => [i.company.cin.toUpperCase(), i]));
  const newlyTriggered: PersistedUserAlert[] = [];
  let changed = false;

  for (const alert of store.user_alerts) {
    if (alert.status !== 'ACTIVE') continue;
    const ipo = byCin.get(alert.cin.toUpperCase());
    if (!ipo) continue;

    let hit = false;
    let metricLabel = '';

    if (alert.triggerType === 'QIB_DAY3_SURGE') {
      const qib =
        ipo.subscriptions.find(
          (s) => s.category.toLowerCase().includes('qib') || s.category.toLowerCase().includes('qualified')
        )?.multiplier || 0;
      if (qib >= alert.thresholdValue) {
        hit = true;
        metricLabel = `QIB subscribed ${qib.toFixed(2)}x (≥ ${alert.thresholdValue}x)`;
      }
    } else if (alert.triggerType === 'GMP_THRESHOLD') {
      const gmp = ipo.gmpQuotes[0]?.gmp ?? 0;
      hit =
        alert.condition === 'BELOW_OR_EQUAL' ? gmp <= alert.thresholdValue : gmp >= alert.thresholdValue;
      if (hit) {
        metricLabel = `GMP reached ₹${gmp} (target ${alert.condition === 'BELOW_OR_EQUAL' ? '≤' : '≥'} ₹${alert.thresholdValue})`;
      }
    } else if (alert.triggerType === 'ALLOTMENT_OUT') {
      if (ipo.issue.status === 'ALLOTMENT_OUT' || ipo.issue.status === 'LISTED') {
        hit = true;
        metricLabel = `Status updated to ${ipo.issue.status} via ${ipo.issue.registrarName}`;
      }
    } else if ((alert.triggerType === 'PRICE_ENTRY' || alert.triggerType === 'PRICE_EXIT') && ipo.liveQuote?.cmp) {
      const cmp = ipo.liveQuote.cmp;
      hit =
        alert.condition === 'BELOW_OR_EQUAL' ? cmp <= alert.thresholdValue : cmp >= alert.thresholdValue;
      if (hit) {
        metricLabel = `CMP ₹${cmp.toFixed(2)} crossed target ₹${alert.thresholdValue.toFixed(2)}`;
      }
    }

    if (hit) {
      alert.status = 'TRIGGERED';
      alert.triggeredAtIso = new Date().toISOString();
      alert.triggeredMetricLabel = metricLabel;
      newlyTriggered.push(alert);
      changed = true;
    }
  }

  if (changed) {
    flushStoreAtomically(store);
  }
  return newlyTriggered;
}

// ---------------- STRUCTURED EVENT TELEMETRY & ANALYTICS ENGINE ----------------

const MAX_TELEMETRY_EVENTS = 5000;

const MODEL_TYPE_LABELS: Record<string, string> = {
  HOMEPAGE_WATCHBOARD: 'Homepage & Live Watchboard',
  SCREENER_DIRECTORY: 'Screener Directory (NSE/BSE)',
  OVERVIEW: 'Company Overview & Objects',
  FINANCIALS: '3-Year Financials (Ind AS)',
  FINANCIALS_PL: 'P&L Statement Toggle',
  FINANCIALS_BS: 'Balance Sheet Toggle',
  FINANCIALS_CF: 'Cash Flow Statement Toggle',
  VALUATION_DUPONT: 'Valuation & DuPont Hub',
  RATIOS_DUPONT: 'DuPont ROE & Ratios',
  VALUATION_DCF: 'DCF Model & Peer Multiples',
  SUBSCRIPTION: 'Institutional Demand & Anchors',
  SIGNALS_RISKS_AI: 'GMP, Risks, News & AI Hub',
  GMP_TRACKER: 'Unofficial GMP Tracker',
  RHP_RISKS: 'RHP Risk Factors',
  ANNOUNCEMENTS: 'Regulatory Filings & News',
  REVIEWS: 'Expert Reviews & Blogs',
  AI_RESEARCH: 'AI Equity Research Desk',
  SENTIMENT_INDEX: 'Sentiment Index Audit',
  LISTED_PERFORMANCE: 'Post-Listing Performance',
};

export function appendTelemetryEvent(event: TelemetryEventRecord): TelemetryEventRecord {
  const store = loadPersistedStore();
  store.telemetry_events.unshift(event);
  if (store.telemetry_events.length > MAX_TELEMETRY_EVENTS) {
    store.telemetry_events.length = MAX_TELEMETRY_EVENTS;
  }
  flushStoreAtomically(store);
  return event;
}

export function clearTelemetrySearchGap(normalizedQuery: string): number {
  const target = normalizedQuery.trim().toLowerCase();
  if (!target) return 0;
  const store = loadPersistedStore();
  const before = store.telemetry_events.length;
  store.telemetry_events = store.telemetry_events.filter((ev) => {
    if (ev.eventType !== 'search_and_filter') return true;
    const isZeroResult = (ev.resultCount ?? 0) === 0;
    const q = (ev.query || '').trim().toLowerCase();
    return !(isZeroResult && q === target);
  });
  const removed = before - store.telemetry_events.length;
  if (removed > 0) {
    flushStoreAtomically(store);
  }
  return removed;
}

export function computeAdminAnalyticsSummary(
  range: '24h' | '7d' | '30d' | 'all' = '7d'
): AdminAnalyticsSummary {
  const store = loadPersistedStore();
  const nowMs = Date.now();
  const cutoffMs =
    range === '24h'
      ? nowMs - 24 * 60 * 60 * 1000
      : range === '7d'
      ? nowMs - 7 * 24 * 60 * 60 * 1000
      : range === '30d'
      ? nowMs - 30 * 24 * 60 * 60 * 1000
      : 0;

  const events =
    cutoffMs > 0
      ? store.telemetry_events.filter((ev) => {
          const ts = Date.parse(ev.timestampIso);
          return Number.isFinite(ts) && ts >= cutoffMs;
        })
      : store.telemetry_events;

  const downloadsByType: Record<AssetDownloadType, number> = {
    RHP: 0,
    DRHP: 0,
    ANCHOR_LIST: 0,
    EXCEL_MODEL: 0,
  };

  const downloadMap = new Map<
    string,
    { ipoSlug: string; ipoName: string; assetType: AssetDownloadType; downloads: number; lastDownloadedIst: string }
  >();

  const modelMap = new Map<
    string,
    { interactions: number; totalDurationSec: number; dwellSamples: number; lastUsedIst: string }
  >();

  const searchGapMap = new Map<
    string,
    { query: string; count: number; lastSearchedIst: string; lastFiltersSummary: string }
  >();

  const paywallIpoMap = new Map<string, PaywallIpoDemandEntry>();
  const analyzedIpoMap = new Map<string, AnalyzedIpoEntry>();

  const touchAnalyzedIpo = (
    ev: TelemetryEventRecord,
    opts: { views?: number; downloads?: number; dwellSec?: number }
  ) => {
    const slug = ev.ipoSlug?.trim();
    if (!slug || slug === 'general-terminal' || slug === 'homepage') return;
    const existing = analyzedIpoMap.get(slug);
    if (existing) {
      existing.views += opts.views || 0;
      existing.downloads += opts.downloads || 0;
      existing.totalDwellSec += opts.dwellSec || 0;
      if (!existing.ipoName && ev.ipoName) existing.ipoName = ev.ipoName;
    } else {
      analyzedIpoMap.set(slug, {
        ipoSlug: slug,
        ipoName: ev.ipoName || slug,
        views: opts.views || 0,
        downloads: opts.downloads || 0,
        totalDwellSec: opts.dwellSec || 0,
        lastActivityIst: ev.timestampIst,
      });
    }
  };

  const uniqueIpoSlugs = new Set<string>();
  let totalDownloads = 0;
  let totalModelInteractions = 0;
  let totalDwellSec = 0;
  let dwellEventCount = 0;
  let totalSearches = 0;
  let zeroResultSearches = 0;
  let totalPaywallClicks = 0;
  let singleIpoClicks = 0;
  let annualProClicks = 0;
  let excelCtaClicks = 0;

  for (const ev of events) {
    if (ev.ipoSlug && ev.ipoSlug !== 'homepage' && ev.ipoSlug !== 'general-terminal') {
      uniqueIpoSlugs.add(ev.ipoSlug);
    }

    if (ev.eventType === 'paywall_cta_click') {
      totalPaywallClicks += 1;
      touchAnalyzedIpo(ev, { views: 1 });
      const tier = ev.tierSelected;
      if (tier === 'single_ipo_149') singleIpoClicks += 1;
      else if (tier === 'annual_pro_2999') annualProClicks += 1;
      else if (tier === 'excel_model_download') excelCtaClicks += 1;

      const slug = ev.ipoSlug || 'general-terminal';
      const existing = paywallIpoMap.get(slug);
      if (existing) {
        existing.totalClicks += 1;
        if (tier === 'single_ipo_149') existing.singleIpoClicks += 1;
        else if (tier === 'annual_pro_2999') existing.annualProClicks += 1;
        else if (tier === 'excel_model_download') existing.excelCtaClicks += 1;
      } else {
        paywallIpoMap.set(slug, {
          ipoSlug: slug,
          ipoName: ev.ipoName || slug,
          totalClicks: 1,
          singleIpoClicks: tier === 'single_ipo_149' ? 1 : 0,
          annualProClicks: tier === 'annual_pro_2999' ? 1 : 0,
          excelCtaClicks: tier === 'excel_model_download' ? 1 : 0,
          lastClickedIst: ev.timestampIst,
        });
      }
    } else if (ev.eventType === 'download_asset') {
      const assetType: AssetDownloadType = ev.assetType || 'RHP';
      downloadsByType[assetType] = (downloadsByType[assetType] || 0) + 1;
      totalDownloads += 1;
      touchAnalyzedIpo(ev, { downloads: 1 });

      const slug = ev.ipoSlug || 'unknown-ipo';
      const key = `${slug}::${assetType}`;
      const existing = downloadMap.get(key);
      if (existing) {
        existing.downloads += 1;
      } else {
        downloadMap.set(key, {
          ipoSlug: slug,
          ipoName: ev.ipoName || slug,
          assetType,
          downloads: 1,
          lastDownloadedIst: ev.timestampIst,
        });
      }
    } else if (ev.eventType === 'model_interaction') {
      totalModelInteractions += 1;
      const modelType = ev.modelType || 'OVERVIEW';
      const dur = typeof ev.durationSec === 'number' && Number.isFinite(ev.durationSec) ? Math.max(0, ev.durationSec) : 0;
      if (dur > 0) {
        totalDwellSec += dur;
        dwellEventCount += 1;
      }
      touchAnalyzedIpo(ev, {
        views: ev.action === 'tab_dwell' ? 0 : 1,
        dwellSec: dur,
      });
      const existing = modelMap.get(modelType);
      if (existing) {
        existing.interactions += 1;
        existing.totalDurationSec += dur;
        if (dur > 0) existing.dwellSamples += 1;
      } else {
        modelMap.set(modelType, {
          interactions: 1,
          totalDurationSec: dur,
          dwellSamples: dur > 0 ? 1 : 0,
          lastUsedIst: ev.timestampIst,
        });
      }
    } else if (ev.eventType === 'search_and_filter') {
      totalSearches += 1;
      const cleanQ = (ev.query || '').trim();
      if (cleanQ && (ev.resultCount ?? 0) === 0) {
        zeroResultSearches += 1;
        const norm = cleanQ.toLowerCase();
        const filtersText =
          ev.activeFilters && Object.keys(ev.activeFilters).length > 0
            ? Object.entries(ev.activeFilters)
                .map(([k, v]) => `${k}:${v}`)
                .join(' · ')
            : 'All Boards & Statuses';
        const existing = searchGapMap.get(norm);
        if (existing) {
          existing.count += 1;
        } else {
          searchGapMap.set(norm, {
            query: cleanQ,
            count: 1,
            lastSearchedIst: ev.timestampIst,
            lastFiltersSummary: filtersText,
          });
        }
      }
    }
  }

  const downloadLeaderboard: DownloadLeaderboardEntry[] = Array.from(downloadMap.entries())
    .map(([key, row]) => ({
      key,
      ...row,
      sharePct: totalDownloads > 0 ? Number(((row.downloads / totalDownloads) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.downloads - a.downloads)
    .slice(0, 30);

  // Build feature engagement heatmap across all canonical analytical surfaces
  const canonicalModels = [
    'HOMEPAGE_WATCHBOARD',
    'OVERVIEW',
    'FINANCIALS',
    'VALUATION_DUPONT',
    'SUBSCRIPTION',
    'SIGNALS_RISKS_AI',
    'REVIEWS',
    'SCREENER_DIRECTORY',
    'GMP_TRACKER',
    'RHP_RISKS',
    'AI_RESEARCH',
    'SENTIMENT_INDEX',
  ];
  const allModelKeys = new Set<string>([...canonicalModels, ...modelMap.keys()]);
  const rawHeatRows = Array.from(allModelKeys).map((modelType) => {
    const stat = modelMap.get(modelType);
    const interactions = stat?.interactions || 0;
    const totalDurationSec = stat?.totalDurationSec || 0;
    const avgDurationSec =
      stat && stat.dwellSamples > 0 ? Math.round(totalDurationSec / stat.dwellSamples) : 0;
    const compositeWeight = interactions * 10 + Math.min(totalDurationSec, 1800) * 0.25;
    return {
      modelType,
      label: MODEL_TYPE_LABELS[modelType] || modelType.replace(/_/g, ' '),
      interactions,
      totalDurationSec,
      avgDurationSec,
      compositeWeight,
      lastUsedIst: stat?.lastUsedIst || '—',
    };
  });

  const maxWeight = Math.max(1, ...rawHeatRows.map((r) => r.compositeWeight));
  const engagementHeatmap: FeatureEngagementCell[] = rawHeatRows
    .map(({ compositeWeight, ...row }) => ({
      ...row,
      heatScore: row.interactions > 0 ? Math.max(12, Math.round((compositeWeight / maxWeight) * 100)) : 0,
    }))
    .sort((a, b) => b.heatScore - a.heatScore || b.interactions - a.interactions);

  const searchGapReport: SearchGapEntry[] = Array.from(searchGapMap.entries())
    .map(([normalizedQuery, row]) => ({
      normalizedQuery,
      ...row,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 40);

  const topPaywallIpos: PaywallIpoDemandEntry[] = Array.from(paywallIpoMap.values())
    .sort((a, b) => b.totalClicks - a.totalClicks)
    .slice(0, 20);

  const topAnalyzedIpos: AnalyzedIpoEntry[] = Array.from(analyzedIpoMap.values())
    .sort((a, b) => b.views + b.downloads * 2 - (a.views + a.downloads * 2) || b.totalDwellSec - a.totalDwellSec)
    .slice(0, 20);

  const estimatedIntentValueInr = singleIpoClicks * 149 + annualProClicks * 2999;

  return {
    range,
    generatedAtIst: formatCurrentISTTimestamp(),
    kpis: {
      totalEvents: events.length,
      totalDownloads,
      totalModelInteractions,
      avgModelDwellSec: dwellEventCount > 0 ? Math.round(totalDwellSec / dwellEventCount) : 0,
      totalSearches,
      zeroResultSearches,
      zeroResultRatePct:
        totalSearches > 0 ? Number(((zeroResultSearches / totalSearches) * 100).toFixed(1)) : 0,
      uniqueIposAccessed: uniqueIpoSlugs.size,
      totalPaywallClicks,
      paywallIntentRatePct:
        events.length > 0 ? Number(((totalPaywallClicks / events.length) * 100).toFixed(1)) : 0,
    },
    downloadsByType,
    paywallAnalytics: {
      totalPaywallClicks,
      singleIpoClicks,
      annualProClicks,
      excelCtaClicks,
      estimatedIntentValueInr,
      topPaywallIpos,
    },
    topAnalyzedIpos,
    downloadLeaderboard,
    engagementHeatmap,
    searchGapReport,
    recentEvents: events.slice(0, 60),
  };
}

