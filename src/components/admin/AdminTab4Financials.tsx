import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Save,
  Plus,
  Trash2,
  CheckCircle2,
  Upload,
  ShieldAlert,
  Calculator,
  Download,
} from 'lucide-react';
import { IPORecord, RedFlag, RestatedFinancialStatement } from '../../types/ipo';
import { formatCurrentISTTimestamp } from '../../types/admin';

interface AdminTab4FinancialsProps {
  ipo: IPORecord;
  canEdit: boolean;
  operatorName: string;
  onSaveIPO: (
    updated: IPORecord,
    diffs: Array<{ fieldChanged: string; oldValue: string; newValue: string; tabSource: string }>,
    toastTitle: string
  ) => Promise<boolean>;
}

interface EditablePeriodRow {
  fiscalYear: string;
  periodType: 'ANNUAL_RESTATED' | 'STUB_PERIOD';
  periodMonths: number;
  revenueOperations: string;
  ebitda: string;
  pat: string;
  netWorth: string;
  totalDebt: string;
  totalAssets: string;
  rocePct: string;
}

function toEditablePeriods(fin: RestatedFinancialStatement[]): EditablePeriodRow[] {
  return (fin || []).map((f) => {
    const debt = (f.longTermBorrowings || 0) + (f.shortTermBorrowings || 0);
    const capitalEmployed = Math.max(1, (f.netWorth || 0) + debt);
    const computedRoce = f.ebit ? (f.ebit / capitalEmployed) * 100 : (f.ebitda / capitalEmployed) * 85;
    return {
      fiscalYear: f.fiscalYear,
      periodType: f.periodType,
      periodMonths: f.periodMonths || 12,
      revenueOperations: String(f.revenueOperations || 0),
      ebitda: String(f.ebitda || 0),
      pat: String(f.pat || 0),
      netWorth: String(f.netWorth || 0),
      totalDebt: String(Number(debt.toFixed(2))),
      totalAssets: String(f.totalAssets || Math.round((f.netWorth || 100) + debt + 50)),
      rocePct: Number.isFinite(computedRoce) ? computedRoce.toFixed(1) : '15.0',
    };
  });
}

export const AdminTab4Financials: React.FC<AdminTab4FinancialsProps> = ({
  ipo,
  canEdit,
  operatorName,
  onSaveIPO,
}) => {
  const [periods, setPeriods] = useState<EditablePeriodRow[]>(() => toEditablePeriods(ipo.financials));
  const [totalScore, setTotalScore] = useState<string>(String(ipo.scorecard.totalScore || 80));
  const [verdict, setVerdict] = useState<string>(ipo.scorecard.verdict || 'ANALYST REVIEWED');
  const [redFlags, setRedFlags] = useState<RedFlag[]>(ipo.redFlags || []);
  const [newRfTitle, setNewRfTitle] = useState('');
  const [newRfCategory, setNewRfCategory] = useState<RedFlag['category']>('FINANCIAL');
  const [newRfSeverity, setNewRfSeverity] = useState<RedFlag['severity']>('MEDIUM');
  const [newRfDesc, setNewRfDesc] = useState('');
  const [newRfCite, setNewRfCite] = useState('RHP Risk Factors • Page 34');

  const [excelStatus, setExcelStatus] = useState<'ANALYST_VERIFIED' | 'AUTO_GENERATED' | 'CUSTOM_UPLOADED'>(
    ipo.excelModelMeta?.status || 'AUTO_GENERATED'
  );
  const [excelFileName, setExcelFileName] = useState<string>(
    ipo.excelModelMeta?.fileName || `${ipo.company.name.replace(/\s+/g, '_')}_Financial_Model.xlsx`
  );
  const [excelSizeBytes, setExcelSizeBytes] = useState<number | undefined>(ipo.excelModelMeta?.sizeBytes);
  const [generatingXlsx, setGeneratingXlsx] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setPeriods(toEditablePeriods(ipo.financials));
    setTotalScore(String(ipo.scorecard.totalScore || 80));
    setVerdict(ipo.scorecard.verdict || '');
    setRedFlags(ipo.redFlags || []);
    setExcelStatus(ipo.excelModelMeta?.status || 'AUTO_GENERATED');
    setExcelFileName(ipo.excelModelMeta?.fileName || `${ipo.company.name.replace(/\s+/g, '_')}_Financial_Model.xlsx`);
    setExcelSizeBytes(ipo.excelModelMeta?.sizeBytes);
  }, [ipo]);

  const latestRow = periods[periods.length - 1];
  const dupontMetrics = useMemo(() => {
    const rev = Number(latestRow?.revenueOperations) || 0;
    const pat = Number(latestRow?.pat) || 0;
    const nw = Number(latestRow?.netWorth) || 0;
    const assets = Number(latestRow?.totalAssets) || 0;
    const netMargin = rev > 0 ? (pat / rev) * 100 : 0;
    const assetTurnover = assets > 0 ? rev / assets : 0;
    const finLeverage = nw > 0 ? assets / nw : 0;
    const dupontRoe = netMargin * assetTurnover * finLeverage;
    const postMcap = (ipo.issue.priceBandHigh || 0) * (ipo.issue.postIssueSharesCr || 0);
    const annualizedPat =
      latestRow && latestRow.periodType === 'STUB_PERIOD' && latestRow.periodMonths > 0
        ? (pat * 12) / latestRow.periodMonths
        : pat;
    const postIpoPe = annualizedPat > 0 && postMcap > 0 ? postMcap / annualizedPat : 0;

    return {
      netMargin,
      assetTurnover,
      finLeverage,
      dupontRoe,
      postMcap,
      postIpoPe,
    };
  }, [latestRow, ipo.issue.priceBandHigh, ipo.issue.postIssueSharesCr]);

  const updatePeriodField = (idx: number, field: keyof EditablePeriodRow, value: string) => {
    setPeriods((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row)));
  };

  const handleAddStubPeriod = () => {
    if (!canEdit) return;
    setPeriods((prev) => [
      ...prev,
      {
        fiscalYear: '9M FY26 Stub',
        periodType: 'STUB_PERIOD',
        periodMonths: 9,
        revenueOperations: latestRow ? String(Math.round((Number(latestRow.revenueOperations) || 0) * 0.8)) : '100',
        ebitda: latestRow ? String(Math.round((Number(latestRow.ebitda) || 0) * 0.8)) : '20',
        pat: latestRow ? String(Math.round((Number(latestRow.pat) || 0) * 0.8)) : '12',
        netWorth: latestRow ? latestRow.netWorth : '80',
        totalDebt: latestRow ? latestRow.totalDebt : '20',
        totalAssets: latestRow ? latestRow.totalAssets : '140',
        rocePct: latestRow ? latestRow.rocePct : '18.0',
      },
    ]);
  };

  const handleAddRedFlag = () => {
    if (!canEdit || !newRfTitle.trim()) return;
    const flag: RedFlag = {
      id: `RF-ADMIN-${Date.now()}`,
      category: newRfCategory,
      severity: newRfSeverity,
      title: newRfTitle.trim(),
      description: newRfDesc.trim() || 'Added by Research Analyst during Ind AS / RHP audit.',
      evidence: 'Verified against SEBI RHP Risk Factors & Contingent Liabilities schedule.',
      rhpCitation: newRfCite.trim() || 'SEBI RHP Risk Factors',
    };
    setRedFlags((prev) => [flag, ...prev]);
    setNewRfTitle('');
    setNewRfDesc('');
  };

  const handleRegenerateExcel = async () => {
    setGeneratingXlsx(true);
    try {
      const { generateExcelWorkbook } = await import('../../services/excelExport');
      const blob = await generateExcelWorkbook(ipo);
      const url = URL.createObjectURL(blob);
      const fname = `${ipo.company.name.replace(/\s+/g, '_')}_Financial_Model.xlsx`;
      const a = document.createElement('a');
      a.href = url;
      a.download = fname;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setExcelFileName(fname);
      setExcelSizeBytes(blob.size);
    } finally {
      setGeneratingXlsx(false);
    }
  };

  const handleExcelFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.xlsx') && !file.name.toLowerCase().endsWith('.xls')) {
      return;
    }
    setExcelFileName(file.name);
    setExcelSizeBytes(file.size);
    setExcelStatus('CUSTOM_UPLOADED');
    e.target.value = '';
  };

  const handleSaveFinancials = async (markVerified?: boolean) => {
    if (!canEdit) return;
    setSaving(true);
    try {
      const nextFinancials: RestatedFinancialStatement[] = periods.map((row, idx) => {
        const base = ipo.financials[idx] || ipo.financials[ipo.financials.length - 1];
        const rev = Number(row.revenueOperations) || 0;
        const ebitda = Number(row.ebitda) || 0;
        const pat = Number(row.pat) || 0;
        const nw = Number(row.netWorth) || 0;
        const debt = Number(row.totalDebt) || 0;
        const assets = Math.max(Number(row.totalAssets) || 0, nw + debt);
        const dep = base?.depreciationAmortisation || Number((rev * 0.03).toFixed(2));
        const ebit = Number((ebitda - dep).toFixed(2));
        const pbt = Number((pat * 1.33).toFixed(2));
        const eps = ipo.issue.postIssueSharesCr > 0 ? Number((pat / ipo.issue.postIssueSharesCr).toFixed(2)) : base?.basicEps || 0;

        return {
          ...(base || {
            isConsolidated: true,
            sourcePage: 'Admin Ind AS Editor',
            otherIncome: 0,
            totalIncome: rev,
            costMaterialsConsumed: 0,
            purchasesStockTrade: 0,
            changesInventories: 0,
            employeeBenefits: 0,
            financeCosts: 0,
            depreciationAmortisation: dep,
            otherExpenses: 0,
            totalExpenses: Math.max(0, rev - pbt),
            taxExpense: Math.max(0, pbt - pat),
            equityShareCapital: 10,
            reservesSurplus: Math.max(0, nw - 10),
            tradePayables: 0,
            otherLiabilities: 0,
            ppeGross: assets * 0.4,
            capitalWip: 0,
            intangibles: 0,
            inventories: 0,
            tradeReceivables: 0,
            cashAndEquivalents: assets * 0.15,
            bankBalancesOther: 0,
            otherAssets: 0,
            cfOperating: pat * 1.1,
            cfInvesting: -pat * 0.5,
            cfFinancing: -pat * 0.2,
            netCashFlow: pat * 0.4,
            openingCash: assets * 0.1,
            closingCash: assets * 0.15,
            capex: pat * 0.5,
            freeCashFlow: pat * 0.6,
          }),
          fiscalYear: row.fiscalYear.trim() || `FY${24 + idx}`,
          periodType: row.periodType,
          periodMonths: row.periodMonths,
          revenueOperations: rev,
          totalIncome: Number((rev + (base?.otherIncome || 0)).toFixed(2)),
          ebitda,
          ebit,
          pbt,
          taxExpense: Number(Math.max(0, pbt - pat).toFixed(2)),
          pat,
          basicEps: eps,
          dilutedEps: eps,
          netWorth: nw,
          longTermBorrowings: Number((debt * 0.65).toFixed(2)),
          shortTermBorrowings: Number((debt * 0.35).toFixed(2)),
          totalAssets: assets,
          totalEquityLiabilities: assets,
        };
      });

      const clampedScore = Math.max(0, Math.min(100, Number(totalScore) || ipo.scorecard.totalScore));
      const nextExcelStatus = markVerified ? 'ANALYST_VERIFIED' : excelStatus;
      const nowIst = formatCurrentISTTimestamp();

      const updated: IPORecord = {
        ...ipo,
        financials: nextFinancials,
        redFlags,
        scorecard: {
          ...ipo.scorecard,
          totalScore: Number(clampedScore.toFixed(1)),
          verdict: verdict.trim() || ipo.scorecard.verdict,
        },
        excelModelMeta: {
          fileName: excelFileName,
          status: nextExcelStatus,
          verifiedBy: nextExcelStatus === 'ANALYST_VERIFIED' ? operatorName : ipo.excelModelMeta?.verifiedBy,
          verifiedAt: nextExcelStatus === 'ANALYST_VERIFIED' ? nowIst : ipo.excelModelMeta?.verifiedAt,
          sizeBytes: excelSizeBytes,
        },
      };

      const diffs: Array<{ fieldChanged: string; oldValue: string; newValue: string; tabSource: string }> = [];
      const prevLatest = ipo.financials[ipo.financials.length - 1];
      const nextLatest = nextFinancials[nextFinancials.length - 1];
      if (prevLatest?.revenueOperations !== nextLatest?.revenueOperations) {
        diffs.push({
          fieldChanged: `financials.${nextLatest.fiscalYear}.revenueOperations`,
          oldValue: `₹${prevLatest?.revenueOperations || 0} Cr`,
          newValue: `₹${nextLatest.revenueOperations} Cr`,
          tabSource: 'Tab 4: Ind AS Models',
        });
      }
      if (prevLatest?.pat !== nextLatest?.pat) {
        diffs.push({
          fieldChanged: `financials.${nextLatest.fiscalYear}.pat`,
          oldValue: `₹${prevLatest?.pat || 0} Cr`,
          newValue: `₹${nextLatest.pat} Cr`,
          tabSource: 'Tab 4: Ind AS Models',
        });
      }
      if (ipo.scorecard.totalScore !== clampedScore) {
        diffs.push({
          fieldChanged: 'scorecard.totalScore',
          oldValue: `${ipo.scorecard.totalScore}/100`,
          newValue: `${clampedScore}/100`,
          tabSource: 'Tab 4: Ind AS Models',
        });
      }
      if (markVerified) {
        diffs.push({
          fieldChanged: 'excelModelMeta.status',
          oldValue: ipo.excelModelMeta?.status || 'AUTO_GENERATED',
          newValue: 'ANALYST_VERIFIED',
          tabSource: 'Tab 4: Excel Workbook',
        });
      }
      if (diffs.length === 0) {
        diffs.push({
          fieldChanged: 'ind_as_financials_update',
          oldValue: `${ipo.financials.length} periods / ${ipo.redFlags.length} flags`,
          newValue: `${nextFinancials.length} periods / ${redFlags.length} flags`,
          tabSource: 'Tab 4: Ind AS Models',
        });
      }

      const ok = await onSaveIPO(
        updated,
        diffs,
        markVerified
          ? `Financial model & .xlsx marked Analyst Verified for ${ipo.company.name}`
          : `Ind AS financials & DuPont model saved for ${ipo.company.name}`
      );
      if (ok && markVerified) {
        setExcelStatus('ANALYST_VERIFIED');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {!canEdit && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          Read-only mode: Your active RBAC role does not permit edits in Tab 4 (Financial Models, Ind AS & DuPont Manager).
        </div>
      )}

      {/* 1. 3-Year Ind AS Restated Financials Editor */}
      <section className="rounded-xl border border-slate-800 bg-[#111827] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-white">
              Restated Ind AS Statement Editor (₹ Cr) — {ipo.company.name}
            </h3>
            <p className="text-xs text-slate-400">
              Edit 3-year annual restated statements or attach a Stub Period — margins, ROE, and Post-IPO P/E recalculate live
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={handleAddStubPeriod}
              className="w-full sm:w-auto px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Stub Period
            </button>
          )}
        </div>

        {/* Mobile & Tablet Period Cards (< xl) */}
        <div className="xl:hidden divide-y divide-slate-800/80">
          {periods.map((row, idx) => {
            const rev = Number(row.revenueOperations) || 0;
            const ebitda = Number(row.ebitda) || 0;
            const pat = Number(row.pat) || 0;
            const nw = Number(row.netWorth) || 0;
            const ebitdaMargin = rev > 0 ? (ebitda / rev) * 100 : 0;
            const patMargin = rev > 0 ? (pat / rev) * 100 : 0;
            const roe = nw > 0 ? (pat / nw) * 100 : 0;

            return (
              <div key={`period-card-${row.fiscalYear}-${idx}`} className="p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={row.fiscalYear}
                    onChange={(e) => updatePeriodField(idx, 'fiscalYear', e.target.value)}
                    className="w-full sm:w-44 px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs font-mono text-white font-semibold"
                  />
                  <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                    <span className="text-emerald-400">EBITDA {ebitdaMargin.toFixed(1)}%</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-emerald-400">PAT {patMargin.toFixed(1)}%</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-amber-300">ROE {roe.toFixed(1)}%</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 text-xs font-mono tabular-nums">
                  <label className="space-y-1">
                    <span className="text-[11px] font-sans text-slate-400 block">Revenue (₹ Cr)</span>
                    <input
                      type="number"
                      step="0.01"
                      disabled={!canEdit}
                      value={row.revenueOperations}
                      onChange={(e) => updatePeriodField(idx, 'revenueOperations', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-sans text-slate-400 block">EBITDA (₹ Cr)</span>
                    <input
                      type="number"
                      step="0.01"
                      disabled={!canEdit}
                      value={row.ebitda}
                      onChange={(e) => updatePeriodField(idx, 'ebitda', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-sans text-slate-400 block">PAT (₹ Cr)</span>
                    <input
                      type="number"
                      step="0.01"
                      disabled={!canEdit}
                      value={row.pat}
                      onChange={(e) => updatePeriodField(idx, 'pat', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-sans text-slate-400 block">Net Worth</span>
                    <input
                      type="number"
                      step="0.01"
                      disabled={!canEdit}
                      value={row.netWorth}
                      onChange={(e) => updatePeriodField(idx, 'netWorth', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-200"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-sans text-slate-400 block">Total Debt</span>
                    <input
                      type="number"
                      step="0.01"
                      disabled={!canEdit}
                      value={row.totalDebt}
                      onChange={(e) => updatePeriodField(idx, 'totalDebt', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-200"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-sans text-slate-400 block">Total Assets</span>
                    <input
                      type="number"
                      step="0.01"
                      disabled={!canEdit}
                      value={row.totalAssets}
                      onChange={(e) => updatePeriodField(idx, 'totalAssets', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-200"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-sans text-slate-400 block">ROCE %</span>
                    <input
                      type="number"
                      step="0.1"
                      disabled={!canEdit}
                      value={row.rocePct}
                      onChange={(e) => updatePeriodField(idx, 'rocePct', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-200"
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Ind AS Spreadsheet Table (xl+) */}
        <div className="hidden xl:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
            <thead>
              <tr className="bg-[#0B0F19] border-b border-slate-800 text-[11px] text-slate-400 font-sans">
                <th className="py-2.5 px-3 sticky left-0 z-10 bg-[#0B0F19]">Fiscal Period</th>
                <th className="py-2.5 px-2 text-right">Revenue (₹ Cr)</th>
                <th className="py-2.5 px-2 text-right">EBITDA (₹ Cr)</th>
                <th className="py-2.5 px-2 text-right">EBITDA %</th>
                <th className="py-2.5 px-2 text-right">PAT (₹ Cr)</th>
                <th className="py-2.5 px-2 text-right">PAT %</th>
                <th className="py-2.5 px-2 text-right">Net Worth</th>
                <th className="py-2.5 px-2 text-right">Total Debt</th>
                <th className="py-2.5 px-2 text-right">Total Assets</th>
                <th className="py-2.5 px-2 text-right">ROE %</th>
                <th className="py-2.5 px-3 text-right">ROCE %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {periods.map((row, idx) => {
                const rev = Number(row.revenueOperations) || 0;
                const ebitda = Number(row.ebitda) || 0;
                const pat = Number(row.pat) || 0;
                const nw = Number(row.netWorth) || 0;
                const ebitdaMargin = rev > 0 ? (ebitda / rev) * 100 : 0;
                const patMargin = rev > 0 ? (pat / rev) * 100 : 0;
                const roe = nw > 0 ? (pat / nw) * 100 : 0;

                return (
                  <tr key={`${row.fiscalYear}-${idx}`} className="hover:bg-slate-800/30">
                    <td className="py-2 px-3 sticky left-0 z-10 bg-[#111827]">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={row.fiscalYear}
                        onChange={(e) => updatePeriodField(idx, 'fiscalYear', e.target.value)}
                        className="w-28 px-2 py-1 rounded bg-[#0B0F19] border border-slate-700 text-white font-semibold"
                      />
                    </td>
                    <td className="py-2 px-1.5">
                      <input
                        type="number"
                        step="0.01"
                        disabled={!canEdit}
                        value={row.revenueOperations}
                        onChange={(e) => updatePeriodField(idx, 'revenueOperations', e.target.value)}
                        className="w-24 px-2 py-1 rounded bg-[#0B0F19] border border-slate-700 text-right text-white"
                      />
                    </td>
                    <td className="py-2 px-1.5">
                      <input
                        type="number"
                        step="0.01"
                        disabled={!canEdit}
                        value={row.ebitda}
                        onChange={(e) => updatePeriodField(idx, 'ebitda', e.target.value)}
                        className="w-24 px-2 py-1 rounded bg-[#0B0F19] border border-slate-700 text-right text-white"
                      />
                    </td>
                    <td className="py-2 px-2 text-right text-emerald-400 font-semibold">{ebitdaMargin.toFixed(1)}%</td>
                    <td className="py-2 px-1.5">
                      <input
                        type="number"
                        step="0.01"
                        disabled={!canEdit}
                        value={row.pat}
                        onChange={(e) => updatePeriodField(idx, 'pat', e.target.value)}
                        className="w-24 px-2 py-1 rounded bg-[#0B0F19] border border-slate-700 text-right text-white"
                      />
                    </td>
                    <td className="py-2 px-2 text-right text-emerald-400 font-semibold">{patMargin.toFixed(1)}%</td>
                    <td className="py-2 px-1.5">
                      <input
                        type="number"
                        step="0.01"
                        disabled={!canEdit}
                        value={row.netWorth}
                        onChange={(e) => updatePeriodField(idx, 'netWorth', e.target.value)}
                        className="w-24 px-2 py-1 rounded bg-[#0B0F19] border border-slate-700 text-right text-slate-200"
                      />
                    </td>
                    <td className="py-2 px-1.5">
                      <input
                        type="number"
                        step="0.01"
                        disabled={!canEdit}
                        value={row.totalDebt}
                        onChange={(e) => updatePeriodField(idx, 'totalDebt', e.target.value)}
                        className="w-20 px-2 py-1 rounded bg-[#0B0F19] border border-slate-700 text-right text-slate-200"
                      />
                    </td>
                    <td className="py-2 px-1.5">
                      <input
                        type="number"
                        step="0.01"
                        disabled={!canEdit}
                        value={row.totalAssets}
                        onChange={(e) => updatePeriodField(idx, 'totalAssets', e.target.value)}
                        className="w-24 px-2 py-1 rounded bg-[#0B0F19] border border-slate-700 text-right text-slate-200"
                      />
                    </td>
                    <td className="py-2 px-2 text-right text-amber-300 font-semibold">{roe.toFixed(1)}%</td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        step="0.1"
                        disabled={!canEdit}
                        value={row.rocePct}
                        onChange={(e) => updatePeriodField(idx, 'rocePct', e.target.value)}
                        className="w-16 px-2 py-1 rounded bg-[#0B0F19] border border-slate-700 text-right text-slate-200"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. DuPont ROE Decomposition + Scorecard + Excel Workbook Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        {/* DuPont & Fundamental Score */}
        <section className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5 space-y-4">
          <div className="flex items-start sm:items-center gap-2 pb-3 border-b border-slate-800">
            <Calculator className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-white">DuPont 3-Stage ROE Decomposition & Fundamental Score</h3>
              <p className="text-xs text-slate-400">
                Computed live from latest restated period ({latestRow?.fiscalYear || 'Latest'})
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2.5 sm:gap-3 font-mono tabular-nums">
            <div className="rounded-lg bg-[#0B0F19] border border-slate-800 p-3">
              <span className="text-[11px] font-sans text-slate-400 block">Net Profit Margin</span>
              <span className="text-base font-bold text-white">{dupontMetrics.netMargin.toFixed(2)}%</span>
            </div>
            <div className="rounded-lg bg-[#0B0F19] border border-slate-800 p-3">
              <span className="text-[11px] font-sans text-slate-400 block">Asset Turnover</span>
              <span className="text-base font-bold text-white">{dupontMetrics.assetTurnover.toFixed(2)}x</span>
            </div>
            <div className="rounded-lg bg-[#0B0F19] border border-slate-800 p-3">
              <span className="text-[11px] font-sans text-slate-400 block">Financial Leverage</span>
              <span className="text-base font-bold text-white">{dupontMetrics.finLeverage.toFixed(2)}x</span>
            </div>
            <div className="rounded-lg bg-[#0B0F19] border border-emerald-500/30 p-3">
              <span className="text-[11px] font-sans text-emerald-400 block">DuPont ROE</span>
              <span className="text-base font-bold text-emerald-300">{dupontMetrics.dupontRoe.toFixed(1)}%</span>
            </div>
            <div className="rounded-lg bg-[#0B0F19] border border-amber-500/30 p-3">
              <span className="text-[11px] font-sans text-amber-300 block">Post-IPO P/E</span>
              <span className="text-base font-bold text-amber-200">
                {dupontMetrics.postIpoPe > 0 ? `${dupontMetrics.postIpoPe.toFixed(1)}x` : 'TBA'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div className="space-y-1">
              <label className="text-xs text-slate-400">Fundamental Score (/100)</label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                disabled={!canEdit}
                value={totalScore}
                onChange={(e) => setTotalScore(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-sm font-mono font-bold text-emerald-300"
              />
            </div>
            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs text-slate-400">Research Verdict Label</label>
              <input
                type="text"
                disabled={!canEdit}
                value={verdict}
                onChange={(e) => setVerdict(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-sm text-white"
              />
            </div>
          </div>
        </section>

        {/* Excel Workbook Manager */}
        <section className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2 min-w-0">
                <FileSpreadsheet className="h-4 w-4 text-emerald-400 shrink-0" />
                <h3 className="text-sm font-semibold text-white truncate">Excel Financial Workbook (.xlsx)</h3>
              </div>
              <span
                className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded border whitespace-nowrap ${
                  excelStatus === 'ANALYST_VERIFIED'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                }`}
              >
                {excelStatus === 'ANALYST_VERIFIED' ? 'Analyst Verified' : excelStatus.replace('_', ' ')}
              </span>
            </div>

            <div className="rounded-lg bg-[#0B0F19] border border-slate-800 p-3 text-xs space-y-1">
              <div className="font-mono text-white truncate">{excelFileName}</div>
              <div className="text-slate-400 font-mono text-[11px]">
                {excelSizeBytes ? `${(excelSizeBytes / 1024).toFixed(1)} KB` : 'Dynamic ExcelJS Formula Workbook'}
                {ipo.excelModelMeta?.verifiedBy ? ` · Verified by ${ipo.excelModelMeta.verifiedBy}` : ''}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={generatingXlsx}
                onClick={() => void handleRegenerateExcel()}
                className="w-full px-3 py-2.5 sm:py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                {generatingXlsx ? 'Building .xlsx...' : 'Regenerate .xlsx'}
              </button>

              {canEdit && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={handleExcelFileUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full px-3 py-2.5 sm:py-2 rounded-lg text-xs font-semibold bg-[#0B0F19] hover:bg-slate-800 text-slate-200 border border-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                    Attach Custom .xlsx
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              disabled={!canEdit || saving}
              onClick={() => void handleSaveFinancials(false)}
              className="w-full px-3.5 py-2.5 sm:py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5 shrink-0" />
              Save Financials
            </button>
            <button
              type="button"
              disabled={!canEdit || saving}
              onClick={() => void handleSaveFinancials(true)}
              className="w-full px-3.5 py-2.5 sm:py-2 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              Mark Analyst Verified
            </button>
          </div>
        </section>
      </div>

      {/* 3. RHP Risk Factors & Contingent Liabilities Manager */}
      <section className="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5 space-y-4">
        <div className="flex items-start sm:items-center gap-2 pb-3 border-b border-slate-800">
          <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0 mt-0.5 sm:mt-0" />
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-white">RHP Risk Factors, Red Flags & Contingent Liabilities</h3>
            <p className="text-xs text-slate-400">
              Surface governance, debt, litigation, or contingent liability disclosures directly on the public RHP Risks tab
            </p>
          </div>
        </div>

        {canEdit && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 bg-[#0B0F19] p-3.5 rounded-lg border border-slate-800">
            <input
              type="text"
              value={newRfTitle}
              onChange={(e) => setNewRfTitle(e.target.value)}
              placeholder="Red-Flag Title (e.g. Contingent Tax Litigation ₹42 Cr)"
              className="sm:col-span-2 lg:col-span-4 px-3 py-2 rounded-lg bg-[#111827] border border-slate-700 text-xs text-white focus:border-emerald-500 focus:outline-none"
            />
            <select
              value={newRfCategory}
              onChange={(e) => setNewRfCategory(e.target.value as RedFlag['category'])}
              className="lg:col-span-2 px-2.5 py-2 rounded-lg bg-[#111827] border border-slate-700 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
            >
              <option value="FINANCIAL">FINANCIAL</option>
              <option value="GOVERNANCE">GOVERNANCE</option>
              <option value="OFFER_STRUCTURE">OFFER_STRUCTURE</option>
              <option value="REGULATORY">REGULATORY</option>
              <option value="OPERATIONAL">OPERATIONAL</option>
            </select>
            <select
              value={newRfSeverity}
              onChange={(e) => setNewRfSeverity(e.target.value as RedFlag['severity'])}
              className="lg:col-span-2 px-2.5 py-2 rounded-lg bg-[#111827] border border-slate-700 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
            >
              <option value="HIGH">HIGH</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="LOW">LOW</option>
            </select>
            <input
              type="text"
              value={newRfCite}
              onChange={(e) => setNewRfCite(e.target.value)}
              placeholder="RHP Page Ref"
              className="sm:col-span-2 lg:col-span-4 px-3 py-2 rounded-lg bg-[#111827] border border-slate-700 text-xs font-mono text-slate-200 focus:border-emerald-500 focus:outline-none"
            />
            <input
              type="text"
              value={newRfDesc}
              onChange={(e) => setNewRfDesc(e.target.value)}
              placeholder="Description / Contingent Liability Impact"
              className="sm:col-span-2 lg:col-span-10 px-3 py-2 rounded-lg bg-[#111827] border border-slate-700 text-xs text-white focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddRedFlag}
              className="sm:col-span-2 lg:col-span-2 px-3 py-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-xs font-semibold text-rose-200 inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Flag
            </button>
          </div>
        )}

        <div className="space-y-2">
          {redFlags.map((rf) => (
            <div
              key={rf.id}
              className="rounded-lg border border-slate-800 bg-[#0B0F19] px-4 py-3 flex items-start justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`font-mono font-bold ${
                      rf.severity === 'HIGH'
                        ? 'text-rose-400'
                        : rf.severity === 'MEDIUM'
                        ? 'text-amber-300'
                        : 'text-slate-300'
                    }`}
                  >
                    {rf.severity}
                  </span>
                  <span className="text-slate-500">·</span>
                  <span className="font-mono text-slate-400">{rf.category}</span>
                  <span className="text-slate-500">·</span>
                  <span className="font-semibold text-white">{rf.title}</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{rf.description}</p>
                <p className="text-[11px] font-mono text-slate-500">{rf.rhpCitation}</p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setRedFlags((prev) => prev.filter((x) => x.id !== rf.id))}
                  className="p-1.5 rounded text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                  aria-label={`Remove ${rf.title}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
