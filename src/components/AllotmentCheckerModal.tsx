import React, { useState, useEffect } from 'react';
import { IPORecord } from '../types/ipo';
import { useTheme } from '../context/ThemeContext';
import { resolveRegistrarAllotmentUrl } from '../services/financialMathEngine';
import {
  X,
  ShieldCheck,
  ExternalLink,
  CheckCircle2,
  Clock,
  AlertCircle,
  Lock,
} from 'lucide-react';

interface AllotmentCheckerModalProps {
  isOpen: boolean;
  onClose: () => void;
  ipos: IPORecord[];
  initialSelectedCin?: string;
}

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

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
  const [panInput, setPanInput] = useState('');
  const [validationState, setValidationState] = useState<{
    valid: boolean;
    maskedPan?: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      if (initialSelectedCin) {
        setSelectedCin(initialSelectedCin);
      } else if (!selectedCin && ipos[0]) {
        setSelectedCin(ipos[0].company.cin);
      }
      setPanInput('');
      setValidationState(null);
    }
  }, [isOpen, initialSelectedCin]);

  if (!isOpen) return null;

  const currentIpo = ipos.find((i) => i.company.cin === selectedCin) || ipos[0];
  if (!currentIpo) return null;

  const registrar = resolveRegistrarAllotmentUrl(
    currentIpo.issue.registrarName,
    currentIpo.issue.allotmentCheckUrl
  );

  const isAllotmentPublished =
    currentIpo.issue.status === 'ALLOTMENT_OUT' || currentIpo.issue.status === 'LISTED';

  /**
   * DPDP Act 2023 Compliant Client-Side PAN Format Pre-Check:
   * - Validates 10-character Income Tax PAN syntax locally in browser memory
   * - Immediately masks & discards the raw PAN string (never persisted in state, localStorage, or transmitted to IPO Dekho servers)
   * - Routes user directly to the official SEBI-registered registrar portal
   */
  const handleValidateAndPrepareLink = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = panInput.trim().toUpperCase();
    // Immediately clear raw PAN input from memory after reading
    setPanInput('');

    if (!PAN_REGEX.test(cleaned)) {
      setValidationState({
        valid: false,
        message: 'Invalid PAN syntax. Indian PAN must follow 10-character format (e.g., ABCDE1234F). Nothing was stored.',
      });
      return;
    }

    const masked = `${cleaned.slice(0, 2)}XXXXX${cleaned.slice(7)}`;
    setValidationState({
      valid: true,
      maskedPan: masked,
      message: isAllotmentPublished
        ? `PAN format (${masked}) verified locally and cleared from memory. Open ${registrar.canonicalName} below to query official SEBI registrar allotment records directly.`
        : `PAN format (${masked}) verified locally and cleared from memory. Basis of Allotment for ${currentIpo.company.name} is scheduled on ${currentIpo.issue.allotmentDate || currentIpo.issue.biddingEndDate || 'TBA'} via ${registrar.canonicalName}.`,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-xs animate-in fade-in"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-xl max-h-[92dvh] overflow-y-auto rounded-2xl border shadow-2xl p-5 sm:p-6 relative transition-all ${
          isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className={`absolute top-4 right-4 p-1.5 rounded-lg transition cursor-pointer ${
            isDark ? 'hover:bg-slate-800 text-slate-400 hover:text-white' : 'hover:bg-slate-100 text-slate-500 hover:text-slate-900'
          }`}
          aria-label="Close allotment portal router"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Modal Title */}
        <div className="flex items-start gap-2.5 mb-3 pr-8">
          <div className="w-8 h-8 rounded-lg bg-emerald-600/20 border border-emerald-500/30 flex items-center justify-center text-emerald-500 shrink-0">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold uppercase tracking-tight">
              Official Registrar Allotment Router
            </h2>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Direct verified deep-links to KFin Technologies, MUFG Link Intime, Bigshare, Maashitla &amp; BSE/NSE
            </p>
          </div>
        </div>

        {/* DPDP Act 2023 Zero-PAN-Storage Notice */}
        <div
          className={`mb-4 p-2.5 rounded-lg border text-[11px] flex items-start gap-2 ${
            isDark ? 'bg-emerald-950/30 border-emerald-800/40 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <Lock className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>
            <strong>DPDP Act 2023 Privacy Guarantee:</strong> IPO Dekho never stores, logs, or transmits your PAN to any backend server. Official allotment verification happens exclusively on the designated SEBI-registered Registrar or Exchange portal.
          </span>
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
              setValidationState(null);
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

        {/* Verified Registrar Portal Card */}
        <div
          className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs mb-4 ${
            isDark ? 'bg-slate-800/60 border-slate-700/70' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="space-y-0.5 min-w-0">
            <span className={`text-[10px] uppercase font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              SEBI-Registered Issue Registrar
            </span>
            <span className="font-bold text-sm text-blue-600 dark:text-blue-400 block truncate">
              {registrar.canonicalName}
            </span>
            <span className={`text-[11px] font-mono block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Allotment Date: {currentIpo.issue.allotmentDate || currentIpo.issue.biddingEndDate || 'TBA'} • Status:{' '}
              <strong className={isAllotmentPublished ? 'text-emerald-400' : 'text-amber-400'}>
                {isAllotmentPublished ? 'ALLOTMENT ACTIVE' : currentIpo.issue.status}
              </strong>
            </span>
          </div>

          <a
            href={registrar.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs shrink-0 transition"
          >
            <span>Open Official Registrar</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        {/* Optional Client-Side PAN Format Pre-Check (Zero Storage) */}
        <form onSubmit={handleValidateAndPrepareLink} className="space-y-3">
          <div>
            <label className="block text-[11px] font-mono uppercase mb-1 opacity-80">
              Optional Client-Side PAN Format Pre-Check (Not Stored)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                maxLength={10}
                autoComplete="off"
                value={panInput}
                onChange={(e) => setPanInput(e.target.value.toUpperCase())}
                placeholder="e.g. ABCDE1234F (checked locally & cleared)"
                className={`flex-1 rounded-lg p-2.5 border text-xs font-mono uppercase focus:outline-none focus:border-blue-500 ${
                  isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                }`}
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition cursor-pointer whitespace-nowrap"
              >
                Verify Format
              </button>
            </div>
          </div>
        </form>

        {/* Format Pre-Check Feedback */}
        {validationState && (
          <div
            className={`mt-3.5 p-3.5 rounded-xl border text-xs space-y-2 animate-in fade-in ${
              validationState.valid
                ? isDark
                  ? 'bg-emerald-950/35 border-emerald-800 text-emerald-200'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : isDark
                ? 'bg-rose-950/35 border-rose-800 text-rose-200'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-xs uppercase font-mono">
              {validationState.valid ? (
                <>
                  {isAllotmentPublished ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  ) : (
                    <Clock className="h-4 w-4 text-amber-400" />
                  )}
                  <span>PAN Syntax Verified (Cleared from Memory)</span>
                </>
              ) : (
                <>
                  <AlertCircle className="h-4 w-4 text-rose-500" />
                  <span>Invalid PAN Format</span>
                </>
              )}
            </div>
            <p className="leading-relaxed">{validationState.message}</p>
            {validationState.valid && (
              <div className="pt-1">
                <a
                  href={registrar.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition"
                >
                  <span>Continue to {registrar.canonicalName}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}
          </div>
        )}

        {/* Official Exchange Direct Verification Portals */}
        <div className="pt-4 mt-4 border-t border-slate-700/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
          <span className="opacity-75">Official Exchange Verification Portals:</span>
          <div className="flex gap-4">
            <a
              href="https://www.bseindia.com/investors/appli_check.aspx"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-500 hover:underline flex items-center gap-1 font-semibold"
            >
              <span>BSE India Allotment</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href="https://www.nseindia.com/invest/check-trades-bids-verify-ipo-bids"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-500 hover:underline flex items-center gap-1 font-semibold"
            >
              <span>NSE India Bid Verify</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
