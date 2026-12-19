import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { IPORecord } from '../types/ipo';
import {
  computeDeterministicRatiosFromIndAS,
  formatBrlmDisplay,
  formatObjectCategoryLabel,
  getValuationMultipleSummary,
  isGmpQuoteAvailable,
} from './financialMathEngine';
import { formatCurrentISTTimestamp } from '../types/admin';

function fmtRs(val?: number, decimals = 2): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'N/A';
  return `INR ${val.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

function fmtCr(val?: number, decimals = 2): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'N/A';
  return `${val.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} Cr`;
}

function fmtPct(val?: number): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'N/A';
  return `${val.toFixed(1)}%`;
}

/**
 * Generates an institutional multi-section PDF research summary for the selected IPO
 * using jsPDF + jspdf-autotable (client-side, zero popups, works reliably in iframes).
 */
export function generateIPOResearchPDF(ipo: IPORecord): Blob {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 38;
  const contentW = pageW - margin * 2;
  const generatedIst = formatCurrentISTTimestamp();

  const colors = {
    navy: [22, 30, 47] as [number, number, number],
    crimson: [181, 26, 43] as [number, number, number],
    slate: [71, 85, 105] as [number, number, number],
    muted: [148, 163, 184] as [number, number, number],
    lightBg: [248, 241, 237] as [number, number, number],
    rowAlt: [252, 249, 247] as [number, number, number],
    border: [226, 215, 209] as [number, number, number],
    emerald: [5, 150, 105] as [number, number, number],
  };

  let cursorY = 0;

  const drawHeaderBanner = () => {
    doc.setFillColor(...colors.navy);
    doc.rect(0, 0, pageW, 92, 'F');
    doc.setFillColor(...colors.crimson);
    doc.rect(0, 0, pageW, 5, 'F');

    doc.setTextColor(255, 165, 134);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('IPO DEKHO RESEARCH TERMINAL  |  INSTITUTIONAL DOSSIER SUMMARY', margin, 26);

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    const titleLines = doc.splitTextToSize(ipo.company.name, contentW - 140);
    doc.text(titleLines[0] || ipo.company.name, margin, 49);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(203, 213, 225);
    const metaLine = [
      ipo.company.ticker ? `Ticker: ${ipo.company.ticker}` : null,
      `CIN: ${ipo.company.cin}`,
      ipo.issue.boardType === 'SME' ? 'SME Board' : 'Mainboard',
      ipo.issue.exchange,
    ]
      .filter(Boolean)
      .join('  •  ');
    doc.text(metaLine, margin, 67);

    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(`Sector: ${ipo.company.industry}   |   Generated: ${generatedIst}`, margin, 81);

    // Right status pill
    const statusText = ipo.issue.status.replace(/_/g, ' ');
    doc.setFillColor(...colors.crimson);
    doc.roundedRect(pageW - margin - 108, 30, 108, 22, 4, 4, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(statusText, pageW - margin - 54, 44, { align: 'center' });

    cursorY = 110;
  };

  const addSectionTitle = (title: string, minRoom = 90) => {
    if (cursorY > pageH - minRoom) {
      doc.addPage();
      cursorY = 44;
    }
    doc.setFillColor(...colors.crimson);
    doc.rect(margin, cursorY, 3, 12, 'F');
    doc.setTextColor(...colors.navy);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text(title.toUpperCase(), margin + 8, cursorY + 10);
    doc.setDrawColor(...colors.border);
    doc.setLineWidth(0.6);
    doc.line(margin, cursorY + 16, pageW - margin, cursorY + 16);
    cursorY += 24;
  };

  drawHeaderBanner();

  // 1. Issue Snapshot & Key Metrics
  const isTba = !!ipo.issue.isPriceBandTba || ipo.issue.priceBandHigh <= 0;
  const primaryGmp = ipo.gmpQuotes[0];
  const gmpAvailable = isGmpQuoteAvailable(primaryGmp);
  const gmpDisplay = gmpAvailable && primaryGmp
    ? `${primaryGmp.gmp > 0 ? '+' : ''}INR ${primaryGmp.gmp}${
        !isTba && ipo.issue.priceBandHigh > 0
          ? ` (${((primaryGmp.gmp / ipo.issue.priceBandHigh) * 100).toFixed(1)}%)`
          : ''
      }`
    : 'N/A (Not published by upstream)';
  const brlmInfo = formatBrlmDisplay(ipo.issue.brlms);
  const valSummary = getValuationMultipleSummary(ipo);
  const overallSub = ipo.subscriptions.find(
    (s) => s.category.toLowerCase().includes('overall') || s.category.toLowerCase().includes('total')
  )?.multiplier;

  addSectionTitle('1. Issue Snapshot & Valuation Summary');

  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 8.2, cellPadding: 5, textColor: colors.navy, lineColor: colors.border, lineWidth: 0.4 },
    headStyles: { fillColor: colors.lightBg, textColor: colors.navy, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: colors.rowAlt },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: contentW * 0.24, fillColor: [248, 250, 252] },
      1: { cellWidth: contentW * 0.26 },
      2: { fontStyle: 'bold', cellWidth: contentW * 0.24, fillColor: [248, 250, 252] },
      3: { cellWidth: contentW * 0.26 },
    },
    body: [
      [
        'Price Band',
        isTba ? 'TBA' : `INR ${ipo.issue.priceBandLow} - ${ipo.issue.priceBandHigh}`,
        'Total Issue Size',
        ipo.issue.totalIssueSizeCr > 0 ? fmtCr(ipo.issue.totalIssueSizeCr) : 'TBA',
      ],
      [
        'Fresh Issue / OFS',
        `Fresh: ${fmtCr(ipo.issue.freshIssueAmountCr)} | OFS: ${fmtCr(ipo.issue.ofsAmountCr)}`,
        'Lot Size (Min Retail)',
        ipo.issue.lotSize > 0
          ? `${ipo.issue.lotSize.toLocaleString('en-IN')} sh${
              !isTba ? ` (${fmtRs(ipo.issue.lotSize * ipo.issue.priceBandHigh, 0)})` : ''
            }`
          : 'Awaited',
      ],
      [
        'Bidding Window',
        `${ipo.issue.biddingStartDate || 'TBA'} to ${ipo.issue.biddingEndDate || 'TBA'}`,
        'Allotment / Listing',
        `${ipo.issue.allotmentDate || 'TBA'} / ${ipo.issue.listingDate || 'TBA'}`,
      ],
      [
        'Promoter Holding',
        `Pre: ${fmtPct(ipo.issue.promoterHoldingPre)} -> Post: ${fmtPct(ipo.issue.promoterHoldingPost)}`,
        'Face Value',
        `INR ${ipo.issue.faceValue || 10} per share`,
      ],
      [
        'Unofficial GMP *',
        gmpDisplay,
        'Overall Subscription',
        overallSub && overallSub > 0 ? `${overallSub.toFixed(2)}x` : 'N/A (Awaiting feed)',
      ],
      [
        'Valuation (P/E)',
        `${valSummary.valuationMultipleLabel}${valSummary.peerSpreadLabel ? ` (${valSummary.peerSpreadLabel})` : ''}`,
        'Fundamental Score',
        `${ipo.scorecard.totalScore}/100 (${ipo.scorecard.verdict})`,
      ],
      [
        'Registrar (RTA)',
        ipo.issue.registrarName || 'TBA',
        'Book Running Lead Mgr',
        brlmInfo.list.join(', ').slice(0, 80),
      ],
      [
        'Anchor Book',
        ipo.issue.hasAnchorBook === true
          ? 'Yes (Anchor Tranche Active)'
          : ipo.issue.hasAnchorBook === false
          ? 'No Anchor Tranche'
          : ipo.anchorInvestors.length > 0
          ? `${ipo.anchorInvestors.length} Disclosed Anchors`
          : 'Not Disclosed',
        'Live Market CMP',
        ipo.issue.status === 'LISTED' && ipo.liveQuote
          ? `${fmtRs(ipo.liveQuote.cmp)} (${ipo.liveQuote.listingReturnPct >= 0 ? '+' : ''}${ipo.liveQuote.listingReturnPct.toFixed(1)}% vs issue)`
          : 'Pre-Listing',
      ],
    ],
  });
  cursorY = (doc as any).lastAutoTable.finalY + 18;

  // 2. Company Overview & Business Summary
  addSectionTitle('2. Company Profile & Business Overview');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(...colors.slate);
  const summaryLines = doc.splitTextToSize(ipo.company.businessSummary || 'Business summary pending RHP extraction.', contentW);
  doc.text(summaryLines, margin, cursorY);
  cursorY += summaryLines.length * 12 + 8;

  if (ipo.company.businessModel) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...colors.navy);
    doc.text('Business Model:', margin, cursorY);
    cursorY += 11;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...colors.slate);
    const bmLines = doc.splitTextToSize(ipo.company.businessModel, contentW);
    doc.text(bmLines, margin, cursorY);
    cursorY += bmLines.length * 11.5 + 10;
  }

  // 3. Objects of the Issue
  if (ipo.issue.objectsOfIssue.length > 0) {
    addSectionTitle('3. Objects of the Issue (Net Proceeds Utilization)');
    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      theme: 'striped',
      styles: { fontSize: 8, cellPadding: 4.5, textColor: colors.navy, lineColor: colors.border },
      headStyles: { fillColor: colors.navy, textColor: [255, 255, 255], fontStyle: 'bold' },
      head: [['Category', 'Allocation (INR Cr)', '% Share', 'Description / RHP Ref']],
      body: ipo.issue.objectsOfIssue.map((obj) => [
        formatObjectCategoryLabel(obj.category),
        obj.amountCr > 0 ? obj.amountCr.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '—',
        `${obj.percentage.toFixed(1)}%`,
        `${obj.description}${obj.rhpPageRef ? ` [${obj.rhpPageRef}]` : ''}`,
      ]),
    });
    cursorY = (doc as any).lastAutoTable.finalY + 18;
  }

  // 4. Restated Ind AS 3-Year Financials & Key Ratios
  if (ipo.financials.length > 0) {
    addSectionTitle('4. Restated Ind AS Financials (INR Crores)', 140);
    const years = ipo.financials.map((f) => f.fiscalYear);
    const derivedRatios = ipo.financials.map(
      (f, idx) =>
        ipo.ratios?.[idx] ||
        computeDeterministicRatiosFromIndAS(f, ipo.issue.priceBandHigh, ipo.issue.postIssueSharesCr)
    );

    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 4.5, textColor: colors.navy, lineColor: colors.border, lineWidth: 0.4 },
      headStyles: { fillColor: colors.navy, textColor: [255, 255, 255], fontStyle: 'bold', halign: 'right' },
      columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } },
      head: [['Metric (INR Cr unless noted)', ...years]],
      body: [
        ['Revenue from Operations', ...ipo.financials.map((f) => f.revenueOperations.toFixed(2))],
        ['EBITDA', ...ipo.financials.map((f) => f.ebitda.toFixed(2))],
        ['EBITDA Margin (%)', ...derivedRatios.map((r) => `${r.ebitdaMarginPct.toFixed(1)}%`)],
        ['Profit After Tax (PAT)', ...ipo.financials.map((f) => f.pat.toFixed(2))],
        ['PAT Margin (%)', ...derivedRatios.map((r) => `${r.patMarginPct.toFixed(1)}%`)],
        ['Basic EPS (INR)', ...ipo.financials.map((f) => f.basicEps.toFixed(2))],
        ['Net Worth / Equity', ...ipo.financials.map((f) => f.netWorth.toFixed(2))],
        ['Total Borrowings (Debt)', ...ipo.financials.map((f) => (f.longTermBorrowings + f.shortTermBorrowings).toFixed(2))],
        ['Cash Flow from Ops (CFO)', ...ipo.financials.map((f) => f.cfOperating.toFixed(2))],
        ['Free Cash Flow (FCF)', ...ipo.financials.map((f) => f.freeCashFlow.toFixed(2))],
        ['Return on Equity (ROE %)', ...derivedRatios.map((r) => `${r.roePct.toFixed(1)}%`)],
        ['ROCE (%)', ...derivedRatios.map((r) => `${r.rocePct.toFixed(1)}%`)],
        ['Debt / Equity (x)', ...derivedRatios.map((r) => `${r.debtEquity.toFixed(2)}x`)],
      ],
    });
    cursorY = (doc as any).lastAutoTable.finalY + 18;

    // DuPont 3-Factor ROE Breakdown
    addSectionTitle('5. 3-Factor DuPont ROE Decomposition', 100);
    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 4.5, textColor: colors.navy, lineColor: colors.border, lineWidth: 0.4 },
      headStyles: { fillColor: colors.lightBg, textColor: colors.navy, fontStyle: 'bold', halign: 'right' },
      columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } },
      head: [['DuPont Driver', ...years]],
      body: [
        ['Net Profit Margin (%)', ...derivedRatios.map((r) => `${r.dupontNetMargin.toFixed(2)}%`)],
        ['Asset Turnover (x)', ...derivedRatios.map((r) => `${r.dupontAssetTurnover.toFixed(2)}x`)],
        ['Equity Multiplier (x)', ...derivedRatios.map((r) => `${r.dupontEquityMultiplier.toFixed(2)}x`)],
        ['Reconciled DuPont ROE (%)', ...derivedRatios.map((r) => `${r.dupontRoe.toFixed(2)}%`)],
      ],
    });
    cursorY = (doc as any).lastAutoTable.finalY + 18;
  }

  // 6. Subscription Breakdown
  if (ipo.subscriptions.length > 0) {
    addSectionTitle('6. Institutional & Retail Subscription Book', 110);
    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      theme: 'striped',
      styles: { fontSize: 8, cellPadding: 4.5, textColor: colors.navy, lineColor: colors.border },
      headStyles: { fillColor: colors.navy, textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } },
      head: [['Investor Category', 'Quota', 'Subscription (x)', 'Bid Value (INR Cr)']],
      body: ipo.subscriptions.map((s) => [
        s.category,
        s.quotaPercentage || '—',
        `${s.multiplier.toFixed(2)}x`,
        s.amountBidCr && s.amountBidCr > 0 ? s.amountBidCr.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '—',
      ]),
    });
    cursorY = (doc as any).lastAutoTable.finalY + 18;
  }

  // 7. Key Quantified RHP Risk Factors
  if (ipo.redFlags.length > 0) {
    addSectionTitle('7. Material RHP Risk Factors & Audit Flags', 110);
    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      theme: 'grid',
      styles: { fontSize: 7.8, cellPadding: 4.5, textColor: colors.navy, lineColor: colors.border, lineWidth: 0.4 },
      headStyles: { fillColor: colors.crimson, textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 54, fontStyle: 'bold' },
        1: { cellWidth: 118, fontStyle: 'bold' },
        3: { cellWidth: 74 },
      },
      head: [['Severity', 'Risk Title', 'Detail & Evidence', 'RHP Citation']],
      body: ipo.redFlags.slice(0, 8).map((rf) => [
        rf.severity,
        rf.title,
        `${rf.description}${rf.evidence ? ` (${rf.evidence})` : ''}`,
        rf.rhpCitation || 'RHP Risk Factors',
      ]),
    });
    cursorY = (doc as any).lastAutoTable.finalY + 16;
  }

  // Footer Disclaimer + Page Numbers on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...colors.border);
    doc.setLineWidth(0.5);
    doc.line(margin, pageH - 40, pageW - margin, pageH - 40);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...colors.muted);
    const disclaimer =
      'Disclaimer: Educational & analytical research summary compiled from SEBI RHP/DRHP filings and NSE/BSE feeds. *Unofficial GMP is unregulated OTC market sentiment, never verified by SEBI/NSE/BSE. Not investment advice.';
    doc.text(disclaimer, margin, pageH - 29, { maxWidth: contentW - 60 });

    doc.setFont('helvetica', 'bold');
    doc.text(`Page ${p} of ${totalPages}`, pageW - margin, pageH - 25, { align: 'right' });
  }

  return doc.output('blob');
}

export function downloadIPOResearchPDF(ipo: IPORecord): void {
  const blob = generateIPOResearchPDF(ipo);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const safeName = ipo.company.name.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  a.download = `${safeName}_Research_Summary.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
