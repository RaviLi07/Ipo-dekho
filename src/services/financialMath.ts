import { RestatedFinancialStatement, CalculatedRatios } from '../types/ipo';

export function calculateRatios(fs: RestatedFinancialStatement): CalculatedRatios {
  const rev = fs.revenueOperations;
  const totalInc = fs.totalIncome;
  const pat = fs.pat;
  const pbt = fs.pbt;
  const ebit = pbt + fs.financeCosts;
  const ebitda = ebit + fs.depreciationAmortisation;
  const netWorth = fs.netWorth;
  const totalAssets = fs.totalAssets;
  const totalBorrowings = fs.longTermBorrowings + fs.shortTermBorrowings;
  const cashTotal = fs.cashAndEquivalents + (fs.bankBalancesOther || 0);
  const netDebt = Math.max(0, totalBorrowings - cashTotal);
  const interest = fs.financeCosts;
  const cfo = fs.cfOperating;

  // Margin ratios
  const ebitdaMarginPct = rev > 0 ? (ebitda / rev) * 100 : 0;
  const ebitMarginPct = rev > 0 ? (ebit / rev) * 100 : 0;
  const patMarginPct = rev > 0 ? (pat / rev) * 100 : 0;
  const roePct = netWorth > 0 ? (pat / netWorth) * 100 : 0;
  const capitalEmployed = netWorth + totalBorrowings;
  const rocePct = capitalEmployed > 0 ? (ebit / capitalEmployed) * 100 : 0;
  const roaPct = totalAssets > 0 ? (pat / totalAssets) * 100 : 0;

  // Leverage & Liquidity
  const debtEquity = netWorth > 0 ? totalBorrowings / netWorth : 0;
  const netDebtToEbitda = ebitda > 0 ? netDebt / ebitda : 0;
  const interestCoverage = interest > 0 ? ebit / interest : 99.9;

  // Current & Quick Ratios
  // Current assets approx = Inventories + Receivables + Cash + Bank + Other
  const currentAssets = fs.inventories + fs.tradeReceivables + cashTotal + fs.otherAssets * 0.5;
  const currentLiabilities = fs.tradePayables + fs.shortTermBorrowings + fs.otherLiabilities * 0.4;
  const currentRatio = currentLiabilities > 0 ? currentAssets / currentLiabilities : 1.5;
  const quickRatio = currentLiabilities > 0 ? (currentAssets - fs.inventories) / currentLiabilities : 1.2;

  // Efficiency
  const assetTurnover = totalAssets > 0 ? rev / totalAssets : 0;
  const receivableDays = rev > 0 ? (fs.tradeReceivables / rev) * 365 : 0;
  const inventoryDays = rev > 0 ? (fs.inventories / rev) * 365 : 0;
  const payableDays = rev > 0 ? (fs.tradePayables / rev) * 365 : 0;
  const cashConversionCycle = receivableDays + inventoryDays - payableDays;

  // Cash Flow Quality
  const cfoToPat = pat > 0 ? cfo / pat : 0;
  const cfoToEbitda = ebitda > 0 ? cfo / ebitda : 0;

  // DuPont 3-Stage: ROE = Net Margin * Asset Turnover * Equity Multiplier
  const dupontNetMargin = rev > 0 ? pat / rev : 0;
  const dupontAssetTurnover = totalAssets > 0 ? rev / totalAssets : 0;
  const dupontEquityMultiplier = netWorth > 0 ? totalAssets / netWorth : 1;
  const dupontRoe = dupontNetMargin * dupontAssetTurnover * dupontEquityMultiplier * 100;

  let dupontInterpretation = '';
  if (dupontEquityMultiplier > 2.5) {
    dupontInterpretation = 'ROE is significantly leveraged by financial debt rather than purely operational efficiency.';
  } else if (dupontNetMargin > 0.12 && dupontAssetTurnover > 0.7) {
    dupontInterpretation = 'High-quality ROE driven predominantly by strong operational margins and asset efficiency with low debt leverage.';
  } else {
    dupontInterpretation = 'Balanced ROE driven by moderate operational margins and standard capital structure.';
  }

  return {
    ebitdaMarginPct: Number(ebitdaMarginPct.toFixed(2)),
    ebitMarginPct: Number(ebitMarginPct.toFixed(2)),
    patMarginPct: Number(patMarginPct.toFixed(2)),
    roePct: Number(roePct.toFixed(2)),
    rocePct: Number(rocePct.toFixed(2)),
    roaPct: Number(roaPct.toFixed(2)),
    debtEquity: Number(debtEquity.toFixed(2)),
    netDebtToEbitda: Number(netDebtToEbitda.toFixed(2)),
    interestCoverage: Number(interestCoverage.toFixed(2)),
    currentRatio: Number(currentRatio.toFixed(2)),
    quickRatio: Number(quickRatio.toFixed(2)),
    assetTurnover: Number(assetTurnover.toFixed(3)),
    receivableDays: Math.round(receivableDays),
    inventoryDays: Math.round(inventoryDays),
    payableDays: Math.round(payableDays),
    cashConversionCycle: Math.round(cashConversionCycle),
    cfoToPat: Number(cfoToPat.toFixed(2)),
    cfoToEbitda: Number(cfoToEbitda.toFixed(2)),
    dupontNetMargin: Number((dupontNetMargin * 100).toFixed(2)),
    dupontAssetTurnover: Number(dupontAssetTurnover.toFixed(3)),
    dupontEquityMultiplier: Number(dupontEquityMultiplier.toFixed(2)),
    dupontRoe: Number(dupontRoe.toFixed(2)),
    dupontInterpretation,
  };
}

export interface DCFParameters {
  baseFCF: number; // in ₹ Cr
  explicitGrowthRate: number; // e.g. 15 (%)
  wacc: number; // e.g. 11.5 (%)
  terminalGrowthRate: number; // e.g. 5.0 (%)
  projectionYears: number; // usually 5
  netDebtCr: number;
  dilutedSharesCr: number;
}

export interface DCFResult {
  explicitCashFlows: { year: number; projectedFCF: number; pv: number }[];
  pvExplicitCr: number;
  terminalValueCr: number;
  pvTerminalCr: number;
  enterpriseValueCr: number;
  equityValueCr: number;
  intrinsicValuePerShare: number;
  sensitivityMatrix: {
    wacc: number;
    cells: { terminalGrowth: number; intrinsicValue: number }[];
  }[];
}

export function runDCFModel(params: DCFParameters): DCFResult {
  const g = params.explicitGrowthRate / 100;
  const w = params.wacc / 100;
  const termG = params.terminalGrowthRate / 100;

  const explicitCashFlows: { year: number; projectedFCF: number; pv: number }[] = [];
  let cf = Math.max(10, params.baseFCF);
  let pvExplicitCr = 0;

  for (let i = 1; i <= params.projectionYears; i++) {
    cf = cf * (1 + g);
    const pv = cf / Math.pow(1 + w, i);
    pvExplicitCr += pv;
    explicitCashFlows.push({
      year: i,
      projectedFCF: Number(cf.toFixed(2)),
      pv: Number(pv.toFixed(2)),
    });
  }

  // Terminal Value = FCFF_n * (1 + g_term) / (WACC - g_term)
  const finalFCF = explicitCashFlows[explicitCashFlows.length - 1].projectedFCF;
  const effectiveWacc = Math.max(w, termG + 0.015);
  const terminalValueCr = (finalFCF * (1 + termG)) / (effectiveWacc - termG);
  const pvTerminalCr = terminalValueCr / Math.pow(1 + effectiveWacc, params.projectionYears);

  const enterpriseValueCr = pvExplicitCr + pvTerminalCr;
  const equityValueCr = Math.max(0, enterpriseValueCr - params.netDebtCr);
  const intrinsicValuePerShare = params.dilutedSharesCr > 0 ? equityValueCr / params.dilutedSharesCr : 0;

  // 3x3 Sensitivity Matrix
  const waccSteps = [params.wacc - 1.0, params.wacc, params.wacc + 1.0];
  const termGSteps = [params.terminalGrowthRate - 0.5, params.terminalGrowthRate, params.terminalGrowthRate + 0.5];

  const sensitivityMatrix = waccSteps.map((testWacc) => {
    const wVal = testWacc / 100;
    const cells = termGSteps.map((testTermG) => {
      const gVal = testTermG / 100;
      let sumPV = 0;
      let curr = Math.max(10, params.baseFCF);
      for (let i = 1; i <= params.projectionYears; i++) {
        curr = curr * (1 + g);
        sumPV += curr / Math.pow(1 + wVal, i);
      }
      const safeWacc = Math.max(wVal, gVal + 0.012);
      const tv = (curr * (1 + gVal)) / (safeWacc - gVal);
      const pvTv = tv / Math.pow(1 + safeWacc, params.projectionYears);
      const eqVal = Math.max(0, sumPV + pvTv - params.netDebtCr);
      const price = params.dilutedSharesCr > 0 ? eqVal / params.dilutedSharesCr : 0;
      return {
        terminalGrowth: Number(testTermG.toFixed(1)),
        intrinsicValue: Number(price.toFixed(2)),
      };
    });
    return {
      wacc: Number(testWacc.toFixed(1)),
      cells,
    };
  });

  return {
    explicitCashFlows,
    pvExplicitCr: Number(pvExplicitCr.toFixed(2)),
    terminalValueCr: Number(terminalValueCr.toFixed(2)),
    pvTerminalCr: Number(pvTerminalCr.toFixed(2)),
    enterpriseValueCr: Number(enterpriseValueCr.toFixed(2)),
    equityValueCr: Number(equityValueCr.toFixed(2)),
    intrinsicValuePerShare: Number(intrinsicValuePerShare.toFixed(2)),
    sensitivityMatrix,
  };
}
