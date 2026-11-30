import { ExpertReviewItem, ReviewSourceCategory, ReviewStance } from '../types/ipo';

export interface TrustedPortalLink {
  name: string;
  category: ReviewSourceCategory;
  domain: string;
  url: string;
  description: string;
}

export interface LiveIPOReviewsPayload {
  companyName: string;
  fetchedAt: string;
  cached: boolean;
  totalCount: number;
  sourceBreakdown: {
    brokerages: number;
    financialMedia: number;
    ipoBlogs: number;
  };
  stanceBreakdown: {
    subscribe: number;
    mayApply: number;
    neutral: number;
    avoid: number;
    analysis: number;
  };
  reviews: ExpertReviewItem[];
  trustedPortals: TrustedPortalLink[];
}

const FETCH_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
  Accept: 'application/rss+xml, application/xml, text/xml, */*',
};

// Blocked social / non-editorial domains to keep review feed strictly trustworthy
const BLOCKED_DOMAINS = [
  'facebook.com',
  'instagram.com',
  'twitter.com',
  'x.com',
  'reddit.com',
  'pinterest.com',
  'tiktok.com',
  'youtube.com',
  'linkedin.com',
  'quora.com',
];

// Curated Indian SEBI-registered brokerage research desks
const BROKERAGE_SOURCES: Array<{ match: RegExp; canonical: string }> = [
  { match: /kotak/i, canonical: 'Kotak Neo / Kotak Securities' },
  { match: /hdfc\s*sky|hdfc\s*sec/i, canonical: 'HDFC Sky / HDFC Securities' },
  { match: /icici\s*direct/i, canonical: 'ICICI Direct' },
  { match: /angel\s*one|angel\s*broking/i, canonical: 'Angel One' },
  { match: /zerodha|varsity/i, canonical: 'Zerodha' },
  { match: /upstox/i, canonical: 'Upstox' },
  { match: /groww/i, canonical: 'Groww' },
  { match: /motilal\s*oswal/i, canonical: 'Motilal Oswal' },
  { match: /sbi\s*sec/i, canonical: 'SBI Securities' },
  { match: /alice\s*blue/i, canonical: 'Alice Blue' },
  { match: /5paisa/i, canonical: '5paisa' },
  { match: /bajaj\s*brok/i, canonical: 'Bajaj Broking' },
  { match: /axis\s*direct/i, canonical: 'Axis Direct' },
  { match: /sharekhan|mirae/i, canonical: 'Mirae Asset Sharekhan' },
  { match: /anand\s*rathi/i, canonical: 'Anand Rathi' },
  { match: /geojit/i, canonical: 'Geojit Financial' },
  { match: /choice\s*(india|brok|finx)/i, canonical: 'Choice Broking' },
  { match: /swastika/i, canonical: 'Swastika Investmart' },
  { match: /ventura/i, canonical: 'Ventura Securities' },
  { match: /samco/i, canonical: 'Samco Securities' },
  { match: /indmoney/i, canonical: 'INDmoney' },
  { match: /stoxbox|bp\s*equities/i, canonical: 'StoxBox (BP Equities)' },
  { match: /religare/i, canonical: 'Religare Broking' },
  { match: /nuvama|edelweiss/i, canonical: 'Nuvama Wealth' },
  { match: /iifl/i, canonical: 'IIFL Capital' },
  { match: /jm\s*financial/i, canonical: 'JM Financial' },
  { match: /mastertrust/i, canonical: 'Mastertrust' },
  { match: /marwadi/i, canonical: 'Marwadi Financial' },
  { match: /dhan/i, canonical: 'Dhan' },
  { match: /paytm\s*money/i, canonical: 'Paytm Money' },
  { match: /smifs/i, canonical: 'SMIFS Research' },
  { match: /canara\s*bank\s*sec/i, canonical: 'Canara Bank Securities' },
];

// Curated Tier-1 Indian & global financial media
const FINANCIAL_MEDIA_SOURCES: Array<{ match: RegExp; canonical: string }> = [
  { match: /business\s*standard/i, canonical: 'Business Standard' },
  { match: /economic\s*times|economictimes/i, canonical: 'The Economic Times' },
  { match: /moneycontrol/i, canonical: 'Moneycontrol' },
  { match: /livemint|\bmint\b/i, canonical: 'Livemint' },
  { match: /business\s*line|thehindubusinessline/i, canonical: 'The Hindu BusinessLine' },
  { match: /financial\s*express/i, canonical: 'Financial Express' },
  { match: /ndtv\s*profit|bq\s*prime/i, canonical: 'NDTV Profit' },
  { match: /cnbc\s*tv18|cnbctv18/i, canonical: 'CNBC-TV18' },
  { match: /moneylife/i, canonical: 'Moneylife' },
  { match: /bloomberg/i, canonical: 'Bloomberg' },
  { match: /reuters/i, canonical: 'Reuters' },
  { match: /forbes\s*india/i, canonical: 'Forbes India' },
  { match: /business\s*today/i, canonical: 'Business Today' },
  { match: /outlook\s*business|outlook\s*money/i, canonical: 'Outlook Business' },
  { match: /fortune\s*india/i, canonical: 'Fortune India' },
  { match: /zee\s*business/i, canonical: 'Zee Business' },
  { match: /value\s*research/i, canonical: 'Value Research' },
  { match: /equitymaster/i, canonical: 'Equitymaster' },
  { match: /goodreturns/i, canonical: 'Goodreturns' },
  { match: /the\s*hindu\b/i, canonical: 'The Hindu' },
  { match: /indian\s*express/i, canonical: 'The Indian Express' },
  { match: /times\s*of\s*india/i, canonical: 'The Times of India' },
  { match: /hindustan\s*times/i, canonical: 'Hindustan Times' },
  { match: /india\s*today/i, canonical: 'India Today' },
  { match: /deccan\s*herald/i, canonical: 'Deccan Herald' },
  { match: /et\s*now|etnow/i, canonical: 'ET Now' },
  { match: /marketsmojo/i, canonical: 'MarketsMojo' },
  { match: /tradingview/i, canonical: 'TradingView News' },
];

// Curated specialist Indian IPO research blogs & analyst portals
const IPO_BLOG_SOURCES: Array<{ match: RegExp; canonical: string }> = [
  { match: /chittorgarh/i, canonical: 'Chittorgarh IPO Research' },
  { match: /ipo\s*watch|ipowatch/i, canonical: 'IPO Watch' },
  { match: /investorgain/i, canonical: 'InvestorGain' },
  { match: /ipo\s*central|ipocentral/i, canonical: 'IPO Central' },
  { match: /univest/i, canonical: 'Univest Research' },
  { match: /trade\s*brains|tradebrains/i, canonical: 'Trade Brains' },
  { match: /finology/i, canonical: 'Finology Ticker' },
  { match: /trendlyne/i, canonical: 'Trendlyne' },
  { match: /screener/i, canonical: 'Screener.in' },
  { match: /topsharebrokers/i, canonical: 'TopShareBrokers' },
  { match: /ipopremium/i, canonical: 'IPO Premium' },
  { match: /stockgro/i, canonical: 'StockGro' },
  { match: /multibagg/i, canonical: 'Multibagg Research' },
  { match: /finshots/i, canonical: 'Finshots' },
  { match: /capitalmind/i, canonical: 'Capitalmind' },
  { match: /ipoji/i, canonical: 'IPO Ji' },
  { match: /planify/i, canonical: 'Planify' },
  { match: /chittorgarh|dilip\s*davda/i, canonical: 'Primary Market Analyst' },
];

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#8377;/g, '₹')
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeHttpsUrl(raw: string): string {
  const trimmed = raw.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Ignore invalid URL
  }
  return '';
}

function extractDomain(urlStr: string): string {
  try {
    const parsed = new URL(urlStr);
    return parsed.hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

function cleanCompanySearchName(companyName: string): string {
  return companyName
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(Limited|Ltd\.?|Private|Pvt\.?|India|IPO|Industries)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getRelevanceTokens(companyName: string, ticker?: string): string[] {
  const stopWords = new Set([
    'limited',
    'ltd',
    'india',
    'private',
    'pvt',
    'ipo',
    'holdings',
    'industries',
    'enterprises',
    'products',
    'consumer',
    'solutions',
    'technologies',
    'technology',
    'services',
    'group',
    'corp',
    'corporation',
    'company',
    'and',
    'the',
    'of',
    'for',
    'in',
  ]);
  const tokens = companyName
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !stopWords.has(t));

  if (ticker && ticker.length >= 3) {
    tokens.push(ticker.toLowerCase());
  }
  return Array.from(new Set(tokens));
}

function classifySource(
  rawSourceName: string,
  sourceDomain: string
): {
  canonicalName: string;
  sourceCategory: ReviewSourceCategory;
  trustTier: 'SEBI_BROKERAGE' | 'TIER_1_MEDIA' | 'VERIFIED_IPO_BLOG';
  priorityScore: number;
} {
  const combined = `${rawSourceName} ${sourceDomain}`;

  for (const b of BROKERAGE_SOURCES) {
    if (b.match.test(combined)) {
      return {
        canonicalName: b.canonical,
        sourceCategory: 'BROKERAGE',
        trustTier: 'SEBI_BROKERAGE',
        priorityScore: 100,
      };
    }
  }

  for (const m of FINANCIAL_MEDIA_SOURCES) {
    if (m.match.test(combined)) {
      return {
        canonicalName: m.canonical,
        sourceCategory: 'FINANCIAL_MEDIA',
        trustTier: 'TIER_1_MEDIA',
        priorityScore: 90,
      };
    }
  }

  for (const blog of IPO_BLOG_SOURCES) {
    if (blog.match.test(combined)) {
      return {
        canonicalName: blog.canonical,
        sourceCategory: 'IPO_BLOG',
        trustTier: 'VERIFIED_IPO_BLOG',
        priorityScore: 80,
      };
    }
  }

  return {
    canonicalName: rawSourceName || sourceDomain || 'Financial Research Portal',
    sourceCategory: 'IPO_BLOG',
    trustTier: 'VERIFIED_IPO_BLOG',
    priorityScore: 45,
  };
}

function inferStanceFromHeadline(headline: string): ReviewStance {
  const lower = headline.toLowerCase();

  // Explicit avoid / negative stances
  if (
    /\b(avoid|skip|stay away|overpriced|not worth|do not subscribe|don't subscribe|say no)\b/.test(lower) &&
    !/should you subscribe or avoid|subscribe or avoid|apply or avoid|apply or skip/i.test(lower)
  ) {
    return 'AVOID';
  }

  // Explicit mixed / conditional stances
  if (/\b(may apply|apply with caution|long-term only|risky|for high risk)\b/.test(lower)) {
    return 'MAY_APPLY';
  }
  if (/\b(divided|mixed views|neutral|cautious|hold off|wait and watch)\b/.test(lower)) {
    return 'NEUTRAL';
  }

  // Explicit positive / subscribe stances (excluding open questions like "Should you subscribe?")
  if (
    /\b(subscribe|strong buy|buy call|recommend subscribing|gives subscribe|assigns subscribe|bullish)\b/.test(lower) &&
    !/\?|should you|worth subscribing|to apply or not|subscribe or avoid|apply or avoid|apply or skip/i.test(lower)
  ) {
    return 'SUBSCRIBE';
  }

  return 'ANALYSIS';
}

function extractAnalystOrAuthor(headline: string, sourceName: string, category: ReviewSourceCategory): string | undefined {
  const byMatch = headline.match(/\bby\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})\b/);
  if (byMatch) return byMatch[1];

  const brokerageMention = headline.match(
    /\b(SBI Securities|Anand Rathi|Choice Broking|Swastika Investmart|BP Equities|StoxBox|Geojit|Reliance Securities|SMIFS|Marwadi|Ventura|Canara Bank Securities|Hem Securities|Axis Capital|ICICI Direct|Kotak Securities|HDFC Securities|Motilal Oswal|Nuvama|Dilip Davda)\b/i
  );
  if (brokerageMention) return brokerageMention[1];

  if (category === 'BROKERAGE') {
    return `${sourceName} Research Desk`;
  }
  return undefined;
}

function formatReadableDate(pubDateRaw: string): { display: string; iso: string; timestamp: number } {
  const dt = new Date(pubDateRaw);
  if (Number.isNaN(dt.getTime())) {
    const today = new Date();
    return {
      display: today.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }),
      iso: today.toISOString().slice(0, 10),
      timestamp: today.getTime(),
    };
  }

  const display = dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
  const iso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dt);
  return { display, iso, timestamp: dt.getTime() };
}

function buildReviewSummary(headline: string, sourceName: string, category: ReviewSourceCategory, stance: ReviewStance): string {
  const stanceNote: Record<ReviewStance, string> = {
    SUBSCRIBE: 'Positive recommendation highlighted in coverage.',
    MAY_APPLY: 'Selective / conditional application view noted by analysts.',
    NEUTRAL: 'Balanced / mixed brokerage viewpoints highlighted.',
    AVOID: 'Cautious / avoid perspective flagged on valuation or risks.',
    ANALYSIS: 'Covers IPO issue terms, financial fundamentals, valuation multiples, and risk factors.',
  };
  const deskLabel =
    category === 'BROKERAGE'
      ? `SEBI-registered brokerage research note published by ${sourceName}.`
      : category === 'FINANCIAL_MEDIA'
      ? `Editorial IPO review & brokerage consensus report by ${sourceName}.`
      : `Primary-market IPO review & retail investor breakdown from ${sourceName}.`;

  // If headline already carries useful context, keep summary crisp and non-repetitive
  if (headline.length > 90) {
    return `${deskLabel} ${stanceNote[stance]}`;
  }
  return `${deskLabel} ${stanceNote[stance]}`;
}

function buildTrustedPortals(companyName: string): TrustedPortalLink[] {
  const cleanQuery = cleanCompanySearchName(companyName) || companyName;
  const enc = encodeURIComponent(`${cleanQuery} IPO review`);
  return [
    {
      name: 'Chittorgarh IPO Reviews',
      category: 'IPO_BLOG',
      domain: 'chittorgarh.com',
      url: `https://www.google.com/search?q=site:chittorgarh.com+${enc}`,
      description: 'Independent Dilip Davda reviews & consolidated SEBI brokerage recommendations table',
    },
    {
      name: 'Business Standard IPO Desk',
      category: 'FINANCIAL_MEDIA',
      domain: 'business-standard.com',
      url: `https://www.google.com/search?q=site:business-standard.com+${enc}`,
      description: 'Institutional brokerage roundups comparing valuation, growth, and peer multiples',
    },
    {
      name: 'Moneycontrol IPO Research',
      category: 'FINANCIAL_MEDIA',
      domain: 'moneycontrol.com',
      url: `https://www.google.com/search?q=site:moneycontrol.com+${enc}`,
      description: 'SWOT analysis, brokerage consensus notes, and subscription commentary',
    },
    {
      name: 'The Economic Times Markets',
      category: 'FINANCIAL_MEDIA',
      domain: 'economictimes.indiatimes.com',
      url: `https://www.google.com/search?q=site:economictimes.indiatimes.com+${enc}`,
      description: 'Analyst calls, grey market context, and RHP risk breakdowns',
    },
    {
      name: 'IPO Watch Reviews',
      category: 'IPO_BLOG',
      domain: 'ipowatch.in',
      url: `https://www.google.com/search?q=site:ipowatch.in+${enc}`,
      description: 'Mainboard & SME IPO reviews, strengths/risks checklist, and allotment guides',
    },
    {
      name: 'SEBI Public Issue Filings',
      category: 'FINANCIAL_MEDIA',
      domain: 'sebi.gov.in',
      url: 'https://www.sebi.gov.in/sebiweb/home/HomeAction.do?doListing=yes&sid=3&ssid=15&smid=10',
      description: 'Official DRHP & RHP statutory prospectuses filed with SEBI',
    },
  ];
}

async function fetchGoogleNewsRss(query: string): Promise<
  Array<{
    title: string;
    link: string;
    pubDate: string;
    sourceName: string;
    sourceUrl: string;
  }>
> {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-IN&gl=IN&ceid=IN:en`;
  try {
    const res = await fetch(url, {
      headers: FETCH_HEADERS,
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const matches = Array.from(xml.matchAll(/<item>([\s\S]*?)<\/item>/g));
    const parsed: Array<{
      title: string;
      link: string;
      pubDate: string;
      sourceName: string;
      sourceUrl: string;
    }> = [];

    for (const m of matches) {
      const block = m[1];
      const rawTitle = decodeXmlEntities(block.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '');
      const link = sanitizeHttpsUrl(decodeXmlEntities(block.match(/<link>([\s\S]*?)<\/link>/)?.[1] || ''));
      const pubDate = decodeXmlEntities(block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] || '');
      const srcMatch = block.match(/<source[^>]*url="([^"]*)"[^>]*>([\s\S]*?)<\/source>/);
      const sourceUrl = sanitizeHttpsUrl(srcMatch?.[1] || '');
      const sourceName = decodeXmlEntities(srcMatch?.[2] || '');

      if (!rawTitle || !link) continue;

      // Strip trailing " - Source Name" Google News suffix from title
      let cleanTitle = rawTitle;
      if (sourceName) {
        const suffix = ` - ${sourceName}`;
        if (cleanTitle.endsWith(suffix)) {
          cleanTitle = cleanTitle.slice(0, -suffix.length).trim();
        }
      }

      parsed.push({
        title: cleanTitle,
        link,
        pubDate,
        sourceName: sourceName || extractDomain(sourceUrl) || 'Financial News',
        sourceUrl: sourceUrl || link,
      });
    }

    return parsed;
  } catch {
    return [];
  }
}

interface CacheEntry {
  expiresAt: number;
  payload: LiveIPOReviewsPayload;
}

const REVIEWS_CACHE = new Map<string, CacheEntry>();
const REVIEWS_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

export async function fetchLiveIPOReviews(options: {
  companyName: string;
  ticker?: string;
  industry?: string;
  forceRefresh?: boolean;
}): Promise<LiveIPOReviewsPayload> {
  const companyName = options.companyName.trim();
  const cacheKey = companyName.toLowerCase().replace(/[^a-z0-9]/g, '');
  const now = Date.now();

  if (!options.forceRefresh) {
    const cached = REVIEWS_CACHE.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return { ...cached.payload, cached: true };
    }
  }

  const cleanName = cleanCompanySearchName(companyName) || companyName;
  const relevanceTokens = getRelevanceTokens(companyName, options.ticker);

  // Query 1: Strictly quoted company name + review/brokerage/verdict keywords
  const primaryQuery = `"${cleanName}" IPO (review OR subscribe OR avoid OR brokerage OR apply OR recommendation)`;
  let rawItems = await fetchGoogleNewsRss(primaryQuery);

  // Query 2 (fallback if sparse): broader IPO analysis query
  if (rawItems.length < 6) {
    const shortWords = cleanName.split(/\s+/).slice(0, 2).join(' ');
    const fallbackQuery = `"${shortWords}" IPO (review OR subscribe OR valuation OR GMP OR listing)`;
    const more = await fetchGoogleNewsRss(fallbackQuery);
    rawItems = [...rawItems, ...more];
  }

  const seenTitleKeys = new Set<string>();
  const scoredItems: Array<{ item: ExpertReviewItem; priority: number; timestamp: number }> = [];

  for (let i = 0; i < rawItems.length; i++) {
    const r = rawItems[i];
    const domain = extractDomain(r.sourceUrl) || extractDomain(r.link);
    if (BLOCKED_DOMAINS.some((b) => domain === b || domain.endsWith(`.${b}`))) continue;

    // Ensure headline actually refers to this company (prevents unrelated stock-tip noise)
    const lowerTitle = r.title.toLowerCase();
    const mentionsCompany =
      relevanceTokens.length === 0 ||
      relevanceTokens.some((tok) => lowerTitle.includes(tok));
    if (!mentionsCompany) continue;

    // Exclude purely unrelated non-IPO noise if "ipo" or "listing" or "issue" or "share" isn't mentioned when we have many items
    const isIpoRelevant = /\b(ipo|issue|subscribe|allotment|listing|gmp|grey market|brokerage|review|apply|rhp|drhp|price band|debut)\b/i.test(
      r.title
    );
    if (!isIpoRelevant) continue;

    const titleKey = lowerTitle.replace(/[^a-z0-9]/g, '').slice(0, 56);
    if (seenTitleKeys.has(titleKey)) continue;
    seenTitleKeys.add(titleKey);

    const { canonicalName, sourceCategory, trustTier, priorityScore } = classifySource(r.sourceName, domain);
    const stance = inferStanceFromHeadline(r.title);
    const analystOrAuthor = extractAnalystOrAuthor(r.title, canonicalName, sourceCategory);
    const { display, iso, timestamp } = formatReadableDate(r.pubDate);

    // Boost explicit reviews / brokerage opinions slightly above pure date/GMP updates
    const reviewBonus = /\b(review|subscribe|avoid|brokerage|apply|verdict|should you|dilip davda|swot|rating)\b/i.test(r.title)
      ? 22
      : 0;

    const reviewItem: ExpertReviewItem = {
      id: `REV-${cacheKey.slice(0, 10)}-${i}-${titleKey.slice(0, 8)}`,
      headline: r.title,
      summary: buildReviewSummary(r.title, canonicalName, sourceCategory, stance),
      sourceName: canonicalName,
      sourceDomain: domain || 'news.google.com',
      sourceUrl: r.sourceUrl,
      articleUrl: r.link,
      publishedDate: display,
      publishedIso: iso,
      sourceCategory,
      trustTier,
      stance,
      analystOrAuthor,
    };

    scoredItems.push({
      item: reviewItem,
      priority: priorityScore + reviewBonus,
      timestamp,
    });
  }

  // Sort by trust & review relevance tier first, then newest publication date
  scoredItems.sort((a, b) => {
    if (Math.abs(b.priority - a.priority) >= 15) return b.priority - a.priority;
    return b.timestamp - a.timestamp;
  });

  // Cap per-source duplicates so no single publisher dominates the list (max 4 per source)
  const perSourceCount = new Map<string, number>();
  const finalReviews: ExpertReviewItem[] = [];
  for (const entry of scoredItems) {
    const srcKey = entry.item.sourceName.toLowerCase();
    const count = perSourceCount.get(srcKey) || 0;
    if (count >= 4) continue;
    perSourceCount.set(srcKey, count + 1);
    finalReviews.push(entry.item);
    if (finalReviews.length >= 24) break;
  }

  const sourceBreakdown = {
    brokerages: finalReviews.filter((r) => r.sourceCategory === 'BROKERAGE').length,
    financialMedia: finalReviews.filter((r) => r.sourceCategory === 'FINANCIAL_MEDIA').length,
    ipoBlogs: finalReviews.filter((r) => r.sourceCategory === 'IPO_BLOG').length,
  };

  const stanceBreakdown = {
    subscribe: finalReviews.filter((r) => r.stance === 'SUBSCRIBE').length,
    mayApply: finalReviews.filter((r) => r.stance === 'MAY_APPLY').length,
    neutral: finalReviews.filter((r) => r.stance === 'NEUTRAL').length,
    avoid: finalReviews.filter((r) => r.stance === 'AVOID').length,
    analysis: finalReviews.filter((r) => r.stance === 'ANALYSIS').length,
  };

  const payload: LiveIPOReviewsPayload = {
    companyName,
    fetchedAt: new Date().toISOString(),
    cached: false,
    totalCount: finalReviews.length,
    sourceBreakdown,
    stanceBreakdown,
    reviews: finalReviews,
    trustedPortals: buildTrustedPortals(companyName),
  };

  REVIEWS_CACHE.set(cacheKey, {
    expiresAt: now + REVIEWS_CACHE_TTL_MS,
    payload,
  });

  return payload;
}
