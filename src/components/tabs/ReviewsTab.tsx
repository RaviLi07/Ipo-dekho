import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { IPORecord, ExpertReviewItem, ReviewSourceCategory, ReviewStance } from '../../types/ipo';
import { useTheme } from '../../context/ThemeContext';
import { getCurrentISTDateString } from '../../services/ipoLifecycleEngine';
import {
  Award,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Globe,
  Newspaper,
  RefreshCw,
  Search,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  TrendingUp,
  AlertTriangle,
  Scale,
  UserCheck,
} from 'lucide-react';

interface TrustedPortalLink {
  name: string;
  category: ReviewSourceCategory;
  domain: string;
  url: string;
  description: string;
}

interface ReviewsApiResponse {
  success: boolean;
  companyName: string;
  fetchedAt: string;
  cached: boolean;
  totalCount: number;
  sourceBreakdown: {
    brokerages: number;
    financialMedia: number;
    ipoBlogs: number;
  };
  stanceBreakdown: {
    subscribe: number;
    mayApply: number;
    neutral: number;
    avoid: number;
    analysis: number;
  };
  reviews: ExpertReviewItem[];
  trustedPortals: TrustedPortalLink[];
}

interface ReviewsTabProps {
  ipo: IPORecord;
}

function getStanceMeta(stance: ReviewStance, isDark: boolean) {
  switch (stance) {
    case 'SUBSCRIBE':
      return {
        label: 'Subscribe / Positive',
        badgeClass: isDark
          ? 'bg-emerald-950/80 text-emerald-300 border-emerald-700/70'
          : 'bg-emerald-50 text-emerald-800 border-emerald-300',
        icon: ThumbsUp,
      };
    case 'MAY_APPLY':
      return {
        label: 'May Apply / Selective',
        badgeClass: isDark
          ? 'bg-amber-950/80 text-amber-300 border-amber-700/70'
          : 'bg-amber-50 text-amber-800 border-amber-300',
        icon: Scale,
      };
    case 'NEUTRAL':
      return {
        label: 'Neutral / Mixed Views',
        badgeClass: isDark
          ? 'bg-[#384358]/70 text-slate-200 border-[#4A5670]'
          : 'bg-slate-100 text-slate-700 border-slate-300',
        icon: Scale,
      };
    case 'AVOID':
      return {
        label: 'Avoid / Cautious',
        badgeClass: isDark
          ? 'bg-[#541A2E]/90 text-[#FFA586] border-[#B51A2B]/80'
          : 'bg-rose-50 text-[#B51A2B] border-rose-300',
        icon: ThumbsDown,
      };
    default:
      return {
        label: 'Expert Review & Breakdown',
        badgeClass: isDark
          ? 'bg-[#161E2F] text-[#FFA586] border-[#384358]'
          : 'bg-[#FFF5F0] text-[#541A2E] border-[#F0D3C6]',
        icon: BookOpen,
      };
  }
}

function getSourceCategoryMeta(cat: ReviewSourceCategory, isDark: boolean) {
  switch (cat) {
    case 'BROKERAGE':
      return {
        label: 'SEBI Brokerage Research',
        shortLabel: 'Brokerage',
        icon: Building2,
        pillClass: isDark
          ? 'bg-blue-950/70 text-blue-300 border-blue-800/70'
          : 'bg-blue-50 text-blue-800 border-blue-200',
      };
    case 'FINANCIAL_MEDIA':
      return {
        label: 'Tier-1 Financial Press',
        shortLabel: 'Financial Media',
        icon: Newspaper,
        pillClass: isDark
          ? 'bg-[#541A2E]/70 text-[#FFA586] border-[#B51A2B]/60'
          : 'bg-[#FFF1EC] text-[#541A2E] border-[#F3C9B8]',
      };
    default:
      return {
        label: 'Trusted IPO Blog',
        shortLabel: 'IPO Blog',
        icon: BookOpen,
        pillClass: isDark
          ? 'bg-purple-950/70 text-purple-300 border-purple-800/70'
          : 'bg-purple-50 text-purple-800 border-purple-200',
      };
  }
}

export const ReviewsTab: React.FC<ReviewsTabProps> = ({ ipo }) => {
  const { isDark } = useTheme();
  const [data, setData] = useState<ReviewsApiResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | ReviewSourceCategory>('ALL');
  const [stanceFilter, setStanceFilter] = useState<'ALL' | ReviewStance>('ALL');
  const [searchText, setSearchText] = useState<string>('');

  const loadReviews = useCallback(
    async (forceRefresh = false, signal?: AbortSignal) => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({
          name: ipo.company.name,
          industry: ipo.company.industry,
          refresh: forceRefresh ? '1' : '0',
        });
        if (ipo.company.ticker) {
          params.set('ticker', ipo.company.ticker);
        }
        const res = await fetch(`/api/v1/ipo/reviews?${params.toString()}`, {
          signal,
          cache: 'no-store',
        });
        if (!res.ok) throw new Error('Unable to reach live reviews service.');
        const json: ReviewsApiResponse = await res.json();
        if (signal?.aborted) return;
        if (json.success) {
          setData(json);
        } else {
          setError('Live review feed temporarily unavailable.');
        }
      } catch (err: any) {
        if (signal?.aborted || err?.name === 'AbortError') return;
        setError('Could not load external reviews right now. Use the direct verified links below or retry.');
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [ipo.company.name, ipo.company.ticker, ipo.company.industry]
  );

  useEffect(() => {
    const ac = new AbortController();
    setCategoryFilter('ALL');
    setStanceFilter('ALL');
    setSearchText('');
    void loadReviews(false, ac.signal);
    return () => ac.abort();
  }, [loadReviews]);

  // Grounded Fundamental Expert Opinion computed transparently from the IPO's own RHP + Exchange metrics
  const fundamentalOpinion = useMemo(() => {
    const latestFin = ipo.financials[ipo.financials.length - 1];
    const earliestFin = ipo.financials[0];
    const revCagr =
      earliestFin && latestFin && earliestFin.revenueOperations > 0 && ipo.financials.length >= 2
        ? ((Math.pow(latestFin.revenueOperations / earliestFin.revenueOperations, 1 / (ipo.financials.length - 1)) - 1) * 100)
        : 0;
    const patMargin =
      latestFin && latestFin.revenueOperations > 0 ? (latestFin.pat / latestFin.revenueOperations) * 100 : 0;
    const roe = latestFin && latestFin.netWorth > 0 ? (latestFin.pat / latestFin.netWorth) * 100 : 0;
    const freshPct =
      ipo.issue.totalIssueSizeCr > 0
        ? Math.round((ipo.issue.freshIssueAmountCr / ipo.issue.totalIssueSizeCr) * 100)
        : 0;
    const ofsPct = ipo.issue.totalIssueSizeCr > 0 ? 100 - freshPct : 0;
    const overallSub =
      ipo.subscriptions.find((s) => s.category.toLowerCase().includes('overall') || s.category.toLowerCase().includes('total'))
        ?.multiplier || 0;
    const qibSub =
      ipo.subscriptions.find((s) => s.category.toLowerCase().includes('qib') || s.category.toLowerCase().includes('qualified'))
        ?.multiplier || 0;
    const latestGmp = ipo.gmpQuotes[0]?.gmp || 0;
    const gmpPct =
      !ipo.issue.isPriceBandTba && ipo.issue.priceBandHigh > 0
        ? (latestGmp / ipo.issue.priceBandHigh) * 100
        : 0;

    const score = ipo.scorecard.totalScore;
    const deskCall: { label: string; stance: ReviewStance; rationale: string } =
      score >= 82
        ? {
            label: 'SUBSCRIBE (Long-Term & Listing)',
            stance: 'SUBSCRIBE',
            rationale: `Strong composite fundamental score (${score}/100) supported by ${
              revCagr > 0 ? `${revCagr.toFixed(1)}% revenue CAGR, ` : ''
            }${patMargin > 0 ? `${patMargin.toFixed(1)}% PAT margin, ` : ''}and visible sector scale in ${ipo.company.industry}.`,
          }
        : score >= 70
        ? {
            label: 'MAY APPLY (Selective / Long-Term)',
            stance: 'MAY_APPLY',
            rationale: `Balanced fundamental profile (${score}/100) in ${ipo.company.industry}. Monitor QIB institutional demand and peer valuation multiples closely before bidding.`,
          }
        : {
            label: 'CAUTIOUS / NEUTRAL',
            stance: 'NEUTRAL',
            rationale: `Moderate fundamental score (${score}/100); key RHP risk factors and valuation pricing warrant conservative sizing or waiting for post-listing price discovery.`,
          };

    const strengths: string[] = [];
    if (revCagr >= 15) {
      strengths.push(`Consistent top-line expansion at ~${revCagr.toFixed(1)}% CAGR across restated fiscal years.`);
    }
    if (patMargin >= 10) {
      strengths.push(`Healthy bottom-line profitability with ${patMargin.toFixed(1)}% PAT margin and ${roe.toFixed(1)}% ROE.`);
    }
    if (freshPct >= 50 && ipo.issue.freshIssueAmountCr > 0) {
      strengths.push(`${freshPct}% Fresh Issue (₹${ipo.issue.freshIssueAmountCr.toLocaleString()} Cr) directly funds company growth & balance sheet strengthening.`);
    }
    if (qibSub >= 5 || overallSub >= 10) {
      strengths.push(`Strong live exchange book demand: ${overallSub.toFixed(2)}x overall subscription (QIB: ${qibSub.toFixed(2)}x).`);
    }
    if (gmpPct >= 10) {
      strengths.push(`Active unofficial grey market sentiment indicating +₹${latestGmp} (+${gmpPct.toFixed(1)}% over upper band).`);
    }
    if (strengths.length === 0) {
      strengths.push(`Established operating footprint in ${ipo.company.subIndustry || ipo.company.industry} with SEBI RHP disclosures.`);
    }

    const risks: string[] = [];
    if (ofsPct >= 60 && ipo.issue.ofsAmountCr > 0) {
      risks.push(`High Offer for Sale component (${ofsPct}% OFS — ₹${ipo.issue.ofsAmountCr.toLocaleString()} Cr goes to selling shareholders, not company capex).`);
    }
    if (ipo.redFlags.length > 0) {
      ipo.redFlags.slice(0, 2).forEach((rf) => {
        risks.push(`${rf.title} (${rf.severity} severity — ${rf.rhpCitation}).`);
      });
    }
    if (ipo.issue.isPriceBandTba || ipo.issue.priceBandHigh <= 0) {
      risks.push('Official price band is yet to be finalized (TBA); re-check valuation multiples once announced.');
    }
    if (risks.length === 0) {
      risks.push('Post-listing volatility and secondary market sector multiple compression remain key external risks.');
    }

    return {
      deskCall,
      strengths: strengths.slice(0, 4),
      risks: risks.slice(0, 4),
      asOfDate: getCurrentISTDateString(),
    };
  }, [ipo]);

  const filteredReviews = useMemo(() => {
    const list = data?.reviews || [];
    const q = searchText.trim().toLowerCase();
    return list.filter((item) => {
      if (categoryFilter !== 'ALL' && item.sourceCategory !== categoryFilter) return false;
      if (stanceFilter !== 'ALL' && item.stance !== stanceFilter) return false;
      if (q) {
        const hay = `${item.headline} ${item.sourceName} ${item.sourceDomain} ${item.analystOrAuthor || ''} ${item.summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, categoryFilter, stanceFilter, searchText]);

  const syncedTimeLabel = useMemo(() => {
    if (!data?.fetchedAt) return '';
    try {
      return (
        new Date(data.fetchedAt).toLocaleTimeString('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        }) + ' IST'
      );
    } catch {
      return '';
    }
  }, [data?.fetchedAt]);

  const deskStanceMeta = getStanceMeta(fundamentalOpinion.deskCall.stance, isDark);

  return (
    <div className="space-y-6">
      {/* 1. Header & Trustworthiness Summary Strip */}
      <div
        className={`rounded-xl border p-5 transition-colors ${
          isDark
            ? 'bg-[#242F49]/90 border-[#384358]'
            : 'bg-white border-[#E9DCD6] shadow-xs'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                className={`text-base sm:text-lg font-bold tracking-tight font-display flex items-center gap-2 ${
                  isDark ? 'text-white' : 'text-[#161E2F]'
                }`}
              >
                <Award className={`h-5 w-5 ${isDark ? 'text-[#FFA586]' : 'text-[#B51A2B]'}`} />
                Expert Opinions, Brokerage Reviews & Trusted Blogs
              </h2>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded border inline-flex items-center gap-1 ${
                  isDark
                    ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800/60'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                <ShieldCheck className="h-3 w-3" />
                SOURCE-VERIFIED LINKS
              </span>
            </div>
            <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300/80' : 'text-[#384358]'}`}>
              Aggregated expert commentary for <span className="font-semibold">{ipo.company.name}</span> from SEBI-registered
              brokerages, Tier-1 financial press, and trusted Indian IPO research blogs — every review lists its exact{' '}
              <span className="font-semibold">source name, publication date, domain, and original article link</span> for full
              transparency.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {syncedTimeLabel && (
              <span className={`text-[11px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Updated {syncedTimeLabel}
              </span>
            )}
            <button
              type="button"
              onClick={() => void loadReviews(true)}
              disabled={loading}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition cursor-pointer disabled:opacity-60 ${
                isDark
                  ? 'bg-[#161E2F] hover:bg-[#384358] text-[#FFA586] border-[#384358]'
                  : 'bg-[#FFF5F0] hover:bg-[#FFE6DC] text-[#B51A2B] border-[#F0D3C6]'
              }`}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Refreshing...' : 'Refresh Reviews'}</span>
            </button>
          </div>
        </div>

        {/* 4 Source Breakdown KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <div
            className={`rounded-lg border p-3.5 ${
              isDark ? 'bg-[#161E2F]/80 border-[#384358]' : 'bg-[#FAF5F2] border-[#E9DCD6]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-[10px] uppercase tracking-wider font-semibold ${isDark ? 'text-slate-400' : 'text-[#384358]'}`}>
                Verified Reviews Found
              </span>
              <ShieldCheck className={`h-4 w-4 ${isDark ? 'text-[#FFA586]' : 'text-[#B51A2B]'}`} />
            </div>
            <div className={`text-2xl font-bold font-mono mt-1 ${isDark ? 'text-white' : 'text-[#161E2F]'}`}>
              {loading ? '—' : data?.totalCount ?? 0}
            </div>
            <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              With date & direct source link
            </p>
          </div>

          <div
            className={`rounded-lg border p-3.5 ${
              isDark ? 'bg-[#161E2F]/80 border-[#384358]' : 'bg-[#FAF5F2] border-[#E9DCD6]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-[10px] uppercase tracking-wider font-semibold ${isDark ? 'text-slate-400' : 'text-[#384358]'}`}>
                Brokerage Research
              </span>
              <Building2 className="h-4 w-4 text-blue-500" />
            </div>
            <div className={`text-2xl font-bold font-mono mt-1 ${isDark ? 'text-blue-300' : 'text-blue-700'}`}>
              {loading ? '—' : data?.sourceBreakdown.brokerages ?? 0}
            </div>
            <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Kotak, HDFC Sky, Alice Blue, etc.
            </p>
          </div>

          <div
            className={`rounded-lg border p-3.5 ${
              isDark ? 'bg-[#161E2F]/80 border-[#384358]' : 'bg-[#FAF5F2] border-[#E9DCD6]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-[10px] uppercase tracking-wider font-semibold ${isDark ? 'text-slate-400' : 'text-[#384358]'}`}>
                Tier-1 Financial Press
              </span>
              <Newspaper className={`h-4 w-4 ${isDark ? 'text-[#FFA586]' : 'text-[#B51A2B]'}`} />
            </div>
            <div className={`text-2xl font-bold font-mono mt-1 ${isDark ? 'text-[#FFA586]' : 'text-[#541A2E]'}`}>
              {loading ? '—' : data?.sourceBreakdown.financialMedia ?? 0}
            </div>
            <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              BS, ET, Moneycontrol, Mint, BL
            </p>
          </div>

          <div
            className={`rounded-lg border p-3.5 ${
              isDark ? 'bg-[#161E2F]/80 border-[#384358]' : 'bg-[#FAF5F2] border-[#E9DCD6]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-[10px] uppercase tracking-wider font-semibold ${isDark ? 'text-slate-400' : 'text-[#384358]'}`}>
                Trusted IPO Blogs
              </span>
              <BookOpen className="h-4 w-4 text-purple-500" />
            </div>
            <div className={`text-2xl font-bold font-mono mt-1 ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>
              {loading ? '—' : data?.sourceBreakdown.ipoBlogs ?? 0}
            </div>
            <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Chittorgarh, IPO Watch, Univest
            </p>
          </div>
        </div>
      </div>

      {/* 2. In-House Fundamental Expert Opinion (Grounded Strictly in RHP & Live Metrics) */}
      <div
        className={`rounded-xl border p-5 transition-colors ${
          isDark
            ? 'bg-gradient-to-br from-[#242F49] via-[#1E273D] to-[#2B1A28] border-[#384358]'
            : 'bg-gradient-to-br from-white via-[#FFFBF9] to-[#FFF2EC] border-[#E9DCD6] shadow-xs'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-dashed border-[#384358]/40">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                  isDark ? 'bg-[#541A2E] text-[#FFA586]' : 'bg-[#541A2E] text-white'
                }`}
              >
                RHP FUNDAMENTAL OPINION
              </span>
              <span className={`text-xs font-mono flex items-center gap-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                <Calendar className="h-3 w-3" /> {fundamentalOpinion.asOfDate}
              </span>
            </div>
            <h3 className={`text-sm sm:text-base font-bold mt-1.5 font-display ${isDark ? 'text-white' : 'text-[#161E2F]'}`}>
              IPO Dekho Quantitative Research Desk View on {ipo.company.name}
            </h3>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <span className={`text-[10px] uppercase tracking-wider block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Scorecard
              </span>
              <span className={`text-sm font-bold font-mono ${isDark ? 'text-[#FFA586]' : 'text-[#B51A2B]'}`}>
                {ipo.scorecard.totalScore}/100
              </span>
            </div>
            <span className={`text-xs font-bold font-mono px-3 py-1.5 rounded-lg border ${deskStanceMeta.badgeClass}`}>
              {fundamentalOpinion.deskCall.label}
            </span>
          </div>
        </div>

        <p className={`text-xs sm:text-sm leading-relaxed mt-3 ${isDark ? 'text-slate-200' : 'text-[#242F49]'}`}>
          {fundamentalOpinion.deskCall.rationale}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
          <div
            className={`rounded-lg border p-3.5 ${
              isDark ? 'bg-emerald-950/20 border-emerald-900/50' : 'bg-emerald-50/60 border-emerald-200/80'
            }`}
          >
            <h4 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 mb-2 ${isDark ? 'text-emerald-300' : 'text-emerald-800'}`}>
              <TrendingUp className="h-3.5 w-3.5" /> Key Positives (Bull Case)
            </h4>
            <ul className="space-y-1.5">
              {fundamentalOpinion.strengths.map((point, idx) => (
                <li key={idx} className={`text-xs flex items-start gap-2 leading-relaxed ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>

          <div
            className={`rounded-lg border p-3.5 ${
              isDark ? 'bg-[#541A2E]/30 border-[#B51A2B]/40' : 'bg-rose-50/70 border-rose-200/80'
            }`}
          >
            <h4 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 mb-2 ${isDark ? 'text-[#FFA586]' : 'text-[#B51A2B]'}`}>
              <AlertTriangle className="h-3.5 w-3.5" /> Key Watchpoints & Risks (Bear Case)
            </h4>
            <ul className="space-y-1.5">
              {fundamentalOpinion.risks.map((point, idx) => (
                <li key={idx} className={`text-xs flex items-start gap-2 leading-relaxed ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className={`mt-3 pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] ${isDark ? 'border-[#384358]/60 text-slate-400' : 'border-[#E9DCD6] text-slate-500'}`}>
          <span>Source: IPO Dekho Research Engine (Computed from Restated RHP Financials & Live NSE/BSE Feed)</span>
          <a
            href={ipo.issue.rhpUrl || 'https://www.sebi.gov.in/filings/public-issues.html'}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1 font-semibold hover:underline ${isDark ? 'text-[#FFA586]' : 'text-[#B51A2B]'}`}
          >
            <span>Verify SEBI RHP Filing</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      {/* 3. External Brokerage Reviews, Financial Press & Trusted IPO Blogs Feed */}
      <div
        className={`rounded-xl border p-5 transition-colors ${
          isDark ? 'bg-[#242F49]/90 border-[#384358]' : 'bg-white border-[#E9DCD6] shadow-xs'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${isDark ? 'text-white' : 'text-[#161E2F]'}`}>
              <Newspaper className={`h-4 w-4 ${isDark ? 'text-[#FFA586]' : 'text-[#B51A2B]'}`} />
              External Expert Reviews, Brokerage Notes & Trusted Blogs
            </h3>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Click any card to read the full original review directly at the verified publisher.
            </p>
          </div>

          {/* Search box */}
          <div className="relative w-full lg:w-72">
            <Search className={`h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Filter by source, analyst, or topic..."
              className={`w-full pl-8 pr-3 py-1.5 rounded-lg text-xs border outline-none transition ${
                isDark
                  ? 'bg-[#161E2F] border-[#384358] text-white placeholder:text-slate-400 focus:border-[#FFA586]'
                  : 'bg-[#FAF5F2] border-[#E9DCD6] text-[#161E2F] placeholder:text-slate-400 focus:border-[#B51A2B]'
              }`}
            />
          </div>
        </div>

        {/* Category & Stance Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-dashed border-[#384358]/30">
          <div className={`flex flex-wrap p-0.5 rounded-lg text-xs gap-1 ${isDark ? 'bg-[#161E2F]' : 'bg-[#FAF5F2]'}`}>
            {(
              [
                { key: 'ALL', label: `All Sources (${data?.totalCount ?? 0})` },
                { key: 'BROKERAGE', label: `Brokerages (${data?.sourceBreakdown.brokerages ?? 0})` },
                { key: 'FINANCIAL_MEDIA', label: `Financial Media (${data?.sourceBreakdown.financialMedia ?? 0})` },
                { key: 'IPO_BLOG', label: `Trusted Blogs (${data?.sourceBreakdown.ipoBlogs ?? 0})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setCategoryFilter(opt.key)}
                className={`px-2.5 py-1 rounded-md transition text-[11px] font-semibold cursor-pointer ${
                  categoryFilter === opt.key
                    ? isDark
                      ? 'bg-[#B51A2B] text-white shadow-xs'
                      : 'bg-[#541A2E] text-white shadow-xs'
                    : isDark
                    ? 'text-slate-300 hover:text-white'
                    : 'text-[#384358] hover:text-[#161E2F]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {(
              [
                { key: 'ALL', label: 'All Calls' },
                { key: 'SUBSCRIBE', label: 'Subscribe' },
                { key: 'MAY_APPLY', label: 'May Apply' },
                { key: 'NEUTRAL', label: 'Neutral' },
                { key: 'AVOID', label: 'Avoid' },
                { key: 'ANALYSIS', label: 'Full Reviews' },
              ] as const
            ).map((st) => (
              <button
                key={st.key}
                type="button"
                onClick={() => setStanceFilter(st.key)}
                className={`px-2 py-1 rounded border font-mono transition cursor-pointer ${
                  stanceFilter === st.key
                    ? isDark
                      ? 'bg-[#FFA586] text-[#161E2F] border-[#FFA586] font-bold'
                      : 'bg-[#B51A2B] text-white border-[#B51A2B] font-bold'
                    : isDark
                    ? 'bg-[#161E2F]/60 text-slate-300 border-[#384358] hover:border-[#FFA586]/60'
                    : 'bg-white text-[#384358] border-[#E9DCD6] hover:border-[#B51A2B]/50'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        {/* Loading Skeleton */}
        {loading && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className={`rounded-xl border p-4 animate-pulse space-y-3 ${
                  isDark ? 'bg-[#161E2F]/70 border-[#384358]' : 'bg-[#FAF5F2] border-[#E9DCD6]'
                }`}
              >
                <div className="flex justify-between">
                  <div className={`h-4 w-32 rounded ${isDark ? 'bg-[#384358]' : 'bg-[#E9DCD6]'}`} />
                  <div className={`h-4 w-20 rounded ${isDark ? 'bg-[#384358]' : 'bg-[#E9DCD6]'}`} />
                </div>
                <div className={`h-4 w-full rounded ${isDark ? 'bg-[#384358]' : 'bg-[#E9DCD6]'}`} />
                <div className={`h-4 w-3/4 rounded ${isDark ? 'bg-[#384358]' : 'bg-[#E9DCD6]'}`} />
                <div className={`h-3 w-48 rounded ${isDark ? 'bg-[#384358]' : 'bg-[#E9DCD6]'}`} />
              </div>
            ))}
          </div>
        )}

        {/* Error Banner */}
        {!loading && error && (
          <div
            className={`rounded-lg border p-4 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              isDark ? 'bg-[#541A2E]/40 border-[#B51A2B]/60 text-[#FFA586]' : 'bg-rose-50 border-rose-200 text-[#B51A2B]'
            }`}
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadReviews(true)}
              className="px-3 py-1 rounded bg-[#B51A2B] text-white font-semibold hover:opacity-90 cursor-pointer self-start sm:self-auto"
            >
              Retry Live Sync
            </button>
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && filteredReviews.length === 0 && (
          <div
            className={`rounded-xl border p-8 text-center space-y-2 ${
              isDark ? 'bg-[#161E2F]/50 border-[#384358]' : 'bg-[#FAF5F2] border-[#E9DCD6]'
            }`}
          >
            <BookOpen className={`h-7 w-7 mx-auto ${isDark ? 'text-slate-400' : 'text-slate-400'}`} />
            <p className={`text-sm font-semibold ${isDark ? 'text-slate-200' : 'text-[#161E2F]'}`}>
              No external reviews match your current filter
            </p>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Try resetting the filters above, or open the verified portals below to check newly published brokerage notes for{' '}
              {ipo.company.name}.
            </p>
            {(categoryFilter !== 'ALL' || stanceFilter !== 'ALL' || searchText) && (
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('ALL');
                  setStanceFilter('ALL');
                  setSearchText('');
                }}
                className="mt-2 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#B51A2B] text-white hover:opacity-90 cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        )}

        {/* Reviews Grid */}
        {!loading && filteredReviews.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredReviews.map((review) => {
              const catMeta = getSourceCategoryMeta(review.sourceCategory, isDark);
              const stanceMeta = getStanceMeta(review.stance, isDark);
              const CatIcon = catMeta.icon;
              const StanceIcon = stanceMeta.icon;

              return (
                <article
                  key={review.id}
                  className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-all ${
                    isDark
                      ? 'bg-[#161E2F]/80 border-[#384358] hover:border-[#FFA586]/60'
                      : 'bg-[#FCF9F7] border-[#E9DCD6] hover:border-[#B51A2B]/50 hover:shadow-xs'
                  }`}
                >
                  <div className="space-y-2.5">
                    {/* Top badges row: Source Category + Stance */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded border inline-flex items-center gap-1 ${catMeta.pillClass}`}>
                        <CatIcon className="h-3 w-3" />
                        {catMeta.label}
                      </span>

                      <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border inline-flex items-center gap-1 ${stanceMeta.badgeClass}`}>
                        <StanceIcon className="h-3 w-3" />
                        {stanceMeta.label}
                      </span>
                    </div>

                    {/* Headline linking directly to original review */}
                    <a
                      href={review.articleUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`block text-sm font-bold leading-snug hover:underline transition ${
                        isDark ? 'text-white hover:text-[#FFA586]' : 'text-[#161E2F] hover:text-[#B51A2B]'
                      }`}
                    >
                      {review.headline}
                    </a>

                    {/* Summary */}
                    <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300/85' : 'text-[#384358]'}`}>
                      {review.summary}
                    </p>

                    {/* Analyst / Research Desk attribution if detected */}
                    {review.analystOrAuthor && (
                      <div className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${isDark ? 'text-[#FFA586]' : 'text-[#541A2E]'}`}>
                        <UserCheck className="h-3.5 w-3.5 shrink-0" />
                        <span>Expert / Desk: {review.analystOrAuthor}</span>
                      </div>
                    )}
                  </div>

                  {/* Transparent Source Name, Verified Domain, Exact Date & Direct External Link */}
                  <div
                    className={`pt-3 mt-1 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                      isDark ? 'border-[#384358]/80' : 'border-[#E9DCD6]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <a
                        href={review.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`font-bold inline-flex items-center gap-1 hover:underline ${
                          isDark ? 'text-slate-100' : 'text-[#161E2F]'
                        }`}
                        title={`Verified source domain: ${review.sourceDomain}`}
                      >
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                        <span>{review.sourceName}</span>
                      </a>

                      <span className={`font-mono text-[10px] inline-flex items-center gap-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        <Globe className="h-3 w-3" />
                        {review.sourceDomain}
                      </span>

                      <span className={`font-mono inline-flex items-center gap-1 ${isDark ? 'text-slate-300' : 'text-[#384358]'}`}>
                        <Calendar className="h-3 w-3" />
                        {review.publishedDate}
                      </span>
                    </div>

                    <a
                      href={review.articleUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center gap-1 font-semibold px-2.5 py-1 rounded-md border transition ${
                        isDark
                          ? 'bg-[#242F49] text-[#FFA586] border-[#384358] hover:bg-[#B51A2B] hover:text-white hover:border-[#B51A2B]'
                          : 'bg-white text-[#B51A2B] border-[#E9DCD6] hover:bg-[#B51A2B] hover:text-white hover:border-[#B51A2B]'
                      }`}
                    >
                      <span>Read Review</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. Direct Primary Research & Trusted Blog Cross-Verification Directory */}
      {data?.trustedPortals && data.trustedPortals.length > 0 && (
        <div
          className={`rounded-xl border p-5 transition-colors ${
            isDark ? 'bg-[#242F49]/90 border-[#384358]' : 'bg-white border-[#E9DCD6] shadow-xs'
          }`}
        >
          <div className="mb-3">
            <h3 className={`text-xs sm:text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${isDark ? 'text-white' : 'text-[#161E2F]'}`}>
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              Direct Primary Verification Portals for {ipo.company.name}
            </h3>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Cross-verify brokerage recommendations, SEBI filings, and independent analyst blogs directly at the source.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.trustedPortals.map((portal) => (
              <a
                key={portal.name}
                href={portal.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`p-3.5 rounded-lg border flex flex-col justify-between gap-2 transition group ${
                  isDark
                    ? 'bg-[#161E2F]/70 border-[#384358] hover:border-[#FFA586]'
                    : 'bg-[#FAF5F2] border-[#E9DCD6] hover:border-[#B51A2B]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-bold ${isDark ? 'text-white group-hover:text-[#FFA586]' : 'text-[#161E2F] group-hover:text-[#B51A2B]'}`}>
                      {portal.name}
                    </span>
                    <ExternalLink className={`h-3.5 w-3.5 shrink-0 ${isDark ? 'text-[#FFA586]' : 'text-[#B51A2B]'}`} />
                  </div>
                  <p className={`text-[11px] mt-1 leading-relaxed ${isDark ? 'text-slate-400' : 'text-[#384358]'}`}>
                    {portal.description}
                  </p>
                </div>
                <span className={`text-[10px] font-mono ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                  {portal.domain}
                </span>
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Transparency & Attribution Disclaimer */}
      <div
        className={`rounded-lg border px-4 py-3 text-[11px] leading-relaxed ${
          isDark
            ? 'bg-[#161E2F]/70 border-[#384358] text-slate-400'
            : 'bg-[#FAF5F2] border-[#E9DCD6] text-[#384358]'
        }`}
      >
        <span className="font-semibold">Transparency Notice:</span> External brokerage reports, financial media coverage, and
        blog reviews belong to their respective publishers and reflect expert views as of the publication date shown. Always
        open the original source link and review the official SEBI Red Herring Prospectus (RHP) before making investment
        decisions.
      </div>
    </div>
  );
};
