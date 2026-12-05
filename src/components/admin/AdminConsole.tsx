import React, { useMemo, useState, lazy, Suspense } from 'react';
import {
  ArrowLeft,
  Eye,
  FileText,
  Sliders,
  GitBranch,
  BarChart3,
  ShieldCheck,
  Search,
  LogOut,
  History,
  CheckCircle2,
  AlertTriangle,
  X,
} from 'lucide-react';
import { DataProvenanceTag, IPORecord } from '../../types/ipo';
import {
  ADMIN_ROLE_LABELS,
  PROVENANCE_LABELS,
  canRoleEditTab,
  inferProvenanceTag,
} from '../../types/admin';
import { useAdmin } from '../../context/AdminContext';
import { AdminTab1Ingestion } from './AdminTab1Ingestion';
import { AdminTab2LiveOverride } from './AdminTab2LiveOverride';
import { AdminTab3Lifecycle } from './AdminTab3Lifecycle';
import { AdminTab4Financials } from './AdminTab4Financials';
import { AdminTab5Compliance } from './AdminTab5Compliance';
import { PublicCardPreviewDrawer } from './PublicCardPreviewDrawer';

const UploadIPOModal = lazy(() =>
  import('../UploadIPOModal').then((m) => ({ default: m.UploadIPOModal }))
);

interface AdminConsoleProps {
  allIPOs: IPORecord[];
  onUpdateIPO: (updated: IPORecord) => void;
  onAddIPO: (newIpo: IPORecord) => void;
  onReplaceAllIPOs: (nextList: IPORecord[]) => void;
  onInspectPublicIPO: (ipo: IPORecord) => void;
  currencyUnit: 'CR' | 'LAKH';
  setCurrencyUnit: (unit: 'CR' | 'LAKH') => void;
  lastLiveSyncAt: string;
  isSyncingLive: boolean;
  onForceLiveSync: () => Promise<void>;
}

type AdminWorkspaceTab = 'INGESTION' | 'LIVE_OVERRIDE' | 'LIFECYCLE' | 'FINANCIALS' | 'COMPLIANCE';

export const AdminConsole: React.FC<AdminConsoleProps> = ({
  allIPOs,
  onUpdateIPO,
  onAddIPO,
  onReplaceAllIPOs,
  onInspectPublicIPO,
  currencyUnit,
  setCurrencyUnit,
  lastLiveSyncAt,
  isSyncingLive,
  onForceLiveSync,
}) => {
  const { session, exitAdminConsole, logout, auditLog, appendAuditEntries, toasts, pushToast, dismissToast } = useAdmin();

  const [activeTab, setActiveTab] = useState<AdminWorkspaceTab>(() =>
    session?.role === 'GMP_DATA_OPERATOR' ? 'LIVE_OVERRIDE' : 'INGESTION'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [provenanceFilter, setProvenanceFilter] = useState<'ALL' | DataProvenanceTag>('ALL');
  const [demoSandboxEnabled, setDemoSandboxEnabled] = useState(false);
  const [selectedCin, setSelectedCin] = useState<string>(() => allIPOs[0]?.company.cin || '');
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  const syntheticDemoCount = useMemo(
    () => allIPOs.filter((ipo) => inferProvenanceTag(ipo) === 'SYNTHETIC_DEMO').length,
    [allIPOs]
  );

  const filteredIPOs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allIPOs.filter((ipo) => {
      const tag = inferProvenanceTag(ipo);
      // Strictly quarantine SYNTHETIC_DEMO unless Demo Sandbox toggle is explicitly enabled
      if (!demoSandboxEnabled && tag === 'SYNTHETIC_DEMO') return false;
      if (provenanceFilter !== 'ALL' && tag !== provenanceFilter) return false;
      if (q) {
        return (
          ipo.company.name.toLowerCase().includes(q) ||
          ipo.company.legalName.toLowerCase().includes(q) ||
          (ipo.company.ticker && ipo.company.ticker.toLowerCase().includes(q)) ||
          ipo.company.cin.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [allIPOs, searchQuery, provenanceFilter, demoSandboxEnabled]);

  const selectedIpo = useMemo(() => {
    const exact = allIPOs.find((i) => i.company.cin.toUpperCase() === selectedCin.toUpperCase());
    if (exact) return exact;
    return filteredIPOs[0] || allIPOs[0];
  }, [allIPOs, filteredIPOs, selectedCin]);

  if (!session) return null;

  const handleSaveIPO = async (
    updated: IPORecord,
    diffs: Array<{ fieldChanged: string; oldValue: string; newValue: string; tabSource: string }>,
    toastTitle: string
  ): Promise<boolean> => {
    // 1. Immediately update shared React state store so public watchboard & dossier reflect edits live
    onUpdateIPO(updated);

    // 2. Persist override + immutable IST audit trail on server so 30s live feeds never overwrite it
    try {
      const res = await fetch(`/api/v1/admin/ipo/${encodeURIComponent(updated.company.cin)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({
          ipo: updated,
          auditEntries: diffs,
        }),
      });
      const payload = await res.json();
      if (!res.ok || !payload?.success) {
        pushToast({
          tone: 'error',
          title: 'Server rejected override',
          detail: payload?.error || 'Check admin session and try again.',
        });
        return false;
      }
      if (Array.isArray(payload.auditEntries)) {
        appendAuditEntries(payload.auditEntries);
      }
      pushToast({
        tone: 'success',
        title: toastTitle,
        detail: `${diffs.length} audited field change${diffs.length === 1 ? '' : 's'} synced live`,
      });
      return true;
    } catch {
      pushToast({
        tone: 'warning',
        title: `${toastTitle} (Local State Updated)`,
        detail: 'Server sync momentarily offline; changes are active locally.',
      });
      return true;
    }
  };

  const handleBulkImportJson = async (records: IPORecord[]): Promise<boolean> => {
    try {
      const res = await fetch('/api/v1/admin/ipos/import', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ records }),
      });
      const payload = await res.json();
      if (!res.ok || !payload?.success) {
        pushToast({ tone: 'error', title: 'Import failed', detail: payload?.error || 'Super Admin required.' });
        return false;
      }
      if (Array.isArray(payload.data)) {
        onReplaceAllIPOs(payload.data);
      }
      if (payload.auditEntry) {
        appendAuditEntries([payload.auditEntry]);
      }
      pushToast({
        tone: 'success',
        title: `Imported ${payload.importedCount} IPO records`,
        detail: 'Live registry & watchboard refreshed.',
      });
      return true;
    } catch {
      pushToast({ tone: 'error', title: 'Network error importing JSON backup' });
      return false;
    }
  };

  const workspaceTabs: Array<{ key: AdminWorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { key: 'INGESTION', label: '1. RHP / DRHP Queue', icon: FileText },
    { key: 'LIVE_OVERRIDE', label: '2. Live Sub & GMP Desk', icon: Sliders },
    { key: 'LIFECYCLE', label: '3. SEBI T+3 Lifecycle', icon: GitBranch },
    { key: 'FINANCIALS', label: '4. Ind AS & DuPont', icon: BarChart3 },
    { key: 'COMPLIANCE', label: '5. Compliance & Telemetry', icon: ShieldCheck },
  ];

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100 flex flex-col font-sans antialiased overflow-x-clip">
      {/* Top Institutional Admin Bar — compact single-row on mobile to stay well within sticky viewport budget */}
      <header className="sticky top-0 z-40 bg-[#0B0F19]/95 backdrop-blur-md border-b border-slate-800 px-3 sm:px-4 lg:px-6 py-2.5">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-2 sm:gap-4">
          {/* Left: Return + Contextual Breadcrumb */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={exitAdminConsole}
              className="px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg bg-[#111827] hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              title="Return to Public IPO Terminal"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span className="hidden sm:inline">Public Terminal</span>
              <span className="sm:hidden">Exit</span>
            </button>

            <div className="min-w-0 flex items-center gap-1.5 sm:gap-2 text-xs text-slate-400">
              <span className="font-semibold text-white truncate hidden sm:inline">IPO Dekho</span>
              <span className="hidden sm:inline text-slate-600">/</span>
              <span className="font-mono text-emerald-400 truncate">
                <span className="hidden md:inline">Admin Operations Console (/admin)</span>
                <span className="md:hidden">Admin Ops</span>
              </span>
            </div>
          </div>

          {/* Right Controls — responsive compact icons on mobile, full labels on tablet/desktop */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {selectedIpo && (
              <button
                type="button"
                onClick={() => setIsPreviewOpen(true)}
                className="px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg bg-[#111827] hover:bg-slate-800 border border-emerald-500/40 text-xs font-semibold text-emerald-300 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                title="Preview Public Terminal Card"
              >
                <Eye className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden md:inline">Preview Public Card</span>
                <span className="hidden sm:inline md:hidden">Preview</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('COMPLIANCE')}
              className="px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg bg-[#111827] hover:bg-slate-800 border border-slate-800 text-xs font-mono text-slate-300 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap tabular-nums"
              title="Jump to Immutable IST Audit Log"
            >
              <History className="h-3.5 w-3.5 text-amber-300 shrink-0" />
              <span className="hidden sm:inline">Audit ({auditLog.length})</span>
              <span className="sm:hidden">{auditLog.length}</span>
            </button>

            <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#111827] border border-slate-800 text-xs whitespace-nowrap">
              <span className="text-slate-200 font-medium max-w-[140px] truncate">{session.operatorName}</span>
              <span className="text-slate-600">·</span>
              <span className="font-mono text-emerald-400">{ADMIN_ROLE_LABELS[session.role]}</span>
            </div>

            <button
              type="button"
              onClick={() => void logout()}
              className="px-2.5 py-2 sm:py-1.5 rounded-lg bg-slate-800/80 hover:bg-rose-500/20 border border-slate-700 hover:border-rose-500/40 text-xs font-medium text-slate-300 hover:text-rose-200 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              title="Sign out of Admin Operations Console"
              aria-label="Sign out"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden xl:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-4 lg:px-6 py-4 sm:py-5 space-y-4 sm:space-y-5 min-w-0">
        {/* Compact Operator Identity Strip on Mobile & Tablet (< lg) */}
        <div className="lg:hidden flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#111827] border border-slate-800 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-slate-400 shrink-0">Operator:</span>
            <span className="text-white font-medium truncate">{session.operatorName}</span>
          </div>
          <span className="font-mono text-emerald-400 shrink-0 text-[11px]">{ADMIN_ROLE_LABELS[session.role]}</span>
        </div>
        {/* Global Search, Provenance Tag Filter & Active IPO Selector Bar */}
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-3.5 sm:p-4 space-y-3">
          {/* Row 1: Instant Search + Active Record Selector */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
            <div className="relative lg:col-span-6">
              <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by company, ticker, or CIN..."
                className="w-full pl-9 pr-3 py-2.5 sm:py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="lg:col-span-6 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 min-w-0">
              <label htmlFor="admin-ipo-select" className="text-xs text-slate-400 whitespace-nowrap shrink-0">
                Active Record:
              </label>
              <select
                id="admin-ipo-select"
                value={selectedIpo?.company.cin || ''}
                onChange={(e) => setSelectedCin(e.target.value)}
                className="w-full min-w-0 px-3 py-2.5 sm:py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
              >
                {filteredIPOs.map((item) => (
                  <option key={item.company.cin} value={item.company.cin}>
                    [{item.issue.status}] {item.company.name} ({inferProvenanceTag(item)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 2: Horizontal-Scroll Provenance Filter Strip + Explicit Demo Sandbox Quarantine Toggle */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="overflow-x-auto no-scrollbar -mx-1 px-1">
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#0B0F19] border border-slate-800 min-w-max">
                {(
                  demoSandboxEnabled
                    ? (['ALL', 'RHP_VERIFIED', 'DRHP_FILED', 'DRAFT_AI_PARSED', 'SYNTHETIC_DEMO', 'ARCHIVED'] as const)
                    : (['ALL', 'RHP_VERIFIED', 'DRHP_FILED', 'DRAFT_AI_PARSED', 'ARCHIVED'] as const)
                ).map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setProvenanceFilter(tag)}
                    className={`px-2.5 py-1.5 sm:py-1 rounded text-[11px] font-mono transition cursor-pointer whitespace-nowrap ${
                      provenanceFilter === tag
                        ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tag === 'ALL'
                      ? `All (${demoSandboxEnabled ? allIPOs.length : allIPOs.length - syntheticDemoCount})`
                      : PROVENANCE_LABELS[tag]}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setDemoSandboxEnabled((prev) => {
                  const next = !prev;
                  if (!next && provenanceFilter === 'SYNTHETIC_DEMO') {
                    setProvenanceFilter('ALL');
                  }
                  return next;
                });
              }}
              className={`px-3 py-1.5 rounded-lg border text-[11px] font-mono font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0 ${
                demoSandboxEnabled
                  ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                  : 'bg-[#0B0F19] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
              }`}
              title="Demo Sandbox isolates synthetic/test records from verified NSE/BSE exchange issues"
            >
              <span
                className={`h-2 w-2 rounded-full ${demoSandboxEnabled ? 'bg-amber-400 animate-pulse' : 'bg-slate-600'}`}
              />
              <span>
                Demo Sandbox: {demoSandboxEnabled ? 'ON' : 'QUARANTINED'} ({syntheticDemoCount})
              </span>
            </button>
          </div>
        </div>

        {/* 5-Tab Workspace Navigation — smooth horizontal swipe on mobile/tablet */}
        <nav
          aria-label="Admin Operations Workspaces"
          className="border-b border-slate-800 -mx-3 px-3 sm:mx-0 sm:px-0 flex items-center gap-1 overflow-x-auto no-scrollbar"
        >
          {workspaceTabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.key;
            const editable = canRoleEditTab(session.role, t.key);
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`px-3.5 sm:px-4 py-3 text-xs font-semibold border-b-2 transition inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] ${
                  active
                    ? 'border-emerald-400 text-emerald-300'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{t.label}</span>
                {!editable && <span className="text-[10px] font-mono text-slate-500">(RO)</span>}
              </button>
            );
          })}
        </nav>

        {/* Active Workspace Content */}
        {!selectedIpo ? (
          <div className="rounded-xl border border-slate-800 bg-[#111827] p-10 text-center text-sm text-slate-400">
            No IPO records match your current search or provenance filter.
          </div>
        ) : (
          <div>
            {activeTab === 'INGESTION' && (
              <AdminTab1Ingestion
                ipo={selectedIpo}
                canEdit={canRoleEditTab(session.role, 'INGESTION')}
                onSaveIPO={handleSaveIPO}
                onOpenNewIngestModal={() => setIsUploadOpen(true)}
              />
            )}

            {activeTab === 'LIVE_OVERRIDE' && (
              <AdminTab2LiveOverride
                ipos={filteredIPOs}
                selectedIpo={selectedIpo}
                onSelectIpo={(item) => setSelectedCin(item.company.cin)}
                canEdit={canRoleEditTab(session.role, 'LIVE_OVERRIDE')}
                onSaveIPO={handleSaveIPO}
              />
            )}

            {activeTab === 'LIFECYCLE' && (
              <AdminTab3Lifecycle
                ipo={selectedIpo}
                canEdit={canRoleEditTab(session.role, 'LIFECYCLE')}
                onSaveIPO={handleSaveIPO}
              />
            )}

            {activeTab === 'FINANCIALS' && (
              <AdminTab4Financials
                ipo={selectedIpo}
                canEdit={canRoleEditTab(session.role, 'FINANCIALS')}
                operatorName={session.operatorName}
                onSaveIPO={handleSaveIPO}
              />
            )}

            {activeTab === 'COMPLIANCE' && (
              <AdminTab5Compliance
                allIPOs={allIPOs}
                canEdit={canRoleEditTab(session.role, 'COMPLIANCE')}
                currencyUnit={currencyUnit}
                setCurrencyUnit={setCurrencyUnit}
                lastLiveSyncAt={lastLiveSyncAt}
                isSyncingLive={isSyncingLive}
                onForceLiveSync={onForceLiveSync}
                onBulkImportJson={handleBulkImportJson}
              />
            )}
          </div>
        )}
      </div>

      {/* Preview Public Card Drawer */}
      <PublicCardPreviewDrawer
        ipo={selectedIpo || null}
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        onInspectInPublicTerminal={(target) => {
          exitAdminConsole();
          onInspectPublicIPO(target);
        }}
      />

      {/* Protected Ingest New IPO Modal */}
      {isUploadOpen && (
        <Suspense fallback={null}>
          <UploadIPOModal
            isOpen={isUploadOpen}
            onClose={() => setIsUploadOpen(false)}
            authToken={session.token}
            onIPOUploaded={(newIpo) => {
              const tagged: IPORecord = {
                ...newIpo,
                provenanceTag: newIpo.provenanceTag || 'DRAFT_AI_PARSED',
              };
              onAddIPO(tagged);
              setSelectedCin(tagged.company.cin);
              setProvenanceFilter('ALL');
              pushToast({
                tone: 'success',
                title: `Draft ingested: ${tagged.company.name}`,
                detail: 'Tagged DRAFT_AI_PARSED — review & approve in Tab 1 to publish live.',
              });
            }}
          />
        </Suspense>
      )}

      {/* Clean Admin Toast Stack — inset safely on mobile, anchored right on sm+ */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 left-3 right-3 sm:left-auto sm:right-5 sm:bottom-5 z-50 space-y-2 sm:max-w-sm sm:w-full pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto rounded-lg border px-4 py-3 shadow-2xl flex items-start justify-between gap-3 text-xs ${
                t.tone === 'success'
                  ? 'bg-[#111827] border-emerald-500/50 text-emerald-200'
                  : t.tone === 'error'
                  ? 'bg-[#111827] border-rose-500/50 text-rose-200'
                  : t.tone === 'warning'
                  ? 'bg-[#111827] border-amber-500/50 text-amber-200'
                  : 'bg-[#111827] border-slate-700 text-slate-200'
              }`}
            >
              <div className="flex items-start gap-2">
                {t.tone === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="font-semibold text-white">{t.title}</p>
                  {t.detail && <p className="text-[11px] opacity-85 mt-0.5">{t.detail}</p>}
                </div>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="text-slate-400 hover:text-white cursor-pointer"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
