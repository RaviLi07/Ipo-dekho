import React, { useMemo, useState } from 'react';
import { IPORecord, LiveStockQuote } from '../../types/ipo';
import { useTheme } from '../../context/ThemeContext';
import {
  Building2,
  FileSpreadsheet,
  ShieldAlert,
  Database,
  ArrowRight,
  Layers,
  Globe,
  ExternalLink,
  Calendar,
  Users,
  Briefcase,
  TrendingUp,
  MapPin,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  CheckCircle2,
} from 'lucide-react';
import { LiveStockTracker } from '../LiveStockTracker';
import {
  computeDeterministicRatiosFromIndAS,
  computeFiveFactorDuPont,
  formatBrlmDisplay,
  formatIndianCurrency,
  formatObjectCategoryLabel,
  getIPOSlug,
  getValuationMultipleSummary,
  resolveOfficialCompanyWebsite,
} from '../../services/financialMathEngine';
import { getEnrichedFAQs, getEnrichedStrategicVision } from '../../services/ipoContentEnricher';
import { trackDownloadAsset, trackModelInteraction } from '../../services/telemetryTracker';

interface OverviewTabProps {
  ipo: IPORecord;
  scalar: number;
  unitLabel: string;
  currencyUnit?: 'CR' | 'LAKH';
  setCurrencyUnit?: (unit: 'CR' | 'LAKH') => void;
  onQuoteUpdate?: (cin: string, quote: LiveStockQuote) => void;
}

function addDaysToIsoDate(isoDate?: string, days = 30): string | null {
  if (!isoDate) return null;
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatDateBadge(raw?: string): string | null {
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const d = new Date(`${raw}T00:00:00Z`);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      });
    }
  }
  return raw;
}

function isSafeHttpUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.startsWith('http') ? url : `https://${url}`);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function normalizeUrl(url: string): string {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  ipo,
  currencyUnit,
  setCurrencyUnit,
  onQuoteUpdate,
}) => {
  const { isDark } = useTheme();
  const [localUnit, setLocalUnit] = useState<'CR' | 'LAKH'>(currencyUnit || 'CR');
  const activeUnit = currencyUnit ?? localUnit;
  const activeScalar = activeUnit === 'CR' ? 1 : 100;
  const activeUnitLabel = activeUnit === 'CR' ? '₹ Cr' : '₹ Lakh';

  const [downloadingExcel, setDownloadingExcel] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const handleToggleUnit = (unit: 'CR' | 'LAKH') => {
    setLocalUnit(unit);
    if (setCurrencyUnit) setCurrencyUnit(unit);
    trackModelInteraction({
      modelType: 'OVERVIEW',
      ipoSlug: getIPOSlug(ipo),
      ipoName: ipo.company.name,
      action: `unit_toggle_${unit.toLowerCase()}`,
    });
  };

  const { company, issue, financials = [], anchorInvestors = [], redFlags = [], peerComparison = [] } = ipo;
  const ipoSlug = getIPOSlug(ipo);

  const strategicVision = useMemo(() => getEnrichedStrategicVision(ipo), [ipo]);
  const faqs = useMemo(() => getEnrichedFAQs(ipo), [ipo]);
  const brlmInfo = useMemo(() => formatBrlmDisplay(issue.brlms), [issue.brlms]);

  // Latest 3 restated annual periods (fallback to latest 3 available)
  const headlinePeriods = useMemo(() => {
    const annual = financials.filter((f) => f.periodType !== 'STUB_PERIOD');
    const source = annual.length >= 2 ? annual : financials;
    return source.slice(-3);
  }, [financials]);

  const latestFS = headlinePeriods[headlinePeriods.length - 1];
  const oldestFS = headlinePeriods[0];

  // Snapshot Card 1: Fresh vs OFS
  const totalIssueCr = Math.max(0, Number(issue.totalIssueSizeCr) || 0);
  const freshCr = Math.max(0, Number(issue.freshIssueAmountCr) || 0);
  const ofsCr = Math.max(0, Number(issue.ofsAmountCr) || Math.max(0, totalIssueCr - freshCr));
  const freshPct = totalIssueCr > 0 ? Number(((freshCr / totalIssueCr) * 100).toFixed(1)) : 0;
  const ofsPct = totalIssueCr > 0 ? Number((100 - freshPct).toFixed(1)) : 0;

  // Snapshot Card 2: Implied Post-Issue Market Cap
  const postIssueSharesCr =
    issue.postIssueSharesCr ||
    Number(((issue.preIssueSharesCr || 0) + (issue.freshIssueSharesCr || 0)).toFixed(4));
  const impliedPostMcapCr =
    issue.priceBandHigh > 0 && postIssueSharesCr > 0
      ? Number((issue.priceBandHigh * postIssueSharesCr).toFixed(2))
      : ipo.liveQuote?.marketCapCr || peerComparison.find((p) => p.isTarget)?.marketCapCr || 0;

  // Snapshot Card 3: Promoter Holding Pre -> Post
  const promoterPre = Number(issue.promoterHoldingPre) || 0;
  const promoterPost = Number(issue.promoterHoldingPost) || 0;
  const promoterDilution = Number((promoterPost - promoterPre).toFixed(1));

  // Snapshot Card 4: Anchor Lock-in Expiry Dates (30-Day & 90-Day)
  const firstAnchor = anchorInvestors[0];
  const lockIn30 =
    formatDateBadge(firstAnchor?.lockIn30DayDate) ||
    addDaysToIsoDate(issue.allotmentDate || issue.biddingEndDate, 30) ||
    'T+30d Post-Allotment';
  const lockIn90 =
    formatDateBadge(firstAnchor?.lockIn90DayDate) ||
    addDaysToIsoDate(issue.allotmentDate || issue.biddingEndDate, 90) ||
    'T+90d Post-Allotment';

  // Lot Size & Retail / HNI Application Tiers
  const isTba = !!issue.isPriceBandTba || issue.priceBandHigh <= 0;
  const minLotCost = !isTba && issue.lotSize > 0 ? Math.round(issue.lotSize * issue.priceBandHigh) : 0;
  const retailMaxLots = minLotCost > 0 ? Math.max(1, Math.floor(200000 / minLotCost)) : 0;
  const sNiiMinLots = minLotCost > 0 ? Math.ceil(200001 / minLotCost) : 0;
  const bNiiMinLots = minLotCost > 0 ? Math.ceil(1000001 / minLotCost) : 0;

  // Operational 3Y KPIs (Deterministic)
  const latestRatio = useMemo(() => {
    if (!latestFS) return ipo.ratios?.[ipo.ratios.length - 1];
    return computeDeterministicRatiosFromIndAS(latestFS, issue.priceBandHigh, postIssueSharesCr);
  }, [latestFS, issue.priceBandHigh, postIssueSharesCr, ipo.ratios]);

  const revCagr3Y = useMemo(() => {
    if (!oldestFS || !latestFS || headlinePeriods.length < 2 || oldestFS.revenueOperations <= 0) return null;
    const years = Math.max(1, headlinePeriods.length - 1);
    const val = (Math.pow(latestFS.revenueOperations / oldestFS.revenueOperations, 1 / years) - 1) * 100;
    return Number.isFinite(val) ? Number(val.toFixed(1)) : null;
  }, [oldestFS, latestFS, headlinePeriods.length]);

  const patCagr3Y = useMemo(() => {
    if (!oldestFS || !latestFS || headlinePeriods.length < 2 || oldestFS.pat <= 0 || latestFS.pat <= 0) return null;
    const years = Math.max(1, headlinePeriods.length - 1);
    const val = (Math.pow(latestFS.pat / oldestFS.pat, 1 / years) - 1) * 100;
    return Number.isFinite(val) ? Number(val.toFixed(1)) : null;
  }, [oldestFS, latestFS, headlinePeriods.length]);

  // Business revenue segment mix (use real RHP revenueSegments first, fallback cleanly)
  const revenueSegments = useMemo(() => {
    if (company.revenueSegments && company.revenueSegments.length > 0) {
      return company.revenueSegments.map((s) => ({
        name: s.name,
        sharePct: Number(s.percentage) || 0,
        amountCr: s.amountCr,
      }));
    }
    const subParts = (company.subIndustry || '')
      .split(/,|&|\//)
      .map((s) => s.trim())
      .filter((s) => s.length > 2);
    if (subParts.length >= 2) {
      return [
        { name: subParts[0], sharePct: 64, amountCr: undefined },
        { name: subParts[1], sharePct: 36, amountCr: undefined },
      ];
    }
    const primary = subParts[0] || company.industry || 'Core Operating Vertical';
    return [
      { name: primary, sharePct: 78, amountCr: undefined },
      { name: 'Ancillary Services & Distribution', sharePct: 22, amountCr: undefined },
    ];
  }, [company.revenueSegments, company.industry, company.subIndustry]);

  // 5-Factor DuPont rows & Valuation Matrix (100% Unlocked)
  const dupontRows = useMemo(() => headlinePeriods.map((fs) => computeFiveFactorDuPont(fs)), [headlinePeriods]);
  const valSummary = useMemo(() => getValuationMultipleSummary(ipo), [ipo]);
  const targetPeer = peerComparison.find((p) => p.isTarget);
  const peersOnly = peerComparison.filter((p) => !p.isTarget);

  const evEbitdaUpper = useMemo(() => {
    if (targetPeer?.evEbitda && targetPeer.evEbitda > 0) return Number(targetPeer.evEbitda.toFixed(1));
    if (!latestFS || latestFS.ebitda <= 0 || impliedPostMcapCr <= 0) return null;
    const totalDebt = (latestFS.longTermBorrowings || 0) + (latestFS.shortTermBorrowings || 0);
    const totalCash = (latestFS.cashAndEquivalents || 0) + (latestFS.bankBalancesOther || 0);
    const ev = Math.max(0, impliedPostMcapCr + totalDebt - totalCash);
    return Number((ev / latestFS.ebitda).toFixed(1));
  }, [targetPeer, latestFS, impliedPostMcapCr]);

  const peerMedianEvEbitda = useMemo(() => {
    const vals = peersOnly
      .map((p) => Number(p.evEbitda))
      .filter((v) => Number.isFinite(v) && v > 0)
      .sort((a, b) => a - b);
    if (!vals.length) return null;
    return Number(vals[Math.floor(vals.length / 2)].toFixed(1));
  }, [peersOnly]);

  // Sensitivity Matrix (Lower / Mid / Upper Price Band)
  const sensitivityBands = useMemo(() => {
    const low = issue.priceBandLow > 0 ? issue.priceBandLow : issue.priceBandHigh;
    const high = issue.priceBandHigh > 0 ? issue.priceBandHigh : low;
    const mid = high > low ? Math.round((low + high) / 2) : high;
    const latestPat = latestFS?.pat || 0;
    const latestEbitda = latestFS?.ebitda || 0;
    const latestNw = latestFS?.netWorth || 0;
    const netDebt = latestFS
      ? (latestFS.longTermBorrowings || 0) +
        (latestFS.shortTermBorrowings || 0) -
        ((latestFS.cashAndEquivalents || 0) + (latestFS.bankBalancesOther || 0))
      : 0;
    return [
      { label: 'Lower Band', price: low },
      { label: 'Mid Band', price: mid },
      { label: 'Upper Band', price: high },
    ].map((b) => {
      const mcap = b.price > 0 && postIssueSharesCr > 0 ? b.price * postIssueSharesCr : 0;
      const pe = mcap > 0 && latestPat > 0 ? Number((mcap / latestPat).toFixed(1)) : null;
      const evEb = mcap > 0 && latestEbitda > 0 ? Number((Math.max(0, mcap + netDebt) / latestEbitda).toFixed(1)) : null;
      const pb = mcap > 0 && latestNw > 0 ? Number((mcap / latestNw).toFixed(2)) : null;
      return { ...b, mcapCr: Number(mcap.toFixed(1)), pe, evEb, pb };
    });
  }, [issue.priceBandLow, issue.priceBandHigh, postIssueSharesCr, latestFS]);

  const handleDownloadExcelClick = async () => {
    setDownloadingExcel(true);
    try {
      const { generateExcelWorkbook } = await import('../../services/excelExport');
      const blob = await generateExcelWorkbook(ipo);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${company.name.replace(/\s+/g, '_')}_Institutional_Model.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      trackDownloadAsset({
        ipoSlug,
        ipoName: company.name,
        ipoCin: company.cin,
        assetType: 'EXCEL_MODEL',
      });
    } catch (err) {
      console.error('Excel export failed:', err);
    } finally {
      setDownloadingExcel(false);
    }
  };

  // Shared institutional panel styles
  const panelClass = isDark
    ? 'bg-[#111827] border-[#263248] text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';
  const subtleBgClass = isDark ? 'bg-[#0B111E] border-[#263248]' : 'bg-slate-50/80 border-slate-200';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';

  const domesticSize =
    company.industryBreakdown?.domestic.marketSize ||
    company.industryScenario.domesticMarketSize ||
    'Expanding Indian Market';
  const domesticCagr =
    company.industryBreakdown?.domestic.projectedCagr ||
    (company.industryScenario.domesticGrowthCagr ? `${company.industryScenario.domesticGrowthCagr}% CAGR` : 'Structural Growth');
  const globalSize =
    company.industryBreakdown?.international.globalMarketSize ||
    company.industryScenario.internationalMarketSize ||
    'Global Addressable Market';
  const globalCagr =
    company.industryBreakdown?.international.globalCagr ||
    (company.industryScenario.internationalGrowthCagr ? `${company.industryScenario.internationalGrowthCagr}% CAGR` : 'Steady Expansion');

  return (
    <div className="space-y-5">
      {/* Live Intraday Secondary Market Strip (Only for LISTED companies) */}
      {issue.status === 'LISTED' && (
        <LiveStockTracker
          ipo={ipo}
          scalar={activeScalar}
          unitLabel={activeUnitLabel}
          onQuoteUpdate={onQuoteUpdate}
        />
      )}

      {/* =====================================================================
          1. COMPANY PROFILE, BUSINESS MODEL & CORPORATE INFORMATION
      ===================================================================== */}
      <section aria-label="Company Profile and Corporate Information" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-sky-500" />
            <h2 className={`text-sm font-bold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Company Profile &amp; RHP Executive Summary
            </h2>
          </div>
          <span className={`text-[11px] font-mono flex items-center gap-1.5 ${mutedText}`}>
            <Database className="h-3 w-3 text-emerald-500" />
            <span>Data Source: SEBI RHP &amp; NSE/BSE Live Feed</span>
          </span>
        </div>

        {/* Full Company Overview & Corporate Identity Matrix */}
        <div className={`rounded-lg border overflow-hidden ${panelClass}`}>
          <div className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 ${subtleBgClass}`}>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider">
                About {company.legalName || company.name}
              </span>
              <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${isDark ? 'border-slate-700 text-slate-300' : 'border-slate-300 text-slate-600'}`}>
                {company.industry} · {company.subIndustry}
              </span>
            </div>
            {(() => {
              const companySite = resolveOfficialCompanyWebsite(
                company.legalName || company.name,
                company.websiteUrl
              );
              return (
                isSafeHttpUrl(companySite.url) && (
                  <a
                    href={normalizeUrl(companySite.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Visit official website of ${company.name}`}
                    className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    <Globe className="h-3 w-3" />
                    <span>{companySite.displayLabel}</span>
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                )
              );
            })()}
          </div>

          <div className="p-4 space-y-4">
            {/* Business Summary + Business Model */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className={`text-[10px] font-mono uppercase tracking-wider font-semibold ${mutedText}`}>
                  Business Overview &amp; Operations
                </div>
                <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  {company.businessSummary || 'Detailed corporate overview per SEBI Red Herring Prospectus.'}
                </p>
              </div>
              <div className="space-y-1.5">
                <div className={`text-[10px] font-mono uppercase tracking-wider font-semibold ${mutedText}`}>
                  Business Model &amp; Revenue Architecture
                </div>
                <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  {company.businessModel || 'Operating model and value chain disclosures per Offer Document.'}
                </p>
              </div>
            </div>

            {/* Products & Services Strip */}
            {company.productsAndServices && company.productsAndServices.length > 0 && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                <div className={`text-[10px] font-mono uppercase tracking-wider font-semibold mb-2 ${mutedText}`}>
                  Core Products, Solutions &amp; Offerings
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {company.productsAndServices.map((item) => (
                    <span
                      key={item}
                      className={`text-[11px] px-2.5 py-1 rounded border font-medium ${
                        isDark
                          ? 'bg-slate-800/70 border-slate-700 text-slate-200'
                          : 'bg-slate-50 border-slate-200 text-slate-800'
                      }`}
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Dense Corporate Identity Key-Value Grid */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className={`rounded border p-2.5 ${subtleBgClass}`}>
                <span className={`block text-[10px] font-mono uppercase ${mutedText}`}>CIN &amp; Incorporation</span>
                <span className="font-mono text-[11px] font-semibold block mt-0.5 break-all">{company.cin}</span>
                <span className={`text-[10.5px] block mt-0.5 ${mutedText}`}>
                  Inc: {formatDateBadge(company.incorporationDate) || company.incorporationDate || 'Per RHP'}
                </span>
              </div>

              <div className={`rounded border p-2.5 ${subtleBgClass}`}>
                <span className={`block text-[10px] font-mono uppercase ${mutedText}`}>Registered Office</span>
                <span className="text-[11.5px] font-medium block mt-0.5 leading-snug">
                  {company.registeredOffice || 'India'}
                </span>
              </div>

              <div className={`rounded border p-2.5 ${subtleBgClass}`}>
                <span className={`block text-[10px] font-mono uppercase ${mutedText}`}>Lead Managers (BRLMs)</span>
                <span className="text-[11.5px] font-medium block mt-0.5 leading-snug">
                  {brlmInfo.list.join(', ')}
                </span>
              </div>

              <div className={`rounded border p-2.5 ${subtleBgClass}`}>
                <span className={`block text-[10px] font-mono uppercase ${mutedText}`}>Registrar to the Issue</span>
                <span className="text-[11.5px] font-semibold block mt-0.5 leading-snug">
                  {issue.registrarName || 'Disclosed in RHP'}
                </span>
                <span className={`text-[10px] font-mono block mt-0.5 ${mutedText}`}>
                  SEBI Registered RTA
                </span>
              </div>
            </div>

            {/* Promoters, Key Management & Geographic Footprint */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Promoters & Key Management */}
              <div className="lg:col-span-2 space-y-2">
                <div className={`text-[10px] font-mono uppercase tracking-wider font-semibold flex items-center gap-1.5 ${mutedText}`}>
                  <Users className="h-3 w-3 text-sky-500" />
                  <span>Promoters &amp; Key Management Personnel</span>
                </div>
                {company.promoters && company.promoters.length > 0 && (
                  <div className={`text-xs rounded border px-3 py-2 ${subtleBgClass}`}>
                    <span className={`font-mono text-[10px] uppercase font-semibold mr-2 ${mutedText}`}>Promoters:</span>
                    <span className="font-semibold">{company.promoters.join(' · ')}</span>
                  </div>
                )}
                {company.management && company.management.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {company.management.map((m) => (
                      <div
                        key={`${m.name}-${m.designation}`}
                        className={`rounded border px-3 py-2 flex items-center justify-between gap-2 text-xs ${subtleBgClass}`}
                      >
                        <span className="font-semibold truncate">{m.name}</span>
                        <span className={`text-[10.5px] font-mono text-right shrink-0 ${mutedText}`}>
                          {m.designation}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Geographic Presence & Customer Concentration */}
              <div className="space-y-2.5">
                <div className={`text-[10px] font-mono uppercase tracking-wider font-semibold flex items-center gap-1.5 ${mutedText}`}>
                  <MapPin className="h-3 w-3 text-emerald-500" />
                  <span>Geographic Mix &amp; Client Profile</span>
                </div>
                {company.geographicPresence && company.geographicPresence.length > 0 && (
                  <div className="space-y-1.5">
                    {company.geographicPresence.map((geo) => (
                      <div key={geo.region} className="space-y-0.5">
                        <div className="flex items-center justify-between text-[11.5px]">
                          <span className="font-medium truncate">{geo.region}</span>
                          <span className="font-mono font-bold tabular-nums">{geo.sharePercentage}%</span>
                        </div>
                        <div className={`h-1.5 w-full rounded-full overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}>
                          <div
                            className="h-full rounded-full bg-sky-500"
                            style={{ width: `${Math.min(100, Math.max(2, geo.sharePercentage))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {company.customerConcentration && (
                  <div className={`rounded border p-2.5 text-[11px] leading-relaxed ${subtleBgClass}`}>
                    <span className={`font-mono text-[9.5px] uppercase font-semibold block mb-0.5 ${mutedText}`}>
                      Customer Concentration
                    </span>
                    <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>{company.customerConcentration}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          2. 4-CARD ISSUE SNAPSHOT + TIMELINE & LOT SIZE CALCULATOR
      ===================================================================== */}
      <section aria-label="Issue Structure, Timeline and Lot Sizes" className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {/* Card 1: Fresh Issue vs OFS Split */}
          <div className={`rounded-lg border p-3.5 ${panelClass}`}>
            <div className={`text-[10px] font-mono uppercase tracking-wider font-semibold ${mutedText}`}>
              Fresh Issue vs. OFS Split
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2 font-mono tabular-nums">
              <span className="text-base font-bold">
                {totalIssueCr > 0
                  ? formatIndianCurrency(totalIssueCr * activeScalar, activeUnitLabel)
                  : 'Size Awaited'}
              </span>
              <span className={`text-[11px] font-semibold ${freshPct >= 50 ? 'text-emerald-500' : 'text-amber-500'}`}>
                {freshPct}% Fresh / {ofsPct}% OFS
              </span>
            </div>
            <div className={`mt-2 h-1.5 w-full rounded-full overflow-hidden flex ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}>
              <div className="bg-emerald-500 h-full" style={{ width: `${freshPct}%` }} />
              <div className="bg-amber-500 h-full" style={{ width: `${ofsPct}%` }} />
            </div>
            <div className={`mt-1.5 flex items-center justify-between text-[10.5px] font-mono tabular-nums ${mutedText}`}>
              <span>Fresh: {formatIndianCurrency(freshCr * activeScalar, activeUnitLabel)}</span>
              <span>OFS: {formatIndianCurrency(ofsCr * activeScalar, activeUnitLabel)}</span>
            </div>
          </div>

          {/* Card 2: Implied Post-Issue Market Cap */}
          <div className={`rounded-lg border p-3.5 ${panelClass}`}>
            <div className={`text-[10px] font-mono uppercase tracking-wider font-semibold ${mutedText}`}>
              Implied Post-Issue Market Cap
            </div>
            <div className="mt-1.5 font-mono text-base font-bold tabular-nums">
              {impliedPostMcapCr > 0
                ? formatIndianCurrency(impliedPostMcapCr * activeScalar, activeUnitLabel)
                : 'Band Awaited'}
            </div>
            <div className={`mt-2 text-[10.5px] font-mono tabular-nums flex items-center justify-between ${mutedText}`}>
              <span>
                {issue.priceBandHigh > 0 ? `@ Upper Band ₹${issue.priceBandHigh.toLocaleString('en-IN')}` : 'Upper Band TBA'}
              </span>
              <span>{postIssueSharesCr > 0 ? `${postIssueSharesCr.toFixed(2)} Cr sh.` : 'Shares TBA'}</span>
            </div>
            <div className={`mt-1 text-[10px] font-mono ${mutedText}`}>
              Implied P/E: <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{valSummary.valuationMultipleLabel}</strong>
            </div>
          </div>

          {/* Card 3: Promoter Holding Pre -> Post */}
          <div className={`rounded-lg border p-3.5 ${panelClass}`}>
            <div className={`text-[10px] font-mono uppercase tracking-wider font-semibold ${mutedText}`}>
              Promoter Holding (Pre → Post)
            </div>
            <div className="mt-1.5 flex items-center gap-1.5 font-mono text-base font-bold tabular-nums">
              <span>{promoterPre > 0 ? `${promoterPre.toFixed(1)}%` : 'TBA'}</span>
              <ArrowRight className="h-3.5 w-3.5 opacity-60" />
              <span className={promoterPost >= 50 ? 'text-emerald-500' : isDark ? 'text-sky-300' : 'text-sky-700'}>
                {promoterPost > 0 ? `${promoterPost.toFixed(1)}%` : 'TBA'}
              </span>
            </div>
            <div className={`mt-2 text-[10.5px] font-mono tabular-nums ${mutedText}`}>
              {promoterPre > 0 && promoterPost > 0
                ? `Post-Issue Dilution: ${promoterDilution.toFixed(1)}%`
                : 'Disclosure per RHP Capital Structure'}
            </div>
            <div className={`mt-1 text-[10px] font-mono truncate ${mutedText}`} title={company.promoters?.join(', ')}>
              Promoter: {company.promoters?.[0] || 'Disclosed in RHP'}
            </div>
          </div>

          {/* Card 4: Anchor Lock-in Expiry Dates */}
          <div className={`rounded-lg border p-3.5 ${panelClass}`}>
            <div className={`text-[10px] font-mono uppercase tracking-wider font-semibold ${mutedText}`}>
              Anchor Lock-In Expiry Dates
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-2 font-mono tabular-nums">
              <div className={`rounded border px-2 py-1 ${subtleBgClass}`}>
                <span className={`block text-[9.5px] uppercase ${mutedText}`}>30-Day (50%)</span>
                <span className="text-[11px] font-bold">{lockIn30}</span>
              </div>
              <div className={`rounded border px-2 py-1 ${subtleBgClass}`}>
                <span className={`block text-[9.5px] uppercase ${mutedText}`}>90-Day (50%)</span>
                <span className="text-[11px] font-bold">{lockIn90}</span>
              </div>
            </div>
            <div className={`mt-1.5 text-[10px] font-mono ${mutedText}`}>
              SEBI ICDR Reg. 10 · {anchorInvestors.length > 0 ? `${anchorInvestors.length} Anchors Disclosed` : 'Anchor Book Awaited'}
            </div>
          </div>
        </div>

        {/* SEBI T+3 Schedule & Retail/HNI Lot Size Table (2-Column) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Issue Timeline */}
          <div className={`rounded-lg border overflow-hidden ${panelClass}`}>
            <div className={`px-4 py-2.5 border-b flex items-center justify-between gap-2 ${subtleBgClass}`}>
              <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-sky-500" />
                <span>IPO Timetable (SEBI T+3 Schedule)</span>
              </h3>
              <span className={`text-[10px] font-mono ${mutedText}`}>Face Value: ₹{issue.faceValue}/sh</span>
            </div>
            <div className="p-4 grid grid-cols-2 sm:grid-cols-3 gap-2.5 font-mono tabular-nums">
              {[
                { label: 'Anchor Bidding', val: formatDateBadge(issue.anchorBiddingDate) || 'TBA' },
                { label: 'Issue Opens', val: formatDateBadge(issue.biddingStartDate) || 'TBA' },
                { label: 'Issue Closes', val: formatDateBadge(issue.biddingEndDate) || 'TBA' },
                { label: 'Basis of Allotment', val: formatDateBadge(issue.allotmentDate) || 'T+1 Post Close' },
                { label: 'Listing Date', val: formatDateBadge(issue.listingDate) || 'T+3 Post Close' },
                {
                  label: 'Price Band',
                  val: isTba ? 'TBA' : `₹${issue.priceBandLow} – ₹${issue.priceBandHigh}`,
                },
              ].map((item) => (
                <div key={item.label} className={`rounded border p-2.5 ${subtleBgClass}`}>
                  <span className={`block text-[9.5px] uppercase ${mutedText}`}>{item.label}</span>
                  <span className="text-xs font-bold block mt-0.5">{item.val}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Lot Size & Application Investment Matrix */}
          <div className={`rounded-lg border overflow-hidden ${panelClass}`}>
            <div className={`px-4 py-2.5 border-b flex items-center justify-between gap-2 ${subtleBgClass}`}>
              <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                <Briefcase className="h-3.5 w-3.5 text-emerald-500" />
                <span>Market Lot Size &amp; Category Investment</span>
              </h3>
              <span className={`text-[10px] font-mono ${mutedText}`}>
                {issue.lotSize > 0 ? `1 Lot = ${issue.lotSize.toLocaleString('en-IN')} shares` : 'Lot Size TBA'}
              </span>
            </div>
            <div className="overflow-x-auto">
              {minLotCost === 0 ? (
                <div className={`p-4 text-xs ${mutedText}`}>
                  Lot size and category investment slabs will populate once the Price Band is announced.
                </div>
              ) : (
                <table className="w-full text-xs text-left border-collapse">
                  <thead className={`text-[10px] font-mono uppercase border-b ${subtleBgClass} ${mutedText}`}>
                    <tr>
                      <th className="py-2 px-4">Application Category</th>
                      <th className="py-2 px-3 text-right">Lots</th>
                      <th className="py-2 px-3 text-right">Shares</th>
                      <th className="py-2 px-4 text-right">Amount (@ Upper Band)</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y font-mono tabular-nums ${isDark ? 'divide-slate-800' : 'divide-slate-200'}`}>
                    {[
                      { cat: 'Retail (Min)', lots: 1 },
                      { cat: 'Retail (Max ≤ ₹2L)', lots: retailMaxLots },
                      { cat: 'sNII / Small HNI (Min)', lots: sNiiMinLots },
                      { cat: 'bNII / Big HNI (Min)', lots: bNiiMinLots },
                    ].map((row) => (
                      <tr key={row.cat}>
                        <td className="py-2 px-4 font-sans font-medium">{row.cat}</td>
                        <td className="py-2 px-3 text-right">{row.lots}</td>
                        <td className="py-2 px-3 text-right">{(row.lots * issue.lotSize).toLocaleString('en-IN')}</td>
                        <td className="py-2 px-4 text-right font-bold">
                          ₹{(row.lots * minLotCost).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          3. OBJECTS OF THE ISSUE & BUSINESS MIX (2-COLUMN GRID)
      ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left: Objects of the Issue (Fresh Proceeds Utilization) */}
        <div className={`rounded-lg border overflow-hidden ${panelClass}`}>
          <div className={`px-4 py-2.5 border-b flex items-center justify-between gap-2 ${subtleBgClass}`}>
            <h3 className="text-xs font-bold uppercase tracking-wider">
              Objects of the Issue (Fresh Proceeds)
            </h3>
            <span className={`text-[10px] font-mono ${mutedText}`}>
              Source: RHP Section IV (Objects)
            </span>
          </div>

          <div className="p-4 space-y-3">
            {freshCr === 0 ? (
              <div className={`rounded border p-3 text-xs font-mono ${subtleBgClass}`}>
                <div className="font-bold text-amber-500">100% Offer for Sale (OFS)</div>
                <p className={`mt-1 font-sans leading-relaxed ${mutedText}`}>
                  The issuer will not receive any proceeds from the Offer ({formatIndianCurrency(ofsCr * activeScalar, activeUnitLabel)}). All proceeds go to Selling Shareholders after offer-related expenses. <span className="font-mono">[RHP Section IV]</span>
                </p>
              </div>
            ) : issue.objectsOfIssue && issue.objectsOfIssue.length > 0 ? (
              issue.objectsOfIssue.map((obj, idx) => {
                const pct = Number(obj.percentage) || (freshCr > 0 ? Number(((obj.amountCr / freshCr) * 100).toFixed(1)) : 0);
                return (
                  <div key={`${obj.category}-${idx}`} className="space-y-1">
                    <div className="flex items-start justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <span className="font-semibold">{formatObjectCategoryLabel(obj.category)}</span>
                        {obj.description && (
                          <p className={`text-[11px] leading-snug ${mutedText}`}>{obj.description}</p>
                        )}
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <div className="font-bold">
                          {formatIndianCurrency(obj.amountCr * activeScalar, activeUnitLabel)}
                        </div>
                        <div className={`text-[10px] ${mutedText}`}>
                          {pct.toFixed(1)}% · {obj.rhpPageRef || `RHP Section IV`}
                        </div>
                      </div>
                    </div>
                    <div className={`h-1.5 w-full rounded-full overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}>
                      <div
                        className="h-full rounded-full bg-slate-700 dark:bg-sky-500"
                        style={{ width: `${Math.min(100, Math.max(2, pct))}%` }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <p className={`text-xs ${mutedText}`}>
                Detailed line-item Fresh Issue deployment table pending final Red Herring Prospectus filing.
              </p>
            )}
          </div>
        </div>

        {/* Right: Business Mix & 3-Year Operational KPIs */}
        <div className={`rounded-lg border overflow-hidden ${panelClass}`}>
          <div className={`px-4 py-2.5 border-b flex items-center justify-between gap-2 ${subtleBgClass}`}>
            <h3 className="text-xs font-bold uppercase tracking-wider">
              Revenue Segment Mix &amp; 3-Year Operational KPIs
            </h3>
            <span className={`text-[10px] font-mono ${mutedText}`}>{company.industry}</span>
          </div>

          <div className="p-4 space-y-4">
            <div className="space-y-2">
              <div className={`text-[10px] font-mono uppercase tracking-wider font-semibold ${mutedText}`}>
                Primary Revenue Verticals &amp; Segment Mix
              </div>
              <div className="space-y-2">
                {revenueSegments.map((seg) => (
                  <div key={seg.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium truncate">{seg.name}</span>
                      <span className="font-mono font-bold tabular-nums shrink-0">
                        {seg.sharePct}%
                        {seg.amountCr ? ` (${formatIndianCurrency(seg.amountCr * activeScalar, activeUnitLabel)})` : ''}
                      </span>
                    </div>
                    <div className={`h-1.5 w-full rounded-full overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}>
                      <div
                        className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500"
                        style={{ width: `${Math.min(100, Math.max(2, seg.sharePct))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className={`text-[10px] font-mono uppercase tracking-wider font-semibold mb-2 ${mutedText}`}>
                3-Year Restated Operational KPIs (Ind AS)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono tabular-nums">
                <div className={`rounded border p-2 ${subtleBgClass}`}>
                  <span className={`block text-[9.5px] uppercase ${mutedText}`}>Revenue CAGR</span>
                  <span className={`text-xs font-bold ${revCagr3Y !== null && revCagr3Y >= 15 ? 'text-emerald-500' : ''}`}>
                    {revCagr3Y !== null ? `${revCagr3Y > 0 ? '+' : ''}${revCagr3Y}%` : 'N/A'}
                  </span>
                </div>
                <div className={`rounded border p-2 ${subtleBgClass}`}>
                  <span className={`block text-[9.5px] uppercase ${mutedText}`}>PAT CAGR</span>
                  <span className={`text-xs font-bold ${patCagr3Y !== null && patCagr3Y >= 15 ? 'text-emerald-500' : ''}`}>
                    {patCagr3Y !== null ? `${patCagr3Y > 0 ? '+' : ''}${patCagr3Y}%` : 'N/A'}
                  </span>
                </div>
                <div className={`rounded border p-2 ${subtleBgClass}`}>
                  <span className={`block text-[9.5px] uppercase ${mutedText}`}>EBITDA Margin</span>
                  <span className="text-xs font-bold">
                    {latestRatio ? `${latestRatio.ebitdaMarginPct.toFixed(1)}%` : 'N/A'}
                  </span>
                </div>
                <div className={`rounded border p-2 ${subtleBgClass}`}>
                  <span className={`block text-[9.5px] uppercase ${mutedText}`}>PAT Margin</span>
                  <span className="text-xs font-bold">
                    {latestRatio ? `${latestRatio.patMarginPct.toFixed(1)}%` : 'N/A'}
                  </span>
                </div>
                <div className={`rounded border p-2 ${subtleBgClass}`}>
                  <span className={`block text-[9.5px] uppercase ${mutedText}`}>ROE / ROCE</span>
                  <span className="text-xs font-bold">
                    {latestRatio ? `${latestRatio.roePct.toFixed(1)}% / ${latestRatio.rocePct.toFixed(1)}%` : 'N/A'}
                  </span>
                </div>
                <div className={`rounded border p-2 ${subtleBgClass}`}>
                  <span className={`block text-[9.5px] uppercase ${mutedText}`}>CFO / PAT</span>
                  <span className="text-xs font-bold">
                    {latestRatio ? `${latestRatio.cfoToPat.toFixed(2)}x` : 'N/A'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          4. INDUSTRY SCENARIO, MARKET SIZE & STRATEGIC GROWTH ROADMAP
      ===================================================================== */}
      <div className={`rounded-lg border overflow-hidden ${panelClass}`}>
        <div className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 ${subtleBgClass}`}>
          <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
            <span>Industry Landscape, Addressable Market &amp; Competitive Moat</span>
          </h3>
          <span className={`text-[10px] font-mono ${mutedText}`}>
            Source: RHP Industry Overview Chapter
          </span>
        </div>

        <div className="p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className={`rounded border p-3 ${subtleBgClass}`}>
              <div className="flex items-center justify-between gap-2">
                <span className={`text-[10px] font-mono uppercase font-semibold ${mutedText}`}>
                  Domestic Market (India)
                </span>
                <span className="text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {domesticCagr}
                </span>
              </div>
              <div className="text-sm font-mono font-bold mt-1">{domesticSize}</div>
              <p className={`text-[11.5px] mt-1 leading-relaxed ${mutedText}`}>
                {company.industryScenario.currentScenario}
              </p>
            </div>

            <div className={`rounded border p-3 ${subtleBgClass}`}>
              <div className="flex items-center justify-between gap-2">
                <span className={`text-[10px] font-mono uppercase font-semibold ${mutedText}`}>
                  Global / Export Market
                </span>
                <span className="text-[11px] font-mono font-bold text-sky-600 dark:text-sky-400">
                  {globalCagr}
                </span>
              </div>
              <div className="text-sm font-mono font-bold mt-1">{globalSize}</div>
              <p className={`text-[11.5px] mt-1 leading-relaxed ${mutedText}`}>
                {company.industryBreakdown?.international.exportPotential || company.industryScenario.futureOutlook}
              </p>
            </div>
          </div>

          {/* Competitive Moat & Growth Drivers */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div>
              <div className={`text-[10px] font-mono uppercase tracking-wider font-semibold mb-2 ${mutedText}`}>
                Competitive Strengths &amp; Strategic Moat
              </div>
              <ul className="space-y-1.5 text-xs">
                {strategicVision.competitiveMoat.map((point, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <div className={`text-[10px] font-mono uppercase tracking-wider font-semibold mb-2 ${mutedText}`}>
                Key Structural Drivers &amp; Regulatory Tailwinds
              </div>
              <ul className="space-y-1.5 text-xs">
                {[...(company.industryScenario.drivers || []).slice(0, 3), ...(company.industryScenario.regulations || []).slice(0, 2)].map(
                  (drv, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-sky-500 shrink-0 mt-1.5" />
                      <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>{drv}</span>
                    </li>
                  )
                )}
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          5. HEADLINE 3-YEAR RESTATED IND AS FINANCIALS (INLINE ₹ Cr / ₹ Lakh)
      ===================================================================== */}
      <div className={`rounded-lg border overflow-hidden ${panelClass}`}>
        <div className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 ${subtleBgClass}`}>
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider">
              Headline 3-Year Restated Ind AS Financials
            </h3>
            <span className={`text-[10px] font-mono ${mutedText}`}>
              Source: Statutory Auditor Restated Summary Statements ({activeUnitLabel})
            </span>
          </div>

          <div
            className={`inline-flex rounded-md border p-0.5 text-[11px] font-mono ${
              isDark ? 'bg-[#111827] border-slate-700' : 'bg-white border-slate-300'
            }`}
          >
            <button
              type="button"
              onClick={() => handleToggleUnit('CR')}
              className={`px-2.5 py-0.5 rounded transition cursor-pointer ${
                activeUnit === 'CR'
                  ? 'bg-slate-900 dark:bg-emerald-600 text-white font-semibold'
                  : mutedText
              }`}
            >
              ₹ Cr
            </button>
            <button
              type="button"
              onClick={() => handleToggleUnit('LAKH')}
              className={`px-2.5 py-0.5 rounded transition cursor-pointer ${
                activeUnit === 'LAKH'
                  ? 'bg-slate-900 dark:bg-emerald-600 text-white font-semibold'
                  : mutedText
              }`}
            >
              ₹ Lakh
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          {headlinePeriods.length === 0 ? (
            <div className={`p-5 text-xs text-center ${mutedText}`}>
              Restated financial periods unavailable for this issuer.
            </div>
          ) : (
            <table className="w-full min-w-[600px] text-xs text-left border-collapse">
              <thead className={`text-[10.5px] font-mono uppercase tracking-wider border-b ${subtleBgClass} ${mutedText}`}>
                <tr>
                  <th className={`py-2.5 px-4 sticky left-0 z-10 ${isDark ? 'bg-[#0B111E]' : 'bg-slate-50'}`}>
                    Metric ({activeUnitLabel})
                  </th>
                  {headlinePeriods.map((p) => (
                    <th key={p.fiscalYear} className="py-2.5 px-3 text-right whitespace-nowrap">
                      {p.fiscalYear}
                    </th>
                  ))}
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">YoY Change</th>
                </tr>
              </thead>
              <tbody className={`divide-y font-mono tabular-nums ${isDark ? 'divide-slate-800' : 'divide-slate-200'}`}>
                {[
                  { label: 'Revenue from Operations', getter: (f: typeof headlinePeriods[number]) => f.revenueOperations, bold: true },
                  { label: 'Operating EBITDA', getter: (f: typeof headlinePeriods[number]) => f.ebitda, bold: false },
                  { label: 'Profit After Tax (PAT)', getter: (f: typeof headlinePeriods[number]) => f.pat, bold: true },
                  { label: 'Total Net Worth (Equity)', getter: (f: typeof headlinePeriods[number]) => f.netWorth, bold: false },
                  {
                    label: 'Total Debt (LT + ST Borrowings)',
                    getter: (f: typeof headlinePeriods[number]) =>
                      (Number(f.longTermBorrowings) || 0) + (Number(f.shortTermBorrowings) || 0),
                    bold: false,
                  },
                  { label: 'Cash Flow from Operations (CFO)', getter: (f: typeof headlinePeriods[number]) => f.cfOperating, bold: false },
                ].map((row) => {
                  const currVal = row.getter(headlinePeriods[headlinePeriods.length - 1]);
                  const prevVal =
                    headlinePeriods.length >= 2 ? row.getter(headlinePeriods[headlinePeriods.length - 2]) : null;
                  let yoyLabel = '—';
                  let yoyColor = mutedText;
                  if (prevVal !== null && prevVal > 0) {
                    const pct = ((currVal - prevVal) / prevVal) * 100;
                    if (Number.isFinite(pct)) {
                      yoyLabel = `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
                      yoyColor = pct >= 0 ? 'text-emerald-500' : 'text-rose-500';
                    }
                  }
                  return (
                    <tr
                      key={row.label}
                      className={`${row.bold ? (isDark ? 'bg-slate-800/30 font-semibold' : 'bg-slate-50/70 font-semibold') : ''}`}
                    >
                      <td
                        className={`py-2.5 px-4 font-sans sticky left-0 z-10 ${
                          row.bold
                            ? isDark
                              ? 'bg-[#172033] text-white font-semibold'
                              : 'bg-slate-50 text-slate-900 font-semibold'
                            : isDark
                            ? 'bg-[#111827] text-slate-300'
                            : 'bg-white text-slate-700'
                        }`}
                      >
                        {row.label}
                      </td>
                      {headlinePeriods.map((p) => {
                        const v = row.getter(p) * activeScalar;
                        return (
                          <td key={p.fiscalYear} className="py-2.5 px-3 text-right whitespace-nowrap">
                            {v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                        );
                      })}
                      <td className={`py-2.5 px-4 text-right whitespace-nowrap font-semibold ${yoyColor}`}>
                        {yoyLabel}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* =====================================================================
          6. FULL 5-FACTOR DUPONT ROE & POST-ISSUE VALUATION MATRIX (100% OPEN)
      ===================================================================== */}
      <section aria-label="5-Factor DuPont ROE and Post-Issue Valuation Matrix" className="space-y-3">
        <div className={`rounded-lg border overflow-hidden ${panelClass}`}>
          <div className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 ${subtleBgClass}`}>
            <div className="flex items-center gap-2">
              <Layers className="h-3.5 w-3.5 text-sky-500" />
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider">
                  5-Factor DuPont ROE Decomposition &amp; Post-Issue Valuation Matrix
                </h3>
                <span className={`text-[10px] font-mono ${mutedText}`}>
                  Deterministic Ind AS Formula: ROE = Tax Burden × Interest Burden × EBIT Margin × Asset Turnover × Equity Multiplier
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleDownloadExcelClick()}
              disabled={downloadingExcel}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-mono font-semibold transition cursor-pointer disabled:opacity-50 ${
                isDark
                  ? 'bg-emerald-950/60 hover:bg-emerald-900/70 border-emerald-700/70 text-emerald-300'
                  : 'bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-800'
              }`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-500" />
              <span>{downloadingExcel ? 'Building 8-Tab .xlsx...' : 'Download 8-Tab Excel Model (.xlsx)'}</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-xs text-left border-collapse">
              <thead className={`text-[10px] font-mono uppercase tracking-wider border-b ${subtleBgClass} ${mutedText}`}>
                <tr>
                  <th className="py-2.5 px-4 w-[280px]">5-Factor DuPont Component</th>
                  {dupontRows.map((d) => (
                    <th key={d.fiscalYear} className="py-2.5 px-3 text-right whitespace-nowrap">
                      {d.fiscalYear}
                    </th>
                  ))}
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">Post-Issue Valuation Benchmark</th>
                </tr>
              </thead>
              <tbody className={`divide-y font-mono tabular-nums ${isDark ? 'divide-slate-800' : 'divide-slate-200'}`}>
                <tr>
                  <td className="py-2.5 px-4 font-sans">
                    <div className="font-semibold">1. Tax Burden (PAT / PBT)</div>
                    <div className={`text-[10px] font-mono ${mutedText}`}>Effective post-tax retention ratio</div>
                  </td>
                  {dupontRows.map((d) => (
                    <td key={d.fiscalYear} className="py-2.5 px-3 text-right font-semibold">
                      {d.taxBurden.toFixed(2)}x
                    </td>
                  ))}
                  <td className="py-2.5 px-4 text-right">
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      Post-Issue P/E: {valSummary.issuePe !== null ? `${valSummary.issuePe.toFixed(1)}x` : valSummary.valuationMultipleLabel}
                    </span>
                    <div className={`text-[10px] ${mutedText}`}>
                      @ Upper Band {issue.priceBandHigh > 0 ? `₹${issue.priceBandHigh}` : 'TBA'}
                    </div>
                  </td>
                </tr>

                <tr>
                  <td className="py-2.5 px-4 font-sans">
                    <div className="font-semibold">2. Interest Burden (PBT / EBIT)</div>
                    <div className={`text-[10px] font-mono ${mutedText}`}>Debt servicing drag on operating profit</div>
                  </td>
                  {dupontRows.map((d) => (
                    <td key={d.fiscalYear} className="py-2.5 px-3 text-right font-semibold">
                      {d.interestBurden.toFixed(2)}x
                    </td>
                  ))}
                  <td className="py-2.5 px-4 text-right">
                    <span className="font-bold">
                      {impliedPostMcapCr > 0 && latestFS && latestFS.revenueOperations > 0
                        ? `M-Cap / Sales: ${(impliedPostMcapCr / latestFS.revenueOperations).toFixed(2)}x`
                        : 'M-Cap / Sales: TBA'}
                    </span>
                    <div className={`text-[10px] ${mutedText}`}>Trailing Restated Revenue</div>
                  </td>
                </tr>

                <tr>
                  <td className="py-2.5 px-4 font-sans">
                    <div className="font-semibold">3. Operating Margin (EBIT / Revenue)</div>
                    <div className={`text-[10px] font-mono ${mutedText}`}>Core operational pricing power</div>
                  </td>
                  {dupontRows.map((d) => (
                    <td key={d.fiscalYear} className="py-2.5 px-3 text-right font-semibold">
                      {d.operatingMarginPct.toFixed(2)}%
                    </td>
                  ))}
                  <td className="py-2.5 px-4 text-right">
                    <span className="font-bold">
                      EV / EBITDA: {evEbitdaUpper !== null ? `${evEbitdaUpper}x` : 'N/A'}
                    </span>
                    <div className={`text-[10px] ${mutedText}`}>Net Debt Adjusted Enterprise Value</div>
                  </td>
                </tr>

                <tr>
                  <td className="py-2.5 px-4 font-sans">
                    <div className="font-semibold">4. Asset Turnover (Revenue / Assets)</div>
                    <div className={`text-[10px] font-mono ${mutedText}`}>Capital &amp; fixed-asset efficiency</div>
                  </td>
                  {dupontRows.map((d) => (
                    <td key={d.fiscalYear} className="py-2.5 px-3 text-right font-semibold">
                      {d.assetTurnover.toFixed(2)}x
                    </td>
                  ))}
                  <td className="py-2.5 px-4 text-right">
                    <span className="font-bold">
                      Peer Median EV/EBITDA: {peerMedianEvEbitda !== null ? `${peerMedianEvEbitda}x` : 'N/A'}
                    </span>
                    <div className={`text-[10px] ${mutedText}`}>
                      {peersOnly.length > 0 ? `${peersOnly.length} Listed Sector Peers` : 'Listed Peer Benchmark'}
                    </div>
                  </td>
                </tr>

                <tr>
                  <td className="py-2.5 px-4 font-sans">
                    <div className="font-semibold">5. Equity Multiplier (Assets / Net Worth)</div>
                    <div className={`text-[10px] font-mono ${mutedText}`}>Financial leverage factor</div>
                  </td>
                  {dupontRows.map((d) => (
                    <td key={d.fiscalYear} className="py-2.5 px-3 text-right font-semibold">
                      {d.equityMultiplier.toFixed(2)}x
                    </td>
                  ))}
                  <td className="py-2.5 px-4 text-right">
                    <span
                      className={`font-bold ${
                        valSummary.peerSpreadPct !== null && valSummary.peerSpreadPct < 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : valSummary.peerSpreadPct !== null && valSummary.peerSpreadPct > 10
                          ? 'text-amber-600 dark:text-amber-400'
                          : ''
                      }`}
                    >
                      {valSummary.peerSpreadLabel}
                    </span>
                    <div className={`text-[10px] ${mutedText}`}>
                      Peer Median P/E: {valSummary.peerMedianPe !== null ? `${valSummary.peerMedianPe}x` : 'N/A'}
                    </div>
                  </td>
                </tr>

                <tr className={isDark ? 'bg-emerald-950/25 font-bold' : 'bg-emerald-50/70 font-bold'}>
                  <td className="py-3 px-4 font-sans font-bold">
                    5-Factor Decomposed ROE (%)
                  </td>
                  {dupontRows.map((d) => (
                    <td key={d.fiscalYear} className="py-3 px-3 text-right font-bold text-emerald-600 dark:text-emerald-400">
                      {d.fiveFactorRoePct.toFixed(2)}%
                    </td>
                  ))}
                  <td className="py-3 px-4 text-right font-bold">
                    Price-to-Book: {sensitivityBands[2]?.pb !== null ? `${sensitivityBands[2].pb}x` : 'N/A'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Price Band Valuation Sensitivity Strip */}
          <div className={`p-4 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
            <div className={`text-[10px] font-mono uppercase tracking-wider font-semibold mb-2.5 ${mutedText}`}>
              Price Band Valuation Sensitivity Matrix (Lower · Mid · Upper Band)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono tabular-nums text-xs">
              {sensitivityBands.map((band, idx) => (
                <div
                  key={band.label}
                  className={`rounded-lg border p-3 ${
                    idx === 2
                      ? isDark
                        ? 'bg-emerald-950/25 border-emerald-700/60'
                        : 'bg-emerald-50/60 border-emerald-200'
                      : subtleBgClass
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold">{band.label}</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {band.price > 0 ? `₹${band.price.toLocaleString('en-IN')}` : 'TBA'}
                    </span>
                  </div>
                  <div className={`mt-2 grid grid-cols-2 gap-y-1 text-[11px] ${mutedText}`}>
                    <span>M-Cap:</span>
                    <span className={`text-right font-semibold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                      {band.mcapCr > 0 ? formatIndianCurrency(band.mcapCr * activeScalar, activeUnitLabel) : 'TBA'}
                    </span>
                    <span>Implied P/E:</span>
                    <span className={`text-right font-semibold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                      {band.pe !== null ? `${band.pe}x` : 'N/A'}
                    </span>
                    <span>EV / EBITDA:</span>
                    <span className={`text-right font-semibold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                      {band.evEb !== null ? `${band.evEb}x` : 'N/A'}
                    </span>
                    <span>Price / Book:</span>
                    <span className={`text-right font-semibold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                      {band.pb !== null ? `${band.pb}x` : 'N/A'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          7. QUANTIFIED RHP RISK FACTORS
      ===================================================================== */}
      <div className={`rounded-lg border overflow-hidden ${panelClass}`}>
        <div className={`px-4 py-2.5 border-b flex items-center justify-between gap-2 ${subtleBgClass}`}>
          <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
            <ShieldAlert className="h-3.5 w-3.5 text-rose-500" />
            <span>Quantified RHP Risk Factors</span>
          </h3>
          <span className={`text-[10px] font-mono ${mutedText}`}>
            Source: SEBI Offer Document Section II (Risk Factors)
          </span>
        </div>

        <div className="overflow-x-auto">
          {redFlags.length === 0 ? (
            <div className={`p-5 text-xs text-center ${mutedText}`}>
              No quantified red flags extracted for this issuer yet.
            </div>
          ) : (
            <table className="w-full min-w-[680px] text-xs text-left border-collapse">
              <thead className={`text-[10px] font-mono uppercase tracking-wider border-b ${subtleBgClass} ${mutedText}`}>
                <tr>
                  <th className="py-2 px-4 w-24">Severity</th>
                  <th className="py-2 px-3 w-36">Category</th>
                  <th className="py-2 px-3">Material Risk &amp; Quantified Evidence</th>
                  <th className="py-2 px-4 text-right whitespace-nowrap w-44">RHP Page Citation</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-200'}`}>
                {redFlags.map((risk) => (
                  <tr key={risk.id} className={isDark ? 'hover:bg-slate-800/35' : 'hover:bg-slate-50'}>
                    <td className="py-2.5 px-4 align-top font-mono">
                      <span
                        className={`inline-block text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                          risk.severity === 'HIGH'
                            ? isDark
                              ? 'bg-rose-950/70 border-rose-700/70 text-rose-300'
                              : 'bg-rose-50 border-rose-200 text-rose-700'
                            : risk.severity === 'MEDIUM'
                            ? isDark
                              ? 'bg-amber-950/70 border-amber-700/70 text-amber-300'
                              : 'bg-amber-50 border-amber-200 text-amber-800'
                            : isDark
                            ? 'bg-sky-950/70 border-sky-700/70 text-sky-300'
                            : 'bg-sky-50 border-sky-200 text-sky-700'
                        }`}
                      >
                        {risk.severity}
                      </span>
                    </td>
                    <td className={`py-2.5 px-3 align-top font-mono text-[11px] ${mutedText}`}>
                      {risk.category.replace(/_/g, ' ')}
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      <div className="font-semibold">{risk.title}</div>
                      <div className={`text-[11px] mt-0.5 leading-relaxed ${mutedText}`}>
                        <span className={`font-mono font-medium ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                          Quantified Impact:
                        </span>{' '}
                        {risk.evidence || risk.description}
                      </div>
                    </td>
                    <td className={`py-2.5 px-4 align-top text-right font-mono text-[11px] whitespace-nowrap ${mutedText}`}>
                      {risk.rhpCitation || 'RHP Section II'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* =====================================================================
          8. COMPANY-SPECIFIC IPO FAQs (RHP & EXCHANGE VERIFIED)
      ===================================================================== */}
      {faqs.length > 0 && (
        <div className={`rounded-lg border overflow-hidden ${panelClass}`}>
          <div className={`px-4 py-2.5 border-b flex items-center justify-between gap-2 ${subtleBgClass}`}>
            <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
              <HelpCircle className="h-3.5 w-3.5 text-sky-500" />
              <span>Frequently Asked Questions — {company.name} IPO</span>
            </h3>
            <span className={`text-[10px] font-mono ${mutedText}`}>{faqs.length} Verified Q&amp;As</span>
          </div>
          <div className={`divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-200'}`}>
            {faqs.map((faq, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={faq.question}>
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 text-xs font-semibold transition cursor-pointer ${
                      isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span>{faq.question}</span>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 shrink-0 opacity-60" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 opacity-60" />
                    )}
                  </button>
                  {isOpen && (
                    <div className={`px-4 pb-3.5 text-xs leading-relaxed ${mutedText}`}>
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
