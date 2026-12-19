import { IPORecord, LiveStockQuote } from '../types/ipo';

export type QuoteTimeframe = '1D' | '5D' | '1M' | '6M' | '1Y';

const VALID_TIMEFRAMES: Record<QuoteTimeframe, { range: string; interval: string; ttlMs: number }> = {
  '1D': { range: '1d', interval: '15m', ttlMs: 30_000 },
  '5D': { range: '5d', interval: '1h', ttlMs: 120_000 },
  '1M': { range: '1mo', interval: '1d', ttlMs: 300_000 },
  '6M': { range: '6mo', interval: '1d', ttlMs: 300_000 },
  '1Y': { range: '1y', interval: '1wk', ttlMs: 300_000 },
};

// Verified official NSE/BSE exchange symbol overrides for renamed or abbreviated tickers
const KNOWN_SYMBOL_OVERRIDES: Record<string, string[]> = {
  ZOMATO: ['ETERNAL.NS', 'ETERNAL.BO'],
  ETERNAL: ['ETERNAL.NS', 'ETERNAL.BO'],
  JIOPLAT: ['JPL.NS', 'JPL.BO'],
  BOMBAYCOAT: ['BCSSL.NS', 'BCSSL.BO'],
  EAAA: ['EDELALTS.NS', 'EDELALTS.BO'],
  PARASHEALTH: ['PARASHLTH.NS', 'PARASHLTH.BO'],
  KRNHEAT: ['KRN.NS', 'KRN.BO'],
  VPFL: ['VPFL-SM.NS'],
  WATRANA: ['WATRANA-SM.NS'],
  MCL: ['MAHACOAL.NS', 'MAHACOAL.BO'],
  MAHACOAL: ['MAHACOAL.NS', 'MAHACOAL.BO'],
  CRYSTALCROP: ['CRYSTALCP.NS', 'CRYSTALCP.BO'],
  CRYSTALCP: ['CRYSTALCP.NS', 'CRYSTALCP.BO'],
  TATAMOTORS: ['TATAMOTORS.NS', 'TMPV.NS', 'TATAMOTORS.BO'],
  MM: ['M&M.NS', 'M&M.BO'],
  BAJAJAUTO: ['BAJAJ-AUTO.NS', 'BAJAJ-AUTO.BO'],
  MCDOWELLN: ['UNITDSPR.NS', 'MCDOWELL-N.NS'],
};

const SAFE_SYMBOL_RE = /^[A-Z0-9&.-]{1,28}\.(NS|BO)$/;
const YAHOO_CHART_HOST = 'https://query1.finance.yahoo.com/v8/finance/chart/';
const YAHOO_SEARCH_HOST = 'https://query2.finance.yahoo.com/v1/finance/search';

const FETCH_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'application/json',
};

interface CachedQuote {
  quote: LiveStockQuote;
  fetchedAt: number;
}

const quoteCache = new Map<string, CachedQuote>();
const resolvedSymbolCache = new Map<string, string>();

export function normalizeTimeframe(tf?: string): QuoteTimeframe {
  const upper = String(tf || '1D').toUpperCase();
  if (upper === '1D' || upper === '5D' || upper === '1M' || upper === '6M' || upper === '1Y') {
    return upper;
  }
  return '1D';
}

function formatISTTimestamp(unixSeconds?: number): string {
  const date = unixSeconds ? new Date(unixSeconds * 1000) : new Date();
  const formatted = date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${formatted} IST`;
}

function formatSeriesTimeLabel(unixSeconds: number, timeframe: QuoteTimeframe): string {
  const date = new Date(unixSeconds * 1000);
  if (timeframe === '1D') {
    return date.toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }
  if (timeframe === '5D') {
    return date.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      hour12: false,
    });
  }
  return date.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
  });
}

function detectExchangeDisplay(symbol: string, rawExchangeName?: string): string {
  if (symbol.endsWith('-SM.NS')) return 'NSE SME';
  if (symbol.endsWith('.BO') || rawExchangeName === 'BSE' || rawExchangeName === 'BOM') return 'BSE';
  return 'NSE';
}

function buildCandidateSymbols(params: {
  ticker?: string;
  exchange?: string;
  bseCode?: string;
}): string[] {
  const candidates: string[] = [];
  const add = (sym: string) => {
    const clean = sym.trim().toUpperCase();
    if (SAFE_SYMBOL_RE.test(clean) && !candidates.includes(clean)) {
      candidates.push(clean);
    }
  };

  const rawTicker = (params.ticker || '').trim().toUpperCase().replace(/[^A-Z0-9&-]/g, '');
  const rawBse = (params.bseCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const exch = (params.exchange || '').toUpperCase();

  if (rawTicker && KNOWN_SYMBOL_OVERRIDES[rawTicker]) {
    KNOWN_SYMBOL_OVERRIDES[rawTicker].forEach(add);
  }

  const isSme = exch.includes('SME') || exch.includes('EMERGE');
  const isBseOnly = exch.includes('BSE') && !exch.includes('NSE');

  if (isBseOnly) {
    if (rawTicker) add(`${rawTicker}.BO`);
    if (rawBse) add(`${rawBse}.BO`);
    if (rawTicker) add(`${rawTicker}.NS`);
  } else {
    if (isSme && rawTicker) add(`${rawTicker}-SM.NS`);
    if (rawTicker) add(`${rawTicker}.NS`);
    if (rawTicker) add(`${rawTicker}.BO`);
    if (rawBse) add(`${rawBse}.BO`);
  }

  return candidates;
}

async function fetchYahooChart(
  symbol: string,
  timeframe: QuoteTimeframe
): Promise<{
  symbol: string;
  exchangeName: string;
  cmp: number;
  previousClose: number;
  open: number;
  dayHigh: number;
  dayLow: number;
  week52High: number;
  week52Low: number;
  volumeShares: number;
  vwap: number;
  marketTime?: number;
  series: { time: string; price: number; volume: number }[];
} | null> {
  if (!SAFE_SYMBOL_RE.test(symbol)) return null;

  const tfConfig = VALID_TIMEFRAMES[timeframe];
  const url = `${YAHOO_CHART_HOST}${encodeURIComponent(symbol)}?range=${tfConfig.range}&interval=${tfConfig.interval}`;

  try {
    const res = await fetch(url, {
      headers: FETCH_HEADERS,
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;

    const json: any = await res.json();
    const result = json?.chart?.result?.[0];
    const meta = result?.meta;
    if (!meta || typeof meta.regularMarketPrice !== 'number' || meta.regularMarketPrice <= 0) {
      return null;
    }

    const timestamps: number[] = Array.isArray(result.timestamp) ? result.timestamp : [];
    const quoteObj = result.indicators?.quote?.[0] || {};
    const closes: Array<number | null> = Array.isArray(quoteObj.close) ? quoteObj.close : [];
    const opens: Array<number | null> = Array.isArray(quoteObj.open) ? quoteObj.open : [];
    const volumes: Array<number | null> = Array.isArray(quoteObj.volume) ? quoteObj.volume : [];

    const series: { time: string; price: number; volume: number }[] = [];
    let weightedSum = 0;
    let totalSeriesVol = 0;
    let firstValidOpen: number | null = null;

    for (let i = 0; i < timestamps.length; i++) {
      const c = closes[i];
      const o = opens[i];
      const v = volumes[i] || 0;
      if (firstValidOpen === null && typeof o === 'number' && Number.isFinite(o) && o > 0) {
        firstValidOpen = o;
      }
      if (typeof c === 'number' && Number.isFinite(c) && c > 0) {
        series.push({
          time: formatSeriesTimeLabel(timestamps[i], timeframe),
          price: Number(c.toFixed(2)),
          volume: Math.max(0, Math.round(v)),
        });
        if (v > 0) {
          weightedSum += c * v;
          totalSeriesVol += v;
        }
      }
    }

    const cmp = Number(meta.regularMarketPrice.toFixed(2));
    const prevClose =
      typeof meta.chartPreviousClose === 'number' && meta.chartPreviousClose > 0
        ? Number(meta.chartPreviousClose.toFixed(2))
        : typeof meta.previousClose === 'number' && meta.previousClose > 0
        ? Number(meta.previousClose.toFixed(2))
        : cmp;

    const dayHigh =
      typeof meta.regularMarketDayHigh === 'number' && meta.regularMarketDayHigh > 0
        ? Number(meta.regularMarketDayHigh.toFixed(2))
        : cmp;
    const dayLow =
      typeof meta.regularMarketDayLow === 'number' && meta.regularMarketDayLow > 0
        ? Number(meta.regularMarketDayLow.toFixed(2))
        : cmp;
    const week52High =
      typeof meta.fiftyTwoWeekHigh === 'number' && meta.fiftyTwoWeekHigh > 0
        ? Number(meta.fiftyTwoWeekHigh.toFixed(2))
        : Math.max(dayHigh, cmp);
    const week52Low =
      typeof meta.fiftyTwoWeekLow === 'number' && meta.fiftyTwoWeekLow > 0
        ? Number(meta.fiftyTwoWeekLow.toFixed(2))
        : Math.min(dayLow, cmp);

    const volumeShares =
      typeof meta.regularMarketVolume === 'number' && meta.regularMarketVolume >= 0
        ? Math.round(meta.regularMarketVolume)
        : Math.round(totalSeriesVol);

    const vwap = totalSeriesVol > 0 ? Number((weightedSum / totalSeriesVol).toFixed(2)) : cmp;
    const openPrice =
      typeof meta.regularMarketOpen === 'number' && meta.regularMarketOpen > 0
        ? Number(meta.regularMarketOpen.toFixed(2))
        : firstValidOpen !== null
        ? Number(firstValidOpen.toFixed(2))
        : prevClose;

    const resolvedSym = String(meta.symbol || symbol).toUpperCase();

    return {
      symbol: resolvedSym,
      exchangeName: detectExchangeDisplay(resolvedSym, meta.exchangeName),
      cmp,
      previousClose: prevClose,
      open: openPrice,
      dayHigh,
      dayLow,
      week52High,
      week52Low,
      volumeShares,
      vwap,
      marketTime: typeof meta.regularMarketTime === 'number' ? meta.regularMarketTime : undefined,
      series:
        series.length > 0
          ? series
          : [
              { time: '09:15', price: openPrice, volume: Math.round(volumeShares * 0.2) },
              { time: '15:30', price: cmp, volume: Math.round(volumeShares * 0.8) },
            ],
    };
  } catch {
    return null;
  }
}

async function searchExchangeSymbol(companyName: string, preferBse: boolean): Promise<string | null> {
  const cleaned = companyName
    .replace(/\(([^)]*)\)/g, '')
    .replace(/\b(Limited|Ltd\.?|India|Private|Pvt\.?)\b/gi, '')
    .trim();
  if (!cleaned) return null;

  try {
    const url = `${YAHOO_SEARCH_HOST}?q=${encodeURIComponent(cleaned)}&quotesCount=8&newsCount=0`;
    const res = await fetch(url, {
      headers: FETCH_HEADERS,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const json: any = await res.json();
    const quotes: any[] = Array.isArray(json?.quotes) ? json.quotes : [];

    const indianQuotes = quotes.filter(
      (q) => typeof q?.symbol === 'string' && SAFE_SYMBOL_RE.test(q.symbol.toUpperCase())
    );
    if (indianQuotes.length === 0) return null;

    if (preferBse) {
      const bse = indianQuotes.find((q) => q.symbol.toUpperCase().endsWith('.BO'));
      if (bse) return bse.symbol.toUpperCase();
    }
    const nse = indianQuotes.find((q) => q.symbol.toUpperCase().endsWith('.NS'));
    return (nse || indianQuotes[0]).symbol.toUpperCase();
  } catch {
    return null;
  }
}

export interface LiveQuoteLookupInput {
  cin?: string;
  ticker?: string;
  name?: string;
  exchange?: string;
  bseCode?: string;
  issuePrice?: number;
  postIssueSharesCr?: number;
  existingQuote?: LiveStockQuote;
  timeframe?: QuoteTimeframe;
  forceRefresh?: boolean;
}

export async function fetchLiveExchangeQuote(input: LiveQuoteLookupInput): Promise<LiveStockQuote | null> {
  const timeframe = normalizeTimeframe(input.timeframe);
  const tfConfig = VALID_TIMEFRAMES[timeframe];
  const lookupKey = (input.cin || input.ticker || input.name || '').toUpperCase().trim();
  if (!lookupKey) return null;

  const cacheKey = `${lookupKey}::${timeframe}`;
  const cached = quoteCache.get(cacheKey);
  if (!input.forceRefresh && cached && Date.now() - cached.fetchedAt < tfConfig.ttlMs) {
    return cached.quote;
  }

  const exch = (input.exchange || '').toUpperCase();
  const preferBse = exch.includes('BSE') && !exch.includes('NSE');

  // Build ordered candidate symbols (cached resolved symbol first)
  const candidates: string[] = [];
  const previouslyResolved = resolvedSymbolCache.get(lookupKey);
  if (previouslyResolved) candidates.push(previouslyResolved);

  for (const sym of buildCandidateSymbols({
    ticker: input.ticker,
    exchange: input.exchange,
    bseCode: input.bseCode,
  })) {
    if (!candidates.includes(sym)) candidates.push(sym);
  }

  let chartData: Awaited<ReturnType<typeof fetchYahooChart>> = null;
  for (const sym of candidates) {
    chartData = await fetchYahooChart(sym, timeframe);
    if (chartData) break;
  }

  // Fallback to exchange search by company name
  if (!chartData && input.name) {
    const discovered = await searchExchangeSymbol(input.name, preferBse);
    if (discovered && !candidates.includes(discovered)) {
      chartData = await fetchYahooChart(discovered, timeframe);
    }
  }

  if (!chartData) return null;

  resolvedSymbolCache.set(lookupKey, chartData.symbol);

  // For non-1D ranges, previousClose from 1D gives accurate daily change; fetch 1D meta if cached
  let dayChange = Number((chartData.cmp - chartData.previousClose).toFixed(2));
  let dayChangePct =
    chartData.previousClose > 0
      ? Number(((dayChange / chartData.previousClose) * 100).toFixed(2))
      : 0;
  let dayPrevClose = chartData.previousClose;

  if (timeframe !== '1D') {
    const cached1D = quoteCache.get(`${lookupKey}::1D`);
    if (cached1D) {
      dayChange = cached1D.quote.change;
      dayChangePct = cached1D.quote.changePct;
      dayPrevClose = cached1D.quote.previousClose;
    }
  }

  const issuePrice = Number(input.issuePrice) || 0;
  const listingReturnPct =
    issuePrice > 0
      ? Number((((chartData.cmp - issuePrice) / issuePrice) * 100).toFixed(2))
      : input.existingQuote?.listingReturnPct || 0;

  const sharesCr = Number(input.postIssueSharesCr) || 0;
  const marketCapCr =
    sharesCr > 0
      ? Number((chartData.cmp * sharesCr).toFixed(2))
      : input.existingQuote?.marketCapCr || 0;

  const turnoverCr = Number(((chartData.volumeShares * chartData.vwap) / 1e7).toFixed(2));

  const liveQuote: LiveStockQuote = {
    cmp: chartData.cmp,
    change: dayChange,
    changePct: dayChangePct,
    open: chartData.open,
    dayHigh: chartData.dayHigh,
    dayLow: chartData.dayLow,
    previousClose: dayPrevClose,
    week52High: chartData.week52High,
    week52Low: chartData.week52Low,
    volumeShares: chartData.volumeShares,
    turnoverCr,
    vwap: chartData.vwap,
    peTtm: input.existingQuote?.peTtm,
    marketCapCr,
    listingPrice: input.existingQuote?.listingPrice || (issuePrice > 0 ? issuePrice : chartData.open),
    listingReturnPct,
    exchangeName: chartData.exchangeName,
    exchangeSymbol: chartData.symbol,
    lastUpdated: `${chartData.exchangeName} Live • ${formatISTTimestamp(chartData.marketTime)}`,
    isSimulatedLive: false,
    intradaySeries: chartData.series,
  };

  quoteCache.set(cacheKey, { quote: liveQuote, fetchedAt: Date.now() });
  return liveQuote;
}

export async function refreshAllListedQuotes(
  ipos: IPORecord[],
  forceRefresh = false
): Promise<{
  ipos: IPORecord[];
  updatedCount: number;
  updatedAt: string;
  failedRows: Array<{ ticker: string; name: string; error: string }>;
}> {
  const listedIndices: number[] = [];
  ipos.forEach((ipo, idx) => {
    if (ipo.issue.status === 'LISTED') listedIndices.push(idx);
  });

  const nextIpos = [...ipos];
  let updatedCount = 0;
  const failedRows: Array<{ ticker: string; name: string; error: string }> = [];

  // Fetch in bounded batches of 6 to stay fast without overwhelming upstream
  const batchSize = 6;
  for (let i = 0; i < listedIndices.length; i += batchSize) {
    const batch = listedIndices.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (idx) => {
        const ipo = nextIpos[idx];
        const tickerLabel = ipo.company.ticker || ipo.company.cin;
        try {
          const liveQuote = await fetchLiveExchangeQuote({
            cin: ipo.company.cin,
            ticker: ipo.company.ticker,
            name: ipo.company.name,
            exchange: ipo.issue.exchange,
            bseCode: ipo.issue.bseCode,
            issuePrice: ipo.issue.priceBandHigh,
            postIssueSharesCr: ipo.issue.postIssueSharesCr,
            existingQuote: ipo.liveQuote,
            timeframe: '1D',
            forceRefresh,
          });

          if (liveQuote) {
            nextIpos[idx] = {
              ...ipo,
              issue: ipo.issue.syncError ? { ...ipo.issue, syncError: undefined } : ipo.issue,
              liveQuote,
            };
            updatedCount++;
          } else {
            const msg = `No live exchange quote returned for ${tickerLabel}`;
            failedRows.push({ ticker: tickerLabel, name: ipo.company.name, error: msg });
          }
        } catch (err: any) {
          const errorMsg = err?.message || String(err);
          console.warn(`[LiveMarketFeed] Row fetch failed for ${ipo.company.name} (${tickerLabel}):`, errorMsg);
          failedRows.push({ ticker: tickerLabel, name: ipo.company.name, error: errorMsg });
          nextIpos[idx] = {
            ...ipo,
            issue: { ...ipo.issue, syncError: `Quote fetch failed: ${errorMsg}` },
          };
        }
      })
    );
  }

  if (failedRows.length > 0) {
    console.warn(`[LiveMarketFeed] ${failedRows.length} listed ticker(s) had quote fetch issues.`);
  }

  return {
    ipos: nextIpos,
    updatedCount,
    updatedAt: new Date().toISOString(),
    failedRows,
  };
}
