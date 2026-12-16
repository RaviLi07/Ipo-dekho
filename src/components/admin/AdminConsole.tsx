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
  CheckCircle2,
  AlertTriangle,
  X,
  Activity,
  Download,
  SearchX,
  Radio,
  Wrench,
  PlusCircle,
  Globe2,
} from 'lucide-react';
import { DataProvenanceTag, IPORecord } from '../../types/ipo';
import {
  ADMIN_ROLE_LABELS,
  PROVENANCE_LABELS,
  canRoleEditTab,
  canRoleIngestIPO,
  inferProvenanceTag,
} from '../../types/admin';
import { LivePrimaryMarketMeta } from '../../services/livePrimaryMarketFeed';
import { useAdmin } from '../../context/AdminContext';
import { AdminTab1Ingestion } from './AdminTab1Ingestion';
import { AdminTab2LiveOverride } from './AdminTab2LiveOverride';
import { AdminTab3Lifecycle } from './AdminTab3Lifecycle';
import { AdminTab4Financials } from './AdminTab4Financials';
import { AdminTab5Compliance } from './AdminTab5Compliance';
import { AdminTab6Analytics, AnalyticsWorkspaceView } from './AdminTab6Analytics';
import { AdminLivePagesPanel } from './AdminLivePagesPanel';
import { PublicCardPreviewDrawer } from './PublicCardPreviewDrawer';

const UploadIPOModal = lazy(() =>
  import('../UploadIPOModal').then((m) => ({ default: m.UploadIPOModal }))
);

interface AdminConsoleProps {
  allIPOs: IPORecord[];
  publicIPOs: IPORecord[];
  liveMeta: LivePrimaryMarketMeta | null;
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

type PrimaryAdminSection = AnalyticsWorkspaceView | 'LIVE_PAGES' | 'EMERGENCY_OVERRIDE';
type EmergencySubTab = 'INGESTION' | 'LIVE_OVERRIDE' | 'LIFECYCLE' | 'FINANCIALS' | 'COMPLIANCE';

export const AdminConsole: React.FC<AdminConsoleProps> = ({
  allIPOs,
  publicIPOs,
  liveMeta,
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
  const { session, exitAdminConsole, logout, auditLog, appendAuditEntries, toasts, pushToast, dismissToast } =
    useAdmin();

  // Analytics & User Behavior is ALWAYS the primary workspace
  const [activeSection, setActiveSection] = useState<PrimaryAdminSection>('OVERVIEW');
  const [emergencySubTab, setEmergencySubTab] = useState<EmergencySubTab>(() =>
    session?.role === 'GMP_DATA_OPERATOR' ? 'LIVE_OVERRIDE' : 'INGESTION'
  );

  // Scoped strictly inside Emergency Data Override section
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

  const canIngest = canRoleIngestIPO(session.role);

  const handleSaveIPO = async (
    updated: IPORecord,
    diffs: Array<{ fieldChanged: string; oldValue: string; newValue: string; tabSource: string }>,
    toastTitle: string
  ): Promise<boolean> => {
    onUpdateIPO(updated);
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

  const handleJumpToHotfix = (cin: string) => {
    setSelectedCin(cin);
    setActiveSection('EMERGENCY_OVERRIDE');
    setEmergencySubTab('LIVE_OVERRIDE');
  };

  const handleInspectFromAdmin = (ipo: IPORecord) => {
    exitAdminConsole();
    onInspectPublicIPO(ipo);
  };

  const analyticsNavItems: Array<{
    key: AnalyticsWorkspaceView | 'LIVE_PAGES';
    label: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      key: 'OVERVIEW',
      label: 'Live & Behavior',
      desc: 'Live data + Heatmaps',
      icon: Activity,
    },
    {
      key: 'LIVE_PAGES',
      label: `Live Page Data (${publicIPOs.length})`,
      desc: 'Open, Upcoming & Listed',
      icon: Globe2,
    },
    {
      key: 'DOWNLOADS',
      label: 'Downloads & Demand',
      desc: 'RHPs, Anchors & .xlsx',
      icon: Download,
    },
    {
      key: 'SEARCH_GAPS',
      label: 'Search Gaps',
      desc: 'Zero-result queries',
      icon: SearchX,
    },
    {
      key: 'STREAM',
      label: 'Live Event Stream',
      desc: 'Real-time user telemetry',
      icon: Radio,
    },
  ];

  const emergencySubTabs: Array<{
    key: EmergencySubTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { key: 'INGESTION', label: 'RHP / DRHP Queue', icon: FileText },
    { key: 'LIVE_OVERRIDE', label: 'Live Sub & GMP Hotfix', icon: Sliders },
    { key: 'LIFECYCLE', label: 'SEBI T+3 Lifecycle', icon: GitBranch },
    { key: 'FINANCIALS', label: 'Ind AS Financials', icon: BarChart3 },
    { key: 'COMPLIANCE', label: `Compliance & Audit (${auditLog.length})`, icon: ShieldCheck },
  ];

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 flex flex-col font-sans antialiased overflow-x-clip">
      {/* Slim Executive Top Bar */}
      <header className="sticky top-0 z-40 bg-[#0B0F19]/95 backdrop-blur-md border-b border-slate-800 px-3 sm:px-5 py-2.5">
        <div className="max-w-[1480px] mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={exitAdminConsole}
              className="px-2.5 py-1.5 rounded-lg bg-[#111827] hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span className="hidden sm:inline">Public Terminal</span>
              <span className="sm:hidden">Exit</span>
            </button>
            <div className="min-w-0 flex items-center gap-2 text-xs">
              <span className="font-bold text-white truncate">IPO Dekho</span>
              <span className="text-slate-600">/</span>
              <span className="font-mono text-emerald-400 truncate">Analytics &amp; Telemetry Command</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#111827] border border-slate-800 text-xs">
              <span className="text-slate-200 font-medium max-w-[140px] truncate">{session.operatorName}</span>
              <span className="text-slate-600">·</span>
              <span className="font-mono text-emerald-400">{ADMIN_ROLE_LABELS[session.role]}</span>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-rose-500/20 border border-slate-700 hover:border-rose-500/40 text-xs font-medium text-slate-300 hover:text-rose-200 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              title="Sign out"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Analytics-First Shell: Clean Sidebar (Desktop) + Horizontal Nav (Mobile) */}
      <div className="flex-1 max-w-[1480px] w-full mx-auto px-3 sm:px-5 py-5 grid grid-cols-1 lg:grid-cols-[248px_1fr] gap-5 min-w-0">
        {/* Left Navigation Rail */}
        <aside className="space-y-4">
          {/* Primary Analytics Navigation */}
          <div className="bg-[#111827] border border-slate-800 rounded-xl p-2.5 space-y-1">
            <div className="px-2.5 pt-1 pb-2 text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400">
              Analytics &amp; User Behavior
            </div>
            <div className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible no-scrollbar">
              {analyticsNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setActiveSection(item.key)}
                    className={`w-auto lg:w-full text-left px-3 py-2.5 rounded-lg border transition flex items-center gap-2.5 shrink-0 cursor-pointer ${
                      active
                        ? 'bg-emerald-950/55 border-emerald-500/50 text-white'
                        : 'bg-transparent border-transparent text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                    }`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-emerald-400' : 'text-slate-500'}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold whitespace-nowrap">{item.label}</div>
                      <div className="hidden lg:block text-[10px] font-mono text-slate-400 truncate">
                        {item.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Single Consolidated Emergency Data Override Section */}
          <div className="bg-[#111827] border border-amber-500/30 rounded-xl p-2.5 space-y-2">
            <div className="px-2.5 pt-1 flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-400">
                Emergency Ops Only
              </span>
              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-950/70 border border-amber-700/60 text-amber-300">
                HOTFIX
              </span>
            </div>

            <button
              type="button"
              onClick={() => setActiveSection('EMERGENCY_OVERRIDE')}
              className={`w-full text-left px-3 py-2.5 rounded-lg border transition flex items-center gap-2.5 cursor-pointer ${
                activeSection === 'EMERGENCY_OVERRIDE'
                  ? 'bg-amber-950/50 border-amber-500/60 text-amber-100'
                  : 'bg-[#0B0F19] border-slate-800 text-slate-300 hover:border-amber-500/40 hover:text-white'
              }`}
            >
              <Wrench
                className={`h-4 w-4 shrink-0 ${
                  activeSection === 'EMERGENCY_OVERRIDE' ? 'text-amber-400' : 'text-slate-500'
                }`}
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold">Emergency Data Override</div>
                <div className="text-[10px] font-mono text-slate-400 leading-tight mt-0.5">
                  Bug fixes, manual hotfixes &amp; IPO ingest
                </div>
              </div>
            </button>
          </div>
        </aside>

        {/* Right Primary Content Area */}
        <main className="min-w-0 space-y-5">
          {activeSection === 'LIVE_PAGES' ? (
            <AdminLivePagesPanel
              publicIPOs={publicIPOs}
              allIPOs={allIPOs}
              liveMeta={liveMeta}
              lastLiveSyncAt={lastLiveSyncAt}
              isSyncingLive={isSyncingLive}
              onForceLiveSync={onForceLiveSync}
              onInspectPublicIPO={handleInspectFromAdmin}
              onJumpToHotfix={handleJumpToHotfix}
              currencyUnit={currencyUnit}
            />
          ) : activeSection !== 'EMERGENCY_OVERRIDE' ? (
            <AdminTab6Analytics
              authToken={session.token}
              role={session.role}
              viewMode={activeSection}
              publicIPOs={publicIPOs}
              liveMeta={liveMeta}
              isSyncingLive={isSyncingLive}
              onForceLiveSync={onForceLiveSync}
              onInspectPublicIPO={handleInspectFromAdmin}
              onOpenLivePages={() => setActiveSection('LIVE_PAGES')}
              onJumpToHotfix={handleJumpToHotfix}
              onOpenIngestModal={() => setIsUploadOpen(true)}
              onJumpToEmergencyOverride={() => setActiveSection('EMERGENCY_OVERRIDE')}
              onAuditAppended={(entry) => appendAuditEntries([entry])}
              onNotify={pushToast}
            />
          ) : (
            /* SINGLE CONSOLIDATED EMERGENCY DATA OVERRIDE SECTION */
            <div className="space-y-4">
              {/* Emergency Banner */}
              <div className="rounded-xl border border-amber-500/40 bg-amber-950/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                      Emergency Data Override &amp; Bug-Fix Desk
                    </h2>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      Use this single consolidated desk only when automated exchange feeds have a data bug or a new DRHP/RHP needs manual onboarding. All edits write to the immutable IST audit trail.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {canIngest && (
                    <button
                      type="button"
                      onClick={() => setIsUploadOpen(true)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                    >
                      <PlusCircle className="h-3.5 w-3.5" />
                      <span>Ingest IPO (Admin)</span>
                    </button>
                  )}
                  {selectedIpo && (
                    <button
                      type="button"
                      onClick={() => setIsPreviewOpen(true)}
                      className="px-3 py-1.5 rounded-lg bg-[#111827] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                    >
                      <Eye className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Preview Card</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Record Selector + Provenance Filter (Only loaded inside Emergency Override) */}
              <div className="rounded-xl border border-slate-800 bg-[#111827] p-3.5 space-y-3">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
                  <div className="relative lg:col-span-5">
                    <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Find IPO by name, ticker, or CIN..."
                      className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="lg:col-span-7 flex items-center gap-2 min-w-0">
                    <label htmlFor="admin-emergency-select" className="text-xs text-slate-400 whitespace-nowrap">
                      Target Record:
                    </label>
                    <select
                      id="admin-emergency-select"
                      value={selectedIpo?.company.cin || ''}
                      onChange={(e) => setSelectedCin(e.target.value)}
                      className="w-full min-w-0 px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                    >
                      {filteredIPOs.map((item) => (
                        <option key={item.company.cin} value={item.company.cin}>
                          [{item.issue.status}] {item.company.name} ({inferProvenanceTag(item)})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#0B0F19] border border-slate-800 overflow-x-auto max-w-full">
                    {(
                      demoSandboxEnabled
                        ? (['ALL', 'RHP_VERIFIED', 'DRHP_FILED', 'DRAFT_AI_PARSED', 'SYNTHETIC_DEMO', 'ARCHIVED'] as const)
                        : (['ALL', 'RHP_VERIFIED', 'DRHP_FILED', 'DRAFT_AI_PARSED', 'ARCHIVED'] as const)
                    ).map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setProvenanceFilter(tag)}
                        className={`px-2 py-1 rounded text-[10.5px] font-mono transition cursor-pointer whitespace-nowrap ${
                          provenanceFilter === tag
                            ? 'bg-amber-500/20 text-amber-300 font-semibold'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {tag === 'ALL'
                          ? `All (${demoSandboxEnabled ? allIPOs.length : allIPOs.length - syntheticDemoCount})`
                          : PROVENANCE_LABELS[tag]}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setDemoSandboxEnabled((prev) => {
                        const next = !prev;
                        if (!next && provenanceFilter === 'SYNTHETIC_DEMO') setProvenanceFilter('ALL');
                        return next;
                      });
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-mono font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                      demoSandboxEnabled
                        ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                        : 'bg-[#0B0F19] border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span>
                      Sandbox: {demoSandboxEnabled ? 'ON' : 'QUARANTINED'} ({syntheticDemoCount})
                    </span>
                  </button>
                </div>
              </div>

              {/* Compact Sub-Tab Switcher inside Emergency Override */}
              <div className="border-b border-slate-800 flex items-center gap-1 overflow-x-auto no-scrollbar">
                {emergencySubTabs.map((t) => {
                  const Icon = t.icon;
                  const active = emergencySubTab === t.key;
                  const editable = canRoleEditTab(session.role, t.key);
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setEmergencySubTab(t.key)}
                      className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'border-amber-400 text-amber-300'
                          : 'border-transparent text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{t.label}</span>
                      {!editable && <span className="text-[10px] font-mono text-slate-500">(RO)</span>}
                    </button>
                  );
                })}
              </div>

              {!selectedIpo ? (
                <div className="rounded-xl border border-slate-800 bg-[#111827] p-8 text-center text-xs text-slate-400">
                  No IPO records match the current filter.
                </div>
              ) : (
                <div>
                  {emergencySubTab === 'INGESTION' && (
                    <AdminTab1Ingestion
                      ipo={selectedIpo}
                      canEdit={canRoleEditTab(session.role, 'INGESTION')}
                      onSaveIPO={handleSaveIPO}
                      onOpenNewIngestModal={() => setIsUploadOpen(true)}
                    />
                  )}
                  {emergencySubTab === 'LIVE_OVERRIDE' && (
                    <AdminTab2LiveOverride
                      ipos={filteredIPOs}
                      selectedIpo={selectedIpo}
                      onSelectIpo={(item) => setSelectedCin(item.company.cin)}
                      canEdit={canRoleEditTab(session.role, 'LIVE_OVERRIDE')}
                      onSaveIPO={handleSaveIPO}
                    />
                  )}
                  {emergencySubTab === 'LIFECYCLE' && (
                    <AdminTab3Lifecycle
                      ipo={selectedIpo}
                      canEdit={canRoleEditTab(session.role, 'LIFECYCLE')}
                      onSaveIPO={handleSaveIPO}
                    />
                  )}
                  {emergencySubTab === 'FINANCIALS' && (
                    <AdminTab4Financials
                      ipo={selectedIpo}
                      canEdit={canRoleEditTab(session.role, 'FINANCIALS')}
                      operatorName={session.operatorName}
                      onSaveIPO={handleSaveIPO}
                    />
                  )}
                  {emergencySubTab === 'COMPLIANCE' && (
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
          )}
        </main>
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

      {/* Admin-Only Ingest New IPO Modal (Strictly isolated inside Admin Panel) */}
      {isUploadOpen && canIngest && (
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
              setActiveSection('EMERGENCY_OVERRIDE');
              setEmergencySubTab('INGESTION');
              pushToast({
                tone: 'success',
                title: `Draft ingested: ${tagged.company.name}`,
                detail: 'Tagged DRAFT_AI_PARSED — review & approve inside Emergency Data Override.',
              });
            }}
          />
        </Suspense>
      )}

      {/* Admin Toast Stack */}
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
