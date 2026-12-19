export type IPOStatus =
  | 'UPCOMING'
  | 'OPEN'
  | 'CLOSED'
  | 'ALLOTMENT_OUT'
  | 'LISTED'
  | 'DEFERRED'
  | 'WITHDRAWN';
export type ExchangePlatform = 'BSE_MAINBOARD' | 'NSE_MAINBOARD' | 'BSE_SME' | 'NSE_EMERGE';
export type DataSourceTier = 'TIER_1_REGULATORY' | 'TIER_2_AGGREGATED' | 'TIER_3_UNOFFICIAL';
export type DataProvenanceTag =
  | 'DRAFT_AI_PARSED'
  | 'DRHP_FILED'
  | 'RHP_VERIFIED'
  | 'SYNTHETIC_DEMO'
  | 'ARCHIVED';

export interface CompanyInfo {
  cin: string;
  name: string;
  legalName: string;
  ticker?: string;
  incorporationDate: string;
  registeredOffice: string;
  industry: string;
  subIndustry: string;
  businessSummary: string;
  businessModel: string;
  productsAndServices: string[];
  revenueSegments: { name: string; percentage: number; amountCr?: number }[];
  geographicPresence: { region: string; sharePercentage: number }[];
  customerConcentration: string;
  topCustomersSuppliers?: string;
  promoters: string[];
  management: { name: string; designation: string }[];
  websiteUrl: string;
  tamSamSom?: {
    tam: string;
    sam: string;
    som: string;
    description: string;
  };
  industryScenario: {
    historicalGrowth: string;
    currentScenario: string;
    drivers: string[];
    regulations: string[];
    futureOutlook: string;
    domesticGrowthCagr?: number;
    internationalGrowthCagr?: number;
    domesticMarketSize?: string;
    internationalMarketSize?: string;
  };
  industryBreakdown?: {
    domestic: {
      marketSize: string;
      historicalCagr: string;
      projectedCagr: string;
      cagrNumber: number;
      drivers: string[];
      regulations: string[];
      tamSamSomBreakdown: string;
    };
    international: {
      globalMarketSize: string;
      globalCagr: string;
      cagrNumber: number;
      indiaSharePct: string;
      globalDrivers: string[];
      exportPotential: string;
    };
  };
  strategicVision?: {
    visionStatement: string;
    industryOpportunityBrief: string;
    upcomingGrowthPlans: {
      title: string;
      timeline: string;
      detail: string;
      capexOrSource?: string;
    }[];
    competitiveMoat: string[];
  };
  preIpoInstitutionalBackers?: {
    investorName: string;
    investorType:
      | 'QIB / Institutional'
      | 'HNI / Family Office'
      | 'PE / Venture Fund'
      | 'Sovereign / Foreign'
      | 'Government / PSU'
      | 'Corporate / Strategic';
    stakeOrAllocation: string;
    costOrRoundNote: string;
  }[];
}

export interface LiveStockQuote {
  cmp: number;
  change: number;
  changePct: number;
  open: number;
  dayHigh: number;
  dayLow: number;
  previousClose: number;
  week52High: number;
  week52Low: number;
  volumeShares: number;
  turnoverCr: number;
  vwap: number;
  peTtm?: number;
  marketCapCr: number;
  listingPrice: number;
  listingReturnPct: number;
  lastUpdated: string;
  exchangeName?: string;
  exchangeSymbol?: string;
  isSimulatedLive?: boolean;
  intradaySeries: { time: string; price: number; volume: number }[];
}

export interface IssueDetails {
  status: IPOStatus;
  exchange: string;
  boardType?: 'MAINBOARD' | 'SME';
  bseCode?: string;
  isPriceBandTba?: boolean;
  biddingStartDate: string;
  biddingEndDate: string;
  anchorBiddingDate: string;
  allotmentDate?: string;
  listingDate: string;
  priceBandLow: number;
  priceBandHigh: number;
  lotSize: number;
  faceValue: number;
  freshIssueAmountCr: number;
  ofsAmountCr: number;
  totalIssueSizeCr: number;
  preIssueSharesCr: number;
  freshIssueSharesCr: number;
  ofsSharesCr: number;
  postIssueSharesCr: number;
  promoterHoldingPre: number;
  promoterHoldingPost: number;
  rhpUrl: string;
  rhpFilingDate: string;
  registrarName: string;
  brlms: string[];
  exchangeStatusHint?: 'UPCOMING' | 'OPEN' | 'CLOSED' | 'LISTED';
  manualStatusOverride?: boolean;
  allotmentCheckUrl?: string;
  subscriptionUpdatedAt?: string;
  gmpTrend?: 'UP' | 'DOWN' | 'FLAT';
  gmpRange?: { low: number; high: number };
  gmpRating?: number;
  hasAnchorBook?: boolean;
  syncError?: string;
  objectsOfIssue: {
    category: string;
    description: string;
    amountCr: number;
    percentage: number;
    rhpPageRef: string;
  }[];
}

export interface RestatedFinancialStatement {
  fiscalYear: string; // e.g. FY21, FY22, FY23, Stub
  periodType: 'ANNUAL_RESTATED' | 'STUB_PERIOD';
  periodMonths: number;
  isConsolidated: boolean;
  sourcePage: string;

  // P&L
  revenueOperations: number;
  otherIncome: number;
  totalIncome: number;
  costMaterialsConsumed: number;
  purchasesStockTrade: number;
  changesInventories: number;
  employeeBenefits: number;
  financeCosts: number;
  depreciationAmortisation: number;
  otherExpenses: number;
  totalExpenses: number;
  ebitda: number;
  ebit: number;
  pbt: number;
  taxExpense: number;
  pat: number;
  basicEps: number;
  dilutedEps: number;

  // Balance Sheet
  equityShareCapital: number;
  reservesSurplus: number;
  netWorth: number;
  longTermBorrowings: number;
  shortTermBorrowings: number;
  tradePayables: number;
  otherLiabilities: number;
  totalEquityLiabilities: number;

  ppeGross: number;
  capitalWip: number;
  intangibles: number;
  inventories: number;
  tradeReceivables: number;
  cashAndEquivalents: number;
  bankBalancesOther: number;
  otherAssets: number;
  totalAssets: number;

  // Cash Flow
  cfOperating: number;
  cfInvesting: number;
  cfFinancing: number;
  netCashFlow: number;
  openingCash: number;
  closingCash: number;
  capex: number;
  freeCashFlow: number;
}

export interface CalculatedRatios {
  ebitdaMarginPct: number;
  ebitMarginPct: number;
  patMarginPct: number;
  grossProfitMarginPct?: number;
  roePct: number;
  rocePct: number;
  roaPct: number;
  debtEquity: number;
  netDebtToEbitda: number;
  interestCoverage: number;
  currentRatio: number;
  quickRatio: number;
  assetTurnover: number;
  receivableDays: number;
  inventoryDays: number;
  payableDays: number;
  cashConversionCycle: number;
  cfoToPat: number;
  cfoToEbitda: number;
  // DuPont 3-stage
  dupontNetMargin: number;
  dupontAssetTurnover: number;
  dupontEquityMultiplier: number;
  dupontRoe: number;
  dupontInterpretation: string;
}

export interface PeerComparison {
  name: string;
  isTarget?: boolean;
  marketCapCr: number;
  revenueCr: number;
  ebitdaCr?: number;
  patCr?: number;
  ebitdaMargin?: number;
  patMargin?: number;
  roe: number;
  roce: number;
  debtEquity?: number;
  peRatio: number;
  evEbitda: number;
  evSales?: number;
  priceToBook?: number;
  pbRatio?: number;
}

export interface RedFlag {
  id: string;
  category: 'GOVERNANCE' | 'FINANCIAL' | 'OPERATIONAL' | 'OFFER_STRUCTURE' | 'REGULATORY' | 'COMPETITION' | 'COMMODITY' | 'CREDIT' | 'SUPPLIER';
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  title: string;
  description: string;
  evidence: string;
  rhpCitation: string;
}

export interface SubscriptionRecord {
  category: string;
  quotaPercentage?: string;
  multiplier: number;
  sharesOffered: number;
  sharesBid: number;
  amountBidCr?: number;
}

export interface AnchorInvestor {
  name: string;
  category: 'Mutual Fund' | 'FII / FPI' | 'Insurance' | 'AIF / Sovereign' | 'FII' | 'AIF';
  sharesAllocated: number;
  allocationAmountCr: number;
  allocationPrice: number;
  percentOfAnchorBook: number;
  lockIn30DayDate?: string;
  lockIn90DayDate?: string;
}

export interface GMPQuote {
  source: string;
  sourceUrl: string;
  gmp: number;
  isAvailable?: boolean;
  kostak?: number;
  subjectToSauda?: number;
  lastUpdated: string;
  status: 'ACTIVE' | 'DELAYED' | 'UNAVAILABLE';
}

export interface AnnouncementItem {
  id: string;
  date: string;
  category: 'REGULATORY' | 'ISSUE_TIMELINE' | 'CORPORATE' | 'ALLOTMENT_LISTING';
  headline: string;
  summary: string;
  source: string;
  sourceUrl: string;
  tier: DataSourceTier;
}

export interface IPOFaqItem {
  question: string;
  answer: string;
  category?: 'ISSUE_TERMS' | 'VALUATION' | 'ALLOTMENT' | 'GROWTH_RISKS' | 'INSTITUTIONAL';
}

export type ReviewSourceCategory = 'BROKERAGE' | 'FINANCIAL_MEDIA' | 'IPO_BLOG';
export type ReviewStance = 'SUBSCRIBE' | 'MAY_APPLY' | 'NEUTRAL' | 'AVOID' | 'ANALYSIS';

export interface ExpertReviewItem {
  id: string;
  headline: string;
  summary: string;
  sourceName: string;
  sourceDomain: string;
  sourceUrl: string;
  articleUrl: string;
  publishedDate: string;
  publishedIso: string;
  sourceCategory: ReviewSourceCategory;
  trustTier: 'SEBI_BROKERAGE' | 'TIER_1_MEDIA' | 'VERIFIED_IPO_BLOG';
  stance: ReviewStance;
  analystOrAuthor?: string;
}

export interface IPORecord {
  company: CompanyInfo;
  issue: IssueDetails;
  financials: RestatedFinancialStatement[];
  peerComparison: PeerComparison[];
  redFlags: RedFlag[];
  subscriptions: SubscriptionRecord[];
  anchorInvestors: AnchorInvestor[];
  gmpQuotes: GMPQuote[];
  gmpHistory: { date: string; gmp: number; source: string }[];
  announcements: AnnouncementItem[];
  scorecard: {
    businessIndustry: number; // weight 15%
    growth: number; // weight 15%
    profitability: number; // weight 15%
    cashFlowBalanceSheet: number; // weight 15%
    valuation: number; // weight 20%
    governancePromoters: number; // weight 10%
    issueStructureAnchors: number; // weight 10%
    totalScore: number;
    verdict: string;
  };
  ratios?: CalculatedRatios[];
  liveQuote?: LiveStockQuote;
  faqs?: IPOFaqItem[];
  expertReviews?: ExpertReviewItem[];
  provenanceTag?: DataProvenanceTag;
  analystFlagNote?: string;
  sourceDocSnippets?: { section: string; pageRef: string; text: string }[];
  excelModelMeta?: {
    fileName: string;
    status: 'ANALYST_VERIFIED' | 'AUTO_GENERATED' | 'CUSTOM_UPLOADED';
    verifiedBy?: string;
    verifiedAt?: string;
    sizeBytes?: number;
  };
}


