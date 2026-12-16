import React, { useEffect, useMemo, useState } from 'react';
import { Save, Clock, Plus, Trash2, AlertTriangle, Users, CheckCircle2 } from 'lucide-react';
import { AnchorInvestor, IPORecord, SubscriptionRecord } from '../../types/ipo';
import { formatCurrentISTTimestamp, validateGmpPctMath } from '../../types/admin';

interface AdminTab2LiveOverrideProps {
  ipos: IPORecord[];
  selectedIpo: IPORecord;
  onSelectIpo: (ipo: IPORecord) => void;
  canEdit: boolean;
  onSaveIPO: (
    updated: IPORecord,
    diffs: Array<{ fieldChanged: string; oldValue: string; newValue: string; tabSource: string }>,
    toastTitle: string
  ) => Promise<boolean>;
}

interface RowDraft {
  qib: string;
  nii: string;
  sNii: string;
  bNii: string;
  retail: string;
  empSh: string;
  total: string;
  gmp: string;
  gmpPct: string;
  kostak: string;
  subjectToSauda: string;
  lastVerifiedIst: string;
}

function extractSubVal(subs: SubscriptionRecord[], matcher: (cat: string) => boolean): number {
  const row = subs.find((s) => matcher(s.category.toLowerCase()));
  return row ? row.multiplier : 0;
}

function buildDraftFromIpo(ipo: IPORecord): RowDraft {
  const qib = extractSubVal(ipo.subscriptions, (c) => c.includes('qib') || c.includes('qualified'));
  const sNii = extractSubVal(ipo.subscriptions, (c) => c.includes('snii'));
  const bNii = extractSubVal(ipo.subscriptions, (c) => c.includes('bnii'));
  const nii = extractSubVal(
    ipo.subscriptions,
    (c) => (c.includes('nii') || c.includes('non-institutional')) && !c.includes('snii') && !c.includes('bnii')
  );
  const retail = extractSubVal(ipo.subscriptions, (c) => c.includes('retail') || c.includes('rii'));
  const empSh = extractSubVal(ipo.subscriptions, (c) => c.includes('employee') || c.includes('shareholder'));
  const total = extractSubVal(ipo.subscriptions, (c) => c.includes('overall') || c.includes('total'));
  const gmpQ = ipo.gmpQuotes[0];
  const gmp = gmpQ?.gmp ?? 0;
  const upper = ipo.issue.priceBandHigh || 0;
  const gmpPct = upper > 0 ? Number(((gmp / upper) * 100).toFixed(2)) : 0;

  return {
    qib: String(qib),
    nii: String(nii),
    sNii: String(sNii),
    bNii: String(bNii),
    retail: String(retail),
    empSh: String(empSh),
    total: String(total),
    gmp: String(gmp),
    gmpPct: String(gmpPct),
    kostak: String(gmpQ?.kostak ?? 0),
    subjectToSauda: String(gmpQ?.subjectToSauda ?? 0),
    lastVerifiedIst: gmpQ?.lastUpdated || ipo.issue.subscriptionUpdatedAt || formatCurrentISTTimestamp(),
  };
}

function shiftIsoDate(iso: string, days: number): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export const AdminTab2LiveOverride: React.FC<AdminTab2LiveOverrideProps> = ({
  ipos,
  selectedIpo,
  onSelectIpo,
  canEdit,
  onSaveIPO,
}) => {
  const [includeListed, setIncludeListed] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [dirtyCins, setDirtyCins] = useState<Record<string, boolean>>({});
  const [savingCin, setSavingCin] = useState<string | null>(null);
  const [rowErrorByCin, setRowErrorByCin] = useState<Record<string, string>>({});

  // Anchor Book Editor state for currently selected IPO
  const [anchors, setAnchors] = useState<AnchorInvestor[]>(selectedIpo.anchorInvestors || []);
  const [newAnchorName, setNewAnchorName] = useState('');
  const [newAnchorCategory, setNewAnchorCategory] = useState<AnchorInvestor['category']>('Mutual Fund');
  const [newAnchorAllocCr, setNewAnchorAllocCr] = useState('45');
  const [newAnchorPrice, setNewAnchorPrice] = useState(String(selectedIpo.issue.priceBandHigh || 0));
  const [newAnchorPct, setNewAnchorPct] = useState('12.5');
  const [newLock30, setNewLock30] = useState(() =>
    shiftIsoDate(selectedIpo.issue.allotmentDate || selectedIpo.issue.biddingEndDate, 30)
  );
  const [newLock90, setNewLock90] = useState(() =>
    shiftIsoDate(selectedIpo.issue.allotmentDate || selectedIpo.issue.biddingEndDate, 90)
  );
  const [savingAnchors, setSavingAnchors] = useState(false);

  const activeRows = useMemo(() => {
    return ipos.filter((i) => {
      if (includeListed) return true;
      return i.issue.status !== 'LISTED';
    });
  }, [ipos, includeListed]);

  useEffect(() => {
    setDrafts((prev) => {
      const next: Record<string, RowDraft> = { ...prev };
      for (const ipo of activeRows) {
        const key = ipo.company.cin.toUpperCase();
        if (!dirtyCins[key]) {
          next[key] = buildDraftFromIpo(ipo);
        }
      }
      return next;
    });
  }, [activeRows, dirtyCins]);

  useEffect(() => {
    setAnchors(selectedIpo.anchorInvestors || []);
    setNewAnchorPrice(String(selectedIpo.issue.priceBandHigh || 0));
    const baseDate = selectedIpo.issue.allotmentDate || selectedIpo.issue.biddingEndDate;
    setNewLock30(shiftIsoDate(baseDate, 30));
    setNewLock90(shiftIsoDate(baseDate, 90));
  }, [selectedIpo]);

  const updateRowField = (ipo: IPORecord, field: keyof RowDraft, value: string) => {
    const key = ipo.company.cin.toUpperCase();
    setDirtyCins((prev) => ({ ...prev, [key]: true }));
    setDrafts((prev) => {
      const cur = prev[key] || buildDraftFromIpo(ipo);
      const next = { ...cur, [field]: value };
      // Auto-sync GMP % when GMP (₹) is changed so users stay math-reconciled by default
      if (field === 'gmp' && ipo.issue.priceBandHigh > 0) {
        const g = Number(value) || 0;
        next.gmpPct = ((g / ipo.issue.priceBandHigh) * 100).toFixed(2);
      }
      return { ...prev, [key]: next };
    });
    setRowErrorByCin((prev) => ({ ...prev, [key]: '' }));
  };

  const handleSaveRow = async (ipo: IPORecord) => {
    if (!canEdit) return;
    const key = ipo.company.cin.toUpperCase();
    const d = drafts[key] || buildDraftFromIpo(ipo);
    const upper = ipo.issue.priceBandHigh || 0;

    const qib = Number(d.qib) || 0;
    const nii = Number(d.nii) || 0;
    const sNii = Number(d.sNii) || 0;
    const bNii = Number(d.bNii) || 0;
    const retail = Number(d.retail) || 0;
    const empSh = Number(d.empSh) || 0;
    const total = Number(d.total) || 0;
    const gmp = Number(d.gmp) || 0;
    const gmpPctInput = Number(d.gmpPct) || 0;
    const kostak = Number(d.kostak) || 0;
    const sts = Number(d.subjectToSauda) || 0;

    // Strict math guardrail: GMP % must match (GMP / Upper Band) * 100
    const gmpCheck = validateGmpPctMath(gmp, upper, gmpPctInput);
    if (!gmpCheck.valid) {
      setRowErrorByCin((prev) => ({ ...prev, [key]: gmpCheck.message }));
      return;
    }

    setSavingCin(key);
    try {
      const effectiveSize = ipo.issue.totalIssueSizeCr || 100;
      const totalShares = upper > 0 ? Math.round((effectiveSize * 1e7) / upper) : 1_000_000;
      const isSme = ipo.issue.boardType === 'SME' || ipo.issue.exchange.toUpperCase().includes('SME');

      const buildSubRow = (category: string, quotaPct: number, mult: number): SubscriptionRecord => {
        const offered = Math.max(1, Math.round(totalShares * (quotaPct / 100)));
        return {
          category,
          quotaPercentage: `${quotaPct}%`,
          sharesOffered: offered,
          sharesBid: Math.round(offered * mult),
          multiplier: Number(mult.toFixed(2)),
          amountBidCr: Number((effectiveSize * (quotaPct / 100) * mult).toFixed(2)),
        };
      };

      const nextSubs: SubscriptionRecord[] = [
        buildSubRow('Qualified Institutional Buyers (QIB)', isSme ? 20 : 50, qib),
        buildSubRow('Non-Institutional Investors (NII / HNI)', isSme ? 30 : 15, nii),
      ];
      if (bNii > 0) nextSubs.push(buildSubRow('  • bNII (Bids > ₹10 Lakh)', isSme ? 20 : 10, bNii));
      if (sNii > 0) nextSubs.push(buildSubRow('  • sNII (Bids ₹2L – ₹10L)', isSme ? 10 : 5, sNii));
      nextSubs.push(buildSubRow('Retail Individual Investors (RII)', isSme ? 50 : 35, retail));
      if (empSh > 0) nextSubs.push(buildSubRow('Employee / Shareholder Quota', 5, empSh));
      nextSubs.push(buildSubRow('Overall Total Subscription', 100, total));

      const stampedIst = d.lastVerifiedIst.trim() || formatCurrentISTTimestamp();
      const prevGmp = ipo.gmpQuotes[0]?.gmp ?? 0;
      const prevTotalSub = extractSubVal(ipo.subscriptions, (c) => c.includes('overall') || c.includes('total'));
      const prevQib = extractSubVal(ipo.subscriptions, (c) => c.includes('qib') || c.includes('qualified'));

      const nextGmpQuotes = [
        {
          source: 'Admin Verified GMP Desk (Override)',
          sourceUrl: ipo.gmpQuotes[0]?.sourceUrl || 'https://www.investorgain.com/report/live-ipo-gmp/331/',
          gmp,
          kostak: kostak || undefined,
          subjectToSauda: sts || undefined,
          lastUpdated: stampedIst,
          status: 'ACTIVE' as const,
        },
        ...ipo.gmpQuotes.filter((q) => q.source !== 'Admin Verified GMP Desk (Override)').slice(0, 2),
      ];

      const todayIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
      const nextHistory = [
        ...ipo.gmpHistory.filter((h) => h.date !== todayIso),
        { date: todayIso, gmp, source: 'Admin Verified Override' },
      ].sort((a, b) => a.date.localeCompare(b.date));

      const updated: IPORecord = {
        ...ipo,
        issue: {
          ...ipo.issue,
          subscriptionUpdatedAt: stampedIst,
          gmpTrend: gmp > prevGmp ? 'UP' : gmp < prevGmp ? 'DOWN' : ipo.issue.gmpTrend || 'FLAT',
        },
        subscriptions: nextSubs,
        gmpQuotes: nextGmpQuotes,
        gmpHistory: nextHistory,
      };

      const diffs: Array<{ fieldChanged: string; oldValue: string; newValue: string; tabSource: string }> = [];
      if (prevQib !== qib) {
        diffs.push({ fieldChanged: 'subscription.qib', oldValue: `${prevQib}x`, newValue: `${qib}x`, tabSource: 'Tab 2: Live Override' });
      }
      if (prevTotalSub !== total) {
        diffs.push({ fieldChanged: 'subscription.total', oldValue: `${prevTotalSub}x`, newValue: `${total}x`, tabSource: 'Tab 2: Live Override' });
      }
      if (prevGmp !== gmp) {
        diffs.push({ fieldChanged: 'gmp.inr', oldValue: `₹${prevGmp}`, newValue: `₹${gmp} (${gmpCheck.expectedPct}%)`, tabSource: 'Tab 2: Live Override' });
      }
      if (diffs.length === 0) {
        diffs.push({
          fieldChanged: 'live_override_sync',
          oldValue: `Sub ${prevTotalSub}x / GMP ₹${prevGmp}`,
          newValue: `Sub ${total}x / GMP ₹${gmp} • ${stampedIst}`,
          tabSource: 'Tab 2: Live Override',
        });
      }

      const saved = await onSaveIPO(updated, diffs, `Live Subscription & GMP overridden for ${ipo.company.name}`);
      if (saved) {
        setDirtyCins((prev) => {
          const copy = { ...prev };
          delete copy[key];
          return copy;
        });
      }
    } finally {
      setSavingCin(null);
    }
  };

  const handleAddAnchor = () => {
    if (!canEdit || !newAnchorName.trim()) return;
    const allocCr = Number(newAnchorAllocCr) || 0;
    const price = Number(newAnchorPrice) || selectedIpo.issue.priceBandHigh || 100;
    const shares = price > 0 ? Math.round((allocCr * 1e7) / price) : 0;
    const item: AnchorInvestor = {
      name: newAnchorName.trim(),
      category: newAnchorCategory,
      allocationAmountCr: allocCr,
      allocationPrice: price,
      sharesAllocated: shares,
      percentOfAnchorBook: Number(newAnchorPct) || 0,
      lockIn30DayDate: newLock30 || undefined,
      lockIn90DayDate: newLock90 || undefined,
    };
    setAnchors((prev) => [...prev, item]);
    setNewAnchorName('');
  };

  const handleSaveAnchorBook = async () => {
    if (!canEdit) return;
    setSavingAnchors(true);
    try {
      const updated: IPORecord = {
        ...selectedIpo,
        anchorInvestors: anchors,
      };
      await onSaveIPO(
        updated,
        [
          {
            fieldChanged: 'anchorInvestors',
            oldValue: `${selectedIpo.anchorInvestors.length} anchors`,
            newValue: `${anchors.length} anchors (₹${anchors.reduce((s, a) => s + a.allocationAmountCr, 0).toFixed(2)} Cr)`,
            tabSource: 'Tab 2: Anchor Book',
          },
        ],
        `Anchor Book updated for ${selectedIpo.company.name}`
      );
    } finally {
      setSavingAnchors(false);
    }
  };

  return (
    <div className="space-y-6">
      {!canEdit && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          Read-only mode: Your active RBAC role does not permit edits in Tab 2 (Live Subscription & GMP Override Desk).
        </div>
      )}

      {/* 1. High-Density Inline Subscription & GMP Override Grid */}
      <section className="rounded-xl border border-slate-800 bg-[#111827] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-white">
              Live IPO, Subscription (X) & Unofficial GMP Override Desk
            </h3>
            <p className="text-xs text-slate-400">
              Inline override when NSE/BSE feeds lag or report 0x — edits lock against 30s background feed overwrites
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={includeListed}
              onChange={(e) => setIncludeListed(e.target.checked)}
              className="rounded border-slate-600 bg-[#0B0F19] accent-emerald-500"
            />
            Include LISTED Issues ({ipos.length})
          </label>
        </div>

        {/* Mobile & Tablet Adaptive Card Editor (< xl) */}
        <div className="xl:hidden divide-y divide-slate-800/80">
          {activeRows.map((ipo) => {
            const key = ipo.company.cin.toUpperCase();
            const d = drafts[key] || buildDraftFromIpo(ipo);
            const upper = ipo.issue.priceBandHigh || 0;
            const numGmp = Number(d.gmp) || 0;
            const estList = upper > 0 ? upper + numGmp : 0;
            const rowErr = rowErrorByCin[key];
            const isSelected = selectedIpo.company.cin.toUpperCase() === key;

            return (
              <div
                key={`card-${key}`}
                onClick={() => onSelectIpo(ipo)}
                className={`p-4 space-y-3.5 transition-colors ${isSelected ? 'bg-emerald-500/8' : ''}`}
              >
                {/* Card Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-white truncate">{ipo.company.name}</div>
                    <div className="text-xs font-mono text-slate-400 mt-0.5 tabular-nums">
                      <span
                        className={
                          ipo.issue.status === 'OPEN'
                            ? 'text-emerald-400'
                            : ipo.issue.status === 'UPCOMING'
                            ? 'text-amber-300'
                            : 'text-slate-400'
                        }
                      >
                        {ipo.issue.status}
                      </span>{' '}
                      · Band {upper > 0 ? `₹${upper}` : 'TBA'} · Est. List{' '}
                      <span className="text-slate-200 font-semibold">{estList > 0 ? `₹${estList.toFixed(1)}` : 'TBA'}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canEdit || savingCin === key}
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleSaveRow(ipo);
                    }}
                    className="px-3 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-sans font-semibold text-xs inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {savingCin === key ? 'Saving...' : 'Save'}
                  </button>
                </div>

                {/* Subscription Inputs Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono tabular-nums text-xs">
                  <label className="space-y-1">
                    <span className="text-[11px] font-sans text-slate-400 block">QIB (x)</span>
                    <input
                      type="number"
                      step="0.01"
                      disabled={!canEdit}
                      value={d.qib}
                      onChange={(e) => updateRowField(ipo, 'qib', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-white focus:border-emerald-500 focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-sans text-slate-400 block">NII (x)</span>
                    <input
                      type="number"
                      step="0.01"
                      disabled={!canEdit}
                      value={d.nii}
                      onChange={(e) => updateRowField(ipo, 'nii', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-white focus:border-emerald-500 focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-sans text-slate-400 block">sNII (x)</span>
                    <input
                      type="number"
                      step="0.01"
                      disabled={!canEdit}
                      value={d.sNii}
                      onChange={(e) => updateRowField(ipo, 'sNii', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-200 focus:border-emerald-500 focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-sans text-slate-400 block">bNII (x)</span>
                    <input
                      type="number"
                      step="0.01"
                      disabled={!canEdit}
                      value={d.bNii}
                      onChange={(e) => updateRowField(ipo, 'bNii', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-200 focus:border-emerald-500 focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-sans text-slate-400 block">RII / Retail (x)</span>
                    <input
                      type="number"
                      step="0.01"
                      disabled={!canEdit}
                      value={d.retail}
                      onChange={(e) => updateRowField(ipo, 'retail', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-white focus:border-emerald-500 focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-sans text-slate-400 block">Emp / SH (x)</span>
                    <input
                      type="number"
                      step="0.01"
                      disabled={!canEdit}
                      value={d.empSh}
                      onChange={(e) => updateRowField(ipo, 'empSh', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-200 focus:border-emerald-500 focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1 col-span-2">
                    <span className="text-[11px] font-sans text-emerald-400 block">Total Subscription (x)</span>
                    <input
                      type="number"
                      step="0.01"
                      disabled={!canEdit}
                      value={d.total}
                      onChange={(e) => updateRowField(ipo, 'total', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0B0F19] border border-emerald-500/40 font-bold text-emerald-300 focus:border-emerald-400 focus:outline-none"
                    />
                  </label>
                </div>

                {/* GMP & Grey Market Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-800/80 font-mono tabular-nums text-xs">
                  <label className="space-y-1">
                    <span className="text-[11px] font-sans text-amber-300 block">GMP (₹)</span>
                    <input
                      type="number"
                      step="0.5"
                      disabled={!canEdit}
                      value={d.gmp}
                      onChange={(e) => updateRowField(ipo, 'gmp', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 font-bold text-amber-300 focus:border-emerald-500 focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-sans text-slate-400 block">GMP %</span>
                    <input
                      type="number"
                      step="0.01"
                      disabled={!canEdit}
                      value={d.gmpPct}
                      onChange={(e) => updateRowField(ipo, 'gmpPct', e.target.value)}
                      className={`w-full px-2.5 py-2 rounded-lg bg-[#0B0F19] border focus:outline-none ${
                        rowErr ? 'border-rose-500 text-rose-300' : 'border-slate-700 text-emerald-300'
                      }`}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-sans text-slate-400 block">Kostak (₹)</span>
                    <input
                      type="number"
                      disabled={!canEdit}
                      value={d.kostak}
                      onChange={(e) => updateRowField(ipo, 'kostak', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-200 focus:border-emerald-500 focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-sans text-slate-400 block">Sub-to-Sauda (₹)</span>
                    <input
                      type="number"
                      disabled={!canEdit}
                      value={d.subjectToSauda}
                      onChange={(e) => updateRowField(ipo, 'subjectToSauda', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-200 focus:border-emerald-500 focus:outline-none"
                    />
                  </label>
                </div>

                {/* Last Verified Timestamp */}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={d.lastVerifiedIst}
                    onChange={(e) => updateRowField(ipo, 'lastVerifiedIst', e.target.value)}
                    placeholder="Last Verified (IST)"
                    className="flex-1 min-w-0 px-2.5 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs font-mono text-slate-300"
                  />
                  {canEdit && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateRowField(ipo, 'lastVerifiedIst', formatCurrentISTTimestamp());
                      }}
                      title="Stamp current IST time"
                      className="px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-mono inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      IST Now
                    </button>
                  )}
                </div>

                {rowErr && (
                  <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300 flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{rowErr}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Desktop High-Density Inline Data Grid (xl+) with sticky Company & Action columns */}
        <div className="hidden xl:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
            <thead>
              <tr className="bg-[#0B0F19] border-b border-slate-800 text-[11px] text-slate-400 font-sans">
                <th className="py-2.5 px-3 min-w-[180px] sticky left-0 z-10 bg-[#0B0F19]">IPO / Status / Band</th>
                <th className="py-2.5 px-2 text-right">QIB (x)</th>
                <th className="py-2.5 px-2 text-right">NII (x)</th>
                <th className="py-2.5 px-2 text-right">sNII / bNII</th>
                <th className="py-2.5 px-2 text-right">RII (x)</th>
                <th className="py-2.5 px-2 text-right">Emp/SH</th>
                <th className="py-2.5 px-2 text-right">Total (x)</th>
                <th className="py-2.5 px-2 text-right">GMP (₹)</th>
                <th className="py-2.5 px-2 text-right">GMP %</th>
                <th className="py-2.5 px-2 text-right">Est. List</th>
                <th className="py-2.5 px-2 text-right">Kostak / Sauda</th>
                <th className="py-2.5 px-2 min-w-[160px]">Last Verified (IST)</th>
                <th className="py-2.5 px-3 text-right sticky right-0 z-10 bg-[#0B0F19]">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {activeRows.map((ipo) => {
                const key = ipo.company.cin.toUpperCase();
                const d = drafts[key] || buildDraftFromIpo(ipo);
                const upper = ipo.issue.priceBandHigh || 0;
                const numGmp = Number(d.gmp) || 0;
                const estList = upper > 0 ? upper + numGmp : 0;
                const rowErr = rowErrorByCin[key];
                const isSelected = selectedIpo.company.cin.toUpperCase() === key;

                return (
                  <React.Fragment key={key}>
                    <tr
                      onClick={() => onSelectIpo(ipo)}
                      className={`transition-colors ${
                        isSelected ? 'bg-emerald-500/8' : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <td className={`py-2.5 px-3 font-sans sticky left-0 z-10 ${isSelected ? 'bg-[#122223]' : 'bg-[#111827]'}`}>
                        <div className="font-semibold text-white truncate max-w-[180px]">{ipo.company.name}</div>
                        <div className="text-[11px] font-mono text-slate-400">
                          <span
                            className={
                              ipo.issue.status === 'OPEN'
                                ? 'text-emerald-400'
                                : ipo.issue.status === 'UPCOMING'
                                ? 'text-amber-300'
                                : 'text-slate-400'
                            }
                          >
                            {ipo.issue.status}
                          </span>{' '}
                          · {upper > 0 ? `₹${upper}` : 'TBA'}
                        </div>
                      </td>

                      <td className="py-2 px-1.5">
                        <input
                          type="number"
                          step="0.01"
                          disabled={!canEdit}
                          value={d.qib}
                          onChange={(e) => updateRowField(ipo, 'qib', e.target.value)}
                          className="w-16 px-1.5 py-1 rounded bg-[#0B0F19] border border-slate-700 text-right text-white focus:border-emerald-500 focus:outline-none"
                        />
                      </td>
                      <td className="py-2 px-1.5">
                        <input
                          type="number"
                          step="0.01"
                          disabled={!canEdit}
                          value={d.nii}
                          onChange={(e) => updateRowField(ipo, 'nii', e.target.value)}
                          className="w-16 px-1.5 py-1 rounded bg-[#0B0F19] border border-slate-700 text-right text-white focus:border-emerald-500 focus:outline-none"
                        />
                      </td>
                      <td className="py-2 px-1.5">
                        <div className="flex items-center justify-end gap-1">
                          <input
                            type="number"
                            step="0.01"
                            disabled={!canEdit}
                            value={d.sNii}
                            onChange={(e) => updateRowField(ipo, 'sNii', e.target.value)}
                            title="sNII (₹2L–₹10L)"
                            className="w-12 px-1 py-1 rounded bg-[#0B0F19] border border-slate-700 text-right text-slate-200 focus:border-emerald-500 focus:outline-none"
                          />
                          <input
                            type="number"
                            step="0.01"
                            disabled={!canEdit}
                            value={d.bNii}
                            onChange={(e) => updateRowField(ipo, 'bNii', e.target.value)}
                            title="bNII (> ₹10L)"
                            className="w-12 px-1 py-1 rounded bg-[#0B0F19] border border-slate-700 text-right text-slate-200 focus:border-emerald-500 focus:outline-none"
                          />
                        </div>
                      </td>
                      <td className="py-2 px-1.5">
                        <input
                          type="number"
                          step="0.01"
                          disabled={!canEdit}
                          value={d.retail}
                          onChange={(e) => updateRowField(ipo, 'retail', e.target.value)}
                          className="w-16 px-1.5 py-1 rounded bg-[#0B0F19] border border-slate-700 text-right text-white focus:border-emerald-500 focus:outline-none"
                        />
                      </td>
                      <td className="py-2 px-1.5">
                        <input
                          type="number"
                          step="0.01"
                          disabled={!canEdit}
                          value={d.empSh}
                          onChange={(e) => updateRowField(ipo, 'empSh', e.target.value)}
                          className="w-14 px-1.5 py-1 rounded bg-[#0B0F19] border border-slate-700 text-right text-slate-200 focus:border-emerald-500 focus:outline-none"
                        />
                      </td>
                      <td className="py-2 px-1.5">
                        <input
                          type="number"
                          step="0.01"
                          disabled={!canEdit}
                          value={d.total}
                          onChange={(e) => updateRowField(ipo, 'total', e.target.value)}
                          className="w-16 px-1.5 py-1 rounded bg-[#0B0F19] border border-emerald-500/40 text-right font-bold text-emerald-300 focus:border-emerald-400 focus:outline-none"
                        />
                      </td>
                      <td className="py-2 px-1.5">
                        <input
                          type="number"
                          step="0.5"
                          disabled={!canEdit}
                          value={d.gmp}
                          onChange={(e) => updateRowField(ipo, 'gmp', e.target.value)}
                          className="w-16 px-1.5 py-1 rounded bg-[#0B0F19] border border-slate-700 text-right font-bold text-amber-300 focus:border-emerald-500 focus:outline-none"
                        />
                      </td>
                      <td className="py-2 px-1.5">
                        <input
                          type="number"
                          step="0.01"
                          disabled={!canEdit}
                          value={d.gmpPct}
                          onChange={(e) => updateRowField(ipo, 'gmpPct', e.target.value)}
                          className={`w-16 px-1.5 py-1 rounded bg-[#0B0F19] border text-right focus:outline-none ${
                            rowErr ? 'border-rose-500 text-rose-300' : 'border-slate-700 text-emerald-300'
                          }`}
                        />
                      </td>
                      <td className="py-2 px-2 text-right text-slate-200 font-semibold whitespace-nowrap">
                        {estList > 0 ? `₹${estList.toFixed(1)}` : 'TBA'}
                      </td>
                      <td className="py-2 px-1.5">
                        <div className="flex items-center justify-end gap-1">
                          <input
                            type="number"
                            disabled={!canEdit}
                            value={d.kostak}
                            onChange={(e) => updateRowField(ipo, 'kostak', e.target.value)}
                            title="Kostak Rate (₹)"
                            className="w-14 px-1 py-1 rounded bg-[#0B0F19] border border-slate-700 text-right text-slate-200"
                          />
                          <input
                            type="number"
                            disabled={!canEdit}
                            value={d.subjectToSauda}
                            onChange={(e) => updateRowField(ipo, 'subjectToSauda', e.target.value)}
                            title="Subject-to-Sauda (₹)"
                            className="w-14 px-1 py-1 rounded bg-[#0B0F19] border border-slate-700 text-right text-slate-200"
                          />
                        </div>
                      </td>
                      <td className="py-2 px-1.5">
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            disabled={!canEdit}
                            value={d.lastVerifiedIst}
                            onChange={(e) => updateRowField(ipo, 'lastVerifiedIst', e.target.value)}
                            className="w-36 px-1.5 py-1 rounded bg-[#0B0F19] border border-slate-700 text-[11px] text-slate-300"
                          />
                          {canEdit && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateRowField(ipo, 'lastVerifiedIst', formatCurrentISTTimestamp());
                              }}
                              title="Stamp current IST time"
                              className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                            >
                              <Clock className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className={`py-2 px-3 text-right sticky right-0 z-10 ${isSelected ? 'bg-[#122223]' : 'bg-[#111827]'}`}>
                        <button
                          type="button"
                          disabled={!canEdit || savingCin === key}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleSaveRow(ipo);
                          }}
                          className="px-2.5 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-sans font-semibold text-xs inline-flex items-center gap-1 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                        >
                          <Save className="h-3 w-3" />
                          {savingCin === key ? 'Saving' : 'Save'}
                        </button>
                      </td>
                    </tr>
                    {rowErr && (
                      <tr className="bg-rose-500/10">
                        <td colSpan={13} className="px-4 py-2 text-xs font-sans text-rose-300">
                          <span className="inline-flex items-center gap-1.5">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            {rowErr}
                          </span>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Anchor Book Editor for Selected IPO */}
      <section className="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div className="flex items-start sm:items-center gap-2 min-w-0">
            <Users className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-white">
                Anchor Book & 30d / 90d Lock-In Editor — {selectedIpo.company.name}
              </h3>
              <p className="text-xs text-slate-400">
                Manage institutional anchor allocations (SBI MF, HDFC MF, ADIA) and mandatory lock-in expiry dates
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={!canEdit || savingAnchors}
            onClick={() => void handleSaveAnchorBook()}
            className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            {savingAnchors ? 'Saving Book...' : 'Save Anchor Book'}
          </button>
        </div>

        {/* Add Anchor Form — properly labeled responsive grid so date pickers never clip */}
        {canEdit && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-[#0B0F19] p-3.5 rounded-lg border border-slate-800">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-[11px] text-slate-400 block">Anchor Investor Name</span>
              <input
                type="text"
                value={newAnchorName}
                onChange={(e) => setNewAnchorName(e.target.value)}
                placeholder="e.g. SBI Mutual Fund, ADIA, HDFC MF"
                className="w-full px-3 py-2 rounded-lg bg-[#111827] border border-slate-700 text-xs text-white focus:border-emerald-500 focus:outline-none"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-400 block">Category</span>
              <select
                value={newAnchorCategory}
                onChange={(e) => setNewAnchorCategory(e.target.value as AnchorInvestor['category'])}
                className="w-full px-2.5 py-2 rounded-lg bg-[#111827] border border-slate-700 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
              >
                <option value="Mutual Fund">Mutual Fund</option>
                <option value="FII / FPI">FII / FPI</option>
                <option value="AIF / Sovereign">AIF / Sovereign</option>
                <option value="Insurance">Insurance</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-400 block">Allocation (₹ Cr)</span>
              <input
                type="number"
                step="0.01"
                value={newAnchorAllocCr}
                onChange={(e) => setNewAnchorAllocCr(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#111827] border border-slate-700 text-xs font-mono text-white focus:border-emerald-500 focus:outline-none"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-400 block">Share Price (₹)</span>
              <input
                type="number"
                step="0.05"
                value={newAnchorPrice}
                onChange={(e) => setNewAnchorPrice(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#111827] border border-slate-700 text-xs font-mono text-white focus:border-emerald-500 focus:outline-none"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-400 block">30-Day Lock-In Expiry</span>
              <input
                type="date"
                value={newLock30}
                onChange={(e) => setNewLock30(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg bg-[#111827] border border-slate-700 text-xs font-mono text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-400 block">90-Day Lock-In Expiry</span>
              <input
                type="date"
                value={newLock90}
                onChange={(e) => setNewLock90(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg bg-[#111827] border border-slate-700 text-xs font-mono text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </label>
            <div className="flex items-end">
              <button
                type="button"
                onClick={handleAddAnchor}
                className="w-full px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-emerald-300 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Anchor
              </button>
            </div>
          </div>
        )}

        {/* Anchor List — Mobile Cards (< md) + Desktop Table (md+) */}
        {anchors.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">
            No anchor investors recorded yet for {selectedIpo.company.name}. Use the bar above to add anchor book entries.
          </p>
        ) : (
          <>
            <div className="md:hidden space-y-2.5">
              {anchors.map((a, idx) => (
                <div
                  key={`anchor-card-${a.name}-${idx}`}
                  className="rounded-lg border border-slate-800 bg-[#0B0F19] p-3.5 space-y-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-white truncate">{a.name}</div>
                      <div className="text-[11px] text-slate-400">{a.category}</div>
                    </div>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => setAnchors((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1.5 rounded text-rose-400 hover:bg-rose-500/15 cursor-pointer shrink-0"
                        aria-label={`Remove ${a.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/80 font-mono tabular-nums text-[11px]">
                    <div>
                      <span className="text-slate-400 block font-sans">Allocation</span>
                      <span className="text-emerald-300 font-semibold">₹{a.allocationAmountCr.toFixed(2)} Cr ({a.percentOfAnchorBook.toFixed(1)}%)</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block font-sans">Share Price</span>
                      <span className="text-slate-200">₹{a.allocationPrice.toFixed(2)}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block font-sans">30-Day Lock-In</span>
                      <span className="text-amber-300">
                        {a.lockIn30DayDate || shiftIsoDate(selectedIpo.issue.allotmentDate || selectedIpo.issue.biddingEndDate, 30) || 'TBA'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block font-sans">90-Day Lock-In</span>
                      <span className="text-slate-300">
                        {a.lockIn90DayDate || shiftIsoDate(selectedIpo.issue.allotmentDate || selectedIpo.issue.biddingEndDate, 90) || 'TBA'}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                <thead>
                  <tr className="bg-[#0B0F19] border-b border-slate-800 text-[11px] text-slate-400 font-sans">
                    <th className="py-2 px-3">Anchor Institution</th>
                    <th className="py-2 px-3">Category</th>
                    <th className="py-2 px-3 text-right">Allocation (₹ Cr)</th>
                    <th className="py-2 px-3 text-right">Price (₹)</th>
                    <th className="py-2 px-3 text-right">% Book</th>
                    <th className="py-2 px-3">30-Day Lock-In</th>
                    <th className="py-2 px-3">90-Day Lock-In</th>
                    {canEdit && <th className="py-2 px-3 text-right">Remove</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {anchors.map((a, idx) => (
                    <tr key={`${a.name}-${idx}`} className="hover:bg-slate-800/30">
                      <td className="py-2 px-3 font-sans font-medium text-white">{a.name}</td>
                      <td className="py-2 px-3 font-sans text-slate-300">{a.category}</td>
                      <td className="py-2 px-3 text-right text-emerald-300">₹{a.allocationAmountCr.toFixed(2)}</td>
                      <td className="py-2 px-3 text-right text-slate-200">₹{a.allocationPrice.toFixed(2)}</td>
                      <td className="py-2 px-3 text-right text-slate-300">{a.percentOfAnchorBook.toFixed(1)}%</td>
                      <td className="py-2 px-3 text-amber-300">
                        {a.lockIn30DayDate || shiftIsoDate(selectedIpo.issue.allotmentDate || selectedIpo.issue.biddingEndDate, 30) || 'TBA'}
                      </td>
                      <td className="py-2 px-3 text-slate-300">
                        {a.lockIn90DayDate || shiftIsoDate(selectedIpo.issue.allotmentDate || selectedIpo.issue.biddingEndDate, 90) || 'TBA'}
                      </td>
                      {canEdit && (
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => setAnchors((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-1 rounded text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                            aria-label={`Remove ${a.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
};
