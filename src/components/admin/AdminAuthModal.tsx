import React, { useEffect, useState } from 'react';
import { Lock, ShieldCheck, KeyRound, X, AlertCircle, UserCheck, Eye, EyeOff, ChevronDown, ChevronUp } from 'lucide-react';
import { ADMIN_ROLE_LABELS, AdminRole } from '../../types/admin';
import { useAdmin } from '../../context/AdminContext';

type RoleAuthSource = 'ROLE_ENV' | 'ROLE_CLAIMED' | 'MASTER_ENV' | 'MASTER_CLAIMED' | 'UNCONFIGURED';

interface RoleStatusEntry {
  source: RoleAuthSource;
  envKey: string;
}

const ROLE_CAPABILITIES: Record<AdminRole, string[]> = {
  SUPER_ADMIN: [
    'Full write access to all 5 Admin Ops workspaces & live watchboard publishing',
    'Approve/Archive IPO provenance tags, SEBI lifecycle overrides, & bulk JSON/CSV import',
    'Manage global SEBI/GMP banners, role passcodes, & ingest new RHP prospectuses',
  ],
  RESEARCH_ANALYST: [
    'Tab 1 (RHP/DRHP Verification), Tab 3 (SEBI T+3 Lifecycle), Tab 4 (Ind AS & DuPont)',
    'Ingest new IPO prospectuses, flag red flags, & verify Excel workbooks',
    'Read-only access to Compliance Banner & Bulk Import controls',
  ],
  GMP_DATA_OPERATOR: [
    'Tab 2 (Live IPO Subscription, Unofficial GMP, Kostak, Subject-to-Sauda & Anchor Book)',
    'One-click IST timestamping and live override persistence across 30s feeds',
    'Read-only access to RHP Approval, Financials, and Compliance settings',
  ],
};

function describeRoleSource(role: AdminRole, entry?: RoleStatusEntry): string {
  if (!entry) return 'Role-Based Access Control • Verified on server';
  switch (entry.source) {
    case 'ROLE_ENV':
      return `Verified against server ${entry.envKey} secret`;
    case 'MASTER_ENV':
      return `Verified against server ADMIN_PASSCODE secret (fallback for ${ADMIN_ROLE_LABELS[role]})`;
    case 'ROLE_CLAIMED':
      return `Verified against dedicated server-hashed ${ADMIN_ROLE_LABELS[role]} passcode`;
    case 'MASTER_CLAIMED':
      return 'Verified against claimed server-hashed passcode';
    default:
      return 'First-run setup • Passcodes hashed via scrypt on server';
  }
}

export const AdminAuthModal: React.FC = () => {
  const { isAuthModalOpen, closeAuthModal, setSessionFromServer } = useAdmin();
  const [needsSetup, setNeedsSetup] = useState<boolean>(false);
  const [envConfigured, setEnvConfigured] = useState<boolean>(false);
  const [roleStatus, setRoleStatus] = useState<Partial<Record<AdminRole, RoleStatusEntry>>>({});
  const [checkingStatus, setCheckingStatus] = useState<boolean>(true);

  const [role, setRole] = useState<AdminRole>('SUPER_ADMIN');
  const [operatorName, setOperatorName] = useState<string>('Desk Lead');
  const [passcode, setPasscode] = useState<string>('');
  const [confirmPasscode, setConfirmPasscode] = useState<string>('');
  const [showPasscode, setShowPasscode] = useState<boolean>(false);

  // Optional per-role passcodes during first-run setup
  const [showRolePasscodeSetup, setShowRolePasscodeSetup] = useState<boolean>(false);
  const [analystSetupPasscode, setAnalystSetupPasscode] = useState<string>('');
  const [gmpSetupPasscode, setGmpSetupPasscode] = useState<string>('');

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthModalOpen) return;
    setError(null);
    setPasscode('');
    setConfirmPasscode('');
    setAnalystSetupPasscode('');
    setGmpSetupPasscode('');
    setShowPasscode(false);
    setShowRolePasscodeSetup(false);
    setCheckingStatus(true);
    fetch('/api/v1/admin/auth/status', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        setNeedsSetup(Boolean(data?.needsSetup));
        setEnvConfigured(Boolean(data?.envConfigured));
        if (data?.roleStatus && typeof data.roleStatus === 'object') {
          setRoleStatus(data.roleStatus);
        }
      })
      .catch(() => {
        setError('Unable to reach server authentication service.');
      })
      .finally(() => setCheckingStatus(false));
  }, [isAuthModalOpen]);

  if (!isAuthModalOpen) return null;

  const activeRoleStatus = roleStatus[role];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!operatorName.trim() || operatorName.trim().length < 2) {
      setError('Enter an operator name for the immutable audit log (min 2 characters).');
      return;
    }
    if (passcode.trim().length < 6) {
      setError('Passcode must be at least 6 characters.');
      return;
    }
    if (needsSetup && passcode !== confirmPasscode) {
      setError('Passcodes do not match.');
      return;
    }
    if (needsSetup && showRolePasscodeSetup) {
      if (analystSetupPasscode.trim().length > 0 && analystSetupPasscode.trim().length < 6) {
        setError('Research Analyst passcode must be at least 6 characters (or leave blank to share master passcode).');
        return;
      }
      if (gmpSetupPasscode.trim().length > 0 && gmpSetupPasscode.trim().length < 6) {
        setError('GMP Data Operator passcode must be at least 6 characters (or leave blank to share master passcode).');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = needsSetup ? '/api/v1/admin/auth/setup' : '/api/v1/admin/auth/login';
      const bodyPayload: Record<string, unknown> = {
        passcode: passcode.trim(),
        operatorName: operatorName.trim(),
        role,
      };
      if (needsSetup && showRolePasscodeSetup) {
        bodyPayload.rolePasscodes = {
          RESEARCH_ANALYST: analystSetupPasscode.trim(),
          GMP_DATA_OPERATOR: gmpSetupPasscode.trim(),
        };
      }
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });
      const payload = await res.json();
      if (!res.ok || !payload?.success) {
        if (payload?.needsSetup) {
          setNeedsSetup(true);
        }
        setError(payload?.error || 'Authentication failed.');
        return;
      }
      setSessionFromServer(payload.session);
    } catch {
      setError('Network error communicating with Admin authentication gate.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#050811]/85 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-gate-title"
    >
      <div className="w-full max-w-lg max-h-[94dvh] rounded-xl border border-slate-800 bg-[#111827] text-slate-100 shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 bg-[#0B0F19] border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <Lock className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 id="admin-gate-title" className="text-sm font-bold tracking-tight text-white truncate">
                {needsSetup ? 'Initialize Admin Operations Passcode' : 'IPO Dekho Admin Operations Gate'}
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {needsSetup ? 'First-run setup • Passcodes hashed via scrypt' : describeRoleSource(role, activeRoleStatus)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeAuthModal}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer shrink-0"
            aria-label="Close Admin login gate"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3.5 overflow-y-auto">
          {checkingStatus ? (
            <div className="py-8 text-center text-xs font-mono text-slate-400">
              Checking server authorization state...
            </div>
          ) : (
            <>
              {needsSetup && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 leading-relaxed">
                  No server <span className="font-mono font-semibold">ADMIN_PASSCODE</span> secret is configured yet.
                  Claim a first-run passcode below (and optional role-wise passcodes) to lock <span className="font-mono">/admin</span>.
                </div>
              )}

              {/* Role Selector */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-300">
                    Access Role (RBAC)
                  </label>
                  {activeRoleStatus && !needsSetup && (
                    <span className="text-[10px] font-mono text-emerald-400/90 truncate">
                      {activeRoleStatus.source === 'ROLE_ENV'
                        ? activeRoleStatus.envKey
                        : activeRoleStatus.source === 'MASTER_ENV'
                        ? 'ADMIN_PASSCODE'
                        : activeRoleStatus.source === 'ROLE_CLAIMED'
                        ? 'Role Passcode (scrypt)'
                        : 'Master Passcode'}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(['SUPER_ADMIN', 'RESEARCH_ANALYST', 'GMP_DATA_OPERATOR'] as AdminRole[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        setRole(r);
                        setError(null);
                      }}
                      className={`px-3 py-2 rounded-lg text-xs font-medium border text-left sm:text-center transition cursor-pointer min-h-[40px] sm:min-h-0 ${
                        role === r
                          ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300'
                          : 'bg-[#0B0F19] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                      }`}
                    >
                      {ADMIN_ROLE_LABELS[r]}
                    </button>
                  ))}
                </div>
                <div className="rounded-lg bg-[#0B0F19] border border-slate-800/90 px-3 py-2.5 space-y-1">
                  {ROLE_CAPABILITIES[role].map((line, i) => (
                    <p key={i} className="text-[11px] text-slate-400 leading-snug">
                      • {line}
                    </p>
                  ))}
                </div>
              </div>

              {/* Operator Name for Audit Log */}
              <div className="space-y-1">
                <label htmlFor="admin-operator-name" className="block text-xs font-semibold text-slate-300">
                  Operator Name (Recorded in IST Audit Log)
                </label>
                <div className="relative">
                  <UserCheck className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="admin-operator-name"
                    type="text"
                    value={operatorName}
                    onChange={(e) => setOperatorName(e.target.value)}
                    placeholder="e.g. R. Kulkarni (ECM Desk)"
                    maxLength={60}
                    required
                    className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Passcode */}
              <div className="space-y-1">
                <label htmlFor="admin-passcode" className="block text-xs font-semibold text-slate-300">
                  {needsSetup
                    ? 'Create Master / Super Admin Passcode (min 6 chars)'
                    : `${ADMIN_ROLE_LABELS[role]} Passcode`}
                </label>
                <div className="relative">
                  <KeyRound className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="admin-passcode"
                    type={showPasscode ? 'text' : 'password'}
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder="Enter secure passcode"
                    autoComplete={needsSetup ? 'new-password' : 'current-password'}
                    required
                    className="w-full pl-9 pr-10 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-200 cursor-pointer"
                    aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                    title={showPasscode ? 'Hide passcode' : 'Show passcode'}
                  >
                    {showPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {needsSetup && (
                <>
                  <div className="space-y-1">
                    <label htmlFor="admin-passcode-confirm" className="block text-xs font-semibold text-slate-300">
                      Confirm Passcode
                    </label>
                    <input
                      id="admin-passcode-confirm"
                      type={showPasscode ? 'text' : 'password'}
                      value={confirmPasscode}
                      onChange={(e) => setConfirmPasscode(e.target.value)}
                      placeholder="Re-enter passcode"
                      autoComplete="new-password"
                      required
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  {/* Optional role-wise passcodes during first-run setup */}
                  <div className="rounded-lg border border-slate-800 bg-[#0B0F19] p-3 space-y-2.5">
                    <button
                      type="button"
                      onClick={() => setShowRolePasscodeSetup((v) => !v)}
                      className="w-full flex items-center justify-between text-xs font-semibold text-emerald-300 cursor-pointer"
                    >
                      <span>Set separate role-wise passcodes now (optional)</span>
                      {showRolePasscodeSetup ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                    {showRolePasscodeSetup && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        <div className="space-y-1">
                          <label className="block text-[11px] text-slate-400">Research Analyst Passcode</label>
                          <input
                            type={showPasscode ? 'text' : 'password'}
                            value={analystSetupPasscode}
                            onChange={(e) => setAnalystSetupPasscode(e.target.value)}
                            placeholder="Optional (min 6 chars)"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#111827] border border-slate-700 text-xs font-mono text-white focus:border-emerald-500 focus:outline-none"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[11px] text-slate-400">GMP Data Operator Passcode</label>
                          <input
                            type={showPasscode ? 'text' : 'password'}
                            value={gmpSetupPasscode}
                            onChange={(e) => setGmpSetupPasscode(e.target.value)}
                            placeholder="Optional (min 6 chars)"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#111827] border border-slate-700 text-xs font-mono text-white focus:border-emerald-500 focus:outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}

              {error && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200 space-y-1.5">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                    <span>{error}</span>
                  </div>
                  {envConfigured && (
                    <p className="text-[11px] text-rose-200/80 pl-6 leading-relaxed">
                      Tip: Click the eye icon to verify exact spelling &amp; case. To reset or set separate role passcodes, update{' '}
                      <span className="font-mono text-white">ADMIN_PASSCODE</span> (or{' '}
                      <span className="font-mono text-white">{activeRoleStatus?.envKey || 'ADMIN_PASSCODE_SUPER_ADMIN'}</span>) in{' '}
                      <span className="font-semibold text-white">Settings → Secrets</span>.
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={closeAuthModal}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-lg text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-lg text-xs font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 transition flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>
                    {submitting
                      ? 'Verifying...'
                      : needsSetup
                      ? 'Claim Passcode & Enter /admin'
                      : 'Unlock Admin Console'}
                  </span>
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
};
