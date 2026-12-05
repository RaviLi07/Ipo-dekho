import { IPORecord } from '../types/ipo';
import { getEnrichedFAQs } from './ipoContentEnricher';
import { getIPOSlug } from './financialMathEngine';

const DEFAULT_TITLE = 'IPO Dekho – Live NSE/BSE IPO Tracker, GMP & RHP Models';
const DEFAULT_DESCRIPTION =
  'Track live NSE & BSE stock prices, upcoming IPO GMP, allotment status, 3-year Ind AS financials, DuPont ROE, and DCF valuations on IPO Dekho.';

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string): void {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function upsertDynamicJsonLd(id: string, payload: Record<string, unknown> | null): void {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById(id);
  if (!payload) {
    if (existing) existing.remove();
    return;
  }
  let script = existing as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = id;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(payload);
}

export function applyPageSEO(selectedIPO: IPORecord | null): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const origin = window.location.origin;

  if (!selectedIPO) {
    const homeUrl = `${origin}/`;
    document.title = DEFAULT_TITLE;
    upsertMeta('name', 'description', DEFAULT_DESCRIPTION);
    upsertMeta('property', 'og:type', 'website');
    upsertMeta('property', 'og:title', DEFAULT_TITLE);
    upsertMeta('property', 'og:description', DEFAULT_DESCRIPTION);
    upsertMeta('property', 'og:url', homeUrl);
    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', DEFAULT_TITLE);
    upsertMeta('name', 'twitter:description', DEFAULT_DESCRIPTION);
    upsertCanonical(homeUrl);
    upsertDynamicJsonLd('dynamic-ipo-jsonld', null);
    upsertDynamicJsonLd('dynamic-faq-jsonld', null);
    return;
  }

  const { company, issue, liveQuote, gmpQuotes } = selectedIPO;
  const ticker = company.ticker || company.cin;
  const slug = getIPOSlug(selectedIPO);
  const canonicalUrl = `${origin}/ipo/${encodeURIComponent(slug)}`;
  const isListed = issue.status === 'LISTED';
  const isTba = !!issue.isPriceBandTba || issue.priceBandHigh <= 0;
  const bandText = isTba ? 'Price Band Awaited' : `₹${issue.priceBandLow}–₹${issue.priceBandHigh}`;
  const gmpVal = gmpQuotes[0]?.gmp || 0;

  const title =
    isListed && liveQuote
      ? `${company.name} Share Price ₹${liveQuote.cmp.toFixed(2)} (${liveQuote.exchangeName || 'NSE/BSE'}) | IPO Dekho`
      : `${company.name} IPO – GMP ₹${gmpVal}, ${bandText}, Financials | IPO Dekho`;

  const description =
    isListed && liveQuote
      ? `Live ${liveQuote.exchangeName || 'NSE/BSE'} price for ${company.name} (${ticker}): ₹${liveQuote.cmp.toFixed(2)} (${liveQuote.changePct >= 0 ? '+' : ''}${liveQuote.changePct.toFixed(2)}%). Explore 3-year Ind AS financials, DuPont ROE, peer multiples, and DCF model on IPO Dekho.`
      : `Analyze ${company.name} IPO (${issue.exchange}): ${bandText}, indicative GMP ₹${gmpVal}, allotment date ${issue.allotmentDate || issue.listingDate || 'TBA'}, RHP risks, Ind AS financials, and valuation benchmarks on IPO Dekho.`;

  document.title = title;
  upsertMeta('name', 'description', description);
  upsertMeta('property', 'og:type', 'article');
  upsertMeta('property', 'og:title', title);
  upsertMeta('property', 'og:description', description);
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', title);
  upsertMeta('name', 'twitter:description', description);
  upsertCanonical(canonicalUrl);

  // Corporation + FinancialProduct JSON-LD
  upsertDynamicJsonLd('dynamic-ipo-jsonld', {
    '@context': 'https://schema.org',
    '@type': ['Corporation', 'FinancialProduct'],
    name: company.legalName || company.name,
    alternateName: company.name,
    tickerSymbol: ticker,
    url: canonicalUrl,
    description: company.businessSummary,
    category: company.industry,
    identifier: company.cin,
    address: {
      '@type': 'PostalAddress',
      addressCountry: 'IN',
      streetAddress: company.registeredOffice,
    },
  });

  // Rich FAQPage JSON-LD for Google FAQ snippets
  const faqs = getEnrichedFAQs(selectedIPO);
  if (faqs.length > 0) {
    upsertDynamicJsonLd('dynamic-faq-jsonld', {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqs.slice(0, 8).map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.answer,
        },
      })),
    });
  } else {
    upsertDynamicJsonLd('dynamic-faq-jsonld', null);
  }
}
