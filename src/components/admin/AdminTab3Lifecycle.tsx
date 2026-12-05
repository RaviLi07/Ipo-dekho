import React, { useEffect, useState } from 'react';
import {
  GitBranch,
  Lock,
  Unlock,
  Save,
  ExternalLink,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
} from 'lucide-react';
import { IPORecord, IPOStatus } from '../../types/ipo';
import {
  LIFECYCLE_STATUS_OPTIONS,
  formatCurrentISTTimestamp,
  formatDebutReturnPct,
  isSafeHttpUrl,
} from '../../types/admin';
import { validateIPOBeforePublish } from '../../services/financialMathEngine';

interface AdminTab3LifecycleProps {
  ipo: IPORecord;
  canEdit: boolean;
  onSaveIPO: (
    updated: IPORecord,
    diffs: Array<{ fieldChanged: string; oldValue: string; newValue: string; tabSource: string }>,
    toastTitle: string
  ) => Promise<boolean>;
}

export const AdminTab3Lifecycle: React.FC<AdminTab3LifecycleProps> = ({ ipo, canEdit, onSaveIPO }) => {
  const [status, setStatus] = useState<IPOStatus>(ipo.issue.status);
  const [manualLock, setManualLock] = useState<boolean>(Boolean(ipo.issue.manualStatusOverride));
  const [biddingStartDate, setBiddingStartDate] = useState(ipo.issue.biddingStartDate || '');
  const [biddingEndDate, setBiddingEndDate] = useState(ipo.issue.biddingEndDate || '');
  const [allotmentDate, setAllotmentDate] = useState(ipo.issue.allotmentDate || '');
  const [listingDate, setListingDate] = useState(ipo.issue.listingDate || '');

  // Listing Day Settlement
  const [finalIssuePrice, setFinalIssuePrice] = useState(String(ipo.issue.priceBandHigh || 0));
  const [listingOpenPrice, setListingOpenPrice] = useState(
    String(ipo.liveQuote?.listingPrice || ipo.liveQuote?.open || ipo.issue.priceBandHigh || 0)
  );
  const [liveCmp, setLiveCmp] = useState(String(ipo.liveQuote?.cmp || ipo.issue.priceBandHigh || 0));
  const [week52High, setWeek52High] = useState(String(ipo.liveQuote?.week52High || ipo.issue.priceBandHigh || 0));
  const [week52Low, setWeek52Low] = useState(String(ipo.liveQuote?.week52Low || ipo.issue.priceBandLow || 0));
  const [allotmentCheckUrl, setAllotmentCheckUrl] = useState(ipo.issue.allotmentCheckUrl || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setStatus(ipo.issue.status);
    setManualLock(Boolean(ipo.issue.manualStatusOverride));
    setBiddingStartDate(ipo.issue.biddingStartDate || '');
    setBiddingEndDate(ipo.issue.biddingEndDate || '');
    setAllotmentDate(ipo.issue.allotmentDate || '');
    setListingDate(ipo.issue.listingDate || '');
    setFinalIssuePrice(String(ipo.issue.priceBandHigh || 0));
    setListingOpenPrice(String(ipo.liveQuote?.listingPrice || ipo.liveQuote?.open || ipo.issue.priceBandHigh || 0));
    setLiveCmp(String(ipo.liveQuote?.cmp || ipo.issue.priceBandHigh || 0));
    setWeek52High(String(ipo.liveQuote?.week52High || ipo.issue.priceBandHigh || 0));
    setWeek52Low(String(ipo.liveQuote?.week52Low || ipo.issue.priceBandLow || 0));
    setAllotmentCheckUrl(ipo.issue.allotmentCheckUrl || '');
  }, [ipo]);

  const numFinalIssue = Number(finalIssuePrice) || 0;
  const numListingOpen = Number(listingOpenPrice) || 0;
  const numCmp = Number(liveCmp) || 0;
  const num52High = Number(week52High) || 0;
  const num52Low = Number(week52Low) || 0;

  const computedDebutReturnPct =
    numFinalIssue > 0 && numCmp > 0 ? ((numCmp - numFinalIssue) / numFinalIssue) * 100 : 0;
  const computedListingOpenPct =
    numFinalIssue > 0 && numListingOpen > 0 ? ((numListingOpen - numFinalIssue) / numFinalIssue) * 100 : 0;

  const urlValid = isSafeHttpUrl(allotmentCheckUrl);
  const rangeInvalid = num52High > 0 && num52Low > 0 && num52Low > num52High;
  const listedGuardrail =
    status === 'LISTED'
      ? validateIPOBeforePublish({
          ...ipo,
          issue: {
            ...ipo.issue,
            status,
            priceBandHigh: numFinalIssue > 0 ? numFinalIssue : ipo.issue.priceBandHigh,
          },
        })
      : { valid: true, errors: [], warnings: [] };
  const canSubmit = canEdit && urlValid && !rangeInvalid && listedGuardrail.valid;

  const handleSave = async () => {
    if (!canSubmit) return;
    setSaving(true);
    try {
      const prevClose = ipo.liveQuote?.previousClose || numListingOpen || numFinalIssue;
      const dayChange = Number((numCmp - prevClose).toFixed(2));
      const dayChangePct = prevClose > 0 ? Number(((dayChange / prevClose) * 100).toFixed(2)) : 0;
      const postShares = ipo.issue.postIssueSharesCr || 10;

      const updated: IPORecord = {
        ...ipo,
        issue: {
          ...ipo.issue,
          status,
          manualStatusOverride: manualLock,
          biddingStartDate,
          biddingEndDate,
          allotmentDate,
          listingDate,
          priceBandHigh: numFinalIssue > 0 ? numFinalIssue : ipo.issue.priceBandHigh,
          allotmentCheckUrl: allotmentCheckUrl.trim() || undefined,
        },
        liveQuote: {
          cmp: numCmp,
          change: dayChange,
          changePct: dayChangePct,
          open: numListingOpen || numCmp,
          dayHigh: Math.max(numCmp, numListingOpen, ipo.liveQuote?.dayHigh || 0),
          dayLow: Math.min(numCmp || Infinity, numListingOpen || Infinity, ipo.liveQuote?.dayLow || Infinity) === Infinity ? numCmp : Math.min(numCmp, numListingOpen || numCmp),
          previousClose: prevClose,
          week52High: num52High || numCmp,
          week52Low: num52Low || numCmp,
          volumeShares: ipo.liveQuote?.volumeShares || 0,
          turnoverCr: ipo.liveQuote?.turnoverCr || 0,
          vwap: ipo.liveQuote?.vwap || numCmp,
          peTtm: ipo.liveQuote?.peTtm,
          marketCapCr: Number((numCmp * postShares).toFixed(2)),
          listingPrice: numListingOpen || numFinalIssue,
          listingReturnPct: Number(computedDebutReturnPct.toFixed(2)),
          lastUpdated: `Admin Settlement (${formatCurrentISTTimestamp()})`,
          exchangeName: ipo.liveQuote?.exchangeName || (ipo.issue.exchange.includes('NSE') ? 'NSE' : 'BSE'),
          exchangeSymbol: ipo.company.ticker,
          isSimulatedLive: false,
          intradaySeries: ipo.liveQuote?.intradaySeries || [
            { time: '10:00', price: numListingOpen || numCmp, volume: 0 },
            { time: '15:30', price: numCmp, volume: 0 },
          ],
        },
      };

      const diffs: Array<{ fieldChanged: string; oldValue: string; newValue: string; tabSource: string }> = [];
      if (ipo.issue.status !== status) {
        diffs.push({ fieldChanged: 'issue.status', oldValue: ipo.issue.status, newValue: status, tabSource: 'Tab 3: T+3 Lifecycle' });
      }
      if (Boolean(ipo.issue.manualStatusOverride) !== manualLock) {
        diffs.push({
          fieldChanged: 'issue.manualStatusOverride',
          oldValue: String(Boolean(ipo.issue.manualStatusOverride)),
          newValue: String(manualLock),
          tabSource: 'Tab 3: T+3 Lifecycle',
        });
      }
      if ((ipo.liveQuote?.cmp || 0) !== numCmp) {
        diffs.push({
          fieldChanged: 'liveQuote.cmp',
          oldValue: `₹${ipo.liveQuote?.cmp || 0}`,
          newValue: `₹${numCmp} (${formatDebutReturnPct(computedDebutReturnPct)})`,
          tabSource: 'Tab 3: T+3 Lifecycle',
        });
      }
      if ((ipo.issue.allotmentCheckUrl || '') !== allotmentCheckUrl.trim()) {
        diffs.push({
          fieldChanged: 'issue.allotmentCheckUrl',
          oldValue: ipo.issue.allotmentCheckUrl || '—',
          newValue: allotmentCheckUrl.trim() || '—',
          tabSource: 'Tab 3: T+3 Lifecycle',
        });
      }
      if (diffs.length === 0) {
        diffs.push({
          fieldChanged: 'lifecycle_dates',
          oldValue: `${ipo.issue.biddingEndDate} / ${ipo.issue.listingDate}`,
          newValue: `${biddingEndDate} / ${listingDate}`,
          tabSource: 'Tab 3: T+3 Lifecycle',
        });
      }

      await onSaveIPO(updated, diffs, `SEBI T+3 lifecycle & settlement saved for ${ipo.company.name}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {!canEdit && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          Read-only mode: Your active RBAC role does not permit edits in Tab 3 (SEBI T+3 Lifecycle & Listing Controller).
        </div>
      )}

      {/* 1. Manual Status State Machine */}
      <section className="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div className="flex items-start sm:items-center gap-2 min-w-0">
            <GitBranch className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-white">
                SEBI T+3 Manual Status State Machine — {ipo.company.name}
              </h3>
              <p className="text-xs text-slate-400">
                Override automated IST clock transitions for SEBI bidding extensions, price-band addenda, or deferrals
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={!canEdit}
            onClick={() => setManualLock((v) => !v)}
            className={`w-full sm:w-auto px-3 py-2 sm:py-1.5 rounded-lg text-xs font-mono font-semibold border inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
              manualLock
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                : 'bg-[#0B0F19] border-slate-700 text-slate-300 hover:border-slate-500'
            }`}
          >
            {manualLock ? <Lock className="h-3.5 w-3.5 shrink-0" /> : <Unlock className="h-3.5 w-3.5 shrink-0" />}
            {manualLock ? 'Manual Override LOCKED' : 'Auto IST Clock Active'}
          </button>
        </div>

        {/* Status Transition Grid — well-proportioned across phone, tablet, laptop, desktop */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-7 gap-2.5">
          {LIFECYCLE_STATUS_OPTIONS.map((opt) => {
            const active = status === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                disabled={!canEdit}
                onClick={() => {
                  setStatus(opt.value);
                  setManualLock(true);
                }}
                className={`p-3 rounded-lg border text-left transition cursor-pointer min-w-0 ${
                  active
                    ? opt.value === 'WITHDRAWN' || opt.value === 'DEFERRED'
                      ? 'bg-rose-500/15 border-rose-500 text-rose-200'
                      : opt.value === 'LISTED' || opt.value === 'OPEN'
                      ? 'bg-emerald-500/15 border-emerald-500 text-emerald-200'
                      : 'bg-amber-500/15 border-amber-500 text-amber-200'
                    : 'bg-[#0B0F19] border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <div className="text-xs font-mono font-bold truncate">{opt.label}</div>
                <div className="text-[11px] opacity-80 mt-1 leading-snug">{opt.description}</div>
              </button>
            );
          })}
        </div>

        {/* T+3 Dates Override */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 font-mono">
          <div className="space-y-1">
            <label className="text-xs font-sans text-slate-400">Bidding Open (10 AM IST)</label>
            <input
              type="date"
              disabled={!canEdit}
              value={biddingStartDate}
              onChange={(e) => setBiddingStartDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-sans text-slate-400">Bidding Close (5 PM IST)</label>
            <input
              type="date"
              disabled={!canEdit}
              value={biddingEndDate}
              onChange={(e) => setBiddingEndDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-sans text-slate-400">Basis of Allotment (T+1)</label>
            <input
              type="date"
              disabled={!canEdit}
              value={allotmentDate}
              onChange={(e) => setAllotmentDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-sans text-slate-400">Exchange Listing (T+3)</label>
            <input
              type="date"
              disabled={!canEdit}
              value={listingDate}
              onChange={(e) => setListingDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs text-white"
            />
          </div>
        </div>
      </section>

      {/* 2. Listing Day Settlement Form & Ticker Guardrail */}
      <section className="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5 space-y-5">
        <div className="flex items-start sm:items-center gap-2 pb-3 border-b border-slate-800">
          <TrendingUp className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-white">Listing Day Settlement & Registrar Allotment Link</h3>
            <p className="text-xs text-slate-400">
              Record official NSE/BSE discovery price, Day-1 close / live CMP, 52W range, and verified registrar deep-link
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 font-mono tabular-nums">
          <div className="space-y-1">
            <label className="text-xs font-sans text-slate-400">Final Issue Price (₹)</label>
            <input
              type="number"
              step="0.05"
              disabled={!canEdit}
              value={finalIssuePrice}
              onChange={(e) => setFinalIssuePrice(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-sm text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-sans text-slate-400">Listing Open Price (₹)</label>
            <input
              type="number"
              step="0.05"
              disabled={!canEdit}
              value={listingOpenPrice}
              onChange={(e) => setListingOpenPrice(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-sm text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-sans text-slate-400">Day-1 Close / Live CMP (₹)</label>
            <input
              type="number"
              step="0.05"
              disabled={!canEdit}
              value={liveCmp}
              onChange={(e) => setLiveCmp(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-emerald-500/40 text-sm font-bold text-emerald-300"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-sans text-slate-400">52W High (₹)</label>
            <input
              type="number"
              step="0.05"
              disabled={!canEdit}
              value={week52High}
              onChange={(e) => setWeek52High(e.target.value)}
              className={`w-full px-3 py-2 rounded-lg bg-[#0B0F19] border text-sm text-white ${
                rangeInvalid ? 'border-rose-500' : 'border-slate-700'
              }`}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-sans text-slate-400">52W Low (₹)</label>
            <input
              type="number"
              step="0.05"
              disabled={!canEdit}
              value={week52Low}
              onChange={(e) => setWeek52Low(e.target.value)}
              className={`w-full px-3 py-2 rounded-lg bg-[#0B0F19] border text-sm text-white ${
                rangeInvalid ? 'border-rose-500' : 'border-slate-700'
              }`}
            />
          </div>
        </div>

        {/* Registrar Allotment URL */}
        <div className="space-y-1">
          <label className="text-xs text-slate-400">Official Registrar Allotment Deep-Link URL (https:// only)</label>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <input
              type="url"
              disabled={!canEdit}
              value={allotmentCheckUrl}
              onChange={(e) => setAllotmentCheckUrl(e.target.value)}
              placeholder="https://ris.kfintech.com/ipostatus/ or https://in.mpms.mufg.com/Initial_Offer/public-issues.html"
              className={`w-full sm:flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#0B0F19] border text-xs font-mono text-white ${
                !urlValid ? 'border-rose-500' : 'border-slate-700 focus:border-emerald-500'
              }`}
            />
            {allotmentCheckUrl.trim() && urlValid && (
              <a
                href={allotmentCheckUrl.trim()}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-emerald-300 inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0"
              >
                Test Link <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
          {!urlValid && (
            <p className="text-xs text-rose-400">Invalid URL scheme: only http:// or https:// registrar URLs are permitted.</p>
          )}
        </div>

        {/* Ticker Formatting Guardrail Verification Strip */}
        <div className="rounded-lg border border-slate-800 bg-[#0B0F19] p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 font-mono tabular-nums text-xs">
          <div className="space-y-1 min-w-0">
            <div className="text-slate-400 font-sans font-semibold flex items-start sm:items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
              <span>Ticker Formatting Guardrail Active (1-Decimal Precision, No -0% / +0% Rounding Bugs)</span>
            </div>
            <div className="text-slate-300 flex flex-wrap gap-x-2 gap-y-1">
              <span>
                Listing Open Gain:{' '}
                <span className={computedListingOpenPct >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                  {formatDebutReturnPct(computedListingOpenPct)}
                </span>
              </span>
              <span className="text-slate-600">·</span>
              <span>
                Live CMP vs Allotment:{' '}
                <span className={computedDebutReturnPct >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                  {formatDebutReturnPct(computedDebutReturnPct)}
                </span>
              </span>
            </div>
          </div>

          <div className="px-3 py-2 rounded bg-[#161E2F] border border-slate-700 text-slate-200 whitespace-nowrap self-start md:self-auto">
            Ticker:{' '}
            <span className="font-bold text-white">{ipo.company.ticker || 'IPO'}</span>{' '}
            <span>₹{numCmp.toFixed(2)}</span>{' '}
            <span className="text-slate-400">(IPO: {formatDebutReturnPct(computedDebutReturnPct)})</span>
          </div>
        </div>

        {rangeInvalid && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>52W Low (₹{num52Low}) cannot exceed 52W High (₹{num52High}).</span>
          </div>
        )}

        {!listedGuardrail.valid && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200 space-y-1">
            <div className="font-semibold text-rose-300 flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Pre-Publish Guardrail Blocked LISTED Transition:</span>
            </div>
            <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
              {listedGuardrail.errors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex justify-end pt-2 border-t border-slate-800">
          <button
            type="button"
            disabled={!canSubmit || saving}
            onClick={() => void handleSave()}
            className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5 shrink-0" />
            {saving ? 'Saving Lifecycle...' : 'Save Lifecycle & Settlement'}
          </button>
        </div>
      </section>
    </div>
  );
};
