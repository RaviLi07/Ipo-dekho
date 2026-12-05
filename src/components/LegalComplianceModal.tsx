import React, { useEffect, useState } from 'react';
import { X, Scale, ShieldCheck, FileText, Lock, Landmark } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

export type LegalTabKey = 'TERMS' | 'PRIVACY' | 'SEBI_DISCLAIMER';

interface LegalComplianceModalProps {
  isOpen: boolean;
  initialTab: LegalTabKey;
  onClose: () => void;
  sebiDisclaimerText?: string;
  gmpDisclaimerText?: string;
}

export const LegalComplianceModal: React.FC<LegalComplianceModalProps> = ({
  isOpen,
  initialTab,
  onClose,
  sebiDisclaimerText,
  gmpDisclaimerText,
}) => {
  const { isDark } = useTheme();
  const [activeTab, setActiveTab] = useState<LegalTabKey>(initialTab);

  useEffect(() => {
    if (isOpen) setActiveTab(initialTab);
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-3xl max-h-[90dvh] rounded-2xl border shadow-2xl overflow-hidden flex flex-col ${
          isDark ? 'bg-[#0F172A] border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`px-5 py-4 border-b flex items-center justify-between gap-3 ${
            isDark ? 'bg-[#0B0F19] border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <Scale className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold tracking-tight">
                Regulatory Governance, Privacy &amp; Legal Disclosures
              </h2>
              <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                IPO Dekho Primary Market Research Terminal • SEBI ICDR &amp; DPDP Act 2023 Compliance
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-1.5 rounded-lg transition cursor-pointer ${
              isDark ? 'hover:bg-slate-800 text-slate-400 hover:text-white' : 'hover:bg-slate-200 text-slate-500 hover:text-slate-900'
            }`}
            aria-label="Close legal disclosures modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Legal Tabs */}
        <div
          className={`px-5 py-2.5 border-b flex items-center gap-2 overflow-x-auto no-scrollbar ${
            isDark ? 'border-slate-800 bg-[#0F172A]' : 'border-slate-200 bg-white'
          }`}
        >
          {[
            { key: 'SEBI_DISCLAIMER' as const, label: 'SEBI & Exchange Disclaimer', icon: Landmark },
            { key: 'TERMS' as const, label: 'Terms of Use', icon: FileText },
            { key: 'PRIVACY' as const, label: 'DPDP Privacy Policy', icon: Lock },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : isDark
                    ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Legal Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs leading-relaxed">
          {activeTab === 'SEBI_DISCLAIMER' && (
            <div className="space-y-4">
              <div
                className={`p-3.5 rounded-xl border ${
                  isDark ? 'bg-amber-950/25 border-amber-700/50 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <div className="font-bold uppercase font-mono text-[11px] mb-1">
                  Important Regulatory Notice (SEBI Research Analyst Regulations, 2014)
                </div>
                <p>
                  {sebiDisclaimerText ||
                    'IPO Dekho is an educational financial data terminal and primary-market research aggregator. It is NOT a SEBI-registered Investment Adviser (IA) or Research Analyst (RA). Nothing on this platform constitutes a recommendation to buy, sell, subscribe to, or avoid any security.'}
                </p>
              </div>

              <section className="space-y-1.5">
                <h3 className="font-bold text-sm">1. Quantitative Financial Score (Historical Data Only)</h3>
                <p className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                  The displayed <strong>Quantitative Financial Score (/100)</strong> is a purely deterministic mathematical aggregation of historical restated Ind AS filings (3Y Revenue CAGR, ROE/ROCE, Debt-to-Equity, Issue P/E vs. Sector Peers, and Fresh Issue vs. OFS structure). It does not express an investment opinion, rating, or listing-day price forecast.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-bold text-sm">2. Unofficial Grey Market Premium (GMP) Warning</h3>
                <p className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                  {gmpDisclaimerText ||
                    'Grey Market Premium (GMP), Kostak, and Subject-to-Sauda figures are unofficial, unregulated market indicators compiled strictly for educational reference. GMP is NOT endorsed by SEBI, NSE, or BSE, carries zero settlement guarantee, and cannot predict actual listing-day prices.'}
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-bold text-sm">3. Exchange &amp; Prospectus Attribution</h3>
                <p className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                  Primary market disclosures are sourced from public SEBI DRHP/RHP filings, National Stock Exchange of India (NSE), BSE Limited, and designated SEBI-registered Registrars (KFin Technologies, MUFG Intime India, Bigshare Services, Maashitla Securities, Skyline Financial). Investors must independently verify all terms in the final statutory Red Herring Prospectus (RHP) and consult a SEBI-registered adviser before investing.
                </p>
              </section>
            </div>
          )}

          {activeTab === 'TERMS' && (
            <div className="space-y-4">
              <section className="space-y-1.5">
                <h3 className="font-bold text-sm">1. Acceptance &amp; Informational Purpose</h3>
                <p className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                  By accessing or using IPO Dekho, you agree that all financial tables, Ind AS restatements, DuPont decompositions, subscription trackers, and valuation models are provided strictly &ldquo;AS IS&rdquo; for educational and analytical research purposes.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-bold text-sm">2. Data Provenance &amp; Delay Disclosure</h3>
                <p className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                  Every public watchboard entry carries a strict provenance status (<code className="font-mono">RHP_VERIFIED</code> or <code className="font-mono">DRHP_FILED</code>). Market quotes and electronic bid-book updates may experience upstream exchange feed latency during peak bidding hours. IPO Dekho makes no warranty of uninterrupted real-time accuracy or fitness for trading execution.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-bold text-sm">3. Acceptable Use &amp; Rate Limits</h3>
                <p className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                  Automated scraping, high-frequency polling, unauthorized access to the Admin Operations Console (<code className="font-mono">/admin</code>), or commercial redistribution of downloadable financial workbooks without written consent is prohibited. API endpoints enforce per-IP rate limiting to protect service availability.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-bold text-sm">4. Limitation of Liability</h3>
                <p className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                  IPO Dekho, its operators, and data contributors shall not be liable for any direct, indirect, incidental, or consequential financial losses arising from IPO applications, secondary-market equity trades, or reliance on historical financial models.
                </p>
              </section>
            </div>
          )}

          {activeTab === 'PRIVACY' && (
            <div className="space-y-4">
              <div
                className={`p-3.5 rounded-xl border flex items-start gap-2.5 ${
                  isDark ? 'bg-emerald-950/25 border-emerald-800/50 text-emerald-200' : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}
              >
                <ShieldCheck className="h-4.5 w-4.5 shrink-0 mt-0.5 text-emerald-500" />
                <div>
                  <div className="font-bold uppercase font-mono text-[11px] mb-0.5">
                    Digital Personal Data Protection (DPDP) Act, 2023 Compliant Architecture
                  </div>
                  <p>
                    We practice strict data minimization. IPO Dekho never collects, stores, logs, or transmits Permanent Account Numbers (PAN), Demat Beneficiary IDs, UPI handles, or banking credentials.
                  </p>
                </div>
              </div>

              <section className="space-y-1.5">
                <h3 className="font-bold text-sm">1. Zero-PAN Storage Allotment Routing</h3>
                <p className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                  Our Registrar Allotment Router performs optional PAN syntax validation strictly inside local browser memory and clears the string immediately. Actual allotment status queries are executed directly between your browser and the official SEBI-registered Registrar portal (e.g., KFin Technologies, MUFG Intime, Bigshare).
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-bold text-sm">2. Alert Subscriptions &amp; Consent</h3>
                <p className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                  When you voluntarily subscribe to Primary or Listed IPO Alerts (such as Day-3 QIB Surge, GMP Threshold, or Allotment Out notifications), we store only your alert threshold configuration and, if selected, your notification email address solely to deliver that alert. You may delete any alert immediately from the Alerts drawer to erase the record.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-bold text-sm">3. Admin Session &amp; Audit Security</h3>
                <p className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                  Admin Operations authentication tokens are kept strictly in ephemeral client memory (never persisted to <code className="font-mono">localStorage</code>) and validated server-side against cryptographic hashes.
                </p>
              </section>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className={`px-5 py-3 border-t flex items-center justify-between text-[11px] ${
            isDark ? 'bg-[#0B0F19] border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-500'
          }`}
        >
          <span className="font-mono">Last Reviewed: Regulatory Compliance Framework v2.0 (India)</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition cursor-pointer"
          >
            Acknowledge &amp; Close
          </button>
        </div>
      </div>
    </div>
  );
};
