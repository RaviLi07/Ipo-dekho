import ExcelJS from 'exceljs';
import { IPORecord } from '../types/ipo';

export async function generateExcelWorkbook(ipo: IPORecord): Promise<Blob> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'IPO Dekho Terminal';
  wb.lastModifiedBy = 'Institutional Research Desk';
  wb.created = new Date();
  wb.modified = new Date();

  // Palette colors
  const NAVY_HEADER = '0F172A';
  const LIGHT_BLUE_FILL = 'F1F5F9';
  const BORDER_COLOR = 'CBD5E1';

  const applyHeaderStyle = (cell: ExcelJS.Cell) => {
    cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY_HEADER } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'thin', color: { argb: BORDER_COLOR } },
      left: { style: 'thin', color: { argb: BORDER_COLOR } },
      bottom: { style: 'thin', color: { argb: BORDER_COLOR } },
      right: { style: 'thin', color: { argb: BORDER_COLOR } },
    };
  };

  const applyCellBorder = (cell: ExcelJS.Cell) => {
    cell.border = {
      top: { style: 'thin', color: { argb: BORDER_COLOR } },
      left: { style: 'thin', color: { argb: BORDER_COLOR } },
      bottom: { style: 'thin', color: { argb: BORDER_COLOR } },
      right: { style: 'thin', color: { argb: BORDER_COLOR } },
    };
  };

  // ---------------- SHEET 1: OVERVIEW ----------------
  const wsOverview = wb.addWorksheet('IPO_Overview');
  wsOverview.views = [{ showGridLines: true }];

  wsOverview.mergeCells('A1:E1');
  const titleCell = wsOverview.getCell('A1');
  titleCell.value = `${ipo.company.name} - Institutional Equity Research Brief`;
  titleCell.font = { name: 'Segoe UI', size: 14, bold: true, color: { argb: '0F172A' } };

  wsOverview.getCell('A2').value = `CIN: ${ipo.company.cin} | Sector: ${ipo.company.industry} | Exchange: ${ipo.issue.exchange}`;
  wsOverview.getCell('A2').font = { name: 'Segoe UI', size: 9, italic: true, color: { argb: '64748B' } };

  const isTba = !!ipo.issue.isPriceBandTba || ipo.issue.priceBandHigh <= 0;
  const totalSize = ipo.issue.totalIssueSizeCr || 0;
  const freshPct = totalSize > 0 ? ((ipo.issue.freshIssueAmountCr / totalSize) * 100).toFixed(1) : '0.0';
  const ofsPct = totalSize > 0 ? ((ipo.issue.ofsAmountCr / totalSize) * 100).toFixed(1) : '0.0';

  const metaRows = [
    ['Price Band', isTba ? 'TBA (Price Band Not Yet Announced)' : `₹${ipo.issue.priceBandLow} - ₹${ipo.issue.priceBandHigh}`],
    ['Lot Size', ipo.issue.lotSize > 0 && !isTba ? `${ipo.issue.lotSize} shares (Min ₹${(ipo.issue.lotSize * ipo.issue.priceBandHigh).toLocaleString()})` : 'TBA'],
    ['Total Issue Size', totalSize > 0 ? `₹${totalSize.toLocaleString()} Cr` : `${ipo.issue.ofsSharesCr} Cr Shares (OFS)`],
    ['Fresh Issue vs OFS', `Fresh: ₹${ipo.issue.freshIssueAmountCr} Cr (${freshPct}%) | OFS: ₹${ipo.issue.ofsAmountCr} Cr (${ofsPct}%)`],
    ['Post-Issue Diluted Shares', `${ipo.issue.postIssueSharesCr} Cr Shares`],
    ['Promoter Holding (Pre / Post)', `${ipo.issue.promoterHoldingPre}% / ${ipo.issue.promoterHoldingPost}%`],
    ['Bidding Window', `${ipo.issue.biddingStartDate} to ${ipo.issue.biddingEndDate}`],
    ['Lead Managers (BRLMs)', ipo.issue.brlms.join(', ')],
    ['Registrar', ipo.issue.registrarName],
  ];

  let r = 5;
  metaRows.forEach(([k, v]) => {
    wsOverview.getCell(`A${r}`).value = k;
    wsOverview.getCell(`A${r}`).font = { bold: true };
    wsOverview.getCell(`B${r}`).value = v;
    applyCellBorder(wsOverview.getCell(`A${r}`));
    applyCellBorder(wsOverview.getCell(`B${r}`));
    r++;
  });

  wsOverview.getColumn(1).width = 28;
  wsOverview.getColumn(2).width = 65;

  // ---------------- SHEET 2: PROFIT & LOSS ----------------
  const wsPL = wb.addWorksheet('Profit_And_Loss');
  wsPL.views = [{ showGridLines: true }];

  wsPL.getCell('A1').value = `${ipo.company.name} - Restated Statement of Profit & Loss`;
  wsPL.getCell('A1').font = { size: 12, bold: true, color: { argb: '0F172A' } };
  wsPL.getCell('A2').value = 'Reporting Basis: Ind AS Consolidated | Currency: INR (₹ Crores) | Source: Offer Document';
  wsPL.getCell('A2').font = { size: 9, italic: true, color: { argb: '64748B' } };

  const annualPeriods = (ipo.financials || []).filter((f) => f.periodType !== 'STUB_PERIOD');
  const rawPeriods = annualPeriods.length >= 2 ? annualPeriods.slice(-3) : (ipo.financials || []).slice(-3);

  const emptyFS = {
    fiscalYear: 'N/A',
    revenueOperations: 0,
    otherIncome: 0,
    totalIncome: 0,
    employeeBenefits: 0,
    financeCosts: 0,
    depreciationAmortisation: 0,
    otherExpenses: 0,
    totalExpenses: 0,
    ebitda: 0,
    pbt: 0,
    taxExpense: 0,
    pat: 0,
    dilutedEps: 0,
    equityShareCapital: 0,
    reservesSurplus: 0,
    longTermBorrowings: 0,
    shortTermBorrowings: 0,
    tradePayables: 0,
    otherLiabilities: 0,
    ppeGross: 0,
    capitalWip: 0,
    intangibles: 0,
    inventories: 0,
    tradeReceivables: 0,
    cashAndEquivalents: 0,
    bankBalancesOther: 0,
    otherAssets: 0,
  };

  const f1 = rawPeriods[0] || emptyFS;
  const f2 = rawPeriods[1] || f1;
  const f3 = rawPeriods[rawPeriods.length - 1] || f2;

  const fy1Label = f1.fiscalYear;
  const fy2Label = f2.fiscalYear;
  const fy3Label = f3.fiscalYear;

  const plHeaders = ['Line Item', fy1Label, fy2Label, fy3Label, `YoY ${fy3Label} Growth (%)`];
  plHeaders.forEach((h, idx) => {
    const c = wsPL.getCell(4, idx + 1);
    c.value = h;
    applyHeaderStyle(c);
  });

  const plRows = [
    { label: 'Revenue from Operations', f1: f1.revenueOperations, f2: f2.revenueOperations, f3: f3.revenueOperations, isFormula: false },
    { label: 'Other Income', f1: f1.otherIncome, f2: f2.otherIncome, f3: f3.otherIncome, isFormula: false },
    { label: 'Total Income', isFormula: true, formulaRow: (col: string) => `=${col}5+${col}6` },
    { label: 'Employee Benefits Expense', f1: f1.employeeBenefits, f2: f2.employeeBenefits, f3: f3.employeeBenefits, isFormula: false },
    { label: 'Finance Costs (Interest)', f1: f1.financeCosts, f2: f2.financeCosts, f3: f3.financeCosts, isFormula: false },
    { label: 'Depreciation & Amortisation', f1: f1.depreciationAmortisation, f2: f2.depreciationAmortisation, f3: f3.depreciationAmortisation, isFormula: false },
    { label: 'Other Expenses', f1: f1.otherExpenses, f2: f2.otherExpenses, f3: f3.otherExpenses, isFormula: false },
    { label: 'Total Expenses', isFormula: true, formulaRow: (col: string) => `=SUM(${col}8:${col}11)` },
    { label: 'Operating EBITDA', isFormula: true, formulaRow: (col: string) => `=${col}14+${col}9+${col}10-${col}6` },
    { label: 'Profit Before Tax (PBT)', f1: f1.pbt, f2: f2.pbt, f3: f3.pbt, isFormula: false },
    { label: 'Tax Expense', f1: f1.taxExpense, f2: f2.taxExpense, f3: f3.taxExpense, isFormula: false },
    { label: 'Profit After Tax (PAT)', isFormula: true, formulaRow: (col: string) => `=${col}14-${col}15` },
    { label: 'Basic & Diluted EPS (₹)', f1: f1.dilutedEps, f2: f2.dilutedEps, f3: f3.dilutedEps, isFormula: false },
  ];

  let curRow = 5;
  plRows.forEach((item) => {
    const labelCell = wsPL.getCell(`A${curRow}`);
    labelCell.value = item.label;
    labelCell.font = { bold: item.isFormula };
    applyCellBorder(labelCell);

    ['B', 'C', 'D'].forEach((col, cIdx) => {
      const cell = wsPL.getCell(`${col}${curRow}`);
      if (item.isFormula) {
        cell.value = { formula: item.formulaRow!(col) };
        cell.font = { bold: true };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: LIGHT_BLUE_FILL } };
      } else {
        const val = cIdx === 0 ? item.f1 : cIdx === 1 ? item.f2 : item.f3;
        cell.value = val;
      }
      cell.numFmt = '#,##0.00';
      cell.alignment = { horizontal: 'right' };
      applyCellBorder(cell);
    });

    // Zero-safe YoY growth formula in col E
    const yoyCell = wsPL.getCell(`E${curRow}`);
    yoyCell.value = { formula: `=IF(C${curRow}<=0,0,(D${curRow}-C${curRow})/C${curRow}*100)` };
    yoyCell.numFmt = '0.00"%"';
    yoyCell.alignment = { horizontal: 'right' };
    applyCellBorder(yoyCell);

    curRow++;
  });

  wsPL.getColumn(1).width = 34;
  wsPL.getColumn(2).width = 16;
  wsPL.getColumn(3).width = 16;
  wsPL.getColumn(4).width = 16;
  wsPL.getColumn(5).width = 22;

  // ---------------- SHEET 3: BALANCE SHEET ----------------
  const wsBS = wb.addWorksheet('Balance_Sheet');
  wsBS.views = [{ showGridLines: true }];

  wsBS.getCell('A1').value = `${ipo.company.name} - Restated Balance Sheet (Ind AS)`;
  wsBS.getCell('A1').font = { size: 12, bold: true, color: { argb: '0F172A' } };
  wsBS.getCell('A2').value = 'Audited Restated Figures | Currency: ₹ Crores';
  wsBS.getCell('A2').font = { size: 9, italic: true, color: { argb: '64748B' } };

  ['Line Item', fy1Label, fy2Label, fy3Label].forEach((h, idx) => {
    const c = wsBS.getCell(4, idx + 1);
    c.value = h;
    applyHeaderStyle(c);
  });

  const bsItems = [
    { label: 'EQUITY AND LIABILITIES', isSection: true },
    { label: 'Equity Share Capital', f1: f1.equityShareCapital, f2: f2.equityShareCapital, f3: f3.equityShareCapital },
    { label: 'Reserves & Surplus', f1: f1.reservesSurplus, f2: f2.reservesSurplus, f3: f3.reservesSurplus },
    { label: 'Net Worth (Total Equity)', isFormula: true, formulaRow: (col: string) => `=${col}6+${col}7` },
    { label: 'Long-term Borrowings', f1: f1.longTermBorrowings, f2: f2.longTermBorrowings, f3: f3.longTermBorrowings },
    { label: 'Short-term Borrowings', f1: f1.shortTermBorrowings, f2: f2.shortTermBorrowings, f3: f3.shortTermBorrowings },
    { label: 'Trade Payables', f1: f1.tradePayables, f2: f2.tradePayables, f3: f3.tradePayables },
    { label: 'Other Liabilities', f1: f1.otherLiabilities, f2: f2.otherLiabilities, f3: f3.otherLiabilities },
    { label: 'TOTAL EQUITY & LIABILITIES', isFormula: true, formulaRow: (col: string) => `=${col}8+SUM(${col}9:${col}12)` },
    { label: 'ASSETS', isSection: true },
    { label: 'Property, Plant & Equipment (PPE)', f1: f1.ppeGross, f2: f2.ppeGross, f3: f3.ppeGross },
    { label: 'Capital Work-in-Progress (CWIP)', f1: f1.capitalWip, f2: f2.capitalWip, f3: f3.capitalWip },
    { label: 'Intangibles & Goodwill', f1: f1.intangibles, f2: f2.intangibles, f3: f3.intangibles },
    { label: 'Inventories', f1: f1.inventories, f2: f2.inventories, f3: f3.inventories },
    { label: 'Trade Receivables', f1: f1.tradeReceivables, f2: f2.tradeReceivables, f3: f3.tradeReceivables },
    { label: 'Cash & Cash Equivalents', f1: f1.cashAndEquivalents, f2: f2.cashAndEquivalents, f3: f3.cashAndEquivalents },
    { label: 'Other Bank Balances', f1: f1.bankBalancesOther, f2: f2.bankBalancesOther, f3: f3.bankBalancesOther },
    { label: 'Other Assets', f1: f1.otherAssets, f2: f2.otherAssets, f3: f3.otherAssets },
    { label: 'TOTAL ASSETS', isFormula: true, formulaRow: (col: string) => `=SUM(${col}15:${col}22)` },
    { label: 'RECONCILIATION DELTA (Total Assets - Total Liab)', isFormula: true, formulaRow: (col: string) => `=${col}23-${col}13` },
  ];

  let bsRow = 5;
  bsItems.forEach((item) => {
    const labelCell = wsBS.getCell(`A${bsRow}`);
    labelCell.value = item.label;
    if (item.isSection) {
      labelCell.font = { bold: true, color: { argb: '0F172A' } };
      labelCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'E2E8F0' } };
    } else {
      labelCell.font = { bold: item.isFormula };
    }
    applyCellBorder(labelCell);

    ['B', 'C', 'D'].forEach((col, cIdx) => {
      const cell = wsBS.getCell(`${col}${bsRow}`);
      if (item.isSection) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'E2E8F0' } };
      } else if (item.isFormula) {
        cell.value = { formula: item.formulaRow!(col) };
        cell.font = { bold: true };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: LIGHT_BLUE_FILL } };
      } else {
        const val = cIdx === 0 ? item.f1 : cIdx === 1 ? item.f2 : item.f3;
        cell.value = val;
      }
      cell.numFmt = '#,##0.00';
      cell.alignment = { horizontal: 'right' };
      applyCellBorder(cell);
    });

    bsRow++;
  });

  wsBS.getColumn(1).width = 44;
  wsBS.getColumn(2).width = 16;
  wsBS.getColumn(3).width = 16;
  wsBS.getColumn(4).width = 16;

  // ---------------- SHEET 4: DUPONT & RATIOS ----------------
  const wsDuPont = wb.addWorksheet('DuPont_And_Ratios');
  wsDuPont.views = [{ showGridLines: true }];

  wsDuPont.getCell('A1').value = `${ipo.company.name} - DuPont 3-Stage Return on Equity Decomposition`;
  wsDuPont.getCell('A1').font = { size: 12, bold: true, color: { argb: '0F172A' } };
  wsDuPont.getCell('A2').value = 'Formula: ROE = Net Profit Margin × Asset Turnover × Equity Multiplier';
  wsDuPont.getCell('A2').font = { size: 9, italic: true, color: { argb: '64748B' } };

  ['DuPont Metric', fy1Label, fy2Label, fy3Label].forEach((h, idx) => {
    const c = wsDuPont.getCell(4, idx + 1);
    c.value = h;
    applyHeaderStyle(c);
  });

  const dupontItems = [
    { label: 'Net Profit Margin (PAT / Revenue)', fRow: (col: string) => `=IF(Profit_And_Loss!${col}5=0,0,Profit_And_Loss!${col}16/Profit_And_Loss!${col}5)`, fmt: '0.00%' },
    { label: 'Asset Turnover (Revenue / Total Assets)', fRow: (col: string) => `=IF(Balance_Sheet!${col}23=0,0,Profit_And_Loss!${col}5/Balance_Sheet!${col}23)`, fmt: '0.000"x"' },
    { label: 'Equity Multiplier (Total Assets / Net Worth)', fRow: (col: string) => `=IF(Balance_Sheet!${col}8=0,0,Balance_Sheet!${col}23/Balance_Sheet!${col}8)`, fmt: '0.00"x"' },
    { label: 'Calculated DuPont ROE (%)', fRow: (col: string) => `=${col}5*${col}6*${col}7*100`, fmt: '0.00"%"' },
  ];

  let dpRow = 5;
  dupontItems.forEach((d) => {
    wsDuPont.getCell(`A${dpRow}`).value = d.label;
    wsDuPont.getCell(`A${dpRow}`).font = { bold: dpRow === 8 };
    applyCellBorder(wsDuPont.getCell(`A${dpRow}`));

    ['B', 'C', 'D'].forEach((col) => {
      const c = wsDuPont.getCell(`${col}${dpRow}`);
      c.value = { formula: d.fRow(col) };
      c.font = { bold: true };
      c.numFmt = d.fmt;
      c.alignment = { horizontal: 'right' };
      applyCellBorder(c);
    });
    dpRow++;
  });

  wsDuPont.getColumn(1).width = 46;
  wsDuPont.getColumn(2).width = 16;
  wsDuPont.getColumn(3).width = 16;
  wsDuPont.getColumn(4).width = 16;

  // ---------------- SHEET 5: PEER VALUATION ----------------
  const wsPeer = wb.addWorksheet('Peer_Valuation');
  wsPeer.views = [{ showGridLines: true }];

  wsPeer.getCell('A1').value = `${ipo.company.name} - Listed Peer Relative Valuation Multiples`;
  wsPeer.getCell('A1').font = { size: 12, bold: true, color: { argb: '0F172A' } };

  const peerHeaders = ['Company Name', 'Market Cap (₹ Cr)', 'P/E Ratio (x)', 'EV/EBITDA (x)', 'ROE (%)', 'PAT Margin (%)'];
  peerHeaders.forEach((h, idx) => {
    const c = wsPeer.getCell(3, idx + 1);
    c.value = h;
    applyHeaderStyle(c);
  });

  let pRow = 4;
  ipo.peerComparison.forEach((p) => {
    wsPeer.getCell(`A${pRow}`).value = p.name;
    wsPeer.getCell(`B${pRow}`).value = p.marketCapCr;
    wsPeer.getCell(`C${pRow}`).value = p.peRatio;
    wsPeer.getCell(`D${pRow}`).value = p.evEbitda;
    wsPeer.getCell(`E${pRow}`).value = p.roe;
    wsPeer.getCell(`F${pRow}`).value = p.patMargin;

    if (p.isTarget) {
      wsPeer.getRow(pRow).font = { bold: true };
      ['A', 'B', 'C', 'D', 'E', 'F'].forEach((col) => {
        wsPeer.getCell(`${col}${pRow}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'DBEAFE' } };
      });
    }

    wsPeer.getCell(`B${pRow}`).numFmt = '#,##0.00';
    wsPeer.getCell(`C${pRow}`).numFmt = '0.0"x"';
    wsPeer.getCell(`D${pRow}`).numFmt = '0.0"x"';
    wsPeer.getCell(`E${pRow}`).numFmt = '0.00"%"';
    wsPeer.getCell(`F${pRow}`).numFmt = '0.00"%"';

    ['A', 'B', 'C', 'D', 'E', 'F'].forEach((col) => applyCellBorder(wsPeer.getCell(`${col}${pRow}`)));
    pRow++;
  });

  // Peer Median Row
  wsPeer.getCell(`A${pRow}`).value = 'Peer Median (Excl. Target)';
  wsPeer.getCell(`A${pRow}`).font = { bold: true };
  applyCellBorder(wsPeer.getCell(`A${pRow}`));

  ['C', 'D', 'E', 'F'].forEach((col) => {
    const cell = wsPeer.getCell(`${col}${pRow}`);
    cell.value = { formula: `=MEDIAN(${col}5:${col}${pRow - 1})` };
    cell.font = { bold: true };
    applyCellBorder(cell);
  });

  wsPeer.getColumn(1).width = 28;
  wsPeer.getColumn(2).width = 20;
  wsPeer.getColumn(3).width = 16;
  wsPeer.getColumn(4).width = 16;
  wsPeer.getColumn(5).width = 16;
  wsPeer.getColumn(6).width = 16;

  // ---------------- SHEET 6: UNOFFICIAL GMP TRACKER ----------------
  const wsGMP = wb.addWorksheet('GMP_Tracker');
  wsGMP.views = [{ showGridLines: true }];

  wsGMP.getCell('A1').value = 'STATUTORY DISCLAIMER: GREY MARKET PREMIUM (GMP) IS UNOFFICIAL AND UNREGULATED';
  wsGMP.getCell('A1').font = { size: 10, bold: true, color: { argb: 'B91C1C' } };
  wsGMP.getCell('A2').value = 'GMP data is aggregated from third-party unregulated platforms (IPOWatch, InvestorGain). It is NOT published by NSE/BSE/SEBI.';
  wsGMP.getCell('A2').font = { size: 9, italic: true, color: { argb: '7F1D1D' } };

  ['Source Platform', 'Reported GMP (₹)', 'Kostak (₹)', 'Subject to Sauda (₹)', 'Est. Listing Price (₹)', 'Indicative Premium (%)'].forEach((h, idx) => {
    const c = wsGMP.getCell(4, idx + 1);
    c.value = h;
    applyHeaderStyle(c);
  });

  let gRow = 5;
  ipo.gmpQuotes.forEach((g) => {
    wsGMP.getCell(`A${gRow}`).value = g.source;
    wsGMP.getCell(`B${gRow}`).value = g.gmp;
    wsGMP.getCell(`C${gRow}`).value = g.kostak || '-';
    wsGMP.getCell(`D${gRow}`).value = g.subjectToSauda || '-';
    if (isTba || ipo.issue.priceBandHigh <= 0) {
      wsGMP.getCell(`E${gRow}`).value = 'TBA';
      wsGMP.getCell(`F${gRow}`).value = 'Band TBA';
    } else {
      wsGMP.getCell(`E${gRow}`).value = { formula: `=${ipo.issue.priceBandHigh}+B${gRow}` };
      wsGMP.getCell(`F${gRow}`).value = { formula: `=(B${gRow}/${ipo.issue.priceBandHigh})*100` };
    }

    ['A', 'B', 'C', 'D', 'E', 'F'].forEach((col) => applyCellBorder(wsGMP.getCell(`${col}${gRow}`)));
    gRow++;
  });

  wsGMP.getColumn(1).width = 22;
  wsGMP.getColumn(2).width = 18;
  wsGMP.getColumn(3).width = 16;
  wsGMP.getColumn(4).width = 22;
  wsGMP.getColumn(5).width = 22;
  wsGMP.getColumn(6).width = 24;

  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
