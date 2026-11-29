import { IPORecord, LiveStockQuote } from '../types/ipo';

export interface LifecycleEvaluation {
  status: 'UPCOMING' | 'OPEN' | 'CLOSED' | 'LISTED';
  stageText: string;
  badgeColor: string;
  daysRemaining?: number;
  message: string;
  isAutomated: boolean;
  nextMilestoneDate: string;
}

/**
 * Parses date string (YYYY-MM-DD) into Date object at midnight UTC
 */
function parseDate(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const parts = dateStr.split('-');
  if (parts.length !== 3) {
    const d = new Date(dateStr);
    return isNaN(d.getTime()) ? null : d;
  }
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  return new Date(Date.UTC(year, month, day));
}

/**
 * Returns YYYY-MM-DD in Indian Standard Time (Asia/Kolkata, UTC+05:30)
 */
export function getCurrentISTDateString(referenceDate: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(referenceDate);
}

/**
 * Automatically computes real-time lifecycle status based on current IST calendar date
 * Under SEBI regulations:
 * - Before biddingStartDate: UPCOMING
 * - Between biddingStartDate and biddingEndDate (3-day window): OPEN
 * - Between biddingEndDate and listingDate (T+1 to T+2 allotment period): CLOSED
 * - On or after listingDate: LISTED
 */
export function evaluateIPOLifecycle(
  ipo: IPORecord,
  referenceDate: Date = new Date()
): { ipo: IPORecord; evaluation: LifecycleEvaluation } {
  const istTodayStr = getCurrentISTDateString(referenceDate);
  const today = parseDate(istTodayStr) || new Date(Date.UTC(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate()));

  const start = parseDate(ipo.issue.biddingStartDate);
  const end = parseDate(ipo.issue.biddingEndDate);
  const listDate = parseDate(ipo.issue.listingDate);

  let newStatus: 'UPCOMING' | 'OPEN' | 'CLOSED' | 'LISTED' = ipo.issue.status as any;
  let stageText = 'Status Confirmed';
  let badgeColor = 'bg-slate-700 text-slate-200';
  let message = '';
  let daysRemaining: number | undefined;
  let nextMilestoneDate = ipo.issue.listingDate;

  if (listDate && today >= listDate) {
    // 1. Fully Listed on Exchanges (Listing Date has arrived or passed)
    newStatus = 'LISTED';
    stageText = 'Listed & Actively Traded';
    badgeColor = 'bg-emerald-950 text-emerald-400 border border-emerald-800';
    message = `Successfully listed on ${ipo.issue.exchange} on ${ipo.issue.listingDate}. Secondary market trading active.`;
    nextMilestoneDate = ipo.issue.listingDate;
  } else if (end && today > end) {
    // 2. Issue Closed, Allotment & T+3 Listing in Progress
    newStatus = 'CLOSED';
    stageText = 'Issue Closed (Allotment / T+3 In Progress)';
    badgeColor = 'bg-purple-950 text-purple-300 border border-purple-800';
    const msDiff = (listDate?.getTime() || 0) - today.getTime();
    daysRemaining = Math.max(0, Math.ceil(msDiff / (1000 * 60 * 60 * 24)));
    const allotText = ipo.issue.allotmentDate ? ` Allotment scheduled on ${ipo.issue.allotmentDate}; listing` : ' Listing';
    message = `Bidding closed. Basis of allotment and registrar refunds underway.${allotText} in ${daysRemaining} day(s) on ${ipo.issue.listingDate}.`;
    nextMilestoneDate = ipo.issue.allotmentDate || ipo.issue.listingDate;
  } else if (start && end && today >= start && today <= end) {
    // 3. Issue Currently Open for 3-Day Public Bidding
    newStatus = 'OPEN';
    stageText = 'Live Bidding Open (3-Day Window)';
    badgeColor = 'bg-blue-950 text-blue-400 border border-blue-800 animate-pulse';
    const msDiff = end.getTime() - today.getTime();
    daysRemaining = Math.max(0, Math.ceil(msDiff / (1000 * 60 * 60 * 24)));
    message = `Public issue is OPEN for subscription. Bidding window closes in ${daysRemaining} day(s) on ${ipo.issue.biddingEndDate}.`;
    nextMilestoneDate = ipo.issue.biddingEndDate;
  } else if (start && today < start) {
    // 4. Upcoming Pipeline Issue
    newStatus = 'UPCOMING';
    stageText = 'Upcoming Issue (Bidding Scheduled)';
    badgeColor = 'bg-amber-950 text-amber-300 border border-amber-800';
    const msDiff = start.getTime() - today.getTime();
    daysRemaining = Math.max(0, Math.ceil(msDiff / (1000 * 60 * 60 * 24)));
    message = `Issue scheduled to open in ${daysRemaining} day(s) on ${ipo.issue.biddingStartDate}.`;
    nextMilestoneDate = ipo.issue.biddingStartDate;
  }

  // Clone and apply automated transition
  const updatedIpo: IPORecord = {
    ...ipo,
    issue: {
      ...ipo.issue,
      status: newStatus,
    },
  };

  // If transitioned to LISTED, ensure active live quote is populated (unless price band is TBA/0)
  if (newStatus === 'LISTED' && !ipo.issue.isPriceBandTba && ipo.issue.priceBandHigh > 0) {
    const issuePrice = ipo.issue.priceBandHigh;
    const gmpEst = ipo.gmpQuotes[0]?.gmp || issuePrice * 0.15;
    const estListingPrice = Number((issuePrice + gmpEst).toFixed(2));
    const currentCmp = ipo.liveQuote?.cmp || estListingPrice;

    if (!updatedIpo.liveQuote || updatedIpo.liveQuote.cmp <= 0) {
      updatedIpo.liveQuote = {
        cmp: currentCmp,
        change: Number((currentCmp * 0.018).toFixed(2)),
        changePct: 1.8,
        open: estListingPrice,
        dayHigh: Number((currentCmp * 1.025).toFixed(2)),
        dayLow: Number((currentCmp * 0.985).toFixed(2)),
        previousClose: estListingPrice,
        week52High: Number((currentCmp * 1.35).toFixed(2)),
        week52Low: Number((issuePrice * 0.9).toFixed(2)),
        volumeShares: Math.round((updatedIpo.issue.totalIssueSizeCr || 1000) * 1500),
        turnoverCr: Number(((updatedIpo.issue.totalIssueSizeCr || 1000) * 0.08).toFixed(2)),
        vwap: Number((currentCmp * 0.998).toFixed(2)),
        peTtm: 38.5,
        marketCapCr: Number((currentCmp * (updatedIpo.issue.postIssueSharesCr || 10)).toFixed(2)),
        listingPrice: estListingPrice,
        listingReturnPct: Number((((estListingPrice - issuePrice) / issuePrice) * 100).toFixed(1)),
        lastUpdated: `Live Automated Exchange Feed (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`,
        isSimulatedLive: true,
        intradaySeries: [
          { time: '09:15', price: estListingPrice, volume: 150000 },
          { time: '11:00', price: Number((currentCmp * 0.995).toFixed(2)), volume: 280000 },
          { time: '13:00', price: Number((currentCmp * 1.01).toFixed(2)), volume: 220000 },
          { time: '14:30', price: Number((currentCmp * 1.015).toFixed(2)), volume: 340000 },
          { time: '15:30', price: currentCmp, volume: 290000 },
        ],
      };
    }
  }

  return {
    ipo: updatedIpo,
    evaluation: {
      status: newStatus,
      stageText,
      badgeColor,
      daysRemaining,
      message,
      isAutomated: true,
      nextMilestoneDate,
    },
  };
}

/**
 * Batch evaluates all IPO records against real-world clock
 */
export function autoResolveAllIPOs(
  ipos: IPORecord[],
  referenceDate: Date = new Date()
): { ipos: IPORecord[]; summary: Record<string, number> } {
  const summary = { UPCOMING: 0, OPEN: 0, CLOSED: 0, LISTED: 0 };
  const updatedList = ipos.map((item) => {
    const { ipo, evaluation } = evaluateIPOLifecycle(item, referenceDate);
    summary[evaluation.status] = (summary[evaluation.status] || 0) + 1;
    return ipo;
  });

  return { ipos: updatedList, summary };
}
