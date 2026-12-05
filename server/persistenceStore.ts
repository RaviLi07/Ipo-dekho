import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { IPORecord } from '../src/types/ipo.ts';
import { AuditLogEntry, DEFAULT_COMPLIANCE_CONFIG, GlobalComplianceConfig } from '../src/types/admin.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_FILE = path.resolve(DATA_DIR, 'registry_store.json');

export type UserAlertTriggerType =
  | 'PRICE_ENTRY'
  | 'PRICE_EXIT'
  | 'QIB_DAY3_SURGE'
  | 'GMP_THRESHOLD'
  | 'ALLOTMENT_OUT';

export interface PersistedUserAlert {
  id: string;
  cin: string;
  companyName: string;
  ticker: string;
  triggerType: UserAlertTriggerType;
  channel: 'EMAIL' | 'WEB_PUSH' | 'BOTH';
  email?: string;
  condition: 'ABOVE_OR_EQUAL' | 'BELOW_OR_EQUAL' | 'EVENT';
  thresholdValue: number;
  note?: string;
  status: 'ACTIVE' | 'TRIGGERED';
  createdAtIso: string;
  triggeredAtIso?: string;
  triggeredMetricLabel?: string;
}

/**
 * Normalized server-side persistence schema mirroring:
 * - ipos (admin overrides & published/draft records)
 * - ipo_financials_ind_as (indexed by cin -> statements)
 * - anchor_investors (indexed by cin -> anchors)
 * - user_alerts (server-evaluated alerts & subscriptions)
 * - admin_audit_logs (immutable IST audit trail)
 */
export interface NormalizedRegistryStore {
  schemaVersion: number;
  updatedAtIso: string;
  ipos: Record<string, IPORecord>;
  ipo_financials_ind_as: Record<string, IPORecord['financials']>;
  anchor_investors: Record<string, IPORecord['anchorInvestors']>;
  user_alerts: PersistedUserAlert[];
  admin_audit_logs: AuditLogEntry[];
  compliance_config: GlobalComplianceConfig;
}

function createEmptyStore(): NormalizedRegistryStore {
  return {
    schemaVersion: 1,
    updatedAtIso: new Date().toISOString(),
    ipos: {},
    ipo_financials_ind_as: {},
    anchor_investors: {},
    user_alerts: [],
    admin_audit_logs: [],
    compliance_config: { ...DEFAULT_COMPLIANCE_CONFIG },
  };
}

let cachedStore: NormalizedRegistryStore | null = null;

export function loadPersistedStore(): NormalizedRegistryStore {
  if (cachedStore) return cachedStore;
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        cachedStore = {
          schemaVersion: 1,
          updatedAtIso: typeof parsed.updatedAtIso === 'string' ? parsed.updatedAtIso : new Date().toISOString(),
          ipos: parsed.ipos && typeof parsed.ipos === 'object' ? parsed.ipos : {},
          ipo_financials_ind_as:
            parsed.ipo_financials_ind_as && typeof parsed.ipo_financials_ind_as === 'object'
              ? parsed.ipo_financials_ind_as
              : {},
          anchor_investors:
            parsed.anchor_investors && typeof parsed.anchor_investors === 'object' ? parsed.anchor_investors : {},
          user_alerts: Array.isArray(parsed.user_alerts) ? parsed.user_alerts : [],
          admin_audit_logs: Array.isArray(parsed.admin_audit_logs) ? parsed.admin_audit_logs : [],
          compliance_config:
            parsed.compliance_config && typeof parsed.compliance_config === 'object'
              ? { ...DEFAULT_COMPLIANCE_CONFIG, ...parsed.compliance_config }
              : { ...DEFAULT_COMPLIANCE_CONFIG },
        };
        return cachedStore;
      }
    }
  } catch (err) {
    console.warn('Could not load persisted registry store; initializing clean store:', err);
  }
  cachedStore = createEmptyStore();
  return cachedStore;
}

function flushStoreAtomically(store: NormalizedRegistryStore): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const resolvedTarget = path.resolve(STORE_FILE);
    if (!resolvedTarget.startsWith(DATA_DIR + path.sep)) {
      throw new Error('Invalid store file path boundary');
    }
    store.updatedAtIso = new Date().toISOString();
    const tmpFile = `${resolvedTarget}.tmp.${process.pid}`;
    fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmpFile, resolvedTarget);
  } catch (err) {
    console.warn('Failed to flush persisted registry store:', err);
  }
}

export function persistIPOOverride(record: IPORecord, deleteOldKey?: string): void {
  const store = loadPersistedStore();
  const key = record.company.cin.toUpperCase();
  if (deleteOldKey && deleteOldKey !== key) {
    delete store.ipos[deleteOldKey];
    delete store.ipo_financials_ind_as[deleteOldKey];
    delete store.anchor_investors[deleteOldKey];
  }
  store.ipos[key] = record;
  store.ipo_financials_ind_as[key] = record.financials || [];
  store.anchor_investors[key] = record.anchorInvestors || [];
  flushStoreAtomically(store);
}

export function persistAuditEntries(entries: AuditLogEntry[]): void {
  if (!entries.length) return;
  const store = loadPersistedStore();
  for (let i = entries.length - 1; i >= 0; i--) {
    store.admin_audit_logs.unshift(entries[i]);
  }
  if (store.admin_audit_logs.length > 500) {
    store.admin_audit_logs.length = 500;
  }
  flushStoreAtomically(store);
}

export function persistComplianceConfig(config: GlobalComplianceConfig): void {
  const store = loadPersistedStore();
  store.compliance_config = config;
  flushStoreAtomically(store);
}

export function listPersistedAlerts(): PersistedUserAlert[] {
  return loadPersistedStore().user_alerts;
}

export function upsertPersistedAlert(alert: PersistedUserAlert): PersistedUserAlert {
  const store = loadPersistedStore();
  const idx = store.user_alerts.findIndex((a) => a.id === alert.id);
  if (idx >= 0) {
    store.user_alerts[idx] = alert;
  } else {
    store.user_alerts.unshift(alert);
  }
  if (store.user_alerts.length > 500) {
    store.user_alerts.length = 500;
  }
  flushStoreAtomically(store);
  return alert;
}

export function deletePersistedAlert(id: string): boolean {
  const store = loadPersistedStore();
  const before = store.user_alerts.length;
  store.user_alerts = store.user_alerts.filter((a) => a.id !== id);
  if (store.user_alerts.length !== before) {
    flushStoreAtomically(store);
    return true;
  }
  return false;
}

/**
 * Server-side cron evaluator for primary & secondary market alert triggers:
 * - QIB_DAY3_SURGE (QIB multiplier >= threshold, default 5x)
 * - GMP_THRESHOLD (GMP ₹ >= or <= threshold)
 * - ALLOTMENT_OUT (status transitions to ALLOTMENT_OUT or LISTED)
 * - PRICE_ENTRY / PRICE_EXIT (Listed CMP crosses target ₹)
 */
export function evaluatePersistedAlertsAgainstRegistry(ipos: IPORecord[]): PersistedUserAlert[] {
  const store = loadPersistedStore();
  if (store.user_alerts.length === 0) return [];
  const byCin = new Map<string, IPORecord>(ipos.map((i) => [i.company.cin.toUpperCase(), i]));
  const newlyTriggered: PersistedUserAlert[] = [];
  let changed = false;

  for (const alert of store.user_alerts) {
    if (alert.status !== 'ACTIVE') continue;
    const ipo = byCin.get(alert.cin.toUpperCase());
    if (!ipo) continue;

    let hit = false;
    let metricLabel = '';

    if (alert.triggerType === 'QIB_DAY3_SURGE') {
      const qib =
        ipo.subscriptions.find(
          (s) => s.category.toLowerCase().includes('qib') || s.category.toLowerCase().includes('qualified')
        )?.multiplier || 0;
      if (qib >= alert.thresholdValue) {
        hit = true;
        metricLabel = `QIB subscribed ${qib.toFixed(2)}x (≥ ${alert.thresholdValue}x)`;
      }
    } else if (alert.triggerType === 'GMP_THRESHOLD') {
      const gmp = ipo.gmpQuotes[0]?.gmp ?? 0;
      hit =
        alert.condition === 'BELOW_OR_EQUAL' ? gmp <= alert.thresholdValue : gmp >= alert.thresholdValue;
      if (hit) {
        metricLabel = `GMP reached ₹${gmp} (target ${alert.condition === 'BELOW_OR_EQUAL' ? '≤' : '≥'} ₹${alert.thresholdValue})`;
      }
    } else if (alert.triggerType === 'ALLOTMENT_OUT') {
      if (ipo.issue.status === 'ALLOTMENT_OUT' || ipo.issue.status === 'LISTED') {
        hit = true;
        metricLabel = `Status updated to ${ipo.issue.status} via ${ipo.issue.registrarName}`;
      }
    } else if ((alert.triggerType === 'PRICE_ENTRY' || alert.triggerType === 'PRICE_EXIT') && ipo.liveQuote?.cmp) {
      const cmp = ipo.liveQuote.cmp;
      hit =
        alert.condition === 'BELOW_OR_EQUAL' ? cmp <= alert.thresholdValue : cmp >= alert.thresholdValue;
      if (hit) {
        metricLabel = `CMP ₹${cmp.toFixed(2)} crossed target ₹${alert.thresholdValue.toFixed(2)}`;
      }
    }

    if (hit) {
      alert.status = 'TRIGGERED';
      alert.triggeredAtIso = new Date().toISOString();
      alert.triggeredMetricLabel = metricLabel;
      newlyTriggered.push(alert);
      changed = true;
    }
  }

  if (changed) {
    flushStoreAtomically(store);
  }
  return newlyTriggered;
}
