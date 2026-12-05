import { z } from 'zod';
import { CalculatedRatios, IPORecord, IPOStatus } from '../types/ipo';

type FinancialStatementRow = IPORecord['financials'][number];

/**
 * Human-readable mapping for Objects of the Issue enum keys
 */
const OBJECT_CATEGORY_LABELS: Record<string, string> = {
  CAPEX: 'Capital Expenditure & Capacity Expansion',
  CAPEX_TECH: 'Technology & Cloud Capex',
  TECH_CAPEX: 'Technology & Infrastructure Capex',
  GENERAL_CORPORATE: 'General Corporate Purposes',
  DEBT_REPAYMENT: 'Debt Repayment & Prepayment',
  WORKING_CAPITAL: 'Working Capital Requirements',
  ACQUISITION: 'Inorganic Growth & Acquisitions',
  SUBSIDIARY_INVESTMENT: 'Investment in Subsidiaries',
  BRAND_MARKETING: 'Brand Building & Marketing',
  R_AND_D: 'Research & Product Development',
  OFS: 'Offer for Sale (Selling Shareholders)',
  ISSUE_EXPENSES: 'Offer Related Expenses',
  STORE_EXPANSION: 'Retail Network & Store Expansion',
  MACHINERY_PURCHASE: 'Plant & Machinery Acquisition',
};

export function formatObjectCategoryLabel(rawCategory: string): string {
  if (!rawCategory) return 'General Corporate Purposes';
  const normalized = rawCategory.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (OBJECT_CATEGORY_LABELS[normalized]) {
    return OBJECT_CATEGORY_LABELS[normalized];
  }
  return rawCategory
    .trim()
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Clean BRLM label helper (eliminates generic "SEBI Registered Lead Manager" placeholder)
 */
export function formatBrlmDisplay(brlms?: string[]): { primary: string; extraCount: number; list: string[] } {
  const cleaned = (brlms || [])
    .map((b) => b.trim())
    .filter(
      (b) =>
        b.length > 0 &&
        !/^sebi registered/i.test(b) &&
        !/^lead manager$/i.test(b) &&
        !/^unknown$/i.test(b)
    );
  if (cleaned.length === 0) {
    return { primary: 'BRLM Details Awaited', extraCount: 0, list: ['BRLM Details Awaited'] };
  }
  return {
    primary: cleaned[0],
    extraCount: Math.max(0, cleaned.length - 1),
    list: cleaned,
  };
}

/**
 * Verified Indian Registrar -> Official Allotment Status URL Map
 */
export const VERIFIED_REGISTRAR_URLS: Array<{ match: RegExp; canonicalName: string; url: string }> = [
  { match: /kfin/i, canonicalName: 'KFin Technologies Limited', url: 'https://kosmic.kfintech.com/ipostatus/' },
  {
    match: /link\s*intime|mufg/i,
    canonicalName: 'MUFG Intime India (formerly Link Intime)',
    url: 'https://in.mpms.mufg.com/Initial_Offer/public-issues.html',
  },
  {
    match: /bigshare/i,
    canonicalName: 'Bigshare Services Private Limited',
    url: 'https://www.bigshareonline.com/ipo_Allotment.html',
  },
  {
    match: /maashitla/i,
    canonicalName: 'Maashitla Securities Private Limited',
    url: 'https://maashitla.com/allotment-status/public-issues',
  },
  {
    match: /skyline/i,
    canonicalName: 'Skyline Financial Services Private Limited',
    url: 'https://www.skylinerta.com/ipo.php',
  },
  {
    match: /cameo/i,
    canonicalName: 'Cameo Corporate Services Limited',
    url: 'https://ipo.cameoindia.com/',
  },
  {
    match: /purva/i,
    canonicalName: 'Purva Sharegistry (India) Private Limited',
    url: 'https://www.purvashare.com/investor-service/ipo-query',
  },
  {
    match: /integrated/i,
    canonicalName: 'Integrated Registry Management Services',
    url: 'https://www.integratedregistry.in/RegistrarsToSTA.aspx?OD=1',
  },
  {
    match: /accurate/i,
    canonicalName: 'Accurate Securities & Registry',
    url: 'https://www.accuratesecurities.com/ipo-allotment',
  },
  {
    match: /beetal/i,
    canonicalName: 'Beetal Financial & Computer Services',
    url: 'https://www.beetalmail.com/beetalfinancial/',
  },
];

export function resolveRegistrarAllotmentUrl(registrarName?: string, customUrl?: string): {
  url: string;
  canonicalName: string;
} {
  if (customUrl && /^https?:\/\//i.test(customUrl.trim())) {
    const matched = VERIFIED_REGISTRAR_URLS.find((r) => r.match.test(registrarName || ''));
    return {
      url: customUrl.trim(),
      canonicalName: matched?.canonicalName || registrarName || 'Designated Registrar',
    };
  }
  const matched = VERIFIED_REGISTRAR_URLS.find((r) => r.match.test(registrarName || ''));
  if (matched) {
    return { url: matched.url, canonicalName: matched.canonicalName };
  }
  return {
    url: 'https://www.bseindia.com/investors/appli_check.aspx',
    canonicalName: registrarName || 'BSE India Allotment Portal',
  };
}

/**
 * Clean Indian numbering system currency formatter (en-IN) — eliminates duplicate ₹ symbols
 */
export function formatIndianCurrency(
  amount: number,
  scalarOrUnit: number | string = 1,
  unitLabel = '₹ Cr'
): string {
  const isTwoArg = typeof scalarOrUnit === 'string';
  const scalar = isTwoArg ? 1 : scalarOrUnit;
  const resolvedUnit = isTwoArg ? scalarOrUnit : unitLabel;
  const cleanUnit = resolvedUnit.replace(/^₹\s*/g, '').trim() || 'Cr';
  const scaled = Number((amount * scalar).toFixed(2));
  return `₹${scaled.toLocaleString('en-IN', {
    minimumFractionDigits: scaled % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })} ${cleanUnit}`;
}

/**
 * Status-aware GMP sub-label (never shows "Band TBA" or "Active Bidding Window" on CLOSED / LISTED rows)
 */
export function formatGmpContextLabel(status: IPOStatus, rawLastUpdated?: string, isPriceBandTba?: boolean): string {
  if (status === 'LISTED') return 'Post-Listing Benchmark';
  if (status === 'CLOSED' || status === 'ALLOTMENT_OUT') return 'Listing Day Final GMP';
  const cleaned = (rawLastUpdated || '')
    .replace(/^Live\s*•\s*/i, '')
    .replace(/\(Band TBA\)/gi, '')
    .trim();
  if (status === 'UPCOMING' && isPriceBandTba) {
    return 'Indicative Pre-Band GMP';
  }
  return cleaned || (status === 'OPEN' ? 'Live Bidding Session' : 'Pre-Open Unofficial Quote');
}

/**
 * Clean SEO crawlable slug generator for /ipo/[slug] routes
 */
export function getIPOSlug(ipo: Pick<IPORecord, 'company'>): string {
  const base = (ipo.company.name || ipo.company.ticker || ipo.company.cin)
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || ipo.company.cin.toLowerCase();
}

/**
 * Deterministic Financial Math Engine (Zero LLM Math Rule)
 * Computes all derived ratios, margins, DuPont 3-factor decomposition, GMP %, retail investment, and post-issue shares strictly in TypeScript.
 */
export function computeDeterministicIssueMetrics(params: {
  priceBandLow: number;
  priceBandHigh: number;
  lotSize: number;
  gmp: number;
  preIssueSharesCr: number;
  freshIssueSharesCr: number;
}) {
  const upper = Math.max(0, Number(params.priceBandHigh) || 0);
  const lot = Math.max(0, Math.round(Number(params.lotSize) || 0));
  const gmp = Number(params.gmp) || 0;
  const gmpPct = upper > 0 ? Number(((gmp / upper) * 100).toFixed(1)) : 0;
  const minRetailInvestment = Math.round(upper * lot);
  const postIssueDilutedSharesCr = Number(
    (Math.max(0, Number(params.preIssueSharesCr) || 0) + Math.max(0, Number(params.freshIssueSharesCr) || 0)).toFixed(4)
  );
  const estimatedListingPrice = upper > 0 ? Number((upper + gmp).toFixed(2)) : 0;

  return {
    gmpPct,
    minRetailInvestment,
    postIssueDilutedSharesCr,
    estimatedListingPrice,
  };
}

export function computeDeterministicRatiosFromIndAS(
  statement: FinancialStatementRow,
  upperPriceBand = 0,
  postIssueSharesCr = 0
): CalculatedRatios {
  const rev = Number(statement.revenueOperations) || 0;
  const ebitda = Number(statement.ebitda) || 0;
  const dep = Number(statement.depreciationAmortisation) || 0;
  const ebit = Number(statement.ebit) || Number((ebitda - dep).toFixed(2));
  const pat = Number(statement.pat) || 0;
  const netWorth = Number(statement.netWorth) || 0;
  const totalDebt =
    (Number(statement.longTermBorrowings) || 0) + (Number(statement.shortTermBorrowings) || 0);
  const totalAssets = Number(statement.totalAssets) || Math.max(netWorth + totalDebt, 1);
  const financeCosts = Number(statement.financeCosts) || 0;
  const cfo = Number(statement.cfOperating) || 0;
  const cash = (Number(statement.cashAndEquivalents) || 0) + (Number(statement.bankBalancesOther) || 0);
  const capitalEmployed = Math.max(netWorth + totalDebt, 1);

  const ebitdaMarginPct = rev > 0 ? Number(((ebitda / rev) * 100).toFixed(2)) : 0;
  const ebitMarginPct = rev > 0 ? Number(((ebit / rev) * 100).toFixed(2)) : 0;
  const patMarginPct = rev > 0 ? Number(((pat / rev) * 100).toFixed(2)) : 0;
  const grossProfit =
    rev -
    (Number(statement.costMaterialsConsumed) || 0) -
    (Number(statement.purchasesStockTrade) || 0) -
    (Number(statement.changesInventories) || 0);
  const grossProfitMarginPct = rev > 0 ? Number(((grossProfit / rev) * 100).toFixed(2)) : 0;

  const roePct = netWorth > 0 ? Number(((pat / netWorth) * 100).toFixed(2)) : 0;
  const rocePct = capitalEmployed > 0 ? Number(((ebit / capitalEmployed) * 100).toFixed(2)) : 0;
  const roaPct = totalAssets > 0 ? Number(((pat / totalAssets) * 100).toFixed(2)) : 0;

  const debtEquity = netWorth > 0 ? Number((totalDebt / netWorth).toFixed(2)) : 0;
  const netDebtToEbitda = ebitda > 0 ? Number(((totalDebt - cash) / ebitda).toFixed(2)) : 0;
  const interestCoverage = financeCosts > 0 ? Number((ebit / financeCosts).toFixed(2)) : ebit > 0 ? 99.0 : 0;

  const currentAssets =
    (Number(statement.inventories) || 0) +
    (Number(statement.tradeReceivables) || 0) +
    cash +
    (Number(statement.otherAssets) || 0) * 0.4;
  const currentLiabilities = Math.max(
    (Number(statement.shortTermBorrowings) || 0) +
      (Number(statement.tradePayables) || 0) +
      (Number(statement.otherLiabilities) || 0),
    1
  );
  const currentRatio = Number((currentAssets / currentLiabilities).toFixed(2));
  const quickRatio = Number(
    (Math.max(0, currentAssets - (Number(statement.inventories) || 0)) / currentLiabilities).toFixed(2)
  );

  const assetTurnover = totalAssets > 0 ? Number((rev / totalAssets).toFixed(2)) : 0;
  const receivableDays = rev > 0 ? Number((((Number(statement.tradeReceivables) || 0) / rev) * 365).toFixed(1)) : 0;
  const inventoryDays = rev > 0 ? Number((((Number(statement.inventories) || 0) / rev) * 365).toFixed(1)) : 0;
  const payableDays = rev > 0 ? Number((((Number(statement.tradePayables) || 0) / rev) * 365).toFixed(1)) : 0;
  const cashConversionCycle = Number((receivableDays + inventoryDays - payableDays).toFixed(1));

  const cfoToPat = pat > 0 ? Number((cfo / pat).toFixed(2)) : 0;
  const cfoToEbitda = ebitda > 0 ? Number((cfo / ebitda).toFixed(2)) : 0;

  // Deterministic 3-Factor DuPont ROE = Net Profit Margin × Asset Turnover × Equity Multiplier
  const dupontNetMargin = patMarginPct;
  const dupontAssetTurnover = assetTurnover;
  const dupontEquityMultiplier = netWorth > 0 ? Number((totalAssets / netWorth).toFixed(2)) : 1;
  const dupontRoe = Number(((dupontNetMargin / 100) * dupontAssetTurnover * dupontEquityMultiplier * 100).toFixed(2));

  const postIpoPe =
    upperPriceBand > 0 && postIssueSharesCr > 0 && pat > 0
      ? Number(((upperPriceBand * postIssueSharesCr) / pat).toFixed(2))
      : undefined;

  return {
    ebitdaMarginPct,
    ebitMarginPct,
    patMarginPct,
    grossProfitMarginPct,
    roePct,
    rocePct,
    roaPct,
    debtEquity,
    netDebtToEbitda,
    interestCoverage,
    currentRatio,
    quickRatio,
    assetTurnover,
    receivableDays,
    inventoryDays,
    payableDays,
    cashConversionCycle,
    cfoToPat,
    cfoToEbitda,
    dupontNetMargin,
    dupontAssetTurnover,
    dupontEquityMultiplier,
    dupontRoe,
    dupontInterpretation: `Deterministic 3-Factor DuPont ROE of ${dupontRoe.toFixed(1)}% = Net Margin (${dupontNetMargin.toFixed(1)}%) × Asset Turnover (${dupontAssetTurnover.toFixed(2)}x) × Financial Leverage (${dupontEquityMultiplier.toFixed(2)}x)${postIpoPe ? ` | Post-IPO P/E: ${postIpoPe.toFixed(1)}x` : ''}.`,
  };
}

/**
 * Transparent Deterministic Quantitative Score Breakdown (Historical Data Only — SEBI RA Safe)
 */
export interface QuantitativeScorePillar {
  label: string;
  weightPct: number;
  score: number;
  maxScore: number;
  metricSummary: string;
}

export function getQuantitativeScoreBreakdown(ipo: IPORecord): {
  totalScore: number;
  pillars: QuantitativeScorePillar[];
  methodologyNote: string;
} {
  const fins = ipo.financials || [];
  const latest = fins[fins.length - 1];
  const oldest = fins[0];
  const fallbackRatio = ipo.ratios && ipo.ratios.length > 0 ? ipo.ratios[ipo.ratios.length - 1] : undefined;
  const latestRatio = latest
    ? computeDeterministicRatiosFromIndAS(latest, ipo.issue.priceBandHigh, ipo.issue.postIssueSharesCr)
    : fallbackRatio;

  // 1. 3Y Revenue CAGR (20% weight)
  let revCagrPct: number | null = null;
  if (oldest && latest && fins.length >= 2 && oldest.revenueOperations > 0 && latest.revenueOperations > 0) {
    const years = Math.max(1, fins.length - 1);
    revCagrPct = Number(((Math.pow(latest.revenueOperations / oldest.revenueOperations, 1 / years) - 1) * 100).toFixed(1));
  }
  const cagrScore =
    revCagrPct === null
      ? 11
      : revCagrPct >= 30
      ? 19
      : revCagrPct >= 20
      ? 16.5
      : revCagrPct >= 12
      ? 14
      : revCagrPct >= 5
      ? 11
      : 8;

  // 2. ROE / ROCE Capital Efficiency (20% weight)
  const roe = latestRatio?.roePct ?? 0;
  const roce = latestRatio?.rocePct ?? 0;
  const effAvg = (roe + roce) / 2;
  const effScore = effAvg >= 22 ? 19 : effAvg >= 15 ? 16 : effAvg >= 10 ? 13 : effAvg > 0 ? 10 : 6;

  // 3. Debt-to-Equity & Balance Sheet Strength (20% weight)
  const de = latestRatio?.debtEquity ?? 0.5;
  const bsScore = de <= 0.2 ? 19 : de <= 0.5 ? 16.5 : de <= 1.0 ? 13.5 : de <= 2.0 ? 10 : 7;

  // 4. Post-IPO P/E vs Sector Peers (20% weight)
  const postIssueMcap = ipo.issue.priceBandHigh * (ipo.issue.postIssueSharesCr || 0);
  const ipoPe = latest && latest.pat > 0 && postIssueMcap > 0 ? Number((postIssueMcap / latest.pat).toFixed(1)) : null;
  const peerPes = (ipo.peerComparison || []).map((p) => p.peRatio).filter((v) => Number.isFinite(v) && v > 0);
  const peerMedianPe = peerPes.length > 0 ? Number((peerPes.reduce((a, b) => a + b, 0) / peerPes.length).toFixed(1)) : null;
  const valScore =
    ipoPe === null || peerMedianPe === null
      ? 13
      : ipoPe <= peerMedianPe * 0.85
      ? 18.5
      : ipoPe <= peerMedianPe * 1.1
      ? 15.5
      : ipoPe <= peerMedianPe * 1.4
      ? 12
      : 8.5;

  // 5. Fresh Issue vs OFS Capital Structure (20% weight)
  const totalSize = ipo.issue.totalIssueSizeCr || 0;
  const freshRatioPct = totalSize > 0 ? Number(((ipo.issue.freshIssueAmountCr / totalSize) * 100).toFixed(0)) : 0;
  const structureScore = freshRatioPct >= 75 ? 18.5 : freshRatioPct >= 50 ? 16 : freshRatioPct >= 25 ? 13 : 10;

  const pillars: QuantitativeScorePillar[] = [
    {
      label: '3Y Revenue CAGR',
      weightPct: 20,
      score: cagrScore,
      maxScore: 20,
      metricSummary: revCagrPct !== null ? `${revCagrPct}% Historical CAGR` : 'Insufficient multi-year history',
    },
    {
      label: 'ROE & ROCE Efficiency',
      weightPct: 20,
      score: effScore,
      maxScore: 20,
      metricSummary: `ROE ${roe.toFixed(1)}% • ROCE ${roce.toFixed(1)}%`,
    },
    {
      label: 'Debt-to-Equity Leverage',
      weightPct: 20,
      score: bsScore,
      maxScore: 20,
      metricSummary: `D/E ${de.toFixed(2)}x (Restated Ind AS)`,
    },
    {
      label: 'P/E vs. Sector Peers',
      weightPct: 20,
      score: valScore,
      maxScore: 20,
      metricSummary:
        ipoPe !== null && peerMedianPe !== null
          ? `Issue P/E ${ipoPe}x vs Peer Avg ${peerMedianPe}x`
          : 'Valuation benchmark pending price band',
    },
    {
      label: 'Fresh Issue vs. OFS Mix',
      weightPct: 20,
      score: structureScore,
      maxScore: 20,
      metricSummary: totalSize > 0 ? `${freshRatioPct}% Fresh Capital / ${100 - freshRatioPct}% OFS` : 'Issue size TBA',
    },
  ];

  const totalScore = Number(pillars.reduce((sum, p) => sum + p.score, 0).toFixed(1));
  return {
    totalScore,
    pillars,
    methodologyNote:
      'Quantitative Financial Score (Historical Data Only): Computed deterministically from restated Ind AS filings and RHP disclosures across five equal-weighted (20% each) pillars. Not SEBI Research Analyst investment advice or a listing-gain forecast.',
  };
}

/**
 * Strict Pre-Publish Validation Engine (Blocks Save/Publish if violated)
 */
export interface PrePublishValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export function validateIPOBeforePublish(ipo: IPORecord): PrePublishValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const { issue, subscriptions } = ipo;
  const board: 'MAINBOARD' | 'SME' =
    issue.boardType || (issue.exchange.toUpperCase().includes('SME') || issue.exchange.toUpperCase().includes('EMERGE') ? 'SME' : 'MAINBOARD');

  // 1. Price band ordering
  if (issue.priceBandHigh > 0 && issue.priceBandLow > issue.priceBandHigh) {
    errors.push(`Upper Price Band (₹${issue.priceBandHigh}) must be greater than or equal to Lower Price Band (₹${issue.priceBandLow}).`);
  }

  // 2. Issue Size Reconciliation (within ₹0.05 Cr tolerance)
  if (issue.totalIssueSizeCr > 0) {
    const sum = Number(((issue.freshIssueAmountCr || 0) + (issue.ofsAmountCr || 0)).toFixed(2));
    const diff = Number(Math.abs(issue.totalIssueSizeCr - sum).toFixed(2));
    if (diff > 0.05) {
      errors.push(
        `Issue Size mismatch: Fresh (₹${issue.freshIssueAmountCr} Cr) + OFS (₹${issue.ofsAmountCr} Cr) = ₹${sum} Cr ≠ Total ₹${issue.totalIssueSizeCr} Cr (tolerance ±₹0.05 Cr).`
      );
    }
  }

  // 3. SEBI Retail Lot Investment Rules (when price band & lot size are populated)
  if (!issue.isPriceBandTba && issue.priceBandHigh > 0 && issue.lotSize > 0) {
    const minInvest = Math.round(issue.priceBandHigh * issue.lotSize);
    if (board === 'MAINBOARD' && (minInvest < 10000 || minInvest > 15000)) {
      errors.push(
        `SEBI Mainboard retail lot rule violated: Upper Band ₹${issue.priceBandHigh} × ${issue.lotSize} shares = ₹${minInvest.toLocaleString('en-IN')} (must fall within ₹10,000 – ₹15,000).`
      );
    }
    if (board === 'SME' && minInvest < 100000) {
      errors.push(
        `SEBI SME retail lot rule violated: Upper Band ₹${issue.priceBandHigh} × ${issue.lotSize} shares = ₹${minInvest.toLocaleString('en-IN')} (must be ≥ ₹1,00,000).`
      );
    }
  }

  // 4. Required fields before transitioning to LISTED
  if (issue.status === 'LISTED') {
    if (!issue.lotSize || issue.lotSize <= 0) {
      errors.push('Cannot transition record to LISTED without a valid positive Lot Size.');
    }
    if (!issue.priceBandHigh || issue.priceBandHigh <= 0) {
      errors.push('Cannot transition record to LISTED without a Final Issue Price.');
    }
    const overallSub =
      subscriptions.find((s) => s.category.toLowerCase().includes('overall') || s.category.toLowerCase().includes('total'))
        ?.multiplier || 0;
    if (overallSub <= 0) {
      errors.push('Cannot transition record to LISTED with missing Overall Subscription (x) figure.');
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * Strict Zod Schema for Sandboxed AI RHP Ingestion (Raw Ind AS line items only — ZERO LLM-computed ratios)
 */
export const RawIndASStatementSchema = z.object({
  fiscalYear: z.string().min(2).max(20),
  periodType: z.enum(['ANNUAL_RESTATED', 'STUB_9M', 'STUB_6M', 'STUB_3M']).default('ANNUAL_RESTATED'),
  periodMonths: z.number().int().min(1).max(15).default(12),
  isConsolidated: z.boolean().default(true),
  sourcePage: z.string().max(120).default('RHP Restated Financials'),
  revenueOperations: z.number().min(0),
  otherIncome: z.number().default(0),
  ebitda: z.number(),
  pat: z.number(),
  netWorth: z.number(),
  longTermBorrowings: z.number().min(0).default(0),
  shortTermBorrowings: z.number().min(0).default(0),
  totalAssets: z.number().min(0).optional(),
  depreciationAmortisation: z.number().min(0).default(0),
  financeCosts: z.number().min(0).default(0),
  cfOperating: z.number().default(0),
  capex: z.number().min(0).default(0),
  cashAndEquivalents: z.number().min(0).default(0),
});

export const SandboxedRhpUploadSchema = z.object({
  companyName: z.string().trim().min(2).max(160),
  legalName: z.string().trim().min(2).max(180).optional(),
  ticker: z.string().trim().max(24).optional(),
  cin: z.string().trim().max(32).optional(),
  industry: z.string().trim().max(100).optional(),
  boardType: z.enum(['MAINBOARD', 'SME']).default('MAINBOARD'),
  exchange: z.string().trim().max(60).default('NSE / BSE Mainboard'),
  registrarName: z.string().trim().max(120).optional(),
  brlms: z.array(z.string().trim().min(2).max(120)).max(12).optional(),
  priceBandLow: z.number().min(0),
  priceBandHigh: z.number().min(0),
  lotSize: z.number().int().min(0).default(0),
  faceValue: z.number().positive().default(10),
  totalIssueSizeCr: z.number().min(0),
  freshIssueAmountCr: z.number().min(0),
  ofsAmountCr: z.number().min(0),
  preIssueSharesCr: z.number().min(0).optional(),
  freshIssueSharesCr: z.number().min(0).optional(),
  ofsSharesCr: z.number().min(0).optional(),
  pdfFileName: z.string().max(180).optional(),
  pdfSizeBytes: z.number().int().min(0).max(25 * 1024 * 1024, 'PDF size exceeds strict 25 MB limit').optional(),
  rawFinancials: z.array(RawIndASStatementSchema).max(6).optional(),
});

export type SandboxedRhpUploadInput = z.infer<typeof SandboxedRhpUploadSchema>;
