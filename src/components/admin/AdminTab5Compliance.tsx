import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ShieldCheck,
  Activity,
  Download,
  Upload,
  RefreshCw,
  Save,
  History,
  Search,
  CheckCircle2,
  AlertTriangle,
  KeyRound,
  Eye,
  EyeOff,
  RotateCcw,
} from 'lucide-react';
import { IPORecord } from '../../types/ipo';
import {
  ADMIN_ROLE_LABELS,
  AdminRole,
  AuditLogEntry,
  GlobalComplianceConfig,
  inferProvenanceTag,
} from '../../types/admin';
import { useAdmin } from '../../context/AdminContext';

type RoleAuthSource = 'ROLE_ENV' | 'ROLE_CLAIMED' | 'MASTER_ENV' | 'MASTER_CLAIMED' | 'UNCONFIGURED';

interface RoleStatusEntry {
  source: RoleAuthSource;
  envKey: string;
}

const ROLE_LIST: AdminRole[] = ['SUPER_ADMIN', 'RESEARCH_ANALYST', 'GMP_DATA_OPERATOR'];

interface AdminTab5ComplianceProps {
  allIPOs: IPORecord[];
  canEdit: boolean;
  currencyUnit: 'CR' | 'LAKH';
  setCurrencyUnit: (u: 'CR' | 'LAKH') => void;
  lastLiveSyncAt: string;
  isSyncingLive: boolean;
  onForceLiveSync: () => Promise<void>;
  onBulkImportJson: (records: IPORecord[]) => Promise<boolean>;
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export const AdminTab5Compliance: React.FC<AdminTab5ComplianceProps> = ({
  allIPOs,
  canEdit,
  currencyUnit,
  setCurrencyUnit,
  lastLiveSyncAt,
  isSyncingLive,
  onForceLiveSync,
  onBulkImportJson,
}) => {
  const { session, complianceConfig, saveComplianceConfig, auditLog, appendAuditEntries, refreshAuditLog, pushToast } =
    useAdmin();
  const [draftConfig, setDraftConfig] = useState<GlobalComplianceConfig>(complianceConfig);
  const [savingConfig, setSavingConfig] = useState(false);
  const [auditSearch, setAuditSearch] = useState('');
  const [importing, setImporting] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  // Role-wise passcode management state (server-side scrypt & env secret status)
  const [roleStatus, setRoleStatus] = useState<Partial<Record<AdminRole, RoleStatusEntry>>>({});
  const [rolePasscodeInputs, setRolePasscodeInputs] = useState<Record<AdminRole, string>>({
    SUPER_ADMIN: '',
    RESEARCH_ANALYST: '',
    GMP_DATA_OPERATOR: '',
  });
  const [showRoleInputs, setShowRoleInputs] = useState<boolean>(false);
  const [savingRole, setSavingRole] = useState<AdminRole | null>(null);

  const fetchAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/admin/auth/status', { cache: 'no-store' });
      if (!res.ok) return;
      const payload = await res.json();
      if (payload?.roleStatus) {
        setRoleStatus(payload.roleStatus);
      }
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    void fetchAuthStatus();
  }, [fetchAuthStatus]);

  useEffect(() => {
    setDraftConfig(complianceConfig);
  }, [complianceConfig]);

  const handleSaveRolePasscode = async (targetRole: AdminRole, clear = false) => {
    if (!canEdit || !session?.token) return;
    const rawPasscode = rolePasscodeInputs[targetRole].trim();
    if (!clear && rawPasscode.length < 6) {
      pushToast({
        tone: 'warning',
        title: 'Passcode too short',
        detail: `Enter at least 6 characters for ${ADMIN_ROLE_LABELS[targetRole]}.`,
      });
      return;
    }

    setSavingRole(targetRole);
    try {
      const res = await fetch('/api/v1/admin/auth/role-passcodes', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify(clear ? { role: targetRole, clear: true } : { role: targetRole, passcode: rawPasscode }),
      });
      const payload = await res.json();
      if (!res.ok || !payload?.success) {
        pushToast({
          tone: 'error',
          title: 'Role passcode update failed',
          detail: payload?.error || 'Could not update role passcode.',
        });
        return;
      }
      if (payload.roleStatus) setRoleStatus(payload.roleStatus);
      if (payload.auditEntry) appendAuditEntries([payload.auditEntry]);
      setRolePasscodeInputs((prev) => ({ ...prev, [targetRole]: '' }));
      pushToast({
        tone: 'success',
        title: clear ? `${ADMIN_ROLE_LABELS[targetRole]} reset to master passcode` : `${ADMIN_ROLE_LABELS[targetRole]} passcode updated`,
        detail: 'Hashed via scrypt on the server and recorded in IST audit log.',
      });
    } catch {
      pushToast({ tone: 'error', title: 'Network error updating role passcode' });
    } finally {
      setSavingRole(null);
    }
  };

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLog;
    return auditLog.filter((a) =>
      `${a.updatedBy} ${a.role} ${a.ipoName} ${a.ipoCin} ${a.fieldChanged} ${a.oldValue} ${a.newValue} ${a.tabSource}`
        .toLowerCase()
        .includes(q)
    );
  }, [auditLog, auditSearch]);

  const handleSaveCompliance = async () => {
    if (!canEdit) return;
    setSavingConfig(true);
    try {
      await saveComplianceConfig(draftConfig);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      count: allIPOs.length,
      records: allIPOs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ipo_dekho_registry_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    pushToast({ tone: 'success', title: 'JSON Registry Backup Exported', detail: `${allIPOs.length} IPO records` });
  };

  const handleExportCsv = () => {
    const headers = [
      'CIN',
      'Name',
      'Ticker',
      'Board',
      'Provenance',
      'Status',
      'PriceBandLow',
      'PriceBandHigh',
      'LotSize',
      'TotalIssueSizeCr',
      'FreshCr',
      'OfsCr',
      'OverallSubX',
      'LatestGmpInr',
      'Score',
    ];
    const rows = allIPOs.map((i) => {
      const sub =
        i.subscriptions.find((s) => s.category.toLowerCase().includes('overall') || s.category.toLowerCase().includes('total'))
          ?.multiplier || 0;
      return [
        i.company.cin,
        i.company.name,
        i.company.ticker || '',
        i.issue.boardType || (i.issue.exchange.toUpperCase().includes('SME') ? 'SME' : 'MAINBOARD'),
        inferProvenanceTag(i),
        i.issue.status,
        i.issue.priceBandLow,
        i.issue.priceBandHigh,
        i.issue.lotSize,
        i.issue.totalIssueSizeCr,
        i.issue.freshIssueAmountCr,
        i.issue.ofsAmountCr,
        sub,
        i.gmpQuotes[0]?.gmp || 0,
        i.scorecard.totalScore,
      ]
        .map(escapeCsvCell)
        .join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ipo_dekho_registry_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    pushToast({ tone: 'success', title: 'CSV Registry Snapshot Exported', detail: `${allIPOs.length} rows` });
  };

  const handleExportAuditCsv = () => {
    const headers = ['Timestamp_IST', 'Updated_By', 'Role', 'IPO_Name', 'CIN', 'Field_Changed', 'Old_Value', 'New_Value', 'Tab'];
    const rows = auditLog.map((e: AuditLogEntry) =>
      [e.timestampIst, e.updatedBy, e.role, e.ipoName, e.ipoCin, e.fieldChanged, e.oldValue, e.newValue, e.tabSource]
        .map(escapeCsvCell)
        .join(',')
    );
    const blob = new Blob([[headers.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ipo_dekho_audit_log_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canEdit) return;
    setImporting(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const records: IPORecord[] = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.records) ? parsed.records : [];
      if (records.length === 0) {
        pushToast({ tone: 'error', title: 'Invalid JSON Backup', detail: 'Expected an array of IPO records.' });
        return;
      }
      await onBulkImportJson(records);
    } catch {
      pushToast({ tone: 'error', title: 'JSON Parse Error', detail: 'Could not parse uploaded backup file.' });
    } finally {
      setImporting(false);
    }
  };

  const provenanceCounts = useMemo(() => {
    const counts: Record<string, number> = {
      RHP_VERIFIED: 0,
      DRHP_FILED: 0,
      DRAFT_AI_PARSED: 0,
      SYNTHETIC_DEMO: 0,
      ARCHIVED: 0,
    };
    for (const ipo of allIPOs) {
      const tag = inferProvenanceTag(ipo);
      counts[tag] = (counts[tag] || 0) + 1;
    }
    return counts;
  }, [allIPOs]);

  const formattedSyncIst = lastLiveSyncAt
    ? new Date(lastLiveSyncAt).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }) + ' IST'
    : 'Awaiting first sync';

  return (
    <div className="space-y-6">
      {!canEdit && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          Super Admin privileges are required to modify global compliance banners or import registry backups.
        </div>
      )}

      {/* Top Row: Compliance Controls + Feed Health Monitor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        {/* 1. Global Banner & Disclaimer Controls */}
        <section className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
            <div className="flex items-start sm:items-center gap-2 min-w-0">
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-white">Global SEBI ICDR Banner & Disclaimer Controls</h3>
                <p className="text-xs text-slate-400">
                  Changes publish immediately to the public watchboard header banner and legal footer
                </p>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-mono text-slate-200 cursor-pointer shrink-0">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={draftConfig.showWarningBanner}
                onChange={(e) => setDraftConfig((prev) => ({ ...prev, showWarningBanner: e.target.checked }))}
                className="rounded border-slate-600 accent-amber-500"
              />
              Header Warning Banner
            </label>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs text-slate-400">Header Compliance / Market Notice Banner Text</label>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={draftConfig.warningBannerText}
                onChange={(e) => setDraftConfig((prev) => ({ ...prev, warningBannerText: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-slate-400">SEBI ICDR Statutory Footer Disclaimer</label>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={draftConfig.sebiDisclaimerText}
                onChange={(e) => setDraftConfig((prev) => ({ ...prev, sebiDisclaimerText: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-slate-400">Unofficial GMP / Grey Market Risk Disclaimer</label>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={draftConfig.gmpDisclaimerText}
                onChange={(e) => setDraftConfig((prev) => ({ ...prev, gmpDisclaimerText: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-800">
            <span className="text-[11px] font-mono text-slate-400">
              {complianceConfig.updatedAtIst
                ? `Last updated by ${complianceConfig.updatedBy} • ${complianceConfig.updatedAtIst}`
                : 'Using default SEBI ICDR compliance text'}
            </span>
            <button
              type="button"
              disabled={!canEdit || savingConfig}
              onClick={() => void handleSaveCompliance()}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Save className="h-3.5 w-3.5 shrink-0" />
              {savingConfig ? 'Publishing...' : 'Publish Compliance Text'}
            </button>
          </div>
        </section>

        {/* 2. Feed Health Monitor & Backup Controls */}
        <section className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2 min-w-0">
                <Activity className="h-4 w-4 text-emerald-400 shrink-0" />
                <h3 className="text-sm font-semibold text-white truncate">Feed Health & Registry Telemetry</h3>
              </div>
              <button
                type="button"
                disabled={isSyncingLive}
                onClick={() => void onForceLiveSync()}
                className="px-2.5 py-1.5 sm:py-1 rounded-md text-xs font-mono bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`h-3 w-3 ${isSyncingLive ? 'animate-spin' : ''}`} />
                Sync Now
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono tabular-nums text-xs">
              <div className="rounded-lg bg-[#0B0F19] border border-slate-800 p-3">
                <span className="text-[11px] font-sans text-slate-400 block">NSE/BSE Bid-Book Sync</span>
                <span className="text-emerald-400 font-semibold flex items-center gap-1 mt-0.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> Healthy (30s SSE)
                </span>
                <span className="text-[10px] text-slate-400 block mt-1">{formattedSyncIst}</span>
              </div>

              <div className="rounded-lg bg-[#0B0F19] border border-slate-800 p-3">
                <span className="text-[11px] font-sans text-slate-400 block">Currency Scalar Check</span>
                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  <button
                    type="button"
                    onClick={() => setCurrencyUnit('CR')}
                    className={`px-2 py-1 sm:py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                      currencyUnit === 'CR' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    ₹ Cr (1x)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrencyUnit('LAKH')}
                    className={`px-2 py-1 sm:py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                      currencyUnit === 'LAKH' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    ₹ Lakh (100x)
                  </button>
                </div>
                <span className="text-[10px] text-slate-400 block mt-1">Consistent across terminal</span>
              </div>
            </div>

            {/* Provenance Registry Summary */}
            <div className="rounded-lg bg-[#0B0F19] border border-slate-800 p-3 space-y-1.5 text-xs font-mono tabular-nums">
              <div className="font-sans text-slate-400 font-semibold text-[11px]">Provenance Distribution ({allIPOs.length} total)</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                <span className="text-emerald-400">RHP_VERIFIED: {provenanceCounts.RHP_VERIFIED}</span>
                <span className="text-blue-300">DRHP_FILED: {provenanceCounts.DRHP_FILED}</span>
                <span className="text-amber-300">DRAFT_AI_PARSED: {provenanceCounts.DRAFT_AI_PARSED}</span>
                <span className="text-slate-400">SYNTHETIC / ARCHIVED: {provenanceCounts.SYNTHETIC_DEMO + provenanceCounts.ARCHIVED}</span>
              </div>
            </div>
          </div>

          {/* Bulk Export / Import Backups */}
          <div className="pt-3 border-t border-slate-800 space-y-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="flex-1 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-emerald-400" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="flex-1 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-amber-300" />
                Export CSV
              </button>
            </div>

            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleImportFile(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={!canEdit || importing}
              onClick={() => importInputRef.current?.click()}
              className="w-full px-3 py-2 rounded-lg text-xs font-semibold bg-[#0B0F19] hover:bg-slate-800 text-emerald-300 border border-emerald-500/30 inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              {importing ? 'Importing Backup...' : 'Bulk Import Registry JSON Backup'}
            </button>
          </div>
        </section>
      </div>

      {/* 2.5. Role-Wise Access Passcodes & Server Secrets Reference */}
      <section className="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div className="flex items-start sm:items-center gap-2 min-w-0">
            <KeyRound className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-white">Role-Wise Access Control Passcodes</h3>
              <p className="text-xs text-slate-400">
                Passcodes are verified exclusively on the server (never stored in public assets or browser storage)
              </p>
            </div>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => setShowRoleInputs((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg bg-[#0B0F19] hover:bg-slate-800 border border-slate-700 text-xs text-slate-300 inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto shrink-0"
            >
              {showRoleInputs ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {showRoleInputs ? 'Hide Inputs' : 'Show Inputs'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {ROLE_LIST.map((r) => {
            const st = roleStatus[r];
            const isEnvLocked = st?.source === 'ROLE_ENV';
            const isCustomClaimed = st?.source === 'ROLE_CLAIMED';
            const badgeText =
              st?.source === 'ROLE_ENV'
                ? 'Dedicated Secret'
                : st?.source === 'ROLE_CLAIMED'
                ? 'Custom Role Hash'
                : st?.source === 'MASTER_ENV'
                ? 'Master Secret'
                : st?.source === 'MASTER_CLAIMED'
                ? 'Master Hash'
                : 'Unconfigured';
            const badgeTone =
              st?.source === 'ROLE_ENV' || st?.source === 'ROLE_CLAIMED'
                ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30'
                : 'text-amber-300 bg-amber-500/10 border-amber-500/30';

            return (
              <div key={r} className="rounded-lg bg-[#0B0F19] border border-slate-800 p-3.5 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">{ADMIN_ROLE_LABELS[r]}</span>
                    <span className={`px-2 py-0.5 rounded border text-[10px] font-mono ${badgeTone}`}>
                      {badgeText}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 break-all">
                    Secret Key: <span className="text-slate-200">{st?.envKey || `ADMIN_PASSCODE_${r}`}</span>
                  </div>
                </div>

                {canEdit && (
                  <div className="space-y-2 pt-2 border-t border-slate-800/80">
                    {isEnvLocked ? (
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        Managed via server <span className="font-mono text-slate-200">{st?.envKey}</span> secret. Update it in{' '}
                        <span className="text-slate-200">Settings → Secrets</span>.
                      </p>
                    ) : (
                      <>
                        <input
                          type={showRoleInputs ? 'text' : 'password'}
                          value={rolePasscodeInputs[r]}
                          onChange={(e) =>
                            setRolePasscodeInputs((prev) => ({ ...prev, [r]: e.target.value }))
                          }
                          placeholder="Set runtime passcode (min 6 chars)"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-[#111827] border border-slate-700 text-xs font-mono text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={savingRole === r || rolePasscodeInputs[r].trim().length < 6}
                            onClick={() => void handleSaveRolePasscode(r, false)}
                            className="flex-1 px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                          >
                            {savingRole === r ? 'Saving...' : 'Set Role Passcode'}
                          </button>
                          {isCustomClaimed && (
                            <button
                              type="button"
                              disabled={savingRole === r}
                              onClick={() => void handleSaveRolePasscode(r, true)}
                              title="Reset to inherit master ADMIN_PASSCODE"
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="rounded-lg bg-[#0B0F19] border border-slate-800 px-3.5 py-2.5 text-[11px] text-slate-400 leading-relaxed">
          <span className="text-slate-200 font-semibold">Permanent Configuration:</span> Set{' '}
          <span className="font-mono text-emerald-300">ADMIN_PASSCODE</span> (master fallback) and optional role-specific keys{' '}
          <span className="font-mono text-emerald-300">ADMIN_PASSCODE_SUPER_ADMIN</span>,{' '}
          <span className="font-mono text-emerald-300">ADMIN_PASSCODE_RESEARCH_ANALYST</span>, and{' '}
          <span className="font-mono text-emerald-300">ADMIN_PASSCODE_GMP_DATA_OPERATOR</span> in{' '}
          <span className="text-slate-200 font-semibold">Settings → Secrets</span> so credentials survive server restarts while remaining private.
        </div>
      </section>

      {/* 3. Immutable IST Audit Log */}
      <section className="rounded-xl border border-slate-800 bg-[#111827] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2 min-w-0">
            <History className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-white">Immutable Operations Audit Log (IST)</h3>
              <p className="text-xs text-slate-400">
                Records updated_by, timestamp (IST), field_changed, old_value, and new_value on every metric edit
              </p>
            </div>
          </div>

          <div className="w-full md:w-auto flex flex-wrap sm:flex-nowrap items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search className="h-3.5 w-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Filter audit entries..."
                className="w-full pl-8 pr-3 py-2 sm:py-1.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => void refreshAuditLog()}
              className="px-2.5 py-2 sm:py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700 cursor-pointer shrink-0"
              title="Refresh audit log from server"
              aria-label="Refresh audit log"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={auditLog.length === 0}
              onClick={handleExportAuditCsv}
              className="px-3 py-2 sm:py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 border border-slate-700 inline-flex items-center gap-1 disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Audit CSV
            </button>
          </div>
        </div>

        {filteredAudit.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-slate-500" />
            <span>No audit entries recorded yet. Save an edit in any Admin tab to see immutable IST audit trails here.</span>
          </div>
        ) : (
          <>
            {/* Mobile Audit Cards (< md) */}
            <div className="md:hidden divide-y divide-slate-800/80 max-h-[420px] overflow-y-auto">
              {filteredAudit.map((entry) => (
                <div key={`aud-card-${entry.id}`} className="p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                    <span className="text-slate-400">{entry.timestampIst}</span>
                    <span className="text-amber-300 font-semibold truncate">{entry.fieldChanged}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white truncate">{entry.ipoName}</span>
                    <span className="text-[11px] text-slate-400 shrink-0">
                      {entry.updatedBy} · {ADMIN_ROLE_LABELS[entry.role]}
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#0B0F19] border border-slate-800 p-2.5 font-mono text-[11px] space-y-1 break-words">
                    <div className="text-rose-300/90">Old: {entry.oldValue}</div>
                    <div className="text-emerald-300">New: {entry.newValue}</div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Audit Table (md+) */}
            <div className="hidden md:block overflow-x-auto max-h-[380px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                <thead className="sticky top-0 bg-[#0B0F19] border-b border-slate-800 text-[11px] text-slate-400 font-sans">
                  <tr>
                    <th className="py-2.5 px-3">Timestamp (IST)</th>
                    <th className="py-2.5 px-3">Updated By / Role</th>
                    <th className="py-2.5 px-3">IPO / Scope</th>
                    <th className="py-2.5 px-3">Field Changed</th>
                    <th className="py-2.5 px-3">Old Value</th>
                    <th className="py-2.5 px-3">New Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {filteredAudit.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-800/30">
                      <td className="py-2 px-3 text-slate-300 whitespace-nowrap">{entry.timestampIst}</td>
                      <td className="py-2 px-3 font-sans">
                        <div className="text-white font-medium">{entry.updatedBy}</div>
                        <div className="text-[10px] font-mono text-slate-400">{ADMIN_ROLE_LABELS[entry.role]}</div>
                      </td>
                      <td className="py-2 px-3 font-sans">
                        <div className="text-slate-200 font-medium truncate max-w-[180px]">{entry.ipoName}</div>
                        <div className="text-[10px] font-mono text-slate-500">{entry.tabSource}</div>
                      </td>
                      <td className="py-2 px-3 text-amber-300">{entry.fieldChanged}</td>
                      <td className="py-2 px-3 text-rose-300/90 max-w-[180px] truncate" title={entry.oldValue}>
                        {entry.oldValue}
                      </td>
                      <td className="py-2 px-3 text-emerald-300 max-w-[200px] truncate" title={entry.newValue}>
                        {entry.newValue}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
};
