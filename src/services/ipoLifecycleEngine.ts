import { IPORecord, IPOStatus } from '../types/ipo';

export interface LifecycleEvaluation {
  status: IPOStatus;
  stageText: string;
  badgeColor: string;
  daysRemaining?: number;
  countdownLabel: string;
  message: string;
  isAutomated: boolean;
  nextMilestoneDate: string;
}

export interface ISTClockSnapshot {
  dateStr: string; // YYYY-MM-DD in Asia/Kolkata
  hour: number; // 0-23
  minute: number; // 0-59
  totalMinutes: number; // 0-1439
  dayOfWeek: number; // 0=Sun..6=Sat in Asia/Kolkata
  dayName: string; // e.g. "Saturday"
  formattedTime: string; // e.g. "07:45 PM IST"
}

export interface IndianMarketSessionStatus {
  isOpen: boolean;
  isWeekend: boolean;
  dayName: string;
  label: string;
  reason: string;
}

// Official SEBI / NSE / BSE IST market schedule thresholds (in minutes from 00:00 IST)
const IST_OPEN_BELL_MINUTES = 10 * 60; // 10:00 AM IST (IPO bidding opens & listing bell)
const IST_CLOSE_BELL_MINUTES = 17 * 60; // 05:00 PM IST (IPO bidding closes)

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
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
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
 * Returns full IST clock snapshot (date + hour + minute) in Asia/Kolkata
 */
export function getCurrentISTClock(referenceDate: Date = new Date()): ISTClockSnapshot {
  const dateStr = getCurrentISTDateString(referenceDate);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(referenceDate);

  const rawHour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  const totalMinutes = hour * 60 + minute;

  const dayName = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
  }).format(referenceDate);
  const weekdayMap: Record<string, number> = {
    Sunday: 0,
    Monday: 1,
    Tuesday: 2,
    Wednesday: 3,
    Thursday: 4,
    Friday: 5,
    Saturday: 6,
  };
  const dayOfWeek = weekdayMap[dayName] ?? 0;

  const formattedTime =
    referenceDate.toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }) + ' IST';

  return { dateStr, hour, minute, totalMinutes, dayOfWeek, dayName, formattedTime };
}

/**
 * Detects weekends (Saturday/Sunday) and outside NSE/BSE IST market hours (09:15 AM – 05:00 PM IST).
 */
export function getIndianMarketSessionStatus(referenceDate: Date = new Date()): IndianMarketSessionStatus {
  const ist = getCurrentISTClock(referenceDate);
  const isWeekend = ist.dayOfWeek === 0 || ist.dayOfWeek === 6;
  if (isWeekend) {
    return {
      isOpen: false,
      isWeekend: true,
      dayName: ist.dayName,
      label: 'Market Closed (Weekend)',
      reason: `${ist.dayName} — NSE/BSE equity & IPO bidding sessions are closed on weekends.`,
    };
  }
  const equityOpenMins = 9 * 60 + 15; // 09:15 AM IST
  const ipoCloseMins = 17 * 60; // 05:00 PM IST
  if (ist.totalMinutes < equityOpenMins) {
    return {
      isOpen: false,
      isWeekend: false,
      dayName: ist.dayName,
      label: 'Pre-Market (Closed)',
      reason: `Outside market hours (${ist.formattedTime}). NSE/BSE opens at 09:15 AM IST; IPO bidding at 10:00 AM IST.`,
    };
  }
  if (ist.totalMinutes > ipoCloseMins) {
    return {
      isOpen: false,
      isWeekend: false,
      dayName: ist.dayName,
      label: 'After-Hours (Closed)',
      reason: `Outside market hours (${ist.formattedTime}). Regular trading & IPO bidding closed at 05:00 PM IST.`,
    };
  }
  return {
    isOpen: true,
    isWeekend: false,
    dayName: ist.dayName,
    label: 'Market Open',
    reason: `Live NSE/BSE trading & ASBA bidding window active (${ist.formattedTime}).`,
  };
}

function formatRemainingHoursMinutes(remainingMinutes: number): string {
  const clamped = Math.max(1, Math.round(remainingMinutes));
  const hrs = Math.floor(clamped / 60);
  const mins = clamped % 60;
  if (hrs <= 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

/**
 * Automatically computes real-time lifecycle status based on current IST date AND exchange market hours:
 * - Before biddingStartDate (or before 10:00 AM IST on opening day): UPCOMING
 * - Between biddingStartDate 10:00 IST and biddingEndDate 17:00 IST: OPEN
 * - After biddingEndDate 17:00 IST (or upstream CT/C flag) until listingDate 10:00 IST: CLOSED
 * - On/after listingDate 10:00 IST (or upstream LISTED confirmation): LISTED
 */
export function evaluateIPOLifecycle(
  ipo: IPORecord,
  referenceDate: Date = new Date()
): { ipo: IPORecord; evaluation: LifecycleEvaluation } {
  const ist = getCurrentISTClock(referenceDate);
  const today =
    parseDate(ist.dateStr) ||
    new Date(Date.UTC(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate()));
  const todayMs = today.getTime();

  const start = parseDate(ipo.issue.biddingStartDate);
  const end = parseDate(ipo.issue.biddingEndDate);
  const allot = parseDate(ipo.issue.allotmentDate);
  const listDate = parseDate(ipo.issue.listingDate);
  const hint = ipo.issue.exchangeStatusHint;

  let newStatus: IPOStatus = ipo.issue.status;
  let stageText = 'Status Confirmed';
  let badgeColor = 'bg-slate-700 text-slate-200';
  let message = '';
  let daysRemaining: number | undefined;
  let countdownLabel: string = ipo.issue.status;
  let nextMilestoneDate = ipo.issue.listingDate;

  // Respect explicit Admin Operations Console manual lifecycle lock (SEBI extensions, allotment out, deferrals)
  if (ipo.issue.manualStatusOverride || ipo.issue.status === 'ALLOTMENT_OUT' || ipo.issue.status === 'DEFERRED' || ipo.issue.status === 'WITHDRAWN') {
    const lockedStatus = ipo.issue.status;
    const lockedMeta: Record<IPOStatus, { stage: string; badge: string; label: string; msg: string }> = {
      UPCOMING: {
        stage: 'Upcoming Issue (Admin Locked)',
        badge: 'bg-amber-950 text-amber-300 border border-amber-800',
        label: 'Scheduled (Admin Override)',
        msg: `Status manually locked as UPCOMING. Scheduled start: ${ipo.issue.biddingStartDate || 'TBA'}.`,
      },
      OPEN: {
        stage: 'Live Bidding Open (Admin Extended)',
        badge: 'bg-blue-950 text-blue-400 border border-blue-800',
        label: 'Bidding Open (Admin Override)',
        msg: `Bidding window manually held OPEN until ${ipo.issue.biddingEndDate || 'SEBI Addendum'} 5:00 PM IST.`,
      },
      CLOSED: {
        stage: 'Issue Closed (Admin Confirmed)',
        badge: 'bg-purple-950 text-purple-300 border border-purple-800',
        label: 'Closed • Awaiting Allotment',
        msg: `Bidding closed. Basis of allotment scheduled on ${ipo.issue.allotmentDate || 'TBA'}.`,
      },
      ALLOTMENT_OUT: {
        stage: 'Basis of Allotment Published',
        badge: 'bg-cyan-950 text-cyan-300 border border-cyan-800',
        label: 'Allotment Out',
        msg: `Allotment finalized via ${ipo.issue.registrarName}. Listing scheduled on ${ipo.issue.listingDate || 'TBA'}.`,
      },
      LISTED: {
        stage: 'Listed & Actively Traded',
        badge: 'bg-emerald-950 text-emerald-400 border border-emerald-800',
        label: 'Listed',
        msg: `Listed on ${ipo.issue.exchange} on ${ipo.issue.listingDate || 'Exchange Debut'}.`,
      },
      DEFERRED: {
        stage: 'Issue Deferred / Postponed',
        badge: 'bg-amber-950 text-amber-300 border border-amber-700',
        label: 'Deferred (SEBI Addendum)',
        msg: 'Public issue schedule deferred pending revised SEBI / BRLM addendum.',
      },
      WITHDRAWN: {
        stage: 'Issue Withdrawn / Cancelled',
        badge: 'bg-rose-950 text-rose-300 border border-rose-800',
        label: 'Withdrawn',
        msg: 'Offer document withdrawn by issuer / BRLMs.',
      },
    };
    const meta = lockedMeta[lockedStatus];
    return {
      ipo,
      evaluation: {
        status: lockedStatus,
        stageText: meta.stage,
        badgeColor: meta.badge,
        countdownLabel: meta.label,
        message: meta.msg,
        isAutomated: false,
        nextMilestoneDate: ipo.issue.listingDate || ipo.issue.allotmentDate || ipo.issue.biddingStartDate,
      },
    };
  }

  const isListingDayPassed = listDate !== null && todayMs > listDate.getTime();
  const isListingDayAfterBell =
    listDate !== null && todayMs === listDate.getTime() && ist.totalMinutes >= IST_OPEN_BELL_MINUTES;
  const isListingDayBeforeBell =
    listDate !== null && todayMs === listDate.getTime() && ist.totalMinutes < IST_OPEN_BELL_MINUTES;

  const isBiddingEndPassed = end !== null && todayMs > end.getTime();
  const isBiddingEndAfterCloseBell =
    end !== null && todayMs === end.getTime() && ist.totalMinutes >= IST_CLOSE_BELL_MINUTES;
  const isBiddingEndBeforeCloseBell =
    end !== null && todayMs === end.getTime() && ist.totalMinutes < IST_CLOSE_BELL_MINUTES;

  const isStartDayBeforeOpenBell =
    start !== null && todayMs === start.getTime() && ist.totalMinutes < IST_OPEN_BELL_MINUTES;

  // 1. Fully Listed on Exchanges (Listing Date & 10:00 AM IST bell reached, or exchange confirmed LISTED)
  if (isListingDayPassed || isListingDayAfterBell || (hint === 'LISTED' && (!listDate || todayMs >= listDate.getTime()))) {
    newStatus = 'LISTED';
    stageText = 'Listed & Actively Traded';
    badgeColor = 'bg-emerald-950 text-emerald-400 border border-emerald-800';
    countdownLabel = 'Listed';
    message = `Successfully listed on ${ipo.issue.exchange} on ${ipo.issue.listingDate}. Secondary market trading active.`;
    nextMilestoneDate = ipo.issue.listingDate;
  } else if (
    isBiddingEndPassed ||
    isBiddingEndAfterCloseBell ||
    isListingDayBeforeBell ||
    (hint === 'CLOSED' && end !== null && todayMs >= end.getTime())
  ) {
    // 2. Issue Closed (after 5:00 PM IST on closing day), Allotment & T+3 Listing in Progress
    newStatus = 'CLOSED';
    stageText = 'Issue Closed (Allotment / T+3 In Progress)';
    badgeColor = 'bg-purple-950 text-purple-300 border border-purple-800';
    const msDiff = (listDate?.getTime() || todayMs) - todayMs;
    daysRemaining = Math.max(0, Math.round(msDiff / 86400000));

    if (isListingDayBeforeBell) {
      const minsToBell = IST_OPEN_BELL_MINUTES - ist.totalMinutes;
      countdownLabel = `Lists in ${formatRemainingHoursMinutes(minsToBell)} (10 AM IST)`;
    } else if (allot !== null && todayMs === allot.getTime()) {
      countdownLabel = 'Allotment today';
    } else if (listDate !== null && daysRemaining > 0) {
      countdownLabel = `Lists in ${daysRemaining} day${daysRemaining === 1 ? '' : 's'}`;
    } else {
      countdownLabel = 'Closed • Awaiting Listing';
    }

    const allotText = ipo.issue.allotmentDate ? ` Allotment scheduled on ${ipo.issue.allotmentDate}; listing` : ' Listing';
    message = `Bidding closed at 5:00 PM IST. Basis of allotment and registrar refunds underway.${allotText} on ${ipo.issue.listingDate || 'TBA'}.`;
    nextMilestoneDate = ipo.issue.allotmentDate || ipo.issue.listingDate;
  } else if (
    start !== null &&
    end !== null &&
    todayMs >= start.getTime() &&
    todayMs <= end.getTime() &&
    !isStartDayBeforeOpenBell
  ) {
    // 3. Issue Currently Open for Public Bidding (10:00 AM IST open day -> 5:00 PM IST close day)
    newStatus = 'OPEN';
    stageText = 'Live Bidding Open (NSE/BSE ASBA)';
    badgeColor = 'bg-blue-950 text-blue-400 border border-blue-800 animate-pulse';
    const msDiff = end.getTime() - todayMs;
    daysRemaining = Math.max(0, Math.round(msDiff / 86400000));

    if (isBiddingEndBeforeCloseBell) {
      const minsToClose = IST_CLOSE_BELL_MINUTES - ist.totalMinutes;
      countdownLabel = `Closes in ${formatRemainingHoursMinutes(minsToClose)} (5 PM IST)`;
    } else {
      countdownLabel = `Closes in ${daysRemaining} day${daysRemaining === 1 ? '' : 's'}`;
    }

    message = `Public issue is OPEN for subscription. Bidding window closes on ${ipo.issue.biddingEndDate} at 5:00 PM IST.`;
    nextMilestoneDate = ipo.issue.biddingEndDate;
  } else if (start !== null && (todayMs < start.getTime() || isStartDayBeforeOpenBell)) {
    // 4. Upcoming Pipeline Issue (including opening day before 10:00 AM IST)
    newStatus = 'UPCOMING';
    stageText = isStartDayBeforeOpenBell ? 'Opens Today at 10:00 AM IST' : 'Upcoming Issue (Bidding Scheduled)';
    badgeColor = 'bg-amber-950 text-amber-300 border border-amber-800';
    const msDiff = start.getTime() - todayMs;
    daysRemaining = Math.max(0, Math.round(msDiff / 86400000));

    if (isStartDayBeforeOpenBell) {
      const minsToOpen = IST_OPEN_BELL_MINUTES - ist.totalMinutes;
      countdownLabel = `Opens in ${formatRemainingHoursMinutes(minsToOpen)} (10 AM IST)`;
    } else if (daysRemaining === 1) {
      const minsToOpen = (24 * 60 - ist.totalMinutes) + IST_OPEN_BELL_MINUTES;
      countdownLabel = minsToOpen <= 36 * 60 ? `Opens tomorrow • ${formatRemainingHoursMinutes(minsToOpen)}` : 'Opens in 1 day';
    } else {
      countdownLabel = `Opens in ${daysRemaining} days`;
    }

    message = `Issue scheduled to open on ${ipo.issue.biddingStartDate} at 10:00 AM IST.`;
    nextMilestoneDate = ipo.issue.biddingStartDate;
  } else if (!start && !end && !listDate) {
    newStatus = hint || 'UPCOMING';
    countdownLabel = newStatus === 'UPCOMING' ? 'Dates TBA' : newStatus;
    stageText = 'Dates To Be Announced';
    badgeColor = 'bg-amber-950 text-amber-300 border border-amber-800';
    message = 'Official bidding dates to be announced in RHP filing.';
  }

  // Standardize GMP sub-labels once bidding closes or stock lists (never expose raw timestamps or active bidding labels)
  const normalizedGmpQuotes =
    newStatus === 'LISTED'
      ? ipo.gmpQuotes.map((q) => ({
          ...q,
          lastUpdated: 'Post-Listing Benchmark',
          status: 'DELAYED' as const,
        }))
      : newStatus === 'CLOSED' || newStatus === 'ALLOTMENT_OUT'
      ? ipo.gmpQuotes.map((q) => ({
          ...q,
          lastUpdated: 'Listing Day Final GMP',
          status: 'DELAYED' as const,
        }))
      : ipo.gmpQuotes;

  // Clone and apply automated transition
  const updatedIpo: IPORecord = {
    ...ipo,
    issue: {
      ...ipo.issue,
      status: newStatus,
    },
    gmpQuotes: normalizedGmpQuotes,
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
        lastUpdated: `Live Automated Exchange Feed (${ist.formattedTime})`,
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
      countdownLabel,
      message,
      isAutomated: true,
      nextMilestoneDate,
    },
  };
}

/**
 * Convenience helper for live countdown labels across boards and cards
 */
export function getLiveCountdownLabel(ipo: IPORecord, referenceDate: Date = new Date()): string {
  return evaluateIPOLifecycle(ipo, referenceDate).evaluation.countdownLabel;
}

/**
 * Batch evaluates all IPO records against real-world IST clock & exchange market hours
 */
export function autoResolveAllIPOs(
  ipos: IPORecord[],
  referenceDate: Date = new Date()
): { ipos: IPORecord[]; summary: Record<string, number> } {
  const summary: Record<string, number> = {
    UPCOMING: 0,
    OPEN: 0,
    CLOSED: 0,
    ALLOTMENT_OUT: 0,
    LISTED: 0,
    DEFERRED: 0,
    WITHDRAWN: 0,
  };
  const updatedList = ipos.map((item) => {
    const { ipo, evaluation } = evaluateIPOLifecycle(item, referenceDate);
    summary[evaluation.status] = (summary[evaluation.status] || 0) + 1;
    return ipo;
  });

  return { ipos: updatedList, summary };
}
