import { DataProvenanceTag, IPORecord, IPOStatus } from './ipo';

export type AdminRole = 'SUPER_ADMIN' | 'RESEARCH_ANALYST' | 'GMP_DATA_OPERATOR';

export interface AdminSession {
  token: string;
  operatorName: string;
  role: AdminRole;
  signedInAtIst: string;
}

export interface AuditLogEntry {
  id: string;
  timestampIst: string;
  timestampIso: string;
  updatedBy: string;
  role: AdminRole;
  ipoCin: string;
  ipoName: string;
  fieldChanged: string;
  oldValue: string;
  newValue: string;
  tabSource: string;
}

export interface GlobalComplianceConfig {
  showWarningBanner: boolean;
  warningBannerText: string;
  sebiDisclaimerText: string;
  gmpDisclaimerText: string;
  updatedAtIst?: string;
  updatedBy?: string;
}

export const DEFAULT_COMPLIANCE_CONFIG: GlobalComplianceConfig = {
  showWarningBanner: false,
  warningBannerText:
    'SEBI Investor Notice: Verify final issue price bands, allotment dates, and RHP risk factors directly on NSE, BSE, and SEBI portals prior to ASBA/UPI bidding.',
  sebiDisclaimerText:
    'Financial data sourced from SEBI Offer Documents (RHP/DRHP) and Indian Stock Exchanges (NSE / BSE). This platform is an analytical research tool and does not offer guaranteed investment advice.',
  gmpDisclaimerText:
    'Grey Market Premium (GMP), Kostak, and Subject-to-Sauda rates are strictly unofficial, unregulated market indicators and do not guarantee exchange listing performance.',
};

export const ADMIN_ROLE_LABELS: Record<AdminRole, string> = {
  SUPER_ADMIN: 'Super Admin',
  RESEARCH_ANALYST: 'Research Analyst',
  GMP_DATA_OPERATOR: 'GMP Data Operator',
};

export const PROVENANCE_LABELS: Record<DataProvenanceTag, string> = {
  RHP_VERIFIED: 'RHP Verified',
  DRHP_FILED: 'DRHP Filed',
  DRAFT_AI_PARSED: 'Draft AI Parsed',
  SYNTHETIC_DEMO: 'Synthetic Demo',
  ARCHIVED: 'Archived',
};

export const PUBLIC_VISIBLE_PROVENANCE: ReadonlySet<DataProvenanceTag> = new Set([
  'RHP_VERIFIED',
  'DRHP_FILED',
]);

export function inferProvenanceTag(ipo: IPORecord): DataProvenanceTag {
  if (ipo.provenanceTag) return ipo.provenanceTag;
  const cin = (ipo.company.cin || '').toUpperCase();
  if (cin.startsWith('SYNTH') || cin.startsWith('DEMO')) return 'SYNTHETIC_DEMO';
  if (ipo.issue.status === 'WITHDRAWN') return 'ARCHIVED';
  if (ipo.issue.isPriceBandTba && !ipo.issue.biddingStartDate) return 'DRHP_FILED';
  return 'RHP_VERIFIED';
}

export function isPubliclyVisibleIPO(ipo: IPORecord): boolean {
  const tag = inferProvenanceTag(ipo);
  return PUBLIC_VISIBLE_PROVENANCE.has(tag);
}

export function canRoleEditTab(
  role: AdminRole,
  tab: 'INGESTION' | 'LIVE_OVERRIDE' | 'LIFECYCLE' | 'FINANCIALS' | 'COMPLIANCE' | 'ANALYTICS'
): boolean {
  if (role === 'SUPER_ADMIN') return true;
  if (tab === 'ANALYTICS') return true;
  if (role === 'RESEARCH_ANALYST') {
    return tab === 'INGESTION' || tab === 'LIFECYCLE' || tab === 'FINANCIALS';
  }
  if (role === 'GMP_DATA_OPERATOR') {
    return tab === 'LIVE_OVERRIDE';
  }
  return false;
}

export function canRoleIngestIPO(role?: AdminRole | null): boolean {
  return role === 'SUPER_ADMIN' || role === 'RESEARCH_ANALYST';
}

export function formatCurrentISTTimestamp(date: Date = new Date()): string {
  const datePart = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
  const timePart = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(date);
  return `${datePart}, ${timePart} IST`;
}

/**
 * Ticker Formatting Guardrail:
 * Never renders "-0%" or "+0%" for non-zero debut gain/loss moves.
 * Uses 1 decimal place (e.g. "-0.1%", "+0.2%", "+12.4%"), and "0.0%" for exact zero.
 */
export function formatDebutReturnPct(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '0.0%';
  const rounded = Math.round(value * 10) / 10;
  if (rounded === 0) {
    // Non-zero tiny move like -0.04% or +0.03% -> clamp sign-preserving to 0.1% so "-0.0%" never renders
    return value < 0 ? '-0.1%' : '+0.1%';
  }
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)}%`;
}

/**
 * Strict URL scheme validation preventing javascript: or data: URLs in href attributes.
 */
export function isSafeHttpUrl(raw?: string): boolean {
  if (!raw || !raw.trim()) return true;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * SEBI Retail Lot Size Validation:
 * - Mainboard: ₹10,000 – ₹15,000 per retail lot (upper price band * lotSize)
 * - SME: Minimum > ₹1,00,000 (standard SEBI SME lot ≥ ₹1,00,000)
 */
export function validateSebiLotRule(
  board: 'MAINBOARD' | 'SME',
  priceBandHigh: number,
  lotSize: number
): { valid: boolean; minInvestment: number; message: string; severity: 'OK' | 'WARN' | 'ERROR' } {
  const minInvestment = Math.round(Math.max(0, priceBandHigh) * Math.max(0, lotSize));
  if (priceBandHigh <= 0 || lotSize <= 0) {
    return {
      valid: true,
      minInvestment: 0,
      message: 'Price band or lot size TBA — SEBI lot threshold pending.',
      severity: 'WARN',
    };
  }
  if (board === 'MAINBOARD') {
    if (minInvestment >= 10000 && minInvestment <= 15000) {
      return {
        valid: true,
        minInvestment,
        message: `SEBI Mainboard compliant (₹${minInvestment.toLocaleString('en-IN')} within ₹10,000–₹15,000).`,
        severity: 'OK',
      };
    }
    return {
      valid: false,
      minInvestment,
      message: `Mainboard retail lot ₹${minInvestment.toLocaleString('en-IN')} falls outside SEBI ₹10,000–₹15,000 band.`,
      severity: 'WARN',
    };
  }
  // SME
  if (minInvestment >= 100000) {
    return {
      valid: true,
      minInvestment,
      message: `SEBI SME compliant (₹${minInvestment.toLocaleString('en-IN')} ≥ ₹1,00,000 minimum ticket).`,
      severity: 'OK',
    };
  }
  return {
    valid: false,
    minInvestment,
    message: `SME lot value ₹${minInvestment.toLocaleString('en-IN')} is below SEBI ₹1,00,000 minimum threshold.`,
    severity: 'ERROR',
  };
}

/**
 * Strict Issue Size Math Validation: Fresh Issue + OFS == Total Issue Size (within ₹0.05 Cr rounding tolerance)
 */
export function validateIssueSizeMath(
  totalIssueSizeCr: number,
  freshIssueAmountCr: number,
  ofsAmountCr: number
): { valid: boolean; diff: number; message: string } {
  const sum = Number((freshIssueAmountCr + ofsAmountCr).toFixed(2));
  const diff = Number((totalIssueSizeCr - sum).toFixed(2));
  if (Math.abs(diff) <= 0.05) {
    return {
      valid: true,
      diff: 0,
      message: `Reconciled: Fresh (₹${freshIssueAmountCr} Cr) + OFS (₹${ofsAmountCr} Cr) = Total (₹${totalIssueSizeCr} Cr).`,
    };
  }
  return {
    valid: false,
    diff,
    message: `Math mismatch: Fresh (₹${freshIssueAmountCr} Cr) + OFS (₹${ofsAmountCr} Cr) = ₹${sum} Cr ≠ Total ₹${totalIssueSizeCr} Cr (Δ ₹${diff} Cr).`,
  };
}

/**
 * Strict GMP % Math Validation: reported GMP % must match (GMP / Upper Band) * 100 within 0.25%
 */
export function validateGmpPctMath(
  gmp: number,
  upperBand: number,
  reportedGmpPct: number
): { valid: boolean; expectedPct: number; message: string } {
  if (upperBand <= 0) {
    return { valid: true, expectedPct: 0, message: 'Upper band TBA' };
  }
  const expectedPct = Number(((gmp / upperBand) * 100).toFixed(2));
  const delta = Math.abs(expectedPct - reportedGmpPct);
  if (delta <= 0.25) {
    return { valid: true, expectedPct, message: `GMP % verified (${expectedPct.toFixed(1)}%).` };
  }
  return {
    valid: false,
    expectedPct,
    message: `GMP % (${reportedGmpPct.toFixed(1)}%) diverges from GMP/Upper Band (${expectedPct.toFixed(1)}%).`,
  };
}

/**
 * Common Indian corporate name spelling check for AI-ingested drafts
 */
const COMMON_NAME_TYPOS: Array<[RegExp, string, string]> = [
  [/\benginering\b/i, 'Enginering', 'Engineering'],
  [/\btechnologys\b/i, 'Technologys', 'Technologies'],
  [/\bindustrys\b/i, 'Industrys', 'Industries'],
  [/\bpharmaceuticls\b/i, 'Pharmaceuticls', 'Pharmaceuticals'],
  [/\binfrastucture\b/i, 'Infrastucture', 'Infrastructure'],
  [/\bmanufaturing\b/i, 'Manufaturing', 'Manufacturing'],
  [/\blimted\b/i, 'Limted', 'Limited'],
  [/\benterprizes\b/i, 'Enterprizes', 'Enterprises'],
];

export function checkCompanyNameSpelling(name: string): { hasIssue: boolean; suggestion?: string; detail?: string } {
  for (const [regex, bad, good] of COMMON_NAME_TYPOS) {
    if (regex.test(name)) {
      return {
        hasIssue: true,
        suggestion: name.replace(regex, good),
        detail: `Possible spelling error "${bad}" detected — suggested "${good}".`,
      };
    }
  }
  if (/\s{2,}/.test(name)) {
    return {
      hasIssue: true,
      suggestion: name.replace(/\s{2,}/g, ' ').trim(),
      detail: 'Extra consecutive spaces detected in legal name.',
    };
  }
  return { hasIssue: false };
}

export const LIFECYCLE_STATUS_OPTIONS: Array<{
  value: IPOStatus;
  label: string;
  description: string;
}> = [
  { value: 'UPCOMING', label: 'UPCOMING', description: 'RHP/DRHP filed; bidding window not yet open' },
  { value: 'OPEN', label: 'OPEN', description: 'Live NSE/BSE ASBA & UPI bidding active' },
  { value: 'CLOSED', label: 'CLOSED', description: 'Bidding closed at 5:00 PM IST; awaiting allotment' },
  { value: 'ALLOTMENT_OUT', label: 'ALLOTMENT OUT', description: 'Basis of allotment finalized at registrar' },
  { value: 'LISTED', label: 'LISTED', description: 'Listed & trading on NSE / BSE secondary market' },
  { value: 'DEFERRED', label: 'DEFERRED', description: 'Issue postponed / extended per SEBI addendum' },
  { value: 'WITHDRAWN', label: 'WITHDRAWN', description: 'Issue withdrawn / cancelled by issuer or SEBI' },
];
