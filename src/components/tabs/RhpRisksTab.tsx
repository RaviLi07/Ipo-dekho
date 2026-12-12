import React from 'react';
import { IPORecord } from '../../types/ipo';
import { useTheme } from '../../context/ThemeContext';
import { ShieldAlert, FileText, CheckCircle2, AlertTriangle, ExternalLink, ShieldCheck } from 'lucide-react';
import { getIPOSlug } from '../../services/financialMathEngine';
import { trackDownloadAsset } from '../../services/telemetryTracker';
import { isSafeHttpUrl } from '../../types/admin';

interface RhpRisksTabProps {
  ipo: IPORecord;
}

export const RhpRisksTab: React.FC<RhpRisksTabProps> = ({ ipo }) => {
  const { isDark } = useTheme();
  const { redFlags, company, issue } = ipo;

  return (
    <div className="space-y-6">
      {/* RHP Risk Factors Section */}
      <div className={`rounded-xl border p-5 transition-colors ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
      }`}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${
              isDark ? 'text-slate-200' : 'text-slate-800'
            }`}>
              <ShieldAlert className="h-4 w-4 text-red-500" /> Extracted Offer Document (RHP) Risk Factors
            </h3>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Source: Red Herring Prospectus Section II - Risk Factors (Audited & Disclosed to SEBI)
            </p>
          </div>
          {issue.rhpUrl && isSafeHttpUrl(issue.rhpUrl) && (
            <a
              href={issue.rhpUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                trackDownloadAsset({
                  ipoSlug: getIPOSlug(ipo),
                  ipoName: company.name,
                  ipoCin: company.cin,
                  assetType: ipo.provenanceTag === 'DRHP_FILED' ? 'DRHP' : 'RHP',
                })
              }
              className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border transition ${
                isDark
                  ? 'text-blue-400 hover:text-blue-300 bg-blue-950/40 border-blue-800'
                  : 'text-blue-600 hover:text-blue-700 bg-blue-50 border-blue-200 font-medium'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Open Original SEBI {ipo.provenanceTag === 'DRHP_FILED' ? 'DRHP' : 'RHP'}</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

        <div className="space-y-3">
          {redFlags.map((risk) => (
            <div
              key={risk.id}
              className={`p-4 rounded-xl border space-y-2 transition-colors ${
                isDark
                  ? 'bg-slate-800/40 border-slate-800 hover:border-slate-700'
                  : 'bg-slate-50 border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded font-mono font-bold ${
                      risk.severity === 'HIGH'
                        ? 'bg-red-950/80 text-red-400 border border-red-800'
                        : risk.severity === 'MEDIUM'
                        ? 'bg-amber-950/80 text-amber-400 border border-amber-800'
                        : 'bg-blue-950/80 text-blue-400 border border-blue-800'
                    }`}
                  >
                    {risk.severity} SEVERITY
                  </span>
                  <span className={`text-[10px] px-2 py-0.5 rounded font-mono border ${
                    isDark ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-white border-slate-200 text-slate-700'
                  }`}>
                    {risk.category}
                  </span>
                  <h4 className={`text-xs font-bold font-sans ${isDark ? 'text-white' : 'text-slate-900'}`}>{risk.title}</h4>
                </div>
                <span className={`text-[10px] font-mono px-2.5 py-1 rounded border ${
                  isDark ? 'text-slate-400 bg-slate-800 border-slate-700' : 'text-slate-600 bg-white border-slate-200 shadow-xs'
                }`}>
                  {risk.rhpCitation}
                </span>
              </div>

              <p className={`text-xs leading-relaxed font-sans ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>{risk.description}</p>

              <div className={`p-2.5 rounded-lg border text-xs ${
                isDark
                  ? 'bg-slate-800/80 border-slate-700/60 text-slate-300'
                  : 'bg-amber-50/70 border-amber-200 text-slate-800'
              }`}>
                <strong className={isDark ? 'text-amber-300' : 'text-amber-800'}>Underlying Evidence & Financial Impact:</strong> {risk.evidence}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Source Reliability & Data Governance Framework */}
      <div className={`rounded-xl border p-5 transition-colors ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
      }`}>
        <h3 className={`text-sm font-bold uppercase tracking-wider mb-3 flex items-center gap-2 ${
          isDark ? 'text-slate-200' : 'text-slate-800'
        }`}>
          <ShieldCheck className="h-4 w-4 text-emerald-500" /> Source Hierarchy & Data Reliability Framework
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className={`p-4 rounded-xl border space-y-2 transition-colors ${
            isDark ? 'bg-slate-800/40 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
              <strong className={`text-xs ${isDark ? 'text-white' : 'text-slate-900'}`}>Tier 1 – Primary Regulatory</strong>
            </div>
            <p className={`text-[11px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              SEBI, NSE, BSE, Statutory Auditor Disclosures, Registrar to Issue. Used for all financial tables, issue structure,
              and promoter holdings.
            </p>
            <span className="text-[10px] text-emerald-500 font-mono block font-bold">
              GOLDEN SOURCE (100% Verified)
            </span>
          </div>

          <div className={`p-4 rounded-xl border space-y-2 transition-colors ${
            isDark ? 'bg-slate-800/40 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
              <strong className={`text-xs ${isDark ? 'text-white' : 'text-slate-900'}`}>Tier 2 – Financial Aggregators</strong>
            </div>
            <p className={`text-[11px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              Screener.in, Trendlyne, Moneycontrol, MCA filings. Used for listed peer historical multiples and sectoral medians.
            </p>
            <span className="text-[10px] text-blue-500 font-mono block font-bold">
              SECONDARY (Cross-Referenced)
            </span>
          </div>

          <div className={`p-4 rounded-xl border space-y-2 transition-colors ${
            isDark ? 'bg-slate-800/40 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
              <strong className={`text-xs ${isDark ? 'text-white' : 'text-slate-900'}`}>Tier 3 – Unofficial OTC Trackers</strong>
            </div>
            <p className={`text-[11px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              IPOWatch, InvestorGain, Chittorgarh, IPO Central. Used solely for unofficial Grey Market Premium (GMP) display.
            </p>
            <span className="text-[10px] text-amber-500 font-mono block font-bold">
              UNREGULATED (Isolated with Disclaimers)
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
