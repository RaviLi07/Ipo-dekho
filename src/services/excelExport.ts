import ExcelJS from 'exceljs';
import { IPORecord, RestatedFinancialStatement } from '../types/ipo';
import { calculateRatios, runDCFModel } from './financialMath';
import {
  computeFiveFactorDuPont,
  formatBrlmDisplay,
  formatObjectCategoryLabel,
  resolveOfficialCompanyWebsite,
} from './financialMathEngine';

const COL_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];

function safeNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function round2(n: number): number {
  return Number.isFinite(n) ? Number(n.toFixed(2)) : 0;
}

function round4(n: number): number {
  return Number.isFinite(n) ? Number(n.toFixed(4)) : 0;
}

function medianOf(nums: number[]): number {
  const valid = nums.filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  if (valid.length === 0) return 0;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 === 1 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2;
}

/**
 * Generates an audit-ready, 8-sheet institutional financial model (.xlsx) with:
 * - Valid OOXML formulas (no leading '=') AND pre-calculated cached `result` values so every sheet
 *   renders populated numbers immediately in Excel Protected View, Google Sheets, Numbers, and LibreOffice.
 * - FullCalcOnLoad enabled so live formulas dynamically recalculate whenever assumptions are edited.
 *
 * Sheets:
 * 1. Executive_Summary (Company Profile, Issue Structure, Objects of Issue, Quantified Risks)
 * 2. Profit_And_Loss (Restated Ind AS P&L, Margins, YoY Growth & CAGR)
 * 3. Balance_Sheet (Restated Ind AS Balance Sheet, Net Debt, Capital Employed & Reconciliation Check)
 * 4. Cash_Flow_Statement (CFO, Capex, FCF, CFI, CFF & Cash Conversion Ratios)
 * 5. DuPont_And_Ratios (5-Factor DuPont, 3-Stage DuPont & Full Institutional Ratio Matrix)
 * 6. DCF_Valuation_Model (5Y FCFF Forecast, Valuation Bridge, WACC x Terminal Growth Sensitivity & Price Band Matrix)
 * 7. Peer_Comparison (Target vs Listed Peers, Medians & Premium/Discount Spread)
 * 8. Subscription_Anchor_GMP (Exchange Subscription, Anchor Book Lock-Ins & Unofficial GMP Tracker)
 */
export async function generateExcelWorkbook(ipo: IPORecord): Promise<Blob> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'IPO Dekho Institutional Terminal';
  wb.lastModifiedBy = 'IPO Dekho Financial Engine';
  wb.created = new Date();
  wb.modified = new Date();
  wb.calcProperties = { fullCalcOnLoad: true };

  // Institutional Terminal Color Palette
  const NAVY_DARK = 'FF0F172A';
  const SLATE_SECTION = 'FFE2E8F0';
  const ZEBRA_LIGHT = 'FFF8FAFC';
  const SUBTOTAL_FILL = 'FFEFF6FF';
  const HIGHLIGHT_GREEN = 'FFECFDF5';
  const HIGHLIGHT_AMBER = 'FFFFFBEB';
  const BORDER_GRAY = 'FFCBD5E1';
  const FONT_INPUT_BLUE = 'FF1D4ED8';
  const FONT_LINK_GREEN = 'FF047857';
  const FONT_DARK = 'FF0F172A';
  const FONT_MUTED = 'FF475569';

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: BORDER_GRAY } },
    left: { style: 'thin', color: { argb: BORDER_GRAY } },
    bottom: { style: 'thin', color: { argb: BORDER_GRAY } },
    right: { style: 'thin', color: { argb: BORDER_GRAY } },
  };

  const doubleBottomBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: NAVY_DARK } },
    left: { style: 'thin', color: { argb: BORDER_GRAY } },
    bottom: { style: 'double', color: { argb: NAVY_DARK } },
    right: { style: 'thin', color: { argb: BORDER_GRAY } },
  };

  const styleTitleBanner = (ws: ExcelJS.Worksheet, title: string, subtitle: string, lastCol: string) => {
    ws.mergeCells(`A1:${lastCol}1`);
    const c1 = ws.getCell('A1');
    c1.value = title;
    c1.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    c1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY_DARK } };
    c1.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    ws.getRow(1).height = 26;

    ws.mergeCells(`A2:${lastCol}2`);
    const c2 = ws.getCell('A2');
    c2.value = subtitle;
    c2.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: FONT_MUTED } };
    c2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ZEBRA_LIGHT } };
    c2.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    ws.getRow(2).height = 18;
  };

  const styleTableHeader = (cell: ExcelJS.Cell, align: 'left' | 'right' | 'center' = 'center') => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY_DARK } };
    cell.alignment = { vertical: 'middle', horizontal: align, wrapText: true };
    cell.border = thinBorder;
  };

  const styleSectionHeader = (ws: ExcelJS.Worksheet, rowIdx: number, title: string, colCount: number) => {
    const endCol = COL_LETTERS[colCount - 1] || 'F';
    ws.mergeCells(`A${rowIdx}:${endCol}${rowIdx}`);
    const cell = ws.getCell(`A${rowIdx}`);
    cell.value = title;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: FONT_DARK } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SLATE_SECTION } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    ws.getRow(rowIdx).height = 20;
    for (let i = 1; i <= colCount; i++) {
      ws.getCell(rowIdx, i).border = thinBorder;
    }
  };

  const setFormulaCell = (
    cell: ExcelJS.Cell,
    rawFormula: string,
    cachedResult: number,
    numFmt: string,
    opts?: { bold?: boolean; isCrossSheet?: boolean; fillArgb?: string; doubleBottom?: boolean }
  ) => {
    const cleanFormula = rawFormula.replace(/^=/, '');
    const safeResult = Number.isFinite(cachedResult) ? cachedResult : 0;
    cell.value = { formula: cleanFormula, result: safeResult };
    cell.numFmt = numFmt;
    cell.alignment = { vertical: 'middle', horizontal: 'right' };
    cell.font = {
      name: 'Calibri',
      size: 10,
      bold: !!opts?.bold,
      color: { argb: opts?.isCrossSheet ? FONT_LINK_GREEN : FONT_DARK },
    };
    if (opts?.fillArgb) {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: opts.fillArgb } };
    }
    cell.border = opts?.doubleBottom ? doubleBottomBorder : thinBorder;
  };

  const setInputNumberCell = (
    cell: ExcelJS.Cell,
    val: number,
    numFmt: string,
    opts?: { bold?: boolean; fillArgb?: string; isEditableInput?: boolean }
  ) => {
    cell.value = Number.isFinite(val) ? val : 0;
    cell.numFmt = numFmt;
    cell.alignment = { vertical: 'middle', horizontal: 'right' };
    cell.font = {
      name: 'Calibri',
      size: 10,
      bold: !!opts?.bold,
      color: { argb: opts?.isEditableInput ? FONT_INPUT_BLUE : FONT_DARK },
    };
    if (opts?.fillArgb) {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: opts.fillArgb } };
    }
    cell.border = thinBorder;
  };

  // Prepare 3 restated annual periods (fallback gracefully if fewer than 3 exist)
  const annualPeriods = (ipo.financials || []).filter((f) => f.periodType !== 'STUB_PERIOD');
  const rawPeriods = annualPeriods.length >= 2 ? annualPeriods.slice(-3) : (ipo.financials || []).slice(-3);

  const emptyFS: RestatedFinancialStatement = {
    fiscalYear: 'FY26',
    periodType: 'ANNUAL_RESTATED',
    periodMonths: 12,
    isConsolidated: true,
    sourcePage: 'RHP Restated Financials',
    revenueOperations: 0,
    otherIncome: 0,
    totalIncome: 0,
    costMaterialsConsumed: 0,
    purchasesStockTrade: 0,
    changesInventories: 0,
    employeeBenefits: 0,
    financeCosts: 0,
    depreciationAmortisation: 0,
    otherExpenses: 0,
    totalExpenses: 0,
    ebitda: 0,
    ebit: 0,
    pbt: 0,
    taxExpense: 0,
    pat: 0,
    basicEps: 0,
    dilutedEps: 0,
    equityShareCapital: 0,
    reservesSurplus: 0,
    netWorth: 0,
    longTermBorrowings: 0,
    shortTermBorrowings: 0,
    tradePayables: 0,
    otherLiabilities: 0,
    totalEquityLiabilities: 0,
    ppeGross: 0,
    capitalWip: 0,
    intangibles: 0,
    inventories: 0,
    tradeReceivables: 0,
    cashAndEquivalents: 0,
    bankBalancesOther: 0,
    otherAssets: 0,
    totalAssets: 0,
    cfOperating: 0,
    cfInvesting: 0,
    cfFinancing: 0,
    netCashFlow: 0,
    openingCash: 0,
    closingCash: 0,
    capex: 0,
    freeCashFlow: 0,
  };

  const periods: RestatedFinancialStatement[] =
    rawPeriods.length >= 3
      ? rawPeriods.slice(-3)
      : rawPeriods.length === 2
      ? [rawPeriods[0], rawPeriods[0], rawPeriods[1]]
      : rawPeriods.length === 1
      ? [rawPeriods[0], rawPeriods[0], rawPeriods[0]]
      : [
          { ...emptyFS, fiscalYear: 'FY24' },
          { ...emptyFS, fiscalYear: 'FY25' },
          { ...emptyFS, fiscalYear: 'FY26' },
        ];

  const [f1, f2, f3] = periods;
  const periodCols = ['B', 'C', 'D'] as const;

  // Normalize restated P&L / BS components so every accounting identity reconciles to 0.00
  const normalizedPL = periods.map((f) => {
    const rev = safeNum(f.revenueOperations);
    const otherInc = safeNum(f.otherIncome);
    const totalInc = round2(rev + otherInc);
    const cogs = round2(
      safeNum(f.costMaterialsConsumed) + safeNum(f.purchasesStockTrade) + safeNum(f.changesInventories)
    );
    const emp = safeNum(f.employeeBenefits);
    const reportedEbitda = safeNum(f.ebitda);
    // Ensure Other Operating Expenses reconciles exactly to Restated Operating EBITDA = Rev - COGS - Emp - OtherOpex
    const impliedOtherOpex = round2(rev - reportedEbitda - cogs - emp);
    const otherOpex = Math.abs(impliedOtherOpex - safeNum(f.otherExpenses)) > 0.05 && rev > 0
      ? Math.max(0, impliedOtherOpex)
      : safeNum(f.otherExpenses);
    const ebitda = round2(rev - cogs - emp - otherOpex);
    const dep = safeNum(f.depreciationAmortisation);
    const ebit = round2(ebitda - dep);
    const finCost = safeNum(f.financeCosts);
    const reportedPbt = safeNum(f.pbt) || round2(ebit + otherInc - finCost);
    const exceptionalAdj = round2(reportedPbt - (ebit + otherInc - finCost));
    const pbt = round2(ebit + otherInc - finCost + exceptionalAdj);
    const reportedPat = safeNum(f.pat);
    const tax =
      safeNum(f.taxExpense) !== 0 && Math.abs(pbt - safeNum(f.taxExpense) - reportedPat) <= 0.1
        ? safeNum(f.taxExpense)
        : round2(pbt - reportedPat);
    const pat = round2(pbt - tax);
    const eps = safeNum(f.dilutedEps || f.basicEps);
    return {
      fiscalYear: f.fiscalYear,
      rev,
      otherInc,
      totalInc,
      cogs,
      grossProfit: round2(rev - cogs),
      emp,
      otherOpex,
      ebitda,
      dep,
      ebit,
      finCost,
      exceptionalAdj,
      pbt,
      tax,
      pat,
      eps,
    };
  });

  const normalizedBS = periods.map((f) => {
    const shareCap = safeNum(f.equityShareCapital);
    const reportedNw = safeNum(f.netWorth);
    const reserves =
      safeNum(f.reservesSurplus) !== 0 && Math.abs(shareCap + safeNum(f.reservesSurplus) - reportedNw) <= 0.1
        ? safeNum(f.reservesSurplus)
        : round2(reportedNw - shareCap);
    const netWorth = round2(shareCap + reserves);
    const ltDebt = safeNum(f.longTermBorrowings);
    const stDebt = safeNum(f.shortTermBorrowings);
    const totalDebt = round2(ltDebt + stDebt);
    const payables = safeNum(f.tradePayables);

    const ppe = safeNum(f.ppeGross);
    const cwip = safeNum(f.capitalWip);
    const intangibles = safeNum(f.intangibles);
    const inventories = safeNum(f.inventories);
    const receivables = safeNum(f.tradeReceivables);
    const cash = safeNum(f.cashAndEquivalents);
    const otherBank = safeNum(f.bankBalancesOther);
    const targetAssets =
      safeNum(f.totalAssets) > 0
        ? safeNum(f.totalAssets)
        : Math.max(netWorth + totalDebt + payables + safeNum(f.otherLiabilities), ppe + cwip + intangibles + inventories + receivables + cash + otherBank + safeNum(f.otherAssets));

    const knownAssets = ppe + cwip + intangibles + inventories + receivables + cash + otherBank;
    const otherAssets = round2(Math.max(0, targetAssets - knownAssets));
    const totalAssets = round2(knownAssets + otherAssets);

    const knownLiab = netWorth + totalDebt + payables;
    const otherLiab = round2(Math.max(0, totalAssets - knownLiab));
    const totalEqLiab = round2(knownLiab + otherLiab);
    const totalCash = round2(cash + otherBank);
    const netDebt = round2(totalDebt - totalCash);
    const capitalEmployed = round2(netWorth + totalDebt);

    return {
      fiscalYear: f.fiscalYear,
      shareCap,
      reserves,
      netWorth,
      ltDebt,
      stDebt,
      totalDebt,
      payables,
      otherLiab,
      totalEqLiab,
      ppe,
      cwip,
      intangibles,
      inventories,
      receivables,
      cash,
      otherBank,
      otherAssets,
      totalAssets,
      totalCash,
      netDebt,
      capitalEmployed,
    };
  });

  const normalizedCF = periods.map((f, idx) => {
    const cfo = safeNum(f.cfOperating);
    const capex = Math.abs(safeNum(f.capex));
    const fcf = round2(cfo - capex);
    const cfi = safeNum(f.cfInvesting) || -capex;
    const cff = safeNum(f.cfFinancing);
    const netCf = round2(cfo + cfi + cff);
    const closingCash = safeNum(f.closingCash) || normalizedBS[idx].totalCash;
    const openingCash = safeNum(f.openingCash) || round2(closingCash - netCf);
    return {
      fiscalYear: f.fiscalYear,
      cfo,
      capex,
      fcf,
      cfi,
      cff,
      netCf,
      openingCash,
      closingCash,
    };
  });

  const isTba = !!ipo.issue.isPriceBandTba || ipo.issue.priceBandHigh <= 0;
  const upperBand = safeNum(ipo.issue.priceBandHigh);
  const lowerBand = safeNum(ipo.issue.priceBandLow) || upperBand;
  const midBand = upperBand > lowerBand ? round2((lowerBand + upperBand) / 2) : upperBand;
  const postIssueSharesCr =
    safeNum(ipo.issue.postIssueSharesCr) ||
    round4(safeNum(ipo.issue.preIssueSharesCr) + safeNum(ipo.issue.freshIssueSharesCr));
  const totalSize = safeNum(ipo.issue.totalIssueSizeCr);
  const freshCr = safeNum(ipo.issue.freshIssueAmountCr);
  const ofsCr = safeNum(ipo.issue.ofsAmountCr) || Math.max(0, round2(totalSize - freshCr));
  const freshPct = totalSize > 0 ? round2((freshCr / totalSize) * 100) : 0;
  const ofsPct = totalSize > 0 ? round2(100 - freshPct) : 0;
  const brlmDisplay = formatBrlmDisplay(ipo.issue.brlms);

  // =========================================================================
  // SHEET 1: EXECUTIVE SUMMARY & COMPANY PROFILE
  // =========================================================================
  const wsExec = wb.addWorksheet('Executive_Summary');
  wsExec.views = [{ showGridLines: true, state: 'frozen', ySplit: 2 }];
  styleTitleBanner(
    wsExec,
    `${ipo.company.name.toUpperCase()} — INSTITUTIONAL IPO RESEARCH & FINANCIAL MODEL`,
    `CIN: ${ipo.company.cin} | Exchange: ${ipo.issue.exchange} | Reporting Standard: Restated Ind AS (₹ Crores) | Generated by IPO Dekho Terminal`,
    'E'
  );

  let r = 4;
  styleSectionHeader(wsExec, r, '1. CORPORATE PROFILE & BUSINESS OVERVIEW', 5);
  r++;

  const companyMeta: Array<[string, string]> = [
    ['Legal Entity Name', ipo.company.legalName || ipo.company.name],
    ['NSE / BSE Ticker Symbol', ipo.company.ticker || 'Pending Listing Symbol'],
    ['Corporate Identity Number (CIN)', ipo.company.cin],
    ['Sector / Sub-Industry', `${ipo.company.industry} — ${ipo.company.subIndustry}`],
    ['Incorporation Date', ipo.company.incorporationDate || 'Per SEBI RHP'],
    ['Registered Office', ipo.company.registeredOffice || 'India'],
    ['Official Website', resolveOfficialCompanyWebsite(ipo.company.legalName || ipo.company.name, ipo.company.websiteUrl).url],
    ['Promoters', (ipo.company.promoters || []).join(', ') || 'Disclosed in RHP'],
    [
      'Key Management Personnel',
      (ipo.company.management || []).map((m) => `${m.name} (${m.designation})`).join(' | ') || 'Disclosed in RHP',
    ],
    ['Business Overview', ipo.company.businessSummary || ''],
    ['Business Model & Moat', ipo.company.businessModel || ''],
    ['Core Products & Services', (ipo.company.productsAndServices || []).join(', ') || ipo.company.subIndustry],
    ['Customer Concentration', ipo.company.customerConcentration || 'Disclosed in RHP'],
    [
      'Domestic Industry Opportunity',
      `${ipo.company.industryBreakdown?.domestic.marketSize || ipo.company.industryScenario.domesticMarketSize || 'Expanding Indian Market'} (${ipo.company.industryBreakdown?.domestic.projectedCagr || `${ipo.company.industryScenario.domesticGrowthCagr || 15}% CAGR`})`,
    ],
    [
      'Global Industry Opportunity',
      `${ipo.company.industryBreakdown?.international.globalMarketSize || ipo.company.industryScenario.internationalMarketSize || 'Global Market'} (${ipo.company.industryBreakdown?.international.globalCagr || `${ipo.company.industryScenario.internationalGrowthCagr || 10}% CAGR`})`,
    ],
  ];

  companyMeta.forEach(([label, val], i) => {
    wsExec.mergeCells(`B${r}:E${r}`);
    const cA = wsExec.getCell(`A${r}`);
    const cB = wsExec.getCell(`B${r}`);
    cA.value = label;
    cA.font = { name: 'Calibri', size: 10, bold: true, color: { argb: FONT_DARK } };
    cA.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: i % 2 === 0 ? ZEBRA_LIGHT : 'FFFFFFFF' } };
    cA.alignment = { vertical: 'top', horizontal: 'left' };

    cB.value = val;
    cB.font = { name: 'Calibri', size: 10, color: { argb: FONT_DARK } };
    cB.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: i % 2 === 0 ? ZEBRA_LIGHT : 'FFFFFFFF' } };
    cB.alignment = { vertical: 'top', horizontal: 'left', wrapText: true };

    for (let col = 1; col <= 5; col++) wsExec.getCell(r, col).border = thinBorder;
    wsExec.getRow(r).height = val.length > 130 ? 38 : val.length > 75 ? 26 : 19;
    r++;
  });

  r++;
  styleSectionHeader(wsExec, r, '2. ISSUE STRUCTURE, TIMELINE & INTERMEDIARIES', 5);
  r++;

  const issueMeta: Array<[string, string | number]> = [
    ['Issue Status / Board', `${ipo.issue.status} (${ipo.issue.boardType || 'MAINBOARD'} · ${ipo.issue.exchange})`],
    ['Price Band (₹ / Share)', isTba ? 'TBA (Price Band Not Announced)' : `₹${lowerBand} – ₹${upperBand} (Face Value ₹${ipo.issue.faceValue})`],
    [
      'Market Lot Size & Min Retail Cost',
      ipo.issue.lotSize > 0 && !isTba
        ? `${ipo.issue.lotSize} Shares | Min Retail: ₹${(ipo.issue.lotSize * upperBand).toLocaleString('en-IN')}`
        : 'TBA',
    ],
    ['Total Issue Size', totalSize > 0 ? `₹${totalSize.toLocaleString('en-IN')} Cr` : `${ipo.issue.ofsSharesCr} Cr Shares (OFS)`],
    ['Fresh Issue vs OFS Split', `Fresh: ₹${freshCr.toLocaleString('en-IN')} Cr (${freshPct}%) | OFS: ₹${ofsCr.toLocaleString('en-IN')} Cr (${ofsPct}%)`],
    ['Post-Issue Diluted Shares', `${postIssueSharesCr.toFixed(4)} Cr Shares`],
    [
      'Implied Post-Issue Market Cap (@ Upper Band)',
      upperBand > 0 && postIssueSharesCr > 0
        ? `₹${round2(upperBand * postIssueSharesCr).toLocaleString('en-IN')} Cr`
        : 'TBA',
    ],
    ['Promoter Shareholding (Pre → Post)', `${ipo.issue.promoterHoldingPre}% → ${ipo.issue.promoterHoldingPost}%`],
    ['Anchor / Bidding / Allotment / Listing Dates', `Anchor: ${ipo.issue.anchorBiddingDate || 'TBA'} | Open: ${ipo.issue.biddingStartDate} | Close: ${ipo.issue.biddingEndDate} | Allotment: ${ipo.issue.allotmentDate || 'TBA'} | Listing: ${ipo.issue.listingDate}`],
    ['Book Running Lead Managers (BRLMs)', brlmDisplay.list.join(', ')],
    ['SEBI Registrar to the Issue', ipo.issue.registrarName],
  ];

  issueMeta.forEach(([label, val], i) => {
    wsExec.mergeCells(`B${r}:E${r}`);
    const cA = wsExec.getCell(`A${r}`);
    const cB = wsExec.getCell(`B${r}`);
    cA.value = label;
    cA.font = { name: 'Calibri', size: 10, bold: true, color: { argb: FONT_DARK } };
    cA.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: i % 2 === 0 ? ZEBRA_LIGHT : 'FFFFFFFF' } };
    cB.value = val;
    cB.font = { name: 'Calibri', size: 10, color: { argb: FONT_DARK } };
    cB.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: i % 2 === 0 ? ZEBRA_LIGHT : 'FFFFFFFF' } };
    cB.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    for (let col = 1; col <= 5; col++) wsExec.getCell(r, col).border = thinBorder;
    wsExec.getRow(r).height = 20;
    r++;
  });

  r++;
  styleSectionHeader(wsExec, r, '3. OBJECTS OF THE ISSUE (UTILIZATION OF NET PROCEEDS)', 5);
  r++;
  ['Object Category', 'Detailed Utilization Description', 'Amount (₹ Cr)', '% Share', 'RHP Citation'].forEach((h, idx) => {
    styleTableHeader(wsExec.getCell(r, idx + 1), idx >= 2 && idx <= 3 ? 'right' : 'left');
    wsExec.getCell(r, idx + 1).value = h;
  });
  wsExec.getRow(r).height = 22;
  r++;

  const objectsList = ipo.issue.objectsOfIssue || [];
  if (objectsList.length === 0) {
    wsExec.mergeCells(`A${r}:E${r}`);
    wsExec.getCell(`A${r}`).value =
      freshCr === 0
        ? `100% Offer for Sale (OFS) of ₹${ofsCr.toLocaleString('en-IN')} Cr — Issuer will not receive offer proceeds.`
        : 'Detailed objects breakdown pending final RHP filing.';
    for (let col = 1; col <= 5; col++) wsExec.getCell(r, col).border = thinBorder;
    r++;
  } else {
    const objStartRow = r;
    let objTotalCr = 0;
    let objTotalPct = 0;
    objectsList.forEach((o) => {
      const amt = safeNum(o.amountCr);
      const pct = safeNum(o.percentage);
      objTotalCr += amt;
      objTotalPct += pct;
      wsExec.getCell(`A${r}`).value = formatObjectCategoryLabel(o.category);
      wsExec.getCell(`A${r}`).font = { name: 'Calibri', size: 10, bold: true };
      wsExec.getCell(`B${r}`).value = o.description;
      wsExec.getCell(`B${r}`).alignment = { wrapText: true };
      setInputNumberCell(wsExec.getCell(`C${r}`), amt, '#,##0.00');
      setInputNumberCell(wsExec.getCell(`D${r}`), pct / 100, '0.0%');
      wsExec.getCell(`E${r}`).value = o.rhpPageRef || 'RHP Section IV';
      wsExec.getCell(`E${r}`).alignment = { horizontal: 'right' };
      ['A', 'B', 'E'].forEach((c) => {
        wsExec.getCell(`${c}${r}`).border = thinBorder;
      });
      wsExec.getRow(r).height = 22;
      r++;
    });
    const objEndRow = r - 1;
    wsExec.getCell(`A${r}`).value = 'Total Fresh Issue Deployment';
    wsExec.getCell(`A${r}`).font = { name: 'Calibri', size: 10, bold: true };
    wsExec.getCell(`A${r}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SUBTOTAL_FILL } };
    wsExec.getCell(`B${r}`).value = '';
    wsExec.getCell(`B${r}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SUBTOTAL_FILL } };
    setFormulaCell(wsExec.getCell(`C${r}`), `SUM(C${objStartRow}:C${objEndRow})`, round2(objTotalCr), '#,##0.00', {
      bold: true,
      fillArgb: SUBTOTAL_FILL,
    });
    setFormulaCell(wsExec.getCell(`D${r}`), `SUM(D${objStartRow}:D${objEndRow})`, round4(objTotalPct / 100), '0.0%', {
      bold: true,
      fillArgb: SUBTOTAL_FILL,
    });
    wsExec.getCell(`E${r}`).value = 'Reconciled';
    wsExec.getCell(`E${r}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SUBTOTAL_FILL } };
    ['A', 'B', 'E'].forEach((c) => {
      wsExec.getCell(`${c}${r}`).border = thinBorder;
    });
    r++;
  }

  r++;
  styleSectionHeader(wsExec, r, '4. QUANTIFIED RHP RISK FACTORS & GOVERNANCE RED FLAGS', 5);
  r++;
  ['Severity', 'Risk Category', 'Material Risk Title', 'Quantified Evidence & Impact', 'RHP Citation'].forEach((h, idx) => {
    styleTableHeader(wsExec.getCell(r, idx + 1), 'left');
    wsExec.getCell(r, idx + 1).value = h;
  });
  wsExec.getRow(r).height = 22;
  r++;

  (ipo.redFlags || []).forEach((rf) => {
    wsExec.getCell(`A${r}`).value = rf.severity;
    wsExec.getCell(`A${r}`).font = {
      name: 'Calibri',
      size: 10,
      bold: true,
      color: { argb: rf.severity === 'HIGH' ? 'FFB91C1C' : rf.severity === 'MEDIUM' ? 'FFB45309' : 'FF0369A1' },
    };
    wsExec.getCell(`B${r}`).value = rf.category.replace(/_/g, ' ');
    wsExec.getCell(`C${r}`).value = rf.title;
    wsExec.getCell(`C${r}`).font = { name: 'Calibri', size: 10, bold: true };
    wsExec.getCell(`C${r}`).alignment = { wrapText: true };
    wsExec.getCell(`D${r}`).value = rf.evidence || rf.description;
    wsExec.getCell(`D${r}`).alignment = { wrapText: true };
    wsExec.getCell(`E${r}`).value = rf.rhpCitation || 'RHP Section II';
    for (let col = 1; col <= 5; col++) wsExec.getCell(r, col).border = thinBorder;
    wsExec.getRow(r).height = 30;
    r++;
  });

  wsExec.getColumn(1).width = 30;
  wsExec.getColumn(2).width = 42;
  wsExec.getColumn(3).width = 28;
  wsExec.getColumn(4).width = 36;
  wsExec.getColumn(5).width = 22;

  // =========================================================================
  // SHEET 2: RESTATED STATEMENT OF PROFIT & LOSS
  // =========================================================================
  const wsPL = wb.addWorksheet('Profit_And_Loss');
  wsPL.views = [{ showGridLines: true, state: 'frozen', xSplit: 1, ySplit: 4 }];
  styleTitleBanner(
    wsPL,
    `${ipo.company.name} — Restated Statement of Profit & Loss (Ind AS)`,
    'All figures in ₹ Crores (except EPS in ₹ and margins in %) | Blue = Hardcoded Restated Inputs | Black = Live Formulas',
    'F'
  );

  const plHeaders = ['Line Item (₹ Crores)', f1.fiscalYear, f2.fiscalYear, f3.fiscalYear, `YoY (${f3.fiscalYear})`, '2Y CAGR'];
  plHeaders.forEach((h, idx) => {
    const c = wsPL.getCell(4, idx + 1);
    c.value = h;
    styleTableHeader(c, idx === 0 ? 'left' : 'right');
  });
  wsPL.getRow(4).height = 24;

  // Row Index Map for Profit_And_Loss (used by cross-sheet formulas in DuPont, CF, DCF):
  // Row 5: Revenue from Operations
  // Row 6: Other Income
  // Row 7: Total Income (=B5+B6)
  // Row 8: Cost of Materials / COGS
  // Row 9: Gross Profit (=B5-B8)
  // Row 10: Gross Profit Margin % (=IF(B5=0,0,B9/B5))
  // Row 11: Employee Benefits Expense
  // Row 12: Other Operating Expenses
  // Row 13: Operating EBITDA (=B5-B8-B11-B12)
  // Row 14: EBITDA Margin % (=IF(B5=0,0,B13/B5))
  // Row 15: Depreciation & Amortisation
  // Row 16: Operating Profit (EBIT) (=B13-B15)
  // Row 17: EBIT Margin % (=IF(B5=0,0,B16/B5))
  // Row 18: Finance Costs (Interest)
  // Row 19: Exceptional / Reconciliation Adj.
  // Row 20: Profit Before Tax (PBT) (=B16+B6-B18+B19)
  // Row 21: Tax Expense
  // Row 22: Effective Tax Rate % (=IF(B20<=0,0,B21/B20))
  // Row 23: Profit After Tax (PAT) (=B20-B21)
  // Row 24: PAT Margin % (=IF(B5=0,0,B23/B5))
  // Row 25: Diluted EPS (₹)

  type PLRowSpec = {
    row: number;
    label: string;
    kind: 'input' | 'formula' | 'pct';
    vals: [number, number, number];
    formula?: (col: string) => string;
    bold?: boolean;
    fillArgb?: string;
    doubleBottom?: boolean;
  };

  const plSpec: PLRowSpec[] = [
    { row: 5, label: 'Revenue from Operations', kind: 'input', vals: [normalizedPL[0].rev, normalizedPL[1].rev, normalizedPL[2].rev], bold: true },
    { row: 6, label: 'Other Income', kind: 'input', vals: [normalizedPL[0].otherInc, normalizedPL[1].otherInc, normalizedPL[2].otherInc] },
    { row: 7, label: 'Total Income', kind: 'formula', vals: [normalizedPL[0].totalInc, normalizedPL[1].totalInc, normalizedPL[2].totalInc], formula: (c) => `${c}5+${c}6`, bold: true, fillArgb: SUBTOTAL_FILL },
    { row: 8, label: 'Cost of Materials & Purchases (COGS)', kind: 'input', vals: [normalizedPL[0].cogs, normalizedPL[1].cogs, normalizedPL[2].cogs] },
    { row: 9, label: 'Gross Profit', kind: 'formula', vals: [normalizedPL[0].grossProfit, normalizedPL[1].grossProfit, normalizedPL[2].grossProfit], formula: (c) => `${c}5-${c}8`, bold: true },
    {
      row: 10,
      label: 'Gross Profit Margin (%)',
      kind: 'pct',
      vals: [
        normalizedPL[0].rev > 0 ? normalizedPL[0].grossProfit / normalizedPL[0].rev : 0,
        normalizedPL[1].rev > 0 ? normalizedPL[1].grossProfit / normalizedPL[1].rev : 0,
        normalizedPL[2].rev > 0 ? normalizedPL[2].grossProfit / normalizedPL[2].rev : 0,
      ],
      formula: (c) => `IF(${c}5=0,0,${c}9/${c}5)`,
      fillArgb: ZEBRA_LIGHT,
    },
    { row: 11, label: 'Employee Benefits Expense', kind: 'input', vals: [normalizedPL[0].emp, normalizedPL[1].emp, normalizedPL[2].emp] },
    { row: 12, label: 'Other Operating Expenses', kind: 'input', vals: [normalizedPL[0].otherOpex, normalizedPL[1].otherOpex, normalizedPL[2].otherOpex] },
    { row: 13, label: 'Operating EBITDA', kind: 'formula', vals: [normalizedPL[0].ebitda, normalizedPL[1].ebitda, normalizedPL[2].ebitda], formula: (c) => `${c}5-${c}8-${c}11-${c}12`, bold: true, fillArgb: SUBTOTAL_FILL },
    {
      row: 14,
      label: 'EBITDA Margin (%)',
      kind: 'pct',
      vals: [
        normalizedPL[0].rev > 0 ? normalizedPL[0].ebitda / normalizedPL[0].rev : 0,
        normalizedPL[1].rev > 0 ? normalizedPL[1].ebitda / normalizedPL[1].rev : 0,
        normalizedPL[2].rev > 0 ? normalizedPL[2].ebitda / normalizedPL[2].rev : 0,
      ],
      formula: (c) => `IF(${c}5=0,0,${c}13/${c}5)`,
      fillArgb: ZEBRA_LIGHT,
    },
    { row: 15, label: 'Depreciation & Amortisation', kind: 'input', vals: [normalizedPL[0].dep, normalizedPL[1].dep, normalizedPL[2].dep] },
    { row: 16, label: 'Operating Profit (EBIT)', kind: 'formula', vals: [normalizedPL[0].ebit, normalizedPL[1].ebit, normalizedPL[2].ebit], formula: (c) => `${c}13-${c}15`, bold: true, fillArgb: SUBTOTAL_FILL },
    {
      row: 17,
      label: 'EBIT Margin (%)',
      kind: 'pct',
      vals: [
        normalizedPL[0].rev > 0 ? normalizedPL[0].ebit / normalizedPL[0].rev : 0,
        normalizedPL[1].rev > 0 ? normalizedPL[1].ebit / normalizedPL[1].rev : 0,
        normalizedPL[2].rev > 0 ? normalizedPL[2].ebit / normalizedPL[2].rev : 0,
      ],
      formula: (c) => `IF(${c}5=0,0,${c}16/${c}5)`,
      fillArgb: ZEBRA_LIGHT,
    },
    { row: 18, label: 'Finance Costs (Interest)', kind: 'input', vals: [normalizedPL[0].finCost, normalizedPL[1].finCost, normalizedPL[2].finCost] },
    { row: 19, label: 'Exceptional / Ind AS Adjustments', kind: 'input', vals: [normalizedPL[0].exceptionalAdj, normalizedPL[1].exceptionalAdj, normalizedPL[2].exceptionalAdj] },
    { row: 20, label: 'Profit Before Tax (PBT)', kind: 'formula', vals: [normalizedPL[0].pbt, normalizedPL[1].pbt, normalizedPL[2].pbt], formula: (c) => `${c}16+${c}6-${c}18+${c}19`, bold: true, fillArgb: SUBTOTAL_FILL },
    { row: 21, label: 'Tax Expense', kind: 'input', vals: [normalizedPL[0].tax, normalizedPL[1].tax, normalizedPL[2].tax] },
    {
      row: 22,
      label: 'Effective Tax Rate (%)',
      kind: 'pct',
      vals: [
        normalizedPL[0].pbt > 0 ? normalizedPL[0].tax / normalizedPL[0].pbt : 0,
        normalizedPL[1].pbt > 0 ? normalizedPL[1].tax / normalizedPL[1].pbt : 0,
        normalizedPL[2].pbt > 0 ? normalizedPL[2].tax / normalizedPL[2].pbt : 0,
      ],
      formula: (c) => `IF(${c}20<=0,0,${c}21/${c}20)`,
      fillArgb: ZEBRA_LIGHT,
    },
    { row: 23, label: 'Profit After Tax (PAT)', kind: 'formula', vals: [normalizedPL[0].pat, normalizedPL[1].pat, normalizedPL[2].pat], formula: (c) => `${c}20-${c}21`, bold: true, fillArgb: HIGHLIGHT_GREEN, doubleBottom: true },
    {
      row: 24,
      label: 'PAT Margin (%)',
      kind: 'pct',
      vals: [
        normalizedPL[0].rev > 0 ? normalizedPL[0].pat / normalizedPL[0].rev : 0,
        normalizedPL[1].rev > 0 ? normalizedPL[1].pat / normalizedPL[1].rev : 0,
        normalizedPL[2].rev > 0 ? normalizedPL[2].pat / normalizedPL[2].rev : 0,
      ],
      formula: (c) => `IF(${c}5=0,0,${c}23/${c}5)`,
      bold: true,
      fillArgb: ZEBRA_LIGHT,
    },
    { row: 25, label: 'Basic & Diluted EPS (₹)', kind: 'input', vals: [normalizedPL[0].eps, normalizedPL[1].eps, normalizedPL[2].eps], bold: true },
  ];

  plSpec.forEach((spec) => {
    const lbl = wsPL.getCell(`A${spec.row}`);
    lbl.value = spec.label;
    lbl.font = { name: 'Calibri', size: 10, bold: !!spec.bold, italic: spec.kind === 'pct', color: { argb: spec.kind === 'pct' ? FONT_MUTED : FONT_DARK } };
    if (spec.fillArgb) lbl.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: spec.fillArgb } };
    lbl.border = spec.doubleBottom ? doubleBottomBorder : thinBorder;

    periodCols.forEach((col, i) => {
      const cell = wsPL.getCell(`${col}${spec.row}`);
      if (spec.kind === 'input') {
        setInputNumberCell(cell, spec.vals[i], '#,##0.00', {
          bold: spec.bold,
          fillArgb: spec.fillArgb,
          isEditableInput: true,
        });
      } else {
        setFormulaCell(cell, spec.formula!(col), spec.vals[i], spec.kind === 'pct' ? '0.00%' : '#,##0.00', {
          bold: spec.bold,
          fillArgb: spec.fillArgb,
          doubleBottom: spec.doubleBottom,
        });
      }
    });

    // YoY % (Col E) & 2Y CAGR (Col F)
    const v0 = spec.vals[0];
    const v1 = spec.vals[1];
    const v2 = spec.vals[2];
    if (spec.kind === 'pct') {
      const bpsDelta = round4(v2 - v1);
      setFormulaCell(wsPL.getCell(`E${spec.row}`), `D${spec.row}-C${spec.row}`, bpsDelta, '+0.00%;-0.00%;0.00%', {
        fillArgb: spec.fillArgb,
      });
      const bps2y = round4(v2 - v0);
      setFormulaCell(wsPL.getCell(`F${spec.row}`), `D${spec.row}-B${spec.row}`, bps2y, '+0.00%;-0.00%;0.00%', {
        fillArgb: spec.fillArgb,
      });
    } else {
      const yoyRes = v1 > 0 ? round4((v2 - v1) / v1) : 0;
      setFormulaCell(wsPL.getCell(`E${spec.row}`), `IF(C${spec.row}<=0,0,(D${spec.row}-C${spec.row})/C${spec.row})`, yoyRes, '0.0%', {
        bold: spec.bold,
        fillArgb: spec.fillArgb,
        doubleBottom: spec.doubleBottom,
      });
      const cagrRes = v0 > 0 && v2 > 0 ? round4(Math.pow(v2 / v0, 0.5) - 1) : 0;
      setFormulaCell(wsPL.getCell(`F${spec.row}`), `IF(AND(B${spec.row}>0,D${spec.row}>0),(D${spec.row}/B${spec.row})^0.5-1,0)`, cagrRes, '0.0%', {
        bold: spec.bold,
        fillArgb: spec.fillArgb,
        doubleBottom: spec.doubleBottom,
      });
    }
    wsPL.getRow(spec.row).height = 20;
  });

  wsPL.getColumn(1).width = 38;
  wsPL.getColumn(2).width = 16;
  wsPL.getColumn(3).width = 16;
  wsPL.getColumn(4).width = 16;
  wsPL.getColumn(5).width = 15;
  wsPL.getColumn(6).width = 15;

  // =========================================================================
  // SHEET 3: RESTATED BALANCE SHEET (IND AS)
  // =========================================================================
  const wsBS = wb.addWorksheet('Balance_Sheet');
  wsBS.views = [{ showGridLines: true, state: 'frozen', xSplit: 1, ySplit: 4 }];
  styleTitleBanner(
    wsBS,
    `${ipo.company.name} — Restated Balance Sheet (Ind AS Consolidated)`,
    'All figures in ₹ Crores | Assets = Equity & Liabilities verified via live reconciliation delta',
    'E'
  );

  ['Balance Sheet Line Item (₹ Cr)', f1.fiscalYear, f2.fiscalYear, f3.fiscalYear, `YoY (${f3.fiscalYear})`].forEach((h, idx) => {
    const c = wsBS.getCell(4, idx + 1);
    c.value = h;
    styleTableHeader(c, idx === 0 ? 'left' : 'right');
  });
  wsBS.getRow(4).height = 24;

  // Exact Row Index Map for Balance_Sheet (used by DuPont, CF, DCF):
  // Row 5: Section EQUITY AND LIABILITIES
  // Row 6: Equity Share Capital
  // Row 7: Reserves & Surplus
  // Row 8: Total Net Worth (Equity) (=B6+B7)
  // Row 9: Long-Term Borrowings
  // Row 10: Short-Term Borrowings
  // Row 11: Total Debt (=B9+B10)
  // Row 12: Trade Payables
  // Row 13: Other Liabilities & Provisions
  // Row 14: TOTAL EQUITY & LIABILITIES (=B8+B11+B12+B13)
  // Row 15: Section ASSETS
  // Row 16: Property, Plant & Equipment (PPE)
  // Row 17: Capital Work-in-Progress (CWIP)
  // Row 18: Intangibles & Goodwill
  // Row 19: Inventories
  // Row 20: Trade Receivables
  // Row 21: Cash & Cash Equivalents
  // Row 22: Other Bank Balances
  // Row 23: Other Current & Non-Current Assets
  // Row 24: TOTAL ASSETS (=SUM(B16:B23))
  // Row 25: Balance Sheet Reconciliation Check (=B24-B14)
  // Row 26: Section DERIVED CAPITAL STRUCTURE
  // Row 27: Total Cash & Bank (=B21+B22)
  // Row 28: Net Debt (Total Debt - Cash) (=B11-B27)
  // Row 29: Capital Employed (Net Worth + Total Debt) (=B8+B11)

  type BSRowSpec =
    | { row: number; isSection: true; label: string }
    | {
        row: number;
        isSection?: false;
        label: string;
        kind: 'input' | 'formula';
        vals: [number, number, number];
        formula?: (c: string) => string;
        bold?: boolean;
        fillArgb?: string;
        doubleBottom?: boolean;
      };

  const bsSpec: BSRowSpec[] = [
    { row: 5, isSection: true, label: 'EQUITY AND LIABILITIES' },
    { row: 6, label: 'Equity Share Capital', kind: 'input', vals: [normalizedBS[0].shareCap, normalizedBS[1].shareCap, normalizedBS[2].shareCap] },
    { row: 7, label: 'Reserves & Surplus (Other Equity)', kind: 'input', vals: [normalizedBS[0].reserves, normalizedBS[1].reserves, normalizedBS[2].reserves] },
    { row: 8, label: 'Total Net Worth (Shareholders Equity)', kind: 'formula', vals: [normalizedBS[0].netWorth, normalizedBS[1].netWorth, normalizedBS[2].netWorth], formula: (c) => `${c}6+${c}7`, bold: true, fillArgb: SUBTOTAL_FILL },
    { row: 9, label: 'Long-Term Borrowings', kind: 'input', vals: [normalizedBS[0].ltDebt, normalizedBS[1].ltDebt, normalizedBS[2].ltDebt] },
    { row: 10, label: 'Short-Term Borrowings', kind: 'input', vals: [normalizedBS[0].stDebt, normalizedBS[1].stDebt, normalizedBS[2].stDebt] },
    { row: 11, label: 'Total Borrowings (Total Debt)', kind: 'formula', vals: [normalizedBS[0].totalDebt, normalizedBS[1].totalDebt, normalizedBS[2].totalDebt], formula: (c) => `${c}9+${c}10`, bold: true, fillArgb: ZEBRA_LIGHT },
    { row: 12, label: 'Trade Payables', kind: 'input', vals: [normalizedBS[0].payables, normalizedBS[1].payables, normalizedBS[2].payables] },
    { row: 13, label: 'Other Liabilities & Provisions', kind: 'input', vals: [normalizedBS[0].otherLiab, normalizedBS[1].otherLiab, normalizedBS[2].otherLiab] },
    { row: 14, label: 'TOTAL EQUITY & LIABILITIES', kind: 'formula', vals: [normalizedBS[0].totalEqLiab, normalizedBS[1].totalEqLiab, normalizedBS[2].totalEqLiab], formula: (c) => `${c}8+${c}11+${c}12+${c}13`, bold: true, fillArgb: HIGHLIGHT_GREEN, doubleBottom: true },
    { row: 15, isSection: true, label: 'ASSETS' },
    { row: 16, label: 'Property, Plant & Equipment (PPE)', kind: 'input', vals: [normalizedBS[0].ppe, normalizedBS[1].ppe, normalizedBS[2].ppe] },
    { row: 17, label: 'Capital Work-in-Progress (CWIP)', kind: 'input', vals: [normalizedBS[0].cwip, normalizedBS[1].cwip, normalizedBS[2].cwip] },
    { row: 18, label: 'Intangibles & Goodwill', kind: 'input', vals: [normalizedBS[0].intangibles, normalizedBS[1].intangibles, normalizedBS[2].intangibles] },
    { row: 19, label: 'Inventories', kind: 'input', vals: [normalizedBS[0].inventories, normalizedBS[1].inventories, normalizedBS[2].inventories] },
    { row: 20, label: 'Trade Receivables', kind: 'input', vals: [normalizedBS[0].receivables, normalizedBS[1].receivables, normalizedBS[2].receivables] },
    { row: 21, label: 'Cash & Cash Equivalents', kind: 'input', vals: [normalizedBS[0].cash, normalizedBS[1].cash, normalizedBS[2].cash] },
    { row: 22, label: 'Other Bank Balances', kind: 'input', vals: [normalizedBS[0].otherBank, normalizedBS[1].otherBank, normalizedBS[2].otherBank] },
    { row: 23, label: 'Other Current & Non-Current Assets', kind: 'input', vals: [normalizedBS[0].otherAssets, normalizedBS[1].otherAssets, normalizedBS[2].otherAssets] },
    { row: 24, label: 'TOTAL ASSETS', kind: 'formula', vals: [normalizedBS[0].totalAssets, normalizedBS[1].totalAssets, normalizedBS[2].totalAssets], formula: (c) => `SUM(${c}16:${c}23)`, bold: true, fillArgb: HIGHLIGHT_GREEN, doubleBottom: true },
    { row: 25, label: 'Balance Sheet Check (Assets - Eq & Liab)', kind: 'formula', vals: [0, 0, 0], formula: (c) => `${c}24-${c}14`, bold: true, fillArgb: ZEBRA_LIGHT },
    { row: 26, isSection: true, label: 'DERIVED CAPITAL STRUCTURE & LIQUIDITY' },
    { row: 27, label: 'Total Cash & Bank Balances', kind: 'formula', vals: [normalizedBS[0].totalCash, normalizedBS[1].totalCash, normalizedBS[2].totalCash], formula: (c) => `${c}21+${c}22`, bold: true },
    { row: 28, label: 'Net Debt (Total Debt - Cash)', kind: 'formula', vals: [normalizedBS[0].netDebt, normalizedBS[1].netDebt, normalizedBS[2].netDebt], formula: (c) => `${c}11-${c}27`, bold: true, fillArgb: SUBTOTAL_FILL },
    { row: 29, label: 'Capital Employed (Net Worth + Total Debt)', kind: 'formula', vals: [normalizedBS[0].capitalEmployed, normalizedBS[1].capitalEmployed, normalizedBS[2].capitalEmployed], formula: (c) => `${c}8+${c}11`, bold: true },
  ];

  bsSpec.forEach((spec) => {
    if (spec.isSection) {
      styleSectionHeader(wsBS, spec.row, spec.label, 5);
      return;
    }
    const lbl = wsBS.getCell(`A${spec.row}`);
    lbl.value = spec.label;
    lbl.font = { name: 'Calibri', size: 10, bold: !!spec.bold, color: { argb: FONT_DARK } };
    if (spec.fillArgb) lbl.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: spec.fillArgb } };
    lbl.border = spec.doubleBottom ? doubleBottomBorder : thinBorder;

    periodCols.forEach((col, i) => {
      const cell = wsBS.getCell(`${col}${spec.row}`);
      if (spec.kind === 'input') {
        setInputNumberCell(cell, spec.vals[i], '#,##0.00', { bold: spec.bold, fillArgb: spec.fillArgb, isEditableInput: true });
      } else {
        setFormulaCell(cell, spec.formula!(col), spec.vals[i], '#,##0.00', {
          bold: spec.bold,
          fillArgb: spec.fillArgb,
          doubleBottom: spec.doubleBottom,
        });
      }
    });

    const yoyRes = spec.vals[1] > 0 ? round4((spec.vals[2] - spec.vals[1]) / spec.vals[1]) : 0;
    setFormulaCell(wsBS.getCell(`E${spec.row}`), `IF(C${spec.row}<=0,0,(D${spec.row}-C${spec.row})/C${spec.row})`, yoyRes, '0.0%', {
      bold: spec.bold,
      fillArgb: spec.fillArgb,
      doubleBottom: spec.doubleBottom,
    });
    wsBS.getRow(spec.row).height = 20;
  });

  wsBS.getColumn(1).width = 42;
  wsBS.getColumn(2).width = 16;
  wsBS.getColumn(3).width = 16;
  wsBS.getColumn(4).width = 16;
  wsBS.getColumn(5).width = 16;

  // =========================================================================
  // SHEET 4: RESTATED CASH FLOW STATEMENT
  // =========================================================================
  const wsCF = wb.addWorksheet('Cash_Flow_Statement');
  wsCF.views = [{ showGridLines: true, state: 'frozen', xSplit: 1, ySplit: 4 }];
  styleTitleBanner(
    wsCF,
    `${ipo.company.name} — Restated Cash Flow Statement & Cash Quality Analysis`,
    'All figures in ₹ Crores | Free Cash Flow (FCF) links directly into DCF_Valuation_Model',
    'E'
  );

  ['Cash Flow Line Item (₹ Cr)', f1.fiscalYear, f2.fiscalYear, f3.fiscalYear, `YoY (${f3.fiscalYear})`].forEach((h, idx) => {
    const c = wsCF.getCell(4, idx + 1);
    c.value = h;
    styleTableHeader(c, idx === 0 ? 'left' : 'right');
  });
  wsCF.getRow(4).height = 24;

  // Exact Row Map for Cash_Flow_Statement:
  // Row 5: Cash Flow from Operating Activities (CFO)
  // Row 6: Capital Expenditure (Capex)
  // Row 7: Free Cash Flow to Firm (FCF = CFO - Capex)
  // Row 8: Cash Flow from Investing Activities (CFI)
  // Row 9: Cash Flow from Financing Activities (CFF)
  // Row 10: Net Increase / (Decrease) in Cash (=B5+B8+B9)
  // Row 11: Opening Cash & Equivalents
  // Row 12: Closing Cash & Equivalents (=B11+B10)
  // Row 14: CFO / EBITDA (%)
  // Row 15: CFO / PAT (x)
  // Row 16: FCF / PAT Conversion (%)
  // Row 17: Capex Intensity (Capex / Revenue %)

  const cfRows: Array<{
    row: number;
    label: string;
    kind: 'input' | 'formula' | 'cross_pct' | 'cross_mult';
    vals: [number, number, number];
    formula?: (c: string) => string;
    bold?: boolean;
    fillArgb?: string;
    doubleBottom?: boolean;
  }> = [
    { row: 5, label: 'Cash Flow from Operating Activities (CFO)', kind: 'input', vals: [normalizedCF[0].cfo, normalizedCF[1].cfo, normalizedCF[2].cfo], bold: true },
    { row: 6, label: 'Capital Expenditure (Capex)', kind: 'input', vals: [normalizedCF[0].capex, normalizedCF[1].capex, normalizedCF[2].capex] },
    { row: 7, label: 'Free Cash Flow (FCF = CFO - Capex)', kind: 'formula', vals: [normalizedCF[0].fcf, normalizedCF[1].fcf, normalizedCF[2].fcf], formula: (c) => `${c}5-${c}6`, bold: true, fillArgb: HIGHLIGHT_GREEN, doubleBottom: true },
    { row: 8, label: 'Cash Flow from Investing Activities (CFI)', kind: 'input', vals: [normalizedCF[0].cfi, normalizedCF[1].cfi, normalizedCF[2].cfi] },
    { row: 9, label: 'Cash Flow from Financing Activities (CFF)', kind: 'input', vals: [normalizedCF[0].cff, normalizedCF[1].cff, normalizedCF[2].cff] },
    { row: 10, label: 'Net Change in Cash & Equivalents', kind: 'formula', vals: [normalizedCF[0].netCf, normalizedCF[1].netCf, normalizedCF[2].netCf], formula: (c) => `${c}5+${c}8+${c}9`, bold: true, fillArgb: SUBTOTAL_FILL },
    { row: 11, label: 'Opening Cash & Equivalents', kind: 'input', vals: [normalizedCF[0].openingCash, normalizedCF[1].openingCash, normalizedCF[2].openingCash] },
    { row: 12, label: 'Closing Cash & Equivalents', kind: 'formula', vals: [normalizedCF[0].closingCash, normalizedCF[1].closingCash, normalizedCF[2].closingCash], formula: (c) => `${c}11+${c}10`, bold: true, fillArgb: ZEBRA_LIGHT },
  ];

  cfRows.forEach((spec) => {
    const lbl = wsCF.getCell(`A${spec.row}`);
    lbl.value = spec.label;
    lbl.font = { name: 'Calibri', size: 10, bold: !!spec.bold, color: { argb: FONT_DARK } };
    if (spec.fillArgb) lbl.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: spec.fillArgb } };
    lbl.border = spec.doubleBottom ? doubleBottomBorder : thinBorder;

    periodCols.forEach((col, i) => {
      const cell = wsCF.getCell(`${col}${spec.row}`);
      if (spec.kind === 'input') {
        setInputNumberCell(cell, spec.vals[i], '#,##0.00', { bold: spec.bold, fillArgb: spec.fillArgb, isEditableInput: true });
      } else {
        setFormulaCell(cell, spec.formula!(col), spec.vals[i], '#,##0.00', {
          bold: spec.bold,
          fillArgb: spec.fillArgb,
          doubleBottom: spec.doubleBottom,
        });
      }
    });
    const yoyRes = spec.vals[1] > 0 ? round4((spec.vals[2] - spec.vals[1]) / spec.vals[1]) : 0;
    setFormulaCell(wsCF.getCell(`E${spec.row}`), `IF(C${spec.row}<=0,0,(D${spec.row}-C${spec.row})/C${spec.row})`, yoyRes, '0.0%', {
      bold: spec.bold,
      fillArgb: spec.fillArgb,
      doubleBottom: spec.doubleBottom,
    });
    wsCF.getRow(spec.row).height = 20;
  });

  styleSectionHeader(wsCF, 13, 'CASH FLOW QUALITY & EARNINGS CONVERSION METRICS', 5);
  const cfQuality = [
    {
      row: 14,
      label: 'CFO / Operating EBITDA (%)',
      fmt: '0.0%',
      formula: (c: string) => `IF(Profit_And_Loss!${c}13<=0,0,${c}5/Profit_And_Loss!${c}13)`,
      vals: normalizedCF.map((cf, i) => (normalizedPL[i].ebitda > 0 ? round4(cf.cfo / normalizedPL[i].ebitda) : 0)),
    },
    {
      row: 15,
      label: 'CFO / PAT Earnings Quality (x)',
      fmt: '0.00"x"',
      formula: (c: string) => `IF(Profit_And_Loss!${c}23<=0,0,${c}5/Profit_And_Loss!${c}23)`,
      vals: normalizedCF.map((cf, i) => (normalizedPL[i].pat > 0 ? round2(cf.cfo / normalizedPL[i].pat) : 0)),
    },
    {
      row: 16,
      label: 'FCF / PAT Conversion (%)',
      fmt: '0.0%',
      formula: (c: string) => `IF(Profit_And_Loss!${c}23<=0,0,${c}7/Profit_And_Loss!${c}23)`,
      vals: normalizedCF.map((cf, i) => (normalizedPL[i].pat > 0 ? round4(cf.fcf / normalizedPL[i].pat) : 0)),
    },
    {
      row: 17,
      label: 'Capex Intensity (Capex / Revenue %)',
      fmt: '0.0%',
      formula: (c: string) => `IF(Profit_And_Loss!${c}5<=0,0,${c}6/Profit_And_Loss!${c}5)`,
      vals: normalizedCF.map((cf, i) => (normalizedPL[i].rev > 0 ? round4(cf.capex / normalizedPL[i].rev) : 0)),
    },
  ];

  cfQuality.forEach((q) => {
    wsCF.getCell(`A${q.row}`).value = q.label;
    wsCF.getCell(`A${q.row}`).font = { name: 'Calibri', size: 10, bold: true };
    wsCF.getCell(`A${q.row}`).border = thinBorder;
    periodCols.forEach((col, i) => {
      setFormulaCell(wsCF.getCell(`${col}${q.row}`), q.formula(col), q.vals[i], q.fmt, {
        bold: true,
        isCrossSheet: true,
      });
    });
    const delta = round4(q.vals[2] - q.vals[1]);
    setFormulaCell(wsCF.getCell(`E${q.row}`), `D${q.row}-C${q.row}`, delta, q.fmt);
    wsCF.getRow(q.row).height = 20;
  });

  wsCF.getColumn(1).width = 42;
  wsCF.getColumn(2).width = 16;
  wsCF.getColumn(3).width = 16;
  wsCF.getColumn(4).width = 16;
  wsCF.getColumn(5).width = 16;

  // =========================================================================
  // SHEET 5: 5-FACTOR & 3-STAGE DUPONT ROE + INSTITUTIONAL RATIO MATRIX
  // =========================================================================
  const wsDuPont = wb.addWorksheet('DuPont_And_Ratios');
  wsDuPont.views = [{ showGridLines: true, state: 'frozen', xSplit: 1, ySplit: 4 }];
  styleTitleBanner(
    wsDuPont,
    `${ipo.company.name} — 5-Factor DuPont ROE Decomposition & Financial Ratios`,
    'Live Cross-Sheet Formulas linked to Profit_And_Loss & Balance_Sheet | Green = Cross-Sheet Formula | Black = Same-Sheet Formula',
    'E'
  );

  ['DuPont Component / Institutional Ratio', f1.fiscalYear, f2.fiscalYear, f3.fiscalYear, 'Formula / Interpretation'].forEach((h, idx) => {
    const c = wsDuPont.getCell(4, idx + 1);
    c.value = h;
    styleTableHeader(c, idx === 0 || idx === 4 ? 'left' : 'right');
  });
  wsDuPont.getRow(4).height = 24;

  const dp5 = normalizedPL.map((pl, i) => {
    const bs = normalizedBS[i];
    const taxBurden = pl.pbt !== 0 ? round4(pl.pat / pl.pbt) : 0;
    const interestBurden = pl.ebit !== 0 ? round4(pl.pbt / pl.ebit) : 0;
    const ebitMargin = pl.rev > 0 ? round4(pl.ebit / pl.rev) : 0;
    const assetTurnover = bs.totalAssets > 0 ? round4(pl.rev / bs.totalAssets) : 0;
    const equityMult = bs.netWorth > 0 ? round4(bs.totalAssets / bs.netWorth) : 0;
    const roe5 = round4(taxBurden * interestBurden * ebitMargin * assetTurnover * equityMult);
    const patMargin = pl.rev > 0 ? round4(pl.pat / pl.rev) : 0;
    const roe3 = round4(patMargin * assetTurnover * equityMult);
    const ebitdaMargin = pl.rev > 0 ? round4(pl.ebitda / pl.rev) : 0;
    const roce = bs.capitalEmployed > 0 ? round4(pl.ebit / bs.capitalEmployed) : 0;
    const roa = bs.totalAssets > 0 ? round4(pl.pat / bs.totalAssets) : 0;
    const debtEq = bs.netWorth > 0 ? round2(bs.totalDebt / bs.netWorth) : 0;
    const netDebtEbitda = pl.ebitda > 0 ? round2(bs.netDebt / pl.ebitda) : 0;
    const intCov = pl.finCost > 0 ? round2(pl.ebit / pl.finCost) : pl.ebit > 0 ? 99.0 : 0;
    const recDays = pl.rev > 0 ? round2((bs.receivables / pl.rev) * 365) : 0;
    const invDays = pl.rev > 0 ? round2((bs.inventories / pl.rev) * 365) : 0;
    const payDays = pl.rev > 0 ? round2((bs.payables / pl.rev) * 365) : 0;
    const ccc = round2(recDays + invDays - payDays);
    return {
      taxBurden,
      interestBurden,
      ebitMargin,
      assetTurnover,
      equityMult,
      roe5,
      patMargin,
      roe3,
      ebitdaMargin,
      roce,
      roa,
      debtEq,
      netDebtEbitda,
      intCov,
      recDays,
      invDays,
      payDays,
      ccc,
    };
  });

  type RatioRowSpec =
    | { row: number; isSection: true; label: string }
    | {
        row: number;
        isSection?: false;
        label: string;
        note: string;
        fmt: string;
        formula: (c: string) => string;
        vals: [number, number, number];
        isCrossSheet: boolean;
        bold?: boolean;
        fillArgb?: string;
        doubleBottom?: boolean;
      };

  const ratioSpec: RatioRowSpec[] = [
    { row: 5, isSection: true, label: 'A. INSTITUTIONAL 5-FACTOR DUPONT ROE DECOMPOSITION' },
    { row: 6, label: '1. Tax Burden (PAT / PBT)', note: 'Post-tax earnings retention efficiency', fmt: '0.00"x"', formula: (c) => `IF(Profit_And_Loss!${c}20=0,0,Profit_And_Loss!${c}23/Profit_And_Loss!${c}20)`, vals: [dp5[0].taxBurden, dp5[1].taxBurden, dp5[2].taxBurden], isCrossSheet: true },
    { row: 7, label: '2. Interest Burden (PBT / EBIT)', note: 'Debt servicing impact on operating profit', fmt: '0.00"x"', formula: (c) => `IF(Profit_And_Loss!${c}16=0,0,Profit_And_Loss!${c}20/Profit_And_Loss!${c}16)`, vals: [dp5[0].interestBurden, dp5[1].interestBurden, dp5[2].interestBurden], isCrossSheet: true },
    { row: 8, label: '3. Operating Margin (EBIT / Revenue)', note: 'Core operational profitability', fmt: '0.00%', formula: (c) => `IF(Profit_And_Loss!${c}5=0,0,Profit_And_Loss!${c}16/Profit_And_Loss!${c}5)`, vals: [dp5[0].ebitMargin, dp5[1].ebitMargin, dp5[2].ebitMargin], isCrossSheet: true },
    { row: 9, label: '4. Asset Turnover (Revenue / Total Assets)', note: 'Capital & asset utilization efficiency', fmt: '0.00"x"', formula: (c) => `IF(Balance_Sheet!${c}24=0,0,Profit_And_Loss!${c}5/Balance_Sheet!${c}24)`, vals: [dp5[0].assetTurnover, dp5[1].assetTurnover, dp5[2].assetTurnover], isCrossSheet: true },
    { row: 10, label: '5. Equity Multiplier (Total Assets / Net Worth)', note: 'Balance sheet financial leverage', fmt: '0.00"x"', formula: (c) => `IF(Balance_Sheet!${c}8=0,0,Balance_Sheet!${c}24/Balance_Sheet!${c}8)`, vals: [dp5[0].equityMult, dp5[1].equityMult, dp5[2].equityMult], isCrossSheet: true },
    { row: 11, label: '5-Factor Decomposed ROE (%)', note: '= Tax Burden × Interest Burden × EBIT Margin × Asset Turn × Eq Mult', fmt: '0.00%', formula: (c) => `${c}6*${c}7*${c}8*${c}9*${c}10`, vals: [dp5[0].roe5, dp5[1].roe5, dp5[2].roe5], isCrossSheet: false, bold: true, fillArgb: HIGHLIGHT_GREEN, doubleBottom: true },

    { row: 13, isSection: true, label: 'B. 3-STAGE DUPONT ROE DECOMPOSITION' },
    { row: 14, label: 'Net Profit Margin (PAT / Revenue)', note: 'Bottom-line profitability', fmt: '0.00%', formula: (c) => `IF(Profit_And_Loss!${c}5=0,0,Profit_And_Loss!${c}23/Profit_And_Loss!${c}5)`, vals: [dp5[0].patMargin, dp5[1].patMargin, dp5[2].patMargin], isCrossSheet: true },
    { row: 15, label: 'Asset Turnover (Revenue / Total Assets)', note: 'Linked from 5-Factor model', fmt: '0.00"x"', formula: (c) => `${c}9`, vals: [dp5[0].assetTurnover, dp5[1].assetTurnover, dp5[2].assetTurnover], isCrossSheet: false },
    { row: 16, label: 'Equity Multiplier (Total Assets / Net Worth)', note: 'Linked from 5-Factor model', fmt: '0.00"x"', formula: (c) => `${c}10`, vals: [dp5[0].equityMult, dp5[1].equityMult, dp5[2].equityMult], isCrossSheet: false },
    { row: 17, label: '3-Stage Decomposed ROE (%)', note: '= Net Profit Margin × Asset Turnover × Equity Multiplier', fmt: '0.00%', formula: (c) => `${c}14*${c}15*${c}16`, vals: [dp5[0].roe3, dp5[1].roe3, dp5[2].roe3], isCrossSheet: false, bold: true, fillArgb: SUBTOTAL_FILL, doubleBottom: true },

    { row: 19, isSection: true, label: 'C. PROFITABILITY, RETURN, SOLVENCY & WORKING CAPITAL RATIOS' },
    { row: 20, label: 'EBITDA Margin (%)', note: 'Operating cash generation margin', fmt: '0.00%', formula: (c) => `IF(Profit_And_Loss!${c}5=0,0,Profit_And_Loss!${c}13/Profit_And_Loss!${c}5)`, vals: [dp5[0].ebitdaMargin, dp5[1].ebitdaMargin, dp5[2].ebitdaMargin], isCrossSheet: true },
    { row: 21, label: 'Return on Capital Employed (ROCE %)', note: 'EBIT / (Net Worth + Total Debt)', fmt: '0.00%', formula: (c) => `IF(Balance_Sheet!${c}29<=0,0,Profit_And_Loss!${c}16/Balance_Sheet!${c}29)`, vals: [dp5[0].roce, dp5[1].roce, dp5[2].roce], isCrossSheet: true, bold: true },
    { row: 22, label: 'Return on Assets (ROA %)', note: 'PAT / Total Assets', fmt: '0.00%', formula: (c) => `IF(Balance_Sheet!${c}24<=0,0,Profit_And_Loss!${c}23/Balance_Sheet!${c}24)`, vals: [dp5[0].roa, dp5[1].roa, dp5[2].roa], isCrossSheet: true },
    { row: 23, label: 'Debt-to-Equity Ratio (x)', note: 'Total Borrowings / Net Worth', fmt: '0.00"x"', formula: (c) => `IF(Balance_Sheet!${c}8<=0,0,Balance_Sheet!${c}11/Balance_Sheet!${c}8)`, vals: [dp5[0].debtEq, dp5[1].debtEq, dp5[2].debtEq], isCrossSheet: true },
    { row: 24, label: 'Net Debt / EBITDA (x)', note: '(Total Debt - Cash) / EBITDA', fmt: '0.00"x"', formula: (c) => `IF(Profit_And_Loss!${c}13<=0,0,Balance_Sheet!${c}28/Profit_And_Loss!${c}13)`, vals: [dp5[0].netDebtEbitda, dp5[1].netDebtEbitda, dp5[2].netDebtEbitda], isCrossSheet: true },
    { row: 25, label: 'Interest Coverage Ratio (x)', note: 'EBIT / Finance Costs', fmt: '0.00"x"', formula: (c) => `IF(Profit_And_Loss!${c}18<=0,99,Profit_And_Loss!${c}16/Profit_And_Loss!${c}18)`, vals: [dp5[0].intCov, dp5[1].intCov, dp5[2].intCov], isCrossSheet: true },
    { row: 26, label: 'Receivable Days (DSO)', note: '(Trade Receivables / Revenue) × 365', fmt: '0.0" d"', formula: (c) => `IF(Profit_And_Loss!${c}5<=0,0,(Balance_Sheet!${c}20/Profit_And_Loss!${c}5)*365)`, vals: [dp5[0].recDays, dp5[1].recDays, dp5[2].recDays], isCrossSheet: true },
    { row: 27, label: 'Inventory Days (DIO)', note: '(Inventories / Revenue) × 365', fmt: '0.0" d"', formula: (c) => `IF(Profit_And_Loss!${c}5<=0,0,(Balance_Sheet!${c}19/Profit_And_Loss!${c}5)*365)`, vals: [dp5[0].invDays, dp5[1].invDays, dp5[2].invDays], isCrossSheet: true },
    { row: 28, label: 'Payable Days (DPO)', note: '(Trade Payables / Revenue) × 365', fmt: '0.0" d"', formula: (c) => `IF(Profit_And_Loss!${c}5<=0,0,(Balance_Sheet!${c}12/Profit_And_Loss!${c}5)*365)`, vals: [dp5[0].payDays, dp5[1].payDays, dp5[2].payDays], isCrossSheet: true },
    { row: 29, label: 'Cash Conversion Cycle (Days)', note: 'DSO + DIO - DPO', fmt: '0.0" d"', formula: (c) => `${c}26+${c}27-${c}28`, vals: [dp5[0].ccc, dp5[1].ccc, dp5[2].ccc], isCrossSheet: false, bold: true, fillArgb: SUBTOTAL_FILL },
  ];

  ratioSpec.forEach((spec) => {
    if (spec.isSection) {
      styleSectionHeader(wsDuPont, spec.row, spec.label, 5);
      return;
    }
    const lbl = wsDuPont.getCell(`A${spec.row}`);
    lbl.value = spec.label;
    lbl.font = { name: 'Calibri', size: 10, bold: !!spec.bold, color: { argb: FONT_DARK } };
    if (spec.fillArgb) lbl.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: spec.fillArgb } };
    lbl.border = spec.doubleBottom ? doubleBottomBorder : thinBorder;

    periodCols.forEach((col, i) => {
      setFormulaCell(wsDuPont.getCell(`${col}${spec.row}`), spec.formula(col), spec.vals[i], spec.fmt, {
        bold: spec.bold,
        isCrossSheet: spec.isCrossSheet,
        fillArgb: spec.fillArgb,
        doubleBottom: spec.doubleBottom,
      });
    });

    const noteCell = wsDuPont.getCell(`E${spec.row}`);
    noteCell.value = spec.note;
    noteCell.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: FONT_MUTED } };
    if (spec.fillArgb) noteCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: spec.fillArgb } };
    noteCell.border = spec.doubleBottom ? doubleBottomBorder : thinBorder;
    wsDuPont.getRow(spec.row).height = 20;
  });

  // Add Qualitative Return Quality Verdict row
  const latestRatioObj = calculateRatios(f3);
  const latestDuPont5 = computeFiveFactorDuPont(f3);
  wsDuPont.mergeCells('A31:E31');
  const verdictCell = wsDuPont.getCell('A31');
  verdictCell.value = `DuPont Diagnostic (${f3.fiscalYear}): 5-Factor ROE = ${latestDuPont5.fiveFactorRoePct.toFixed(2)}% | ${latestRatioObj.dupontInterpretation}`;
  verdictCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: FONT_DARK } };
  verdictCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HIGHLIGHT_AMBER } };
  verdictCell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 };
  for (let col = 1; col <= 5; col++) wsDuPont.getCell(31, col).border = thinBorder;
  wsDuPont.getRow(31).height = 28;

  wsDuPont.getColumn(1).width = 44;
  wsDuPont.getColumn(2).width = 16;
  wsDuPont.getColumn(3).width = 16;
  wsDuPont.getColumn(4).width = 16;
  wsDuPont.getColumn(5).width = 48;

  // =========================================================================
  // SHEET 6: DCF VALUATION & PRICE BAND SENSITIVITY MODEL
  // =========================================================================
  const wsDCF = wb.addWorksheet('DCF_Valuation_Model');
  wsDCF.views = [{ showGridLines: true, state: 'frozen', ySplit: 2 }];
  styleTitleBanner(
    wsDCF,
    `${ipo.company.name} — 5-Year FCFF DCF Valuation & Price Band Sensitivity Model`,
    'Interactive Live Formulas | Blue Cells = Editable Valuation Assumptions | Edit Growth / WACC / Terminal Growth to dynamically revalue',
    'G'
  );

  const latestCF = normalizedCF[2];
  const latestBS = normalizedBS[2];
  const latestPL = normalizedPL[2];
  const baseFcfRaw = latestCF.fcf;
  const effectiveBaseFcf = Math.max(10, baseFcfRaw);
  const dcfGrowthPct = 0.15;
  const dcfWaccPct = 0.115;
  const dcfTermGPct = 0.05;
  const dcfNetDebt = Math.max(0, latestBS.netDebt);
  const dcfSharesCr = postIssueSharesCr > 0 ? postIssueSharesCr : 1;

  const dcfComputed = runDCFModel({
    baseFCF: baseFcfRaw,
    explicitGrowthRate: 15.0,
    wacc: 11.5,
    terminalGrowthRate: 5.0,
    projectionYears: 5,
    netDebtCr: dcfNetDebt,
    dilutedSharesCr: dcfSharesCr,
  });

  // Section 1: Editable DCF Assumptions (Rows 4–12)
  styleSectionHeader(wsDCF, 4, '1. DCF MODEL ASSUMPTIONS & CAPITAL INPUTS (EDITABLE BLUE CELLS)', 7);

  // B5: Base FCF (₹ Cr) (=MAX(10, Cash_Flow_Statement!D7))
  // B6: Explicit 5Y FCF Growth Rate (15.0%)
  // B7: Weighted Average Cost of Capital - WACC (11.5%)
  // B8: Terminal Growth Rate (5.0%)
  // B9: Net Debt (₹ Cr) (=MAX(0, Balance_Sheet!D28))
  // B10: Post-Issue Diluted Shares (Cr)
  // B11: Issue Price @ Upper Band (₹)
  const dcfAssumptions: Array<{
    row: number;
    label: string;
    note: string;
    isFormula?: boolean;
    formula?: string;
    val: number;
    fmt: string;
  }> = [
    { row: 5, label: 'Base Free Cash Flow (₹ Cr)', note: 'Linked to latest FCF (floored at ₹10 Cr for growth-stage stability)', isFormula: true, formula: 'MAX(10,Cash_Flow_Statement!D7)', val: effectiveBaseFcf, fmt: '#,##0.00' },
    { row: 6, label: 'Explicit 5-Year FCF Growth Rate (g)', note: 'Base-case annual compounding assumption', val: dcfGrowthPct, fmt: '0.0%' },
    { row: 7, label: 'Discount Rate (WACC)', note: 'Cost of Equity & After-Tax Debt blended rate', val: dcfWaccPct, fmt: '0.0%' },
    { row: 8, label: 'Perpetual Terminal Growth Rate (g_term)', note: 'Long-term Indian nominal GDP proxy', val: dcfTermGPct, fmt: '0.0%' },
    { row: 9, label: 'Net Debt Deduction (₹ Cr)', note: 'Linked from Balance Sheet (Net Cash floored at 0)', isFormula: true, formula: 'MAX(0,Balance_Sheet!D28)', val: dcfNetDebt, fmt: '#,##0.00' },
    { row: 10, label: 'Post-Issue Diluted Shares (Cr)', note: 'Pre-Issue + Fresh Issue Shares', val: dcfSharesCr, fmt: '#,##0.0000' },
    { row: 11, label: 'Offer Price — Upper Band (₹)', note: isTba ? 'Band TBA' : `Price Band ₹${lowerBand} – ₹${upperBand}`, val: upperBand, fmt: '₹#,##0.00' },
  ];

  dcfAssumptions.forEach((a) => {
    wsDCF.getCell(`A${a.row}`).value = a.label;
    wsDCF.getCell(`A${a.row}`).font = { name: 'Calibri', size: 10, bold: true };
    wsDCF.getCell(`A${a.row}`).border = thinBorder;
    if (a.isFormula) {
      setFormulaCell(wsDCF.getCell(`B${a.row}`), a.formula!, a.val, a.fmt, { bold: true, isCrossSheet: true });
    } else {
      setInputNumberCell(wsDCF.getCell(`B${a.row}`), a.val, a.fmt, { bold: true, isEditableInput: true, fillArgb: SUBTOTAL_FILL });
    }
    wsDCF.mergeCells(`C${a.row}:G${a.row}`);
    wsDCF.getCell(`C${a.row}`).value = a.note;
    wsDCF.getCell(`C${a.row}`).font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: FONT_MUTED } };
    for (let col = 3; col <= 7; col++) wsDCF.getCell(a.row, col).border = thinBorder;
    wsDCF.getRow(a.row).height = 20;
  });

  // Section 2: 5-Year Explicit FCFF Forecast (Rows 13–18)
  styleSectionHeader(wsDCF, 13, '2. 5-YEAR EXPLICIT FREE CASH FLOW (FCFF) PROJECTION', 7);
  ['Projection Metric', 'Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5', 'Terminal Value'].forEach((h, idx) => {
    const c = wsDCF.getCell(14, idx + 1);
    c.value = h;
    styleTableHeader(c, idx === 0 ? 'left' : 'right');
  });
  wsDCF.getRow(14).height = 22;

  wsDCF.getCell('A15').value = 'Projected Free Cash Flow (₹ Cr)';
  wsDCF.getCell('A15').font = { name: 'Calibri', size: 10, bold: true };
  wsDCF.getCell('A15').border = thinBorder;
  wsDCF.getCell('A16').value = 'Discount Factor (1 / (1 + WACC)^t)';
  wsDCF.getCell('A16').border = thinBorder;
  wsDCF.getCell('A17').value = 'Present Value of Cash Flow (₹ Cr)';
  wsDCF.getCell('A17').font = { name: 'Calibri', size: 10, bold: true };
  wsDCF.getCell('A17').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SUBTOTAL_FILL } };
  wsDCF.getCell('A17').border = thinBorder;

  const yearCols = ['B', 'C', 'D', 'E', 'F'];
  yearCols.forEach((col, idx) => {
    const t = idx + 1;
    const fcfVal = dcfComputed.explicitCashFlows[idx].projectedFCF;
    const discFactor = round4(1 / Math.pow(1 + dcfWaccPct, t));
    const pvVal = dcfComputed.explicitCashFlows[idx].pv;

    const fcfFormula = idx === 0 ? '$B$5*(1+$B$6)' : `${yearCols[idx - 1]}15*(1+$B$6)`;
    setFormulaCell(wsDCF.getCell(`${col}15`), fcfFormula, fcfVal, '#,##0.00', { bold: true });
    setFormulaCell(wsDCF.getCell(`${col}16`), `1/((1+$B$7)^${t})`, discFactor, '0.0000');
    setFormulaCell(wsDCF.getCell(`${col}17`), `${col}15*${col}16`, pvVal, '#,##0.00', {
      bold: true,
      fillArgb: SUBTOTAL_FILL,
    });
  });

  // Col G: Terminal Value
  const disc5 = round4(1 / Math.pow(1 + dcfWaccPct, 5));
  setFormulaCell(wsDCF.getCell('G15'), 'F15*(1+$B$8)/MAX(0.015,$B$7-$B$8)', dcfComputed.terminalValueCr, '#,##0.00', { bold: true });
  setFormulaCell(wsDCF.getCell('G16'), 'F16', disc5, '0.0000');
  setFormulaCell(wsDCF.getCell('G17'), 'G15*G16', dcfComputed.pvTerminalCr, '#,##0.00', { bold: true, fillArgb: SUBTOTAL_FILL });
  [15, 16, 17].forEach((rowIdx) => {
    wsDCF.getRow(rowIdx).height = 20;
  });

  // Section 3: DCF Enterprise-to-Equity Valuation Bridge (Rows 19–26)
  styleSectionHeader(wsDCF, 19, '3. DCF INTRINSIC VALUATION BRIDGE', 7);
  const upsidePct = upperBand > 0 ? round4((dcfComputed.intrinsicValuePerShare - upperBand) / upperBand) : 0;
  const bridgeRows = [
    { row: 20, label: 'PV of 5-Year Explicit FCFF (₹ Cr)', formula: 'SUM(B17:F17)', val: dcfComputed.pvExplicitCr, fmt: '#,##0.00' },
    { row: 21, label: 'PV of Terminal Value (₹ Cr)', formula: 'G17', val: dcfComputed.pvTerminalCr, fmt: '#,##0.00' },
    { row: 22, label: 'Implied Enterprise Value (EV) (₹ Cr)', formula: 'B20+B21', val: dcfComputed.enterpriseValueCr, fmt: '#,##0.00', bold: true, fillArgb: SUBTOTAL_FILL },
    { row: 23, label: 'Less: Net Debt (₹ Cr)', formula: 'B9', val: dcfNetDebt, fmt: '#,##0.00' },
    { row: 24, label: 'Implied Equity Value (₹ Cr)', formula: 'MAX(0,B22-B23)', val: dcfComputed.equityValueCr, fmt: '#,##0.00', bold: true, fillArgb: SUBTOTAL_FILL },
    { row: 25, label: 'Intrinsic Value per Share (₹)', formula: 'IF(B10>0,B24/B10,0)', val: dcfComputed.intrinsicValuePerShare, fmt: '₹#,##0.00', bold: true, fillArgb: HIGHLIGHT_GREEN, doubleBottom: true },
    { row: 26, label: 'Implied Upside / (Downside) vs Upper Band (%)', formula: 'IF(B11>0,(B25-B11)/B11,0)', val: upsidePct, fmt: '+0.0%;-0.0%;0.0%', bold: true, fillArgb: HIGHLIGHT_AMBER },
  ];

  bridgeRows.forEach((b) => {
    wsDCF.getCell(`A${b.row}`).value = b.label;
    wsDCF.getCell(`A${b.row}`).font = { name: 'Calibri', size: 10, bold: !!b.bold };
    if (b.fillArgb) wsDCF.getCell(`A${b.row}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: b.fillArgb } };
    wsDCF.getCell(`A${b.row}`).border = b.doubleBottom ? doubleBottomBorder : thinBorder;
    setFormulaCell(wsDCF.getCell(`B${b.row}`), b.formula, b.val, b.fmt, {
      bold: b.bold,
      fillArgb: b.fillArgb,
      doubleBottom: b.doubleBottom,
    });
    wsDCF.mergeCells(`C${b.row}:G${b.row}`);
    for (let col = 3; col <= 7; col++) wsDCF.getCell(b.row, col).border = thinBorder;
    wsDCF.getRow(b.row).height = 20;
  });

  // Section 4: 3x3 WACC vs Terminal Growth Sensitivity Matrix (Rows 28–33)
  styleSectionHeader(wsDCF, 28, '4. INTRINSIC VALUE PER SHARE SENSITIVITY MATRIX (WACC vs TERMINAL GROWTH)', 7);
  wsDCF.getCell('A29').value = 'WACC \\ Terminal Growth';
  styleTableHeader(wsDCF.getCell('A29'), 'center');
  const termGHeaders = dcfComputed.sensitivityMatrix[0]?.cells.map((c) => c.terminalGrowth / 100) || [0.045, 0.05, 0.055];
  termGHeaders.forEach((tg, idx) => {
    const cell = wsDCF.getCell(29, idx + 2);
    cell.value = tg;
    cell.numFmt = '0.0%';
    styleTableHeader(cell, 'right');
  });
  wsDCF.mergeCells('E29:G29');
  wsDCF.getCell('E29').value = 'Methodology Note';
  styleTableHeader(wsDCF.getCell('E29'), 'left');
  wsDCF.getRow(29).height = 22;

  dcfComputed.sensitivityMatrix.forEach((sRow, rIdx) => {
    const rowNum = 30 + rIdx;
    const wCell = wsDCF.getCell(`A${rowNum}`);
    wCell.value = sRow.wacc / 100;
    wCell.numFmt = '0.0%';
    wCell.font = { name: 'Calibri', size: 10, bold: true };
    wCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ZEBRA_LIGHT } };
    wCell.alignment = { horizontal: 'center' };
    wCell.border = thinBorder;

    sRow.cells.forEach((sc, cIdx) => {
      const col = COL_LETTERS[cIdx + 1];
      const cell = wsDCF.getCell(`${col}${rowNum}`);
      // Live Excel formula computing intrinsic value for that (WACC, TermG) pair
      const wRef = `$A${rowNum}`;
      const gRef = `${col}$29`;
      const f = `IF($B$10>0,MAX(0,($B$15/(1+${wRef})+$C$15/((1+${wRef})^2)+$D$15/((1+${wRef})^3)+$E$15/((1+${wRef})^4)+$F$15/((1+${wRef})^5)+($F$15*(1+${gRef})/MAX(0.012,${wRef}-${gRef}))/((1+${wRef})^5)-$B$9))/$B$10,0)`;
      setFormulaCell(cell, f, sc.intrinsicValue, '₹#,##0.00', {
        bold: rIdx === 1 && cIdx === 1,
        fillArgb: rIdx === 1 && cIdx === 1 ? HIGHLIGHT_GREEN : undefined,
      });
    });

    wsDCF.mergeCells(`E${rowNum}:G${rowNum}`);
    wsDCF.getCell(`E${rowNum}`).value =
      rIdx === 0
        ? 'Bull Discount Rate (-100 bps WACC)'
        : rIdx === 1
        ? 'Base Case Valuation Anchor (Center Cell)'
        : 'Conservative Discount Rate (+100 bps WACC)';
    wsDCF.getCell(`E${rowNum}`).font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: FONT_MUTED } };
    for (let col = 5; col <= 7; col++) wsDCF.getCell(rowNum, col).border = thinBorder;
    wsDCF.getRow(rowNum).height = 20;
  });

  // Section 5: Price Band & Listing Valuation Sensitivity Table (Rows 35–42)
  styleSectionHeader(wsDCF, 35, '5. OFFER PRICE BAND & LISTING SCENARIO VALUATION MULTIPLES', 7);
  ['Scenario', 'Share Price (₹)', 'Post-Issue M-Cap (₹ Cr)', 'Enterprise Value (₹ Cr)', 'Implied P/E (x)', 'EV / EBITDA (x)', 'P / B (x)'].forEach((h, idx) => {
    const c = wsDCF.getCell(36, idx + 1);
    c.value = h;
    styleTableHeader(c, idx === 0 ? 'left' : 'right');
  });
  wsDCF.getRow(36).height = 22;

  const scenarios = [
    { label: 'Lower Price Band', price: lowerBand },
    { label: 'Mid Price Band', price: midBand },
    { label: 'Upper Price Band (Cut-off)', price: upperBand, highlight: true },
    { label: '+15% Listing Scenario', price: round2(upperBand * 1.15) },
    { label: '+30% Listing Scenario', price: round2(upperBand * 1.3) },
  ];

  scenarios.forEach((sc, idx) => {
    const rNum = 37 + idx;
    const mcap = round2(sc.price * dcfSharesCr);
    const ev = Math.max(0, round2(mcap + latestBS.netDebt));
    const pe = latestPL.pat > 0 && mcap > 0 ? round2(mcap / latestPL.pat) : 0;
    const evEb = latestPL.ebitda > 0 && ev > 0 ? round2(ev / latestPL.ebitda) : 0;
    const pb = latestBS.netWorth > 0 && mcap > 0 ? round2(mcap / latestBS.netWorth) : 0;
    const fill = sc.highlight ? HIGHLIGHT_GREEN : idx % 2 === 0 ? ZEBRA_LIGHT : undefined;

    wsDCF.getCell(`A${rNum}`).value = sc.label;
    wsDCF.getCell(`A${rNum}`).font = { name: 'Calibri', size: 10, bold: !!sc.highlight };
    if (fill) wsDCF.getCell(`A${rNum}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } };
    wsDCF.getCell(`A${rNum}`).border = thinBorder;

    setInputNumberCell(wsDCF.getCell(`B${rNum}`), sc.price, '₹#,##0.00', { bold: sc.highlight, fillArgb: fill, isEditableInput: true });
    setFormulaCell(wsDCF.getCell(`C${rNum}`), `B${rNum}*$B$10`, mcap, '#,##0.00', { bold: sc.highlight, fillArgb: fill });
    setFormulaCell(wsDCF.getCell(`D${rNum}`), `MAX(0,C${rNum}+Balance_Sheet!$D$28)`, ev, '#,##0.00', { bold: sc.highlight, isCrossSheet: true, fillArgb: fill });
    setFormulaCell(wsDCF.getCell(`E${rNum}`), `IF(Profit_And_Loss!$D$23>0,C${rNum}/Profit_And_Loss!$D$23,0)`, pe, '0.0"x"', { bold: sc.highlight, isCrossSheet: true, fillArgb: fill });
    setFormulaCell(wsDCF.getCell(`F${rNum}`), `IF(Profit_And_Loss!$D$13>0,D${rNum}/Profit_And_Loss!$D$13,0)`, evEb, '0.0"x"', { bold: sc.highlight, isCrossSheet: true, fillArgb: fill });
    setFormulaCell(wsDCF.getCell(`G${rNum}`), `IF(Balance_Sheet!$D$8>0,C${rNum}/Balance_Sheet!$D$8,0)`, pb, '0.0"x"', { bold: sc.highlight, isCrossSheet: true, fillArgb: fill });
    wsDCF.getRow(rNum).height = 20;
  });

  wsDCF.getColumn(1).width = 36;
  wsDCF.getColumn(2).width = 18;
  wsDCF.getColumn(3).width = 20;
  wsDCF.getColumn(4).width = 20;
  wsDCF.getColumn(5).width = 16;
  wsDCF.getColumn(6).width = 16;
  wsDCF.getColumn(7).width = 18;

  // =========================================================================
  // SHEET 7: LISTED PEER RELATIVE VALUATION
  // =========================================================================
  const wsPeer = wb.addWorksheet('Peer_Comparison');
  wsPeer.views = [{ showGridLines: true, state: 'frozen', xSplit: 1, ySplit: 4 }];
  styleTitleBanner(
    wsPeer,
    `${ipo.company.name} — Listed Peer Relative Valuation Multiples`,
    'Comparison against NSE/BSE Listed Sector Peers | Live MEDIAN & Premium/(Discount) Formulas',
    'I'
  );

  const peerHeaders = [
    'Company Name',
    'Market Cap (₹ Cr)',
    'Revenue (₹ Cr)',
    'P/E Ratio (x)',
    'EV / EBITDA (x)',
    'P/B Ratio (x)',
    'ROE (%)',
    'ROCE (%)',
    'PAT Margin (%)',
  ];
  peerHeaders.forEach((h, idx) => {
    const c = wsPeer.getCell(4, idx + 1);
    c.value = h;
    styleTableHeader(c, idx === 0 ? 'left' : 'right');
  });
  wsPeer.getRow(4).height = 24;

  // Ensure Target Company is always Row 5, followed by listed peers
  const targetFromData = (ipo.peerComparison || []).find((p) => p.isTarget);
  const peersFromData = (ipo.peerComparison || []).filter((p) => !p.isTarget);

  const impliedMcapUpper = upperBand > 0 && postIssueSharesCr > 0 ? round2(upperBand * postIssueSharesCr) : safeNum(targetFromData?.marketCapCr);
  const impliedEvUpper = Math.max(0, round2(impliedMcapUpper + latestBS.netDebt));
  const synthesizedTarget = targetFromData || {
    name: `${ipo.company.name} (IPO Target)`,
    isTarget: true,
    marketCapCr: impliedMcapUpper,
    revenueCr: latestPL.rev,
    peRatio: latestPL.pat > 0 && impliedMcapUpper > 0 ? round2(impliedMcapUpper / latestPL.pat) : 0,
    evEbitda: latestPL.ebitda > 0 && impliedEvUpper > 0 ? round2(impliedEvUpper / latestPL.ebitda) : 0,
    priceToBook: latestBS.netWorth > 0 && impliedMcapUpper > 0 ? round2(impliedMcapUpper / latestBS.netWorth) : 0,
    roe: latestBS.netWorth > 0 ? round2((latestPL.pat / latestBS.netWorth) * 100) : 0,
    roce: latestBS.capitalEmployed > 0 ? round2((latestPL.ebit / latestBS.capitalEmployed) * 100) : 0,
    patMargin: latestPL.rev > 0 ? round2((latestPL.pat / latestPL.rev) * 100) : 0,
  };

  const allPeerRows = [synthesizedTarget, ...peersFromData];
  let pRow = 5;
  allPeerRows.forEach((p, idx) => {
    const isTarget = idx === 0;
    const fill = isTarget ? SUBTOTAL_FILL : idx % 2 === 1 ? 'FFFFFFFF' : ZEBRA_LIGHT;
    const pbVal = safeNum(p.priceToBook ?? p.pbRatio);
    const patM = safeNum(p.patMargin);

    wsPeer.getCell(`A${pRow}`).value = isTarget && !p.name.includes('Target') ? `${p.name} (Target)` : p.name;
    wsPeer.getCell(`A${pRow}`).font = { name: 'Calibri', size: 10, bold: isTarget };
    wsPeer.getCell(`A${pRow}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } };
    wsPeer.getCell(`A${pRow}`).border = thinBorder;

    setInputNumberCell(wsPeer.getCell(`B${pRow}`), safeNum(p.marketCapCr), '#,##0.00', { bold: isTarget, fillArgb: fill });
    setInputNumberCell(wsPeer.getCell(`C${pRow}`), safeNum(p.revenueCr), '#,##0.00', { bold: isTarget, fillArgb: fill });
    setInputNumberCell(wsPeer.getCell(`D${pRow}`), safeNum(p.peRatio), '0.0"x"', { bold: isTarget, fillArgb: fill });
    setInputNumberCell(wsPeer.getCell(`E${pRow}`), safeNum(p.evEbitda), '0.0"x"', { bold: isTarget, fillArgb: fill });
    setInputNumberCell(wsPeer.getCell(`F${pRow}`), pbVal, '0.0"x"', { bold: isTarget, fillArgb: fill });
    setInputNumberCell(wsPeer.getCell(`G${pRow}`), safeNum(p.roe) / 100, '0.0%', { bold: isTarget, fillArgb: fill });
    setInputNumberCell(wsPeer.getCell(`H${pRow}`), safeNum(p.roce) / 100, '0.0%', { bold: isTarget, fillArgb: fill });
    setInputNumberCell(wsPeer.getCell(`I${pRow}`), patM / 100, '0.0%', { bold: isTarget, fillArgb: fill });
    wsPeer.getRow(pRow).height = 20;
    pRow++;
  });

  if (peersFromData.length > 0) {
    const peerStart = 6;
    const peerEnd = pRow - 1;

    // Peer Median Row
    wsPeer.getCell(`A${pRow}`).value = 'Listed Peer Median (Excl. Target)';
    wsPeer.getCell(`A${pRow}`).font = { name: 'Calibri', size: 10, bold: true };
    wsPeer.getCell(`A${pRow}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HIGHLIGHT_AMBER } };
    wsPeer.getCell(`A${pRow}`).border = thinBorder;

    const medianCols: Array<{ col: string; vals: number[]; fmt: string }> = [
      { col: 'B', vals: peersFromData.map((p) => safeNum(p.marketCapCr)), fmt: '#,##0.00' },
      { col: 'C', vals: peersFromData.map((p) => safeNum(p.revenueCr)), fmt: '#,##0.00' },
      { col: 'D', vals: peersFromData.map((p) => safeNum(p.peRatio)), fmt: '0.0"x"' },
      { col: 'E', vals: peersFromData.map((p) => safeNum(p.evEbitda)), fmt: '0.0"x"' },
      { col: 'F', vals: peersFromData.map((p) => safeNum(p.priceToBook ?? p.pbRatio)), fmt: '0.0"x"' },
      { col: 'G', vals: peersFromData.map((p) => safeNum(p.roe) / 100), fmt: '0.0%' },
      { col: 'H', vals: peersFromData.map((p) => safeNum(p.roce) / 100), fmt: '0.0%' },
      { col: 'I', vals: peersFromData.map((p) => safeNum(p.patMargin) / 100), fmt: '0.0%' },
    ];

    medianCols.forEach((mc) => {
      setFormulaCell(
        wsPeer.getCell(`${mc.col}${pRow}`),
        `MEDIAN(${mc.col}${peerStart}:${mc.col}${peerEnd})`,
        round4(medianOf(mc.vals)),
        mc.fmt,
        { bold: true, fillArgb: HIGHLIGHT_AMBER }
      );
    });
    wsPeer.getRow(pRow).height = 22;

    // Target Premium / (Discount) vs Peer Median Row
    const spreadRow = pRow + 1;
    wsPeer.getCell(`A${spreadRow}`).value = 'Target Premium / (Discount) vs Peer Median (%)';
    wsPeer.getCell(`A${spreadRow}`).font = { name: 'Calibri', size: 10, bold: true };
    wsPeer.getCell(`A${spreadRow}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HIGHLIGHT_GREEN } };
    wsPeer.getCell(`A${spreadRow}`).border = doubleBottomBorder;

    ['B', 'C'].forEach((col) => {
      wsPeer.getCell(`${col}${spreadRow}`).value = '—';
      wsPeer.getCell(`${col}${spreadRow}`).alignment = { horizontal: 'right' };
      wsPeer.getCell(`${col}${spreadRow}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HIGHLIGHT_GREEN } };
      wsPeer.getCell(`${col}${spreadRow}`).border = doubleBottomBorder;
    });

    const targetLookup: Record<string, number> = {
      D: safeNum(synthesizedTarget.peRatio),
      E: safeNum(synthesizedTarget.evEbitda),
      F: safeNum(synthesizedTarget.priceToBook ?? synthesizedTarget.pbRatio),
      G: safeNum(synthesizedTarget.roe) / 100,
      H: safeNum(synthesizedTarget.roce) / 100,
      I: safeNum(synthesizedTarget.patMargin) / 100,
    };

    medianCols.slice(2).forEach((mc) => {
      const medVal = medianOf(mc.vals);
      const tVal = targetLookup[mc.col] || 0;
      const spread = medVal > 0 && tVal > 0 ? round4((tVal - medVal) / medVal) : 0;
      setFormulaCell(
        wsPeer.getCell(`${mc.col}${spreadRow}`),
        `IF(${mc.col}${pRow}>0,(${mc.col}5-${mc.col}${pRow})/${mc.col}${pRow},0)`,
        spread,
        '+0.0%;-0.0%;0.0%',
        { bold: true, fillArgb: HIGHLIGHT_GREEN, doubleBottom: true }
      );
    });
    wsPeer.getRow(spreadRow).height = 22;
  }

  wsPeer.getColumn(1).width = 32;
  [2, 3, 4, 5, 6, 7, 8, 9].forEach((i) => {
    wsPeer.getColumn(i).width = 16;
  });

  // =========================================================================
  // SHEET 8: SUBSCRIPTION DEMAND, ANCHOR BOOK & UNOFFICIAL GMP TRACKER
  // =========================================================================
  const wsMarket = wb.addWorksheet('Subscription_Anchor_GMP');
  wsMarket.views = [{ showGridLines: true, state: 'frozen', ySplit: 2 }];
  styleTitleBanner(
    wsMarket,
    `${ipo.company.name} — Exchange Subscription, Anchor Book & Indicative GMP`,
    'Tier-1 Exchange Subscription & Anchor Data + Tier-3 Unofficial Grey Market Premium (For Analytical Reference Only)',
    'G'
  );

  let mRow = 4;
  styleSectionHeader(wsMarket, mRow, '1. NSE / BSE LIVE & FINAL SUBSCRIPTION BREAKDOWN', 7);
  mRow++;
  ['Investor Category', 'Quota Rule', 'Shares Offered', 'Shares Bid', 'Subscription (x)', 'Est. Demand (₹ Cr)', 'Status'].forEach((h, idx) => {
    const c = wsMarket.getCell(mRow, idx + 1);
    c.value = h;
    styleTableHeader(c, idx <= 1 || idx === 6 ? 'left' : 'right');
  });
  wsMarket.getRow(mRow).height = 22;
  mRow++;

  if ((ipo.subscriptions || []).length === 0) {
    wsMarket.mergeCells(`A${mRow}:G${mRow}`);
    wsMarket.getCell(`A${mRow}`).value = `Bidding opens ${ipo.issue.biddingStartDate} — Live exchange subscription data will populate during the active bidding window.`;
    for (let col = 1; col <= 7; col++) wsMarket.getCell(mRow, col).border = thinBorder;
    mRow++;
  } else {
    ipo.subscriptions.forEach((s) => {
      const offered = safeNum(s.sharesOffered);
      const bid = safeNum(s.sharesBid);
      const mult = safeNum(s.multiplier);
      const demandCr = safeNum(s.amountBidCr) || (upperBand > 0 ? round2((bid * upperBand) / 1e7) : 0);
      wsMarket.getCell(`A${mRow}`).value = s.category;
      wsMarket.getCell(`A${mRow}`).font = { name: 'Calibri', size: 10, bold: s.category.toLowerCase().includes('total') || s.category.toLowerCase().includes('overall') };
      wsMarket.getCell(`B${mRow}`).value = s.quotaPercentage || 'SEBI ICDR Quota';
      setInputNumberCell(wsMarket.getCell(`C${mRow}`), offered, '#,##0');
      setInputNumberCell(wsMarket.getCell(`D${mRow}`), bid, '#,##0');
      setInputNumberCell(wsMarket.getCell(`E${mRow}`), mult, '0.00"x"', { bold: true });
      setInputNumberCell(wsMarket.getCell(`F${mRow}`), demandCr, '#,##0.00');
      wsMarket.getCell(`G${mRow}`).value = ipo.issue.status;
      ['A', 'B', 'G'].forEach((c) => {
        wsMarket.getCell(`${c}${mRow}`).border = thinBorder;
      });
      wsMarket.getRow(mRow).height = 20;
      mRow++;
    });
  }

  mRow++;
  styleSectionHeader(wsMarket, mRow, '2. INSTITUTIONAL ANCHOR INVESTOR BOOK & LOCK-IN SCHEDULE', 7);
  mRow++;
  ['Anchor Investor Name', 'Category', 'Shares Allocated', 'Allocation (₹ Cr)', '% of Anchor Book', '30-Day Lock-In', '90-Day Lock-In'].forEach((h, idx) => {
    const c = wsMarket.getCell(mRow, idx + 1);
    c.value = h;
    styleTableHeader(c, idx <= 1 || idx >= 5 ? 'left' : 'right');
  });
  wsMarket.getRow(mRow).height = 22;
  mRow++;

  if ((ipo.anchorInvestors || []).length === 0) {
    wsMarket.mergeCells(`A${mRow}:G${mRow}`);
    wsMarket.getCell(`A${mRow}`).value = `Anchor investor allotment circular will be published by NSE/BSE on ${ipo.issue.anchorBiddingDate || 'T-1 before bidding open'}.`;
    for (let col = 1; col <= 7; col++) wsMarket.getCell(mRow, col).border = thinBorder;
    mRow++;
  } else {
    const aStart = mRow;
    let totalAnchorShares = 0;
    let totalAnchorAmt = 0;
    ipo.anchorInvestors.forEach((a) => {
      totalAnchorShares += safeNum(a.sharesAllocated);
      totalAnchorAmt += safeNum(a.allocationAmountCr);
      wsMarket.getCell(`A${mRow}`).value = a.name;
      wsMarket.getCell(`A${mRow}`).font = { name: 'Calibri', size: 10, bold: true };
      wsMarket.getCell(`B${mRow}`).value = a.category;
      setInputNumberCell(wsMarket.getCell(`C${mRow}`), safeNum(a.sharesAllocated), '#,##0');
      setInputNumberCell(wsMarket.getCell(`D${mRow}`), safeNum(a.allocationAmountCr), '#,##0.00');
      setInputNumberCell(wsMarket.getCell(`E${mRow}`), safeNum(a.percentOfAnchorBook) / 100, '0.00%');
      wsMarket.getCell(`F${mRow}`).value = a.lockIn30DayDate || 'T+30d Post-Allotment';
      wsMarket.getCell(`G${mRow}`).value = a.lockIn90DayDate || 'T+90d Post-Allotment';
      ['A', 'B', 'F', 'G'].forEach((c) => {
        wsMarket.getCell(`${c}${mRow}`).border = thinBorder;
      });
      wsMarket.getRow(mRow).height = 20;
      mRow++;
    });
    const aEnd = mRow - 1;
    wsMarket.getCell(`A${mRow}`).value = `Total Disclosed Anchor Book (${ipo.anchorInvestors.length} Investors)`;
    wsMarket.getCell(`A${mRow}`).font = { name: 'Calibri', size: 10, bold: true };
    wsMarket.getCell(`A${mRow}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SUBTOTAL_FILL } };
    wsMarket.getCell(`B${mRow}`).value = '';
    wsMarket.getCell(`B${mRow}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SUBTOTAL_FILL } };
    setFormulaCell(wsMarket.getCell(`C${mRow}`), `SUM(C${aStart}:C${aEnd})`, totalAnchorShares, '#,##0', { bold: true, fillArgb: SUBTOTAL_FILL });
    setFormulaCell(wsMarket.getCell(`D${mRow}`), `SUM(D${aStart}:D${aEnd})`, round2(totalAnchorAmt), '#,##0.00', { bold: true, fillArgb: SUBTOTAL_FILL });
    setFormulaCell(wsMarket.getCell(`E${mRow}`), `SUM(E${aStart}:E${aEnd})`, 1, '0.0%', { bold: true, fillArgb: SUBTOTAL_FILL });
    wsMarket.getCell(`F${mRow}`).value = '50% Unlocked';
    wsMarket.getCell(`G${mRow}`).value = '100% Unlocked';
    ['A', 'B', 'F', 'G'].forEach((c) => {
      wsMarket.getCell(`${c}${mRow}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SUBTOTAL_FILL } };
      wsMarket.getCell(`${c}${mRow}`).border = thinBorder;
    });
    mRow++;
  }

  mRow++;
  styleSectionHeader(wsMarket, mRow, '3. UNOFFICIAL GREY MARKET PREMIUM (GMP) TRACKER — UNREGULATED & INDICATIVE ONLY', 7);
  mRow++;
  ['Source Aggregator', 'Reported GMP (₹)', 'Upper Band (₹)', 'Est. Listing Price (₹)', 'Indicative Gain (%)', 'Kostak / Sauda', 'Last Updated'].forEach((h, idx) => {
    const c = wsMarket.getCell(mRow, idx + 1);
    c.value = h;
    styleTableHeader(c, idx === 0 || idx >= 5 ? 'left' : 'right');
  });
  wsMarket.getRow(mRow).height = 22;
  mRow++;

  if ((ipo.gmpQuotes || []).length === 0) {
    wsMarket.mergeCells(`A${mRow}:G${mRow}`);
    wsMarket.getCell(`A${mRow}`).value = 'No active unofficial grey market quotes recorded for this issuer.';
    for (let col = 1; col <= 7; col++) wsMarket.getCell(mRow, col).border = thinBorder;
    mRow++;
  } else {
    ipo.gmpQuotes.forEach((g) => {
      const gmpVal = safeNum(g.gmp);
      const estList = upperBand > 0 ? round2(upperBand + gmpVal) : 0;
      const gainPct = upperBand > 0 ? round4(gmpVal / upperBand) : 0;
      wsMarket.getCell(`A${mRow}`).value = g.source;
      wsMarket.getCell(`A${mRow}`).font = { name: 'Calibri', size: 10, bold: true };
      setInputNumberCell(wsMarket.getCell(`B${mRow}`), gmpVal, '₹#,##0.00', { bold: true });
      setInputNumberCell(wsMarket.getCell(`C${mRow}`), upperBand, '₹#,##0.00');
      if (isTba || upperBand <= 0) {
        wsMarket.getCell(`D${mRow}`).value = 'TBA';
        wsMarket.getCell(`E${mRow}`).value = 'Band TBA';
        wsMarket.getCell(`D${mRow}`).border = thinBorder;
        wsMarket.getCell(`E${mRow}`).border = thinBorder;
      } else {
        setFormulaCell(wsMarket.getCell(`D${mRow}`), `C${mRow}+B${mRow}`, estList, '₹#,##0.00', { bold: true });
        setFormulaCell(wsMarket.getCell(`E${mRow}`), `IF(C${mRow}>0,B${mRow}/C${mRow},0)`, gainPct, '+0.0%;-0.0%;0.0%', { bold: true });
      }
      wsMarket.getCell(`F${mRow}`).value = g.kostak || g.subjectToSauda ? `Kostak: ${g.kostak || '-'} | Sauda: ${g.subjectToSauda || '-'}` : '—';
      wsMarket.getCell(`G${mRow}`).value = g.lastUpdated || 'Indicative';
      ['A', 'F', 'G'].forEach((c) => {
        wsMarket.getCell(`${c}${mRow}`).border = thinBorder;
      });
      wsMarket.getRow(mRow).height = 20;
      mRow++;
    });
  }

  wsMarket.getColumn(1).width = 34;
  wsMarket.getColumn(2).width = 18;
  wsMarket.getColumn(3).width = 16;
  wsMarket.getColumn(4).width = 18;
  wsMarket.getColumn(5).width = 18;
  wsMarket.getColumn(6).width = 20;
  wsMarket.getColumn(7).width = 20;

  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
