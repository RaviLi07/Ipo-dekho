export type TelemetryEventType =
  | 'download_asset'
  | 'model_interaction'
  | 'search_and_filter'
  | 'paywall_cta_click';

export type AssetDownloadType =
  | 'RHP'
  | 'DRHP'
  | 'ANCHOR_LIST'
  | 'EXCEL_MODEL';

export type PaywallTierSelected =
  | 'single_ipo_149'
  | 'annual_pro_2999'
  | 'excel_model_download';

export interface TelemetryEventInput {
  eventType: TelemetryEventType;
  eventName?: string;
  // download_asset & paywall_cta_click fields
  ipoSlug?: string;
  ipoName?: string;
  ipoCin?: string;
  assetType?: AssetDownloadType;
  tierSelected?: PaywallTierSelected;
  // model_interaction fields
  modelType?: string;
  action?: string;
  durationSec?: number;
  // search_and_filter fields
  query?: string;
  resultCount?: number;
  activeFilters?: Record<string, string>;
}

export interface TelemetryEventRecord extends TelemetryEventInput {
  id: string;
  timestampIso: string;
  timestampIst: string;
}

export interface DownloadLeaderboardEntry {
  key: string;
  ipoSlug: string;
  ipoName: string;
  assetType: AssetDownloadType;
  downloads: number;
  sharePct: number;
  lastDownloadedIst: string;
}

export interface FeatureEngagementCell {
  modelType: string;
  label: string;
  interactions: number;
  totalDurationSec: number;
  avgDurationSec: number;
  heatScore: number; // 0 to 100 normalized relative heat
  lastUsedIst: string;
}

export interface SearchGapEntry {
  query: string;
  normalizedQuery: string;
  count: number;
  lastSearchedIst: string;
  lastFiltersSummary: string;
}

export interface PaywallIpoDemandEntry {
  ipoSlug: string;
  ipoName: string;
  totalClicks: number;
  singleIpoClicks: number;
  annualProClicks: number;
  excelCtaClicks: number;
  lastClickedIst: string;
}

export interface PaywallAnalyticsSummary {
  totalPaywallClicks: number;
  singleIpoClicks: number;
  annualProClicks: number;
  excelCtaClicks: number;
  estimatedIntentValueInr: number;
  topPaywallIpos: PaywallIpoDemandEntry[];
}

export interface AnalyzedIpoEntry {
  ipoSlug: string;
  ipoName: string;
  views: number;
  downloads: number;
  totalDwellSec: number;
  lastActivityIst: string;
}

export interface AdminAnalyticsSummary {
  range: '24h' | '7d' | '30d' | 'all';
  generatedAtIst: string;
  kpis: {
    totalEvents: number;
    totalDownloads: number;
    totalModelInteractions: number;
    avgModelDwellSec: number;
    totalSearches: number;
    zeroResultSearches: number;
    zeroResultRatePct: number;
    uniqueIposAccessed: number;
    totalPaywallClicks: number;
    paywallIntentRatePct: number;
  };
  downloadsByType: Record<AssetDownloadType, number>;
  paywallAnalytics: PaywallAnalyticsSummary;
  topAnalyzedIpos: AnalyzedIpoEntry[];
  downloadLeaderboard: DownloadLeaderboardEntry[];
  engagementHeatmap: FeatureEngagementCell[];
  searchGapReport: SearchGapEntry[];
  recentEvents: TelemetryEventRecord[];
}
