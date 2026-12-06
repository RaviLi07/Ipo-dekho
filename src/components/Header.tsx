import React, { useState, lazy, Suspense } from 'react';
import {
  FileSpreadsheet,
  ArrowLeft,
  Sun,
  Moon,
  Share2,
  ShieldCheck,
  RefreshCw,
  PlusCircle,
  Bell,
  BellRing,
  Lock,
} from 'lucide-react';
import { IPORecord } from '../types/ipo';
import { canRoleIngestIPO } from '../types/admin';
import { IPOSearchBar } from './IPOSearchBar';
import { useTheme } from '../context/ThemeContext';
import { usePriceAlerts } from '../context/PriceAlertContext';
import { useAdmin } from '../context/AdminContext';

const UploadIPOModal = lazy(() =>
  import('./UploadIPOModal').then((m) => ({ default: m.UploadIPOModal }))
);
const ShareIPOModal = lazy(() =>
  import('./ShareIPOModal').then((m) => ({ default: m.ShareIPOModal }))
);
const AllotmentCheckerModal = lazy(() =>
  import('./AllotmentCheckerModal').then((m) => ({ default: m.AllotmentCheckerModal }))
);

interface HeaderProps {
  selectedIPO: IPORecord | null;
  allIPOs: IPORecord[];
  onSelectIPO: (ipo: IPORecord | null) => void;
  currencyUnit: 'CR' | 'LAKH';
  setCurrencyUnit: (unit: 'CR' | 'LAKH') => void;
  onIPOUploaded?: (newIpo: IPORecord) => void;
  onSyncCompleted?: (syncedData?: IPORecord[], syncedAt?: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  selectedIPO,
  allIPOs,
  onSelectIPO,
  currencyUnit,
  setCurrencyUnit,
  onIPOUploaded,
  onSyncCompleted,
}) => {
  const { theme, toggleTheme, isDark } = useTheme();
  const { activeAlerts, unreadTriggeredCount, openAlertModal } = usePriceAlerts();
  const { session, isAuthenticated, openAdminConsole } = useAdmin();
  const canIngest = isAuthenticated && canRoleIngestIPO(session?.role);
  const [downloading, setDownloading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncToast, setSyncToast] = useState<string | null>(null);

  // Modals state
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isAllotmentOpen, setIsAllotmentOpen] = useState(false);

  const handleExportExcel = async () => {
    if (!selectedIPO) return;
    setDownloading(true);
    try {
      const { generateExcelWorkbook } = await import('../services/excelExport');
      const blob = await generateExcelWorkbook(selectedIPO);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${selectedIPO.company.name.replace(/\s+/g, '_')}_Financial_Model.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to generate Excel workbook:', err);
    } finally {
      setDownloading(false);
    }
  };

  const handleLiveSync = async () => {
    setSyncing(true);
    setSyncToast(null);
    try {
      const res = await fetch('/api/v1/sync/exchanges', {
        method: 'POST',
      });
      const data = await res.json();
      if (data.success) {
        setSyncToast(data.message || 'Live synchronization with NSE/BSE & Grey Market complete!');
        if (onSyncCompleted) onSyncCompleted(data.data, data.syncTimestamp);
        setTimeout(() => setSyncToast(null), 4000);
      }
    } catch (err) {
      console.error('Sync failed:', err);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <>
      <header
        className={`border-b sticky top-0 z-40 px-4 lg:px-6 py-3 transition backdrop-blur-md ${
          isDark ? 'border-[#384358] bg-[#161E2F]/92' : 'border-[#E9DCD6] bg-white/92 shadow-xs'
        }`}
      >
        <div className="w-full flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 lg:gap-6">
          {/* Left: Branding & Directory Nav (Compact 3-tier stacked lockup) */}
          <div className="flex items-center gap-3 shrink-0">
            {selectedIPO && (
              <button
                onClick={() => onSelectIPO(null)}
                className={`p-1.5 rounded-md transition flex items-center gap-1 text-xs shrink-0 ${
                  isDark ? 'hover:bg-[#242F49] text-slate-300 hover:text-[#FFA586]' : 'hover:bg-[#FAF1EC] text-[#384358] hover:text-[#B51A2B]'
                }`}
                title="Return to IPO Directory"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Directory</span>
              </button>
            )}

            <div
              onClick={() => onSelectIPO(null)}
              className="flex items-center gap-3 cursor-pointer group"
            >
              <div className="bg-gradient-to-br from-[#FFA586] via-[#B51A2B] to-[#541A2E] w-9 h-9 rounded-xl flex items-center justify-center text-white font-display font-extrabold text-sm tracking-tight shadow-md shadow-[#B51A2B]/30 shrink-0 group-hover:scale-105 transition">
                IN
              </div>
              <div className="min-w-0 flex flex-col items-start gap-1.5">
                <div className="flex items-center gap-2">
                  <span
                    className={`text-base font-extrabold tracking-tight font-display leading-tight ${
                      isDark ? 'text-white' : 'text-[#161E2F]'
                    }`}
                  >
                    IPO Dekho
                  </span>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded font-mono font-medium tracking-wide border leading-snug ${
                      isDark
                        ? 'bg-[#541A2E]/80 text-[#FFA586] border-[#B51A2B]/60'
                        : 'bg-[#FFF0EA] text-[#541A2E] border-[#FFA586]/70'
                    }`}
                  >
                    RESEARCH &amp; GMP
                  </span>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 text-[10px] px-2.5 py-0.5 rounded-full border font-mono font-semibold uppercase tracking-wide leading-snug ${
                    isDark
                      ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  LIVE
                </span>
                <p
                  className={`text-[11px] font-sans leading-[1.45] max-w-[215px] ${
                    isDark ? 'text-slate-300/75' : 'text-[#384358]'
                  }`}
                >
                  Automated NSE / BSE Primary Market Registry &amp; Live Tracking Desk
                </p>
              </div>
            </div>
          </div>

          {/* Center: Full-Flex Global Search Bar + Screener Row */}
          <div className="w-full lg:flex-1 min-w-0">
            <IPOSearchBar
              ipos={allIPOs}
              onSelectIPO={onSelectIPO}
              onStockFetched={onIPOUploaded}
              variant="header"
              showQuickPills={true}
            />
          </div>

          {/* Right: 2-Row Stacked Tool Actions & Toggles */}
          <div className="flex flex-col items-start gap-2.5 shrink-0 w-full lg:w-auto">
            {/* Row 1: Primary Data & Action Controls */}
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Live Sync Action */}
              <button
                onClick={handleLiveSync}
                disabled={syncing}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-mono font-medium border transition ${
                  isDark
                    ? 'bg-[#242F49] hover:bg-[#384358] border-[#384358] text-slate-100'
                    : 'bg-[#FBF7F5] hover:bg-[#F3E7E2] border-[#E4D5CE] text-[#161E2F]'
                }`}
                title="Automated live sync with official NSE, BSE, SEBI and IPO Premium feeds"
              >
                <RefreshCw className={`h-3.5 w-3.5 text-[#FFA586] ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? 'Syncing...' : 'Auto Sync'}</span>
              </button>

              {/* Ingest / Upload IPO Action (RBAC protected: Super Admin & Research Analyst only) */}
              {canIngest && (
                <button
                  onClick={() => setIsUploadOpen(true)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    isDark
                      ? 'bg-[#541A2E]/75 hover:bg-[#B51A2B] border-[#B51A2B]/70 text-[#FFA586] hover:text-white'
                      : 'bg-[#FFF0EA] hover:bg-[#B51A2B] border-[#FFA586] text-[#B51A2B] hover:text-white'
                  }`}
                  title="Ingest new upcoming or recent IPO prospectus (Authorized Analysts & Super Admin)"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span>+ Ingest IPO</span>
                </button>
              )}

              {/* Check Allotment Modal Trigger */}
              <button
                onClick={() => setIsAllotmentOpen(true)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  isDark
                    ? 'bg-[#242F49] hover:bg-[#384358] border-[#384358] text-emerald-300'
                    : 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-700'
                }`}
                title="Check Allotment Status across all registrars (Link Intime, KFintech, Bigshare)"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                <span>Allotment</span>
              </button>

              {/* Price Alerts Manager Trigger */}
              <button
                onClick={() =>
                  openAlertModal(
                    selectedIPO && selectedIPO.issue.status === 'LISTED' ? selectedIPO : null,
                    unreadTriggeredCount > 0 || activeAlerts.length > 0 ? 'MANAGE' : 'CREATE'
                  )
                }
                className={`relative flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  unreadTriggeredCount > 0
                    ? isDark
                      ? 'bg-amber-950/70 hover:bg-amber-900/70 border-amber-600 text-amber-300'
                      : 'bg-amber-50 hover:bg-amber-100 border-amber-400 text-amber-800'
                    : isDark
                    ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                }`}
                title="Set and manage target entry/exit price alerts for listed IPOs"
              >
                {unreadTriggeredCount > 0 ? (
                  <BellRing className="h-3.5 w-3.5 text-amber-500 animate-pulse" />
                ) : (
                  <Bell className="h-3.5 w-3.5 text-amber-500" />
                )}
                <span>Alerts</span>
                {(unreadTriggeredCount > 0 || activeAlerts.length > 0) && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                      unreadTriggeredCount > 0
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-[#B51A2B] text-white'
                    }`}
                  >
                    {unreadTriggeredCount > 0 ? unreadTriggeredCount : activeAlerts.length}
                  </span>
                )}
              </button>

              {/* Share IPO Action (active if an IPO is currently opened) */}
              {selectedIPO && (
                <button
                  onClick={() => setIsShareOpen(true)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    isDark
                      ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                      : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
                  }`}
                  title="Share formatted executive research brief via WhatsApp, Telegram, or Link"
                >
                  <Share2 className="h-3.5 w-3.5 text-blue-400" />
                  <span className="hidden sm:inline">Share</span>
                </button>
              )}
            </div>

            {/* Row 2: Display Preferences, Theme & Admin Ops */}
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Unit Toggle */}
              <div
                className={`flex border rounded-md p-0.5 text-xs transition ${
                  isDark ? 'bg-[#242F49] border-[#384358]' : 'bg-[#F6EEEA] border-[#E4D5CE]'
                }`}
              >
                <button
                  onClick={() => setCurrencyUnit('CR')}
                  className={`px-2.5 py-1 rounded font-mono font-medium transition text-[11px] ${
                    currencyUnit === 'CR'
                      ? 'bg-[#B51A2B] text-white shadow-xs'
                      : isDark
                      ? 'text-slate-300 hover:text-white'
                      : 'text-[#384358] hover:text-[#161E2F]'
                  }`}
                >
                  ₹ Cr
                </button>
                <button
                  onClick={() => setCurrencyUnit('LAKH')}
                  className={`px-2.5 py-1 rounded font-mono font-medium transition text-[11px] ${
                    currencyUnit === 'LAKH'
                      ? 'bg-[#B51A2B] text-white shadow-xs'
                      : isDark
                      ? 'text-slate-300 hover:text-white'
                      : 'text-[#384358] hover:text-[#161E2F]'
                  }`}
                >
                  ₹ Lakh
                </button>
              </div>

              {/* Theme Toggle (Light / Dark mode) */}
              <button
                onClick={toggleTheme}
                className={`p-2 rounded-lg border transition flex items-center justify-center ${
                  isDark
                    ? 'bg-[#242F49] border-[#384358] text-[#FFA586] hover:bg-[#384358] hover:text-white'
                    : 'bg-[#F6EEEA] border-[#E4D5CE] text-[#541A2E] hover:bg-[#EEDFD9] hover:text-[#B51A2B] shadow-xs'
                }`}
                title={`Switch to ${isDark ? 'Light' : 'Dark'} Mode`}
                aria-label="Toggle theme"
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              {/* Subtle Admin Ops Console Lock Trigger */}
              <button
                onClick={openAdminConsole}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono font-medium transition ${
                  isAuthenticated
                    ? isDark
                      ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300 hover:bg-emerald-900/60'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                    : isDark
                    ? 'bg-[#161E2F] border-[#384358] text-slate-300 hover:border-slate-500 hover:text-white'
                    : 'bg-[#FBF7F5] border-[#E4D5CE] text-[#384358] hover:border-[#B51A2B]/50 hover:text-[#161E2F]'
                }`}
                title={
                  isAuthenticated
                    ? `Open Admin Operations Console (${session?.operatorName})`
                    : 'Open Admin Operations Console (/admin)'
                }
                aria-label="Admin Ops Console"
              >
                <Lock className={`h-3.5 w-3.5 ${isAuthenticated ? 'text-emerald-400' : 'opacity-80'}`} />
                <span>Admin Ops</span>
              </button>

              {/* Excel Export Button */}
              {selectedIPO && (
                <button
                  onClick={handleExportExcel}
                  disabled={downloading}
                  className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold shadow-xs transition disabled:opacity-50"
                  title="Download full multi-sheet financial model with Excel formulas"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">{downloading ? 'Building...' : '.xlsx'}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Sync Toast Notification */}
        {syncToast && (
          <div className="mt-2 py-1 px-3 rounded-md bg-blue-600/20 border border-blue-500/40 text-blue-400 text-xs font-mono flex items-center justify-between animate-in fade-in">
            <span>✓ {syncToast}</span>
            <button onClick={() => setSyncToast(null)} className="text-slate-400 hover:text-white">
              ✕
            </button>
          </div>
        )}
      </header>

      {/* Modals (Lazy-loaded only when opened for fast initial load) */}
      {isUploadOpen && canIngest && (
        <Suspense fallback={null}>
          <UploadIPOModal
            isOpen={isUploadOpen}
            onClose={() => setIsUploadOpen(false)}
            authToken={session?.token}
            onIPOUploaded={(newIpo) => {
              if (onIPOUploaded) onIPOUploaded(newIpo);
              onSelectIPO(newIpo);
            }}
          />
        </Suspense>
      )}

      {isShareOpen && selectedIPO && (
        <Suspense fallback={null}>
          <ShareIPOModal
            isOpen={isShareOpen}
            onClose={() => setIsShareOpen(false)}
            ipo={selectedIPO}
          />
        </Suspense>
      )}

      {isAllotmentOpen && (
        <Suspense fallback={null}>
          <AllotmentCheckerModal
            isOpen={isAllotmentOpen}
            onClose={() => setIsAllotmentOpen(false)}
            ipos={allIPOs}
            initialSelectedCin={selectedIPO?.company.cin}
          />
        </Suspense>
      )}
    </>
  );
};
