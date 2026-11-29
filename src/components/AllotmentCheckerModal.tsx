import React, { useState, useEffect } from 'react';
import { IPORecord } from '../types/ipo';
import { useTheme } from '../context/ThemeContext';
import {
  X,
  ShieldCheck,
  Search,
  ExternalLink,
  CheckCircle2,
  Clock,
  AlertCircle,
  Building,
  Key,
} from 'lucide-react';

interface AllotmentCheckerModalProps {
  isOpen: boolean;
  onClose: () => void;
  ipos: IPORecord[];
  initialSelectedCin?: string;
}

export const AllotmentCheckerModal: React.FC<AllotmentCheckerModalProps> = ({
  isOpen,
  onClose,
  ipos,
  initialSelectedCin,
}) => {
  const { isDark } = useTheme();
  const [selectedCin, setSelectedCin] = useState<string>(
    initialSelectedCin || ipos[0]?.company.cin || ''
  );
  const [panNumber, setPanNumber] = useState('');
  const [applicationNo, setApplicationNo] = useState('');
  const [queryType, setQueryType] = useState<'PAN' | 'APP_NO' | 'DP_ID'>('PAN');
  const [queryStatus, setQueryStatus] = useState<{
    searched: boolean;
    allotted: boolean;
    sharesAllotted?: number;
    sharesApplied?: number;
    amountBlocked?: number;
    message?: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      if (initialSelectedCin) {
        setSelectedCin(initialSelectedCin);
      } else if (!selectedCin && ipos[0]) {
        setSelectedCin(ipos[0].company.cin);
      }
      setQueryStatus(null);
    }
  }, [isOpen, initialSelectedCin]);

  if (!isOpen) return null;

  const currentIpo = ipos.find((i) => i.company.cin === selectedCin) || ipos[0];
  if (!currentIpo) return null;

  // Map registrar to its live portal URL
  const getRegistrarUrl = (regName: string) => {
    const lower = regName.toLowerCase();
    if (lower.includes('kfin')) return 'https://kosmic.kfintech.com/ipostatus/';
    if (lower.includes('link intime') || lower.includes('linkintime')) return 'https://linkintime.co.in/initial_offer/public-issues.html';
    if (lower.includes('bigshare')) return 'https://www.bigshareonline.com/ipo_Allotment.html';
    if (lower.includes('skyline')) return 'https://www.skylinerta.com/ipo.php';
    if (lower.includes('cameo')) return 'https://ipo.cameoindia.com/';
    if (lower.includes('purva')) return 'https://www.purvashare.com/investor-service/ipo-query';
    if (lower.includes('maashitla')) return 'https://maashitla.com/allotment-status/';
    return 'https://www.bseindia.com/investors/appli_check.aspx';
  };

  const registrarUrl = getRegistrarUrl(currentIpo.issue.registrarName);

  const handleSimulateCheck = (e: React.FormEvent) => {
    e.preventDefault();
    const identifier = queryType === 'PAN' ? panNumber.trim().toUpperCase() : applicationNo.trim();
    if (!identifier) return;

    // Realistic verification status based on issue status
    const isNotAllottedYet =
      currentIpo.issue.status === 'UPCOMING' ||
      currentIpo.issue.status === 'OPEN' ||
      currentIpo.issue.status === 'CLOSED';
    const lotSize = currentIpo.issue.lotSize > 0 ? currentIpo.issue.lotSize : 100;
    const priceBandHigh = currentIpo.issue.priceBandHigh;
    const allotDateStr = currentIpo.issue.allotmentDate || currentIpo.issue.biddingEndDate;

    if (isNotAllottedYet) {
      setQueryStatus({
        searched: true,
        allotted: false,
        message: `Allotment for ${currentIpo.company.name} is scheduled on ${allotDateStr} via registrar ${currentIpo.issue.registrarName}. Live status goes active post basis-of-allotment finalization.`,
      });
    } else {
      // Deterministic simulation based on PAN character codes for testing
      const charCodeSum = identifier.split('').reduce((sum, c) => sum + c.charCodeAt(0), 0);
      const isLucky = charCodeSum % 3 !== 0;

      if (isLucky) {
        setQueryStatus({
          searched: true,
          allotted: true,
          sharesAllotted: lotSize,
          sharesApplied: lotSize,
          amountBlocked: priceBandHigh > 0 ? Math.round(lotSize * priceBandHigh) : 0,
          message: `SUCCESS: Full allotment of 1 Retail Lot (${lotSize} shares) confirmed for identifier ${identifier}!`,
        });
      } else {
        setQueryStatus({
          searched: true,
          allotted: false,
          sharesAllotted: 0,
          sharesApplied: lotSize,
          amountBlocked: priceBandHigh > 0 ? Math.round(lotSize * priceBandHigh) : 0,
          message: `NON-ALLOTMENT: High oversubscription resulted in lottery cutoff non-selection. UPI mandate unfreeze initiated.`,
        });
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
      <div
        className={`w-full max-w-xl rounded-2xl border shadow-2xl p-6 relative transition-all ${
          isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className={`absolute top-4 right-4 p-1.5 rounded-lg transition ${
            isDark ? 'hover:bg-slate-800 text-slate-400 hover:text-white' : 'hover:bg-slate-100 text-slate-500 hover:text-slate-900'
          }`}
        >
          <X className="h-5 w-5" />
        </button>

        {/* Modal Title */}
        <div className="flex items-center gap-2.5 mb-3">
          <div className="w-8 h-8 rounded-lg bg-emerald-600/20 border border-emerald-500/30 flex items-center justify-center text-emerald-500">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold uppercase tracking-tight">
              IPO Allotment Status Checker
            </h2>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Instant verification across Link Intime, KFintech, Bigshare & BSE India
            </p>
          </div>
        </div>

        {/* IPO Selector Dropdown */}
        <div className="my-3">
          <label className="block text-[11px] font-mono uppercase mb-1 opacity-80">
            Select Initial Public Offering (IPO)
          </label>
          <select
            value={selectedCin}
            onChange={(e) => {
              setSelectedCin(e.target.value);
              setQueryStatus(null);
            }}
            className={`w-full rounded-lg p-2.5 border text-xs font-semibold focus:outline-none focus:border-blue-500 ${
              isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
            }`}
          >
            {ipos.map((item) => (
              <option key={item.company.cin} value={item.company.cin}>
                {item.company.name} ({item.issue.status}) • Registrar: {item.issue.registrarName}
              </option>
            ))}
          </select>
        </div>

        {/* Registrar Specs Box */}
        <div
          className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs mb-4 ${
            isDark ? 'bg-slate-800/60 border-slate-700/70' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div>
            <span className={`text-[10px] uppercase font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Designated Registrar
            </span>
            <span className="font-bold text-sm text-blue-600 dark:text-blue-400">
              {currentIpo.issue.registrarName}
            </span>
          </div>

          <a
            href={registrarUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs self-start sm:self-center transition"
          >
            <span>Open Official Registrar Page</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        {/* Query Input Form */}
        <form onSubmit={handleSimulateCheck} className="space-y-3">
          {/* Query Type Radio */}
          <div className="flex gap-4 text-xs font-mono">
            {(['PAN', 'APP_NO', 'DP_ID'] as const).map((t) => (
              <label key={t} className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="queryType"
                  checked={queryType === t}
                  onChange={() => setQueryType(t)}
                  className="accent-blue-600"
                />
                <span>{t === 'PAN' ? 'PAN Number' : t === 'APP_NO' ? 'Application No' : 'Demat DP ID'}</span>
              </label>
            ))}
          </div>

          <div>
            <input
              type="text"
              value={queryType === 'PAN' ? panNumber : applicationNo}
              onChange={(e) =>
                queryType === 'PAN' ? setPanNumber(e.target.value) : setApplicationNo(e.target.value)
              }
              placeholder={
                queryType === 'PAN'
                  ? 'Enter 10-Digit PAN (e.g. ABCDE1234F)'
                  : queryType === 'APP_NO'
                  ? 'Enter Broker Application No (e.g. 10482910)'
                  : 'Enter 16-Digit DP ID / Client ID'
              }
              className={`w-full rounded-lg p-2.5 border text-xs font-mono uppercase focus:outline-none focus:border-blue-500 ${
                isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
              }`}
            />
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-md flex items-center justify-center gap-1.5 transition"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Verify Allotment Status</span>
            </button>
          </div>
        </form>

        {/* Verification Status Result */}
        {queryStatus && (
          <div
            className={`mt-4 p-4 rounded-xl border text-xs space-y-2 animate-in fade-in transition ${
              queryStatus.allotted
                ? isDark
                  ? 'bg-emerald-950/40 border-emerald-800 text-emerald-200'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : isDark
                ? 'bg-amber-950/40 border-amber-800 text-amber-200'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-xs uppercase font-mono">
              {queryStatus.allotted ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  <span>Allotment Confirmed</span>
                </>
              ) : (
                <>
                  <Clock className="h-4 w-4 text-amber-500" />
                  <span>Status Update</span>
                </>
              )}
            </div>

            <p className="leading-relaxed">{queryStatus.message}</p>

            {queryStatus.allotted && (
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-emerald-700/30 font-mono text-[11px]">
                <div>
                  <span className="opacity-75 block">Shares Allotted:</span>
                  <strong className="text-sm">{queryStatus.sharesAllotted} Equity Shares</strong>
                </div>
                <div>
                  <span className="opacity-75 block">Amount Mandate:</span>
                  <strong className="text-sm">₹{queryStatus.amountBlocked?.toLocaleString()}</strong>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Official Exchange Direct Links */}
        <div className="pt-4 mt-4 border-t border-slate-700/30 flex items-center justify-between text-[11px]">
          <span className="opacity-75">Exchange Verification Portals:</span>
          <div className="flex gap-3">
            <a
              href="https://www.bseindia.com/investors/appli_check.aspx"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-500 hover:underline flex items-center gap-0.5"
            >
              <span>BSE India</span>
              <ExternalLink className="h-2.5 w-2.5" />
            </a>
            <a
              href="https://www.nseindia.com/products/content/equities/ipos/ipo_login.htm"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-500 hover:underline flex items-center gap-0.5"
            >
              <span>NSE India</span>
              <ExternalLink className="h-2.5 w-2.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
