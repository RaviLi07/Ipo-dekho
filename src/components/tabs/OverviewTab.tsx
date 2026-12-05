import React from 'react';
import { IPORecord, LiveStockQuote } from '../../types/ipo';
import { useTheme } from '../../context/ThemeContext';
import {
  Building2,
  PieChart,
  Globe,
  Users,
  Target,
  Shield,
  TrendingUp,
  MapPin,
  CheckCircle2,
  ArrowUpRight,
  Compass,
  Landmark,
  Bell,
  ExternalLink,
  Rocket,
} from 'lucide-react';
import { LiveStockTracker } from '../LiveStockTracker';
import { IPOLifecycleTimeline } from '../IPOLifecycleTimeline';
import { IPOFAQSection } from '../IPOFAQSection';
import {
  getEnrichedStrategicVision,
  getEnrichedInstitutionalProfile,
} from '../../services/ipoContentEnricher';
import {
  formatIndianCurrency,
  formatObjectCategoryLabel,
} from '../../services/financialMathEngine';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';

interface OverviewTabProps {
  ipo: IPORecord;
  scalar: number;
  unitLabel: string;
  onQuoteUpdate?: (cin: string, quote: LiveStockQuote) => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  ipo,
  scalar,
  unitLabel,
  onQuoteUpdate,
}) => {
  const { isDark } = useTheme();
  const { company, issue, announcements, anchorInvestors } = ipo;
  const is100OFS = issue.freshIssueAmountCr === 0;
  const strategicVision = getEnrichedStrategicVision(ipo);
  const institutionalProfile = getEnrichedInstitutionalProfile(ipo);

  // Extract domestic and international industry metrics
  const domesticCagr =
    company.industryBreakdown?.domestic.cagrNumber ||
    company.industryScenario.domesticGrowthCagr ||
    16.5;
  const internationalCagr =
    company.industryBreakdown?.international.cagrNumber ||
    company.industryScenario.internationalGrowthCagr ||
    9.2;

  const cagrChartData = [
    {
      segment: '🇮🇳 India Domestic',
      cagr: domesticCagr,
      marketSize:
        company.industryBreakdown?.domestic.marketSize ||
        company.industryScenario.domesticMarketSize ||
        'Domestic Market',
    },
    {
      segment: '🌐 International / Global',
      cagr: internationalCagr,
      marketSize:
        company.industryBreakdown?.international.globalMarketSize ||
        company.industryScenario.internationalMarketSize ||
        'Global Market',
    },
  ];

  return (
    <div className="space-y-6">
      {/* 1. Live Stock Tracker & Market Trading Desk */}
      <LiveStockTracker
        ipo={ipo}
        scalar={scalar}
        unitLabel={unitLabel}
        onQuoteUpdate={onQuoteUpdate}
      />

      {/* 1.5. Automated Primary Market SEBI T+3 Lifecycle Timeline */}
      <IPOLifecycleTimeline ipo={ipo} />

      {/* 2. Top Split: Business Model & Objects of Issue */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Core Business & Ecosystem */}
        <div className="lg:col-span-2 space-y-6">
          {/* Business Summary Card */}
          <div
            className={`border rounded-xl p-5 shadow-xs transition ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <h3
              className={`text-sm font-bold uppercase tracking-wider mb-3 flex items-center gap-2 ${
                isDark ? 'text-slate-200' : 'text-slate-800'
              }`}
            >
              <Building2 className="h-4 w-4 text-blue-500 dark:text-blue-400" /> Business Profile & Commercial Model
            </h3>
            <p className={`text-xs leading-relaxed font-sans ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
              {company.businessSummary}
            </p>

            <div
              className={`mt-4 p-3.5 rounded-lg border text-xs leading-relaxed ${
                isDark
                  ? 'bg-slate-800/50 border-slate-700/60 text-slate-300'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              <strong className="text-blue-600 dark:text-blue-400 block mb-1">
                Operational Model & Delivery Framework:
              </strong>
              {company.businessModel}
            </div>

            {/* Core Products / Offerings */}
            <div className="mt-4">
              <h4
                className={`text-[11px] font-bold uppercase tracking-wider mb-2 ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Disclosed Core Products & Solutions:
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                {company.productsAndServices.map((prod, i) => (
                  <div
                    key={i}
                    className={`flex items-start gap-2 p-2 rounded-md ${
                      isDark ? 'bg-slate-800/40 text-slate-300' : 'bg-slate-50 text-slate-700'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-blue-500 flex-shrink-0 mt-0.5" />
                    <span>{prod}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Revenue Segments & Geographic Split */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Revenue Segments */}
            <div
              className={`border rounded-xl p-5 shadow-xs transition ${
                isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
              }`}
            >
              <h3
                className={`text-xs font-bold uppercase tracking-wider mb-3 flex items-center gap-2 ${
                  isDark ? 'text-slate-200' : 'text-slate-800'
                }`}
              >
                <PieChart className="h-3.5 w-3.5 text-blue-500 dark:text-blue-400" /> Revenue Verticals
              </h3>
              <div className="space-y-3">
                {company.revenueSegments.map((seg, i) => (
                  <div key={i} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>{seg.name}</span>
                      <span className="font-mono text-blue-600 dark:text-blue-400 font-semibold">
                        {seg.percentage}%
                      </span>
                    </div>
                    <div className={`w-full h-2 rounded-full overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-slate-100'}`}>
                      <div className="bg-blue-600 h-full rounded-full" style={{ width: `${seg.percentage}%` }} />
                    </div>
                    {seg.amountCr && (
                      <div className={`text-[10px] font-mono text-right ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        ₹{(seg.amountCr * scalar).toLocaleString()} {unitLabel}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Geographic Mix */}
            <div
              className={`border rounded-xl p-5 shadow-xs transition ${
                isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
              }`}
            >
              <h3
                className={`text-xs font-bold uppercase tracking-wider mb-3 flex items-center gap-2 ${
                  isDark ? 'text-slate-200' : 'text-slate-800'
                }`}
              >
                <Globe className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400" /> Geographic Footprint
              </h3>
              <div className="space-y-3">
                {company.geographicPresence.map((geo, i) => (
                  <div key={i} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>{geo.region}</span>
                      <span className="font-mono text-indigo-600 dark:text-indigo-400 font-semibold">
                        {geo.sharePercentage}%
                      </span>
                    </div>
                    <div className={`w-full h-2 rounded-full overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-slate-100'}`}>
                      <div className="bg-indigo-500 h-full rounded-full" style={{ width: `${geo.sharePercentage}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Customer Concentration Warning / Disclosures */}
          <div
            className={`border rounded-xl p-5 shadow-xs transition ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <h3
              className={`text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2 ${
                isDark ? 'text-slate-200' : 'text-slate-800'
              }`}
            >
              <Users className="h-3.5 w-3.5 text-amber-500" /> Customer Concentration & Key Disclosed Accounts
            </h3>
            <div
              className={`p-3 rounded-lg border text-xs leading-relaxed ${
                isDark ? 'bg-amber-950/20 border-amber-900/40 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              {company.customerConcentration}
            </div>
            {company.topCustomersSuppliers && (
              <p className={`text-xs mt-2 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                <strong className={isDark ? 'text-slate-300' : 'text-slate-800'}>
                  Major Disclosed Clients / Partners:
                </strong>{' '}
                {company.topCustomersSuppliers}
              </p>
            )}
          </div>
        </div>

        {/* Right Column: Objects of Issue & Promoters */}
        <div className="space-y-6">
          {/* Objects of the Issue Card */}
          <div
            className={`border rounded-xl p-5 shadow-xs transition ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <h3
              className={`text-sm font-bold uppercase tracking-wider mb-2 flex items-center gap-2 ${
                isDark ? 'text-slate-200' : 'text-slate-800'
              }`}
            >
              <Target className="h-4 w-4 text-purple-500 dark:text-purple-400" /> Objects of the Issue (Capital Allocation)
            </h3>

            {is100OFS ? (
              <div
                className={`p-3 rounded-lg border text-xs mb-3 ${
                  isDark ? 'bg-rose-950/20 border-rose-900/40 text-rose-300' : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                <strong>Pure 100% Offer for Sale (OFS):</strong> Zero fresh capital enters company operations. All net offer proceeds go to selling shareholders.
              </div>
            ) : (
              <div
                className={`p-3 rounded-lg border text-xs mb-3 ${
                  isDark ? 'bg-emerald-950/20 border-emerald-900/40 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                <strong>Fresh Capital Injection:</strong> Primary proceeds of{' '}
                {formatIndianCurrency(issue.freshIssueAmountCr * scalar, unitLabel)} (
                {((issue.freshIssueAmountCr / (issue.totalIssueSizeCr || 1)) * 100).toFixed(1)}%) enter company reserves.
              </div>
            )}

            <div className="space-y-2.5">
              {issue.objectsOfIssue.map((obj, i) => (
                <div
                  key={i}
                  className={`p-3 rounded-lg border space-y-1 ${
                    isDark ? 'bg-slate-800/40 border-slate-700/50' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex justify-between items-center gap-2 text-xs">
                    <span className="font-semibold text-purple-600 dark:text-purple-400 text-[11px]">
                      {formatObjectCategoryLabel(obj.category)}
                    </span>
                    <span className={`font-mono font-bold tabular-nums shrink-0 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      {formatIndianCurrency(obj.amountCr * scalar, unitLabel)} ({obj.percentage}%)
                    </span>
                  </div>
                  <p className={`text-[11px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {obj.description}
                  </p>
                  <div className={`text-[10px] font-mono text-right ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                    {obj.rhpPageRef}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Promoters & Corporate Governance */}
          <div
            className={`border rounded-xl p-5 text-xs space-y-4 shadow-xs transition ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <div>
              <h4
                className={`font-bold uppercase tracking-wider text-[11px] mb-2 flex items-center gap-1.5 ${
                  isDark ? 'text-slate-300' : 'text-slate-700'
                }`}
              >
                <Shield className="h-3.5 w-3.5 text-blue-500" /> Promoters & Governance
              </h4>
              <div className="space-y-1.5">
                <span className={`block text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Promoter Entities
                </span>
                {company.promoters.map((p, idx) => (
                  <div
                    key={idx}
                    className={`font-semibold px-2.5 py-1.5 rounded-md ${
                      isDark ? 'text-white bg-slate-800/80' : 'text-slate-900 bg-slate-100'
                    }`}
                  >
                    {p}
                  </div>
                ))}
              </div>
            </div>

            <div>
              <span className={`block text-[10px] mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Executive Management
              </span>
              <div className="space-y-1.5">
                {company.management.map((m, idx) => (
                  <div
                    key={idx}
                    className={`flex justify-between items-center py-1 border-b text-[11px] ${
                      isDark ? 'border-slate-800 text-slate-300' : 'border-slate-100 text-slate-700'
                    }`}
                  >
                    <span className={`font-medium ${isDark ? 'text-slate-200' : 'text-slate-900'}`}>{m.name}</span>
                    <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>{m.designation}</span>
                  </div>
                ))}
              </div>
            </div>

            <div
              className={`pt-2 border-t text-[11px] ${
                isDark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'
              }`}
            >
              <span className="block text-[10px] opacity-75">Registered Office</span>
              <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>{company.registeredOffice}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Comprehensive Domestic vs International Industry Growth Breakdown */}
      <div
        className={`border rounded-xl p-5 sm:p-6 shadow-xs transition ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h3
              className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${
                isDark ? 'text-slate-100' : 'text-slate-900'
              }`}
            >
              <Globe className="h-4 w-4 text-blue-500" />
              Industry Opportunity: Domestic (India) vs. International Dynamics
            </h3>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Comparative analysis of market size, CAGR trajectory, export potential, and regulatory tailwinds
            </p>
          </div>

          <div
            className={`px-2.5 py-1 rounded text-[11px] font-mono self-start sm:self-center border ${
              isDark
                ? 'bg-blue-950/60 border-blue-800 text-blue-300'
                : 'bg-blue-50 border-blue-200 text-blue-700 font-semibold'
            }`}
          >
            MACRO & FORENSIC SECTOR BENCHMARK
          </div>
        </div>

        {/* Top TAM / SAM / SOM Cards */}
        {company.tamSamSom && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6">
            <div
              className={`p-3.5 rounded-xl border ${
                isDark ? 'bg-slate-800/60 border-slate-700/70' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <span className={`text-[10px] font-mono uppercase block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Total Addressable Market (TAM)
              </span>
              <span className={`text-sm font-bold mt-1 block ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {company.tamSamSom.tam}
              </span>
            </div>

            <div
              className={`p-3.5 rounded-xl border ${
                isDark ? 'bg-slate-800/60 border-slate-700/70' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <span className={`text-[10px] font-mono uppercase block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Service Addressable Market (SAM)
              </span>
              <span className="text-sm font-bold text-blue-600 dark:text-blue-400 mt-1 block">
                {company.tamSamSom.sam}
              </span>
            </div>

            <div
              className={`p-3.5 rounded-xl border ${
                isDark ? 'bg-slate-800/60 border-slate-700/70' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <span className={`text-[10px] font-mono uppercase block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Service Obtainable Market (SOM)
              </span>
              <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-1 block">
                {company.tamSamSom.som}
              </span>
            </div>
          </div>
        )}

        {/* Side-by-Side Domestic vs International Matrices + Visual CAGR Comparison */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Domestic (India) Card */}
          <div
            className={`lg:col-span-5 p-4 sm:p-5 rounded-xl border space-y-4 ${
              isDark
                ? 'bg-gradient-to-br from-slate-900 via-slate-900/90 to-blue-950/20 border-blue-900/40'
                : 'bg-gradient-to-br from-white to-blue-50/40 border-blue-200'
            }`}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-700/40 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <span className="text-xl">🇮🇳</span>
                <div>
                  <h4 className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    Domestic Market (India)
                  </h4>
                  <span className="text-[10px] text-blue-500 font-mono">
                    CAGR: {company.industryBreakdown?.domestic.projectedCagr || `${domesticCagr}% (FY24-30E)`}
                  </span>
                </div>
              </div>

              <div className="text-right">
                <span className={`text-[10px] uppercase font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Domestic Size
                </span>
                <span className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400">
                  {company.industryBreakdown?.domestic.marketSize || company.industryScenario.domesticMarketSize || '₹14,500 Cr'}
                </span>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <span className={`text-[11px] font-bold uppercase tracking-wider block mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  Key Domestic Growth Drivers:
                </span>
                <ul className="space-y-1.5">
                  {(
                    company.industryBreakdown?.domestic.drivers ||
                    company.industryScenario.drivers
                  ).map((drv, idx) => (
                    <li key={idx} className="flex items-start gap-1.5 text-slate-600 dark:text-slate-300">
                      <span className="text-blue-500 font-bold">•</span>
                      <span>{drv}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-2 border-t border-slate-700/30">
                <span className={`text-[11px] font-bold uppercase tracking-wider block mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  Government Policies & Regulations:
                </span>
                <ul className="space-y-1.5">
                  {(
                    company.industryBreakdown?.domestic.regulations ||
                    company.industryScenario.regulations
                  ).map((reg, idx) => (
                    <li key={idx} className="flex items-start gap-1.5 text-slate-600 dark:text-slate-300">
                      <span className="text-emerald-500 font-bold">•</span>
                      <span>{reg}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* International (Global) Card */}
          <div
            className={`lg:col-span-5 p-4 sm:p-5 rounded-xl border space-y-4 ${
              isDark
                ? 'bg-gradient-to-br from-slate-900 via-slate-900/90 to-indigo-950/20 border-indigo-900/40'
                : 'bg-gradient-to-br from-white to-indigo-50/40 border-indigo-200'
            }`}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-700/40 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <span className="text-xl">🌐</span>
                <div>
                  <h4 className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    International / Global Market
                  </h4>
                  <span className="text-[10px] text-indigo-500 font-mono">
                    CAGR: {company.industryBreakdown?.international.globalCagr || `${internationalCagr}%`}
                  </span>
                </div>
              </div>

              <div className="text-right">
                <span className={`text-[10px] uppercase font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Global Market TAM
                </span>
                <span className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                  {company.industryBreakdown?.international.globalMarketSize || company.industryScenario.internationalMarketSize || '$1.9 Trillion'}
                </span>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <span className={`text-[11px] font-bold uppercase tracking-wider block mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  Global Tailwinds & Megatrends:
                </span>
                <ul className="space-y-1.5">
                  {(
                    company.industryBreakdown?.international.globalDrivers || [
                      'Global digital and cloud infrastructure acceleration.',
                      'Cross-border digital distribution and unified payment systems.',
                      'Supply chain diversification and international institutional capital allocation.',
                    ]
                  ).map((drv, idx) => (
                    <li key={idx} className="flex items-start gap-1.5 text-slate-600 dark:text-slate-300">
                      <span className="text-indigo-500 font-bold">•</span>
                      <span>{drv}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-2 border-t border-slate-700/30">
                <span className={`text-[11px] font-bold uppercase tracking-wider block mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  Export Opportunity & Cross-Border Vector:
                </span>
                <p className="leading-relaxed text-slate-600 dark:text-slate-300">
                  {company.industryBreakdown?.international.exportPotential ||
                    'Strong export momentum leveraging India low-cost engineering hub advantage, expanding into Southeast Asia, Middle East, Europe, and North America.'}
                </p>
                {company.industryBreakdown?.international.indiaSharePct && (
                  <div className="mt-2 text-[11px] font-mono font-semibold text-indigo-500">
                    India Share in Global Market: {company.industryBreakdown.international.indiaSharePct}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Visual Bar Comparison Chart of Domestic vs International CAGR */}
          <div
            className={`lg:col-span-2 p-4 rounded-xl border flex flex-col justify-between ${
              isDark ? 'bg-slate-800/40 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div>
              <span className={`text-[10px] font-mono uppercase block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                CAGR Comparison
              </span>
              <h5 className={`text-xs font-bold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                Growth Benchmark
              </h5>
            </div>

            <div className="h-44 w-full my-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cagrChartData} margin={{ top: 15, right: 10, left: -25, bottom: 5 }}>
                  <XAxis dataKey="segment" tick={{ fontSize: 9, fill: isDark ? '#D7DCE8' : '#384358' }} stroke={isDark ? '#A0AEC6' : '#66738B'} />
                  <YAxis
                    tick={{ fontSize: 9, fill: isDark ? '#D7DCE8' : '#384358' }}
                    stroke={isDark ? '#A0AEC6' : '#66738B'}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#161E2F' : '#ffffff',
                      borderColor: isDark ? '#384358' : '#ECDDD7',
                      color: isDark ? '#F6F2EE' : '#161E2F',
                      fontSize: '11px',
                      borderRadius: '6px',
                    }}
                    formatter={(val: any) => [`${val}% CAGR`, 'Projected Growth']}
                  />
                  <Bar dataKey="cagr" radius={[4, 4, 0, 0]}>
                    <Cell fill="#B51A2B" />
                    <Cell fill="#FFA586" />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className={`p-2 rounded text-[10px] font-mono leading-tight ${
              isDark ? 'bg-slate-900 text-slate-300' : 'bg-white text-slate-700'
            }`}>
              India growth outpaces global rate by{' '}
              <strong className="text-emerald-500">
                +{(domesticCagr - internationalCagr).toFixed(1)}% pts
              </strong>
            </div>
          </div>
        </div>

        {/* Future Industry Outlook */}
        <div
          className={`mt-4 p-4 rounded-xl border text-xs leading-relaxed ${
            isDark ? 'bg-slate-800/40 border-slate-700/60 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}
        >
          <strong className="text-blue-600 dark:text-blue-400 font-mono text-[11px] uppercase block mb-1">
            Synthesized Industry Outlook & RHP Summary:
          </strong>
          {company.industryScenario.futureOutlook}
        </div>
      </div>

      {/* 4. Industry Opportunity, Company Growth Roadmap & Corporate Vision */}
      <div
        className={`border rounded-xl p-5 sm:p-6 shadow-xs transition space-y-5 ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3
              className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${
                isDark ? 'text-slate-100' : 'text-slate-900'
              }`}
            >
              <Compass className="h-4 w-4 text-emerald-500" />
              <span>Corporate Vision, Upcoming Growth Plans & Industry Opportunity</span>
            </h3>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Strategic expansion initiatives, capex allocation milestones, and long-term competitive moat for {company.name}
            </p>
          </div>

          <span
            className={`text-[10px] font-mono px-2.5 py-1 rounded border self-start sm:self-center ${
              isDark
                ? 'bg-emerald-950/40 border-emerald-800 text-emerald-300'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700 font-semibold'
            }`}
          >
            STRATEGY & EXPANSION ROADMAP
          </span>
        </div>

        {/* Vision Statement & Macro Opportunity */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div
            className={`p-4 rounded-xl border space-y-2 ${
              isDark ? 'bg-slate-800/40 border-slate-700/70' : 'bg-emerald-50/40 border-emerald-200'
            }`}
          >
            <span className="text-[10px] font-mono uppercase font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
              <Rocket className="h-3.5 w-3.5" /> Management Vision & Strategic Direction
            </span>
            <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
              {strategicVision.visionStatement}
            </p>
          </div>

          <div
            className={`p-4 rounded-xl border space-y-2 ${
              isDark ? 'bg-slate-800/40 border-slate-700/70' : 'bg-blue-50/40 border-blue-200'
            }`}
          >
            <span className="text-[10px] font-mono uppercase font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
              <TrendingUp className="h-3.5 w-3.5" /> Addressable Industry Opportunity Brief
            </span>
            <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
              {strategicVision.industryOpportunityBrief}
            </p>
          </div>
        </div>

        {/* Upcoming Growth Plans Cards */}
        <div>
          <h4
            className={`text-[11px] font-bold uppercase tracking-wider mb-3 ${
              isDark ? 'text-slate-300' : 'text-slate-700'
            }`}
          >
            Upcoming Growth Initiatives & Capital Deployment Plans:
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {strategicVision.upcomingGrowthPlans.map((plan, idx) => (
              <div
                key={idx}
                className={`p-4 rounded-xl border flex flex-col justify-between space-y-2.5 ${
                  isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono font-bold text-blue-600 dark:text-blue-400 uppercase">
                      Pillar {idx + 1}
                    </span>
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                        isDark ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      {plan.timeline}
                    </span>
                  </div>
                  <h5 className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>{plan.title}</h5>
                  <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    {plan.detail}
                  </p>
                </div>

                {plan.capexOrSource && (
                  <div
                    className={`pt-2 border-t text-[10px] font-mono ${
                      isDark ? 'border-slate-800 text-emerald-400' : 'border-slate-200 text-emerald-700 font-semibold'
                    }`}
                  >
                    {plan.capexOrSource}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Competitive Moat */}
        {strategicVision.competitiveMoat.length > 0 && (
          <div
            className={`p-4 rounded-xl border ${
              isDark ? 'bg-slate-800/30 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <h4
              className={`text-[11px] font-bold uppercase tracking-wider mb-2 ${
                isDark ? 'text-slate-300' : 'text-slate-700'
              }`}
            >
              Structural Competitive Moat & Execution Edge:
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
              {strategicVision.competitiveMoat.map((item, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>{item}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 5. Institutional (QIB), HNI/NII & Pre-IPO Capital Sources + News/Announcements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* QIB, HNI & Pre-IPO Institutional Participation (7 cols) */}
        <div
          className={`lg:col-span-7 border rounded-xl p-5 shadow-xs transition space-y-4 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3
                className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${
                  isDark ? 'text-slate-100' : 'text-slate-900'
                }`}
              >
                <Landmark className="h-4 w-4 text-purple-500" />
                <span>QIB, HNI / NII, Anchor & Pre-IPO Investment Sources</span>
              </h3>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Verified institutional, sovereign, private equity & HNI participation structure
              </p>
            </div>
          </div>

          <div
            className={`p-3 rounded-lg border text-xs leading-relaxed ${
              isDark ? 'bg-purple-950/20 border-purple-900/50 text-purple-200' : 'bg-purple-50 border-purple-200 text-purple-900'
            }`}
          >
            {institutionalProfile.biddingPhaseNote}
          </div>

          {/* Pre-IPO & Institutional Backers */}
          <div className="space-y-2.5">
            <h4 className={`text-[11px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
              Disclosed Institutional, Sovereign, PE & Investor Categories:
            </h4>
            {institutionalProfile.preIpoAndInstitutionalBackers.map((b, idx) => (
              <div
                key={idx}
                className={`p-3 rounded-lg border space-y-1 ${
                  isDark ? 'bg-slate-800/40 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {b.investorName}
                  </span>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                      isDark ? 'bg-slate-900 border-slate-700 text-purple-300' : 'bg-white border-purple-200 text-purple-700 font-semibold'
                    }`}
                  >
                    {b.investorType}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-blue-600 dark:text-blue-400 font-semibold">
                  {b.stakeOrAllocation}
                </div>
                <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>{b.costOrRoundNote}</p>
              </div>
            ))}
          </div>

          {/* SEBI Quotas & Anchor Summary */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className={`font-mono text-[10px] uppercase ${isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-600'}`}>
                <tr>
                  <th className="p-2.5">Investor Category</th>
                  <th className="p-2.5">SEBI Allocation Norm</th>
                  <th className="p-2.5 text-right">Current Status / Bid Demand</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isDark ? 'divide-slate-800 text-slate-300' : 'divide-slate-200 text-slate-700'}`}>
                {institutionalProfile.quotas.map((q, idx) => (
                  <tr key={idx}>
                    <td className={`p-2.5 font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>{q.category}</td>
                    <td className="p-2.5 text-[11px]">{q.sebiQuotaRule}</td>
                    <td className="p-2.5 text-right font-mono text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      {q.statusNote}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={`p-3 rounded-lg border text-[11px] ${isDark ? 'bg-slate-950/50 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'}`}>
            <strong className={isDark ? 'text-slate-100' : 'text-slate-900'}>Anchor Book Status:</strong>{' '}
            {institutionalProfile.anchorSummaryNote}
            {anchorInvestors.length > 0 && (
              <span className="block mt-1 font-mono text-[10px] text-purple-500">
                Top Anchors: {anchorInvestors.slice(0, 4).map((a) => `${a.name} (₹${a.allocationAmountCr} Cr)`).join(' • ')}
              </span>
            )}
          </div>
        </div>

        {/* Company News, Corporate Actions & Regulatory Announcements (5 cols) */}
        <div
          className={`lg:col-span-5 border rounded-xl p-5 shadow-xs transition space-y-4 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3
                className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${
                  isDark ? 'text-slate-100' : 'text-slate-900'
                }`}
              >
                <Bell className="h-4 w-4 text-blue-500" />
                <span>Company News & Filings</span>
              </h3>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Key issuer announcements, SEBI RHP milestones & exchange bulletins
              </p>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/10 text-blue-500 border border-blue-500/20">
              {announcements.length} UPDATES
            </span>
          </div>

          <div className="space-y-3">
            {announcements.map((ann) => (
              <div
                key={ann.id}
                className={`p-3.5 rounded-xl border space-y-1.5 ${
                  isDark ? 'bg-slate-800/40 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                  <span className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-500 border border-blue-500/20">
                    {ann.category.replace(/_/g, ' ')}
                  </span>
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>{ann.date}</span>
                </div>
                <h4 className={`text-xs font-bold leading-snug ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {ann.headline}
                </h4>
                <p className={`text-[11px] leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                  {ann.summary}
                </p>
                <div className="flex items-center justify-between pt-1 text-[10px]">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>
                    {ann.source} ({ann.tier.replace(/_/g, ' ')})
                  </span>
                  <a
                    href={ann.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-blue-500 hover:underline font-medium"
                  >
                    <span>Verify</span>
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 6. Company-Specific IPO Frequently Asked Questions (FAQ) */}
      <IPOFAQSection ipo={ipo} />
    </div>
  );
};
