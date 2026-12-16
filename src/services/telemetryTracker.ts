import { AssetDownloadType, PaywallTierSelected, TelemetryEventInput } from '../types/telemetry';

const TELEMETRY_ENDPOINT = '/api/v1/telemetry/events';

/**
 * Non-blocking, fire-and-forget structured event logger for IPO Dekho institutional telemetry.
 * Sends strictly non-PII product intent events (download_asset, model_interaction, search_and_filter, paywall_cta_click).
 */
function dispatchTelemetryEvent(payload: TelemetryEventInput): void {
  if (typeof window === 'undefined') return;
  try {
    const body = JSON.stringify(payload);
    if (typeof fetch === 'function') {
      void fetch(TELEMETRY_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
        cache: 'no-store',
      }).catch(() => {
        if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
          try {
            const blob = new Blob([body], { type: 'application/json' });
            navigator.sendBeacon(TELEMETRY_ENDPOINT, blob);
          } catch {
            // Telemetry failures must never disrupt user workflows
          }
        }
      });
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([body], { type: 'application/json' });
      navigator.sendBeacon(TELEMETRY_ENDPOINT, blob);
    }
  } catch {
    // Ignore client serialization/transport errors silently
  }
}

/**
 * Unified trackEvent() analytics hook for paywall CTAs, Excel downloads, and custom product events.
 */
export function trackEvent(params: {
  event_name: 'paywall_cta_click' | 'download_asset' | 'model_interaction' | 'search_and_filter';
  ipo_slug?: string;
  ipo_name?: string;
  ipo_cin?: string;
  tier_selected?: PaywallTierSelected;
  asset_type?: AssetDownloadType;
  model_type?: string;
  action?: string;
  duration_sec?: number;
  query?: string;
  result_count?: number;
  active_filters?: Record<string, string>;
}): void {
  dispatchTelemetryEvent({
    eventType: params.event_name,
    eventName: params.event_name,
    ipoSlug: params.ipo_slug?.slice(0, 120),
    ipoName: params.ipo_name?.slice(0, 140),
    ipoCin: params.ipo_cin?.slice(0, 40),
    tierSelected: params.tier_selected,
    assetType: params.asset_type,
    modelType: params.model_type?.slice(0, 64),
    action: params.action?.slice(0, 80),
    durationSec:
      typeof params.duration_sec === 'number' && Number.isFinite(params.duration_sec)
        ? Math.max(0, Math.min(3600, Math.round(params.duration_sec)))
        : undefined,
    query: params.query?.trim().slice(0, 120),
    resultCount:
      typeof params.result_count === 'number' && Number.isFinite(params.result_count)
        ? Math.max(0, Math.round(params.result_count))
        : undefined,
    activeFilters: params.active_filters,
  });
}

export function trackDownloadAsset(params: {
  ipoSlug: string;
  ipoName: string;
  ipoCin?: string;
  assetType: AssetDownloadType;
}): void {
  if (!params.ipoSlug) return;
  dispatchTelemetryEvent({
    eventType: 'download_asset',
    eventName: 'download_asset',
    ipoSlug: params.ipoSlug.slice(0, 120),
    ipoName: params.ipoName.slice(0, 140),
    ipoCin: params.ipoCin?.slice(0, 40),
    assetType: params.assetType,
  });
}

export function trackModelInteraction(params: {
  modelType: string;
  ipoSlug?: string;
  ipoName?: string;
  action?: string;
  durationSec?: number;
}): void {
  if (!params.modelType) return;
  const boundedDuration =
    typeof params.durationSec === 'number' && Number.isFinite(params.durationSec)
      ? Math.max(0, Math.min(3600, Math.round(params.durationSec)))
      : 0;
  dispatchTelemetryEvent({
    eventType: 'model_interaction',
    eventName: 'model_interaction',
    modelType: params.modelType.slice(0, 64),
    ipoSlug: params.ipoSlug?.slice(0, 120),
    ipoName: params.ipoName?.slice(0, 140),
    action: params.action?.slice(0, 80),
    durationSec: boundedDuration,
  });
}

export function trackSearchAndFilter(params: {
  query?: string;
  resultCount: number;
  activeFilters?: Record<string, string>;
}): void {
  const cleanQuery = (params.query || '').trim().slice(0, 120);
  const cleanFilters: Record<string, string> = {};
  if (params.activeFilters) {
    for (const [k, v] of Object.entries(params.activeFilters)) {
      if (v && v !== 'ALL') {
        cleanFilters[k.slice(0, 32)] = String(v).slice(0, 64);
      }
    }
  }
  if (!cleanQuery && Object.keys(cleanFilters).length === 0) return;

  dispatchTelemetryEvent({
    eventType: 'search_and_filter',
    eventName: 'search_and_filter',
    query: cleanQuery,
    resultCount: Math.max(0, Math.round(params.resultCount)),
    activeFilters: cleanFilters,
  });
}
