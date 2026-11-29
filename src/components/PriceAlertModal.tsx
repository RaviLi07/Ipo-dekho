import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Bell,
  BellRing,
  Target,
  TrendingUp,
  TrendingDown,
  Trash2,
  RotateCcw,
  Volume2,
  VolumeX,
  CheckCircle2,
  ArrowUpRight,
  AlertTriangle,
  Plus,
} from 'lucide-react';
import { IPORecord } from '../types/ipo';
import { useTheme } from '../context/ThemeContext';
import { usePriceAlerts } from '../context/PriceAlertContext';
import { PriceAlertCondition, PriceAlertType } from '../types/priceAlert';

interface PriceAlertModalProps {
  allIPOs: IPORecord[];
  onSelectIPO: (ipo: IPORecord) => void;
}

export const PriceAlertModal: React.FC<PriceAlertModalProps> = ({
  allIPOs,
  onSelectIPO,
}) => {
  const { isDark } = useTheme();
  const {
    alerts,
    activeAlerts,
    triggeredAlerts,
    unreadTriggeredCount,
    soundEnabled,
    browserNotificationsEnabled,
    notificationPermission,
    isModalOpen,
    modalInitialIPO,
    modalDefaultTab,
    setSoundEnabled,
    toggleBrowserNotifications,
    closeAlertModal,
    addAlert,
    removeAlert,
    rearmAlert,
    acknowledgeAll,
    clearTriggeredAlerts,
  } = usePriceAlerts();

  const listedIPOs = useMemo(
    () => allIPOs.filter((i) => i.issue.status === 'LISTED' && i.liveQuote && i.liveQuote.cmp > 0),
    [allIPOs]
  );

  const [activeTab, setActiveTab] = useState<'CREATE' | 'MANAGE'>('CREATE');
  const [selectedCin, setSelectedCin] = useState<string>('');
  const [alertType, setAlertType] = useState<PriceAlertType>('ENTRY');
  const [condition, setCondition] = useState<PriceAlertCondition>('BELOW_OR_EQUAL');
  const [targetPriceInput, setTargetPriceInput] = useState<string>('');
  const [noteInput, setNoteInput] = useState<string>('');
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const selectedStock = useMemo(() => {
    if (!selectedCin) return listedIPOs[0] || null;
    return listedIPOs.find((i) => i.company.cin === selectedCin) || listedIPOs[0] || null;
  }, [listedIPOs, selectedCin]);

  // Sync modal defaults whenever opened
  useEffect(() => {
    if (!isModalOpen) return;
    setFeedbackMsg(null);
    setNoteInput('');

    const targetStock =
      modalInitialIPO && modalInitialIPO.issue.status === 'LISTED' && modalInitialIPO.liveQuote
        ? modalInitialIPO
        : listedIPOs[0] || null;

    if (targetStock) {
      setSelectedCin(targetStock.company.cin);
      const cmp = targetStock.liveQuote?.cmp || 0;
      const defaultTarget = cmp > 0 ? (cmp * 0.95).toFixed(2) : '';
      setAlertType('ENTRY');
      setCondition('BELOW_OR_EQUAL');
      setTargetPriceInput(defaultTarget);
    }

    if (modalDefaultTab === 'MANAGE' && alerts.length > 0) {
      setActiveTab('MANAGE');
    } else if (modalInitialIPO && modalInitialIPO.issue.status === 'LISTED') {
      setActiveTab('CREATE');
    } else {
      setActiveTab(alerts.length > 0 ? 'MANAGE' : 'CREATE');
    }
  }, [isModalOpen, modalInitialIPO, modalDefaultTab]);

  // Update suggested price & condition when user switches stock or alert type
  const handleSelectStockChange = (newCin: string) => {
    setSelectedCin(newCin);
    setFeedbackMsg(null);
    const stock = listedIPOs.find((i) => i.company.cin === newCin);
    if (stock?.liveQuote?.cmp) {
      const multiplier = alertType === 'ENTRY' ? 0.95 : 1.1;
      setTargetPriceInput((stock.liveQuote.cmp * multiplier).toFixed(2));
      setCondition(alertType === 'ENTRY' ? 'BELOW_OR_EQUAL' : 'ABOVE_OR_EQUAL');
    }
  };

  const handleAlertTypeChange = (nextType: PriceAlertType) => {
    setAlertType(nextType);
    setFeedbackMsg(null);
    const cmp = selectedStock?.liveQuote?.cmp || 0;
    if (nextType === 'ENTRY') {
      setCondition('BELOW_OR_EQUAL');
      if (cmp > 0) setTargetPriceInput((cmp * 0.95).toFixed(2));
    } else {
      setCondition('ABOVE_OR_EQUAL');
      if (cmp > 0) setTargetPriceInput((cmp * 1.1).toFixed(2));
    }
  };

  const applyPreset = (pctOffset: number) => {
    const cmp = selectedStock?.liveQuote?.cmp || 0;
    if (cmp <= 0) return;
    const price = Number((cmp * (1 + pctOffset / 100)).toFixed(2));
    setTargetPriceInput(price.toFixed(2));
    setCondition(pctOffset < 0 ? 'BELOW_OR_EQUAL' : 'ABOVE_OR_EQUAL');
    setFeedbackMsg(null);
  };

  const applyIpoPricePreset = () => {
    const issuePrice = selectedStock?.issue.priceBandHigh || 0;
    const cmp = selectedStock?.liveQuote?.cmp || 0;
    if (issuePrice <= 0) return;
    setTargetPriceInput(issuePrice.toFixed(2));
    setCondition(issuePrice <= cmp ? 'BELOW_OR_EQUAL' : 'ABOVE_OR_EQUAL');
    setFeedbackMsg(null);
  };

  if (!isModalOpen) return null;

  const cmp = selectedStock?.liveQuote?.cmp || 0;
  const parsedTarget = Number(targetPriceInput);
  const isValidTarget = Number.isFinite(parsedTarget) && parsedTarget > 0;
  const pctDiffFromCmp = cmp > 0 && isValidTarget ? ((parsedTarget - cmp) / cmp) * 100 : 0;
  const wouldTriggerImmediately =
    isValidTarget &&
    cmp > 0 &&
    ((condition === 'ABOVE_OR_EQUAL' && cmp >= parsedTarget) ||
      (condition === 'BELOW_OR_EQUAL' && cmp <= parsedTarget));

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStock || !selectedStock.liveQuote) {
      setFeedbackMsg({ type: 'error', text: 'Select a listed NSE/BSE stock first.' });
      return;
    }
    if (!isValidTarget || parsedTarget > 1_000_000) {
      setFeedbackMsg({ type: 'error', text: 'Enter a valid target price in ₹.' });
      return;
    }

    const created = addAlert({
      cin: selectedStock.company.cin,
      companyName: selectedStock.company.name,
      ticker: selectedStock.company.ticker || selectedStock.company.name.slice(0, 8).toUpperCase(),
      exchangeName: selectedStock.liveQuote.exchangeName || 'NSE',
      alertType,
      condition,
      targetPrice: parsedTarget,
      createdPrice: selectedStock.liveQuote.cmp,
      note: noteInput,
    });

    setNoteInput('');
    setFeedbackMsg({
      type: 'success',
      text:
        created.status === 'TRIGGERED'
          ? `${created.alertType} alert for ${created.ticker} triggered immediately at ₹${created.triggeredPrice?.toFixed(2)}!`
          : `${created.alertType === 'ENTRY' ? 'Entry' : 'Exit'} alert armed for ${created.ticker} at ₹${created.targetPrice.toFixed(2)}.`,
    });
  };

  const handleOpenStock = (cin: string) => {
    const found = allIPOs.find((i) => i.company.cin.toUpperCase() === cin.toUpperCase());
    if (found) {
      onSelectIPO(found);
      closeAlertModal();
    }
  };

  const getLiveCmpForCin = (cin: string): number | null => {
    const found = allIPOs.find((i) => i.company.cin.toUpperCase() === cin.toUpperCase());
    return found?.liveQuote?.cmp ?? null;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in"
      onClick={closeAlertModal}
    >
      <div
        className={`w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh] ${
          isDark
            ? 'bg-slate-900 border-slate-800 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`px-5 py-4 border-b flex items-center justify-between gap-3 ${
            isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-500">
              <BellRing className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-tight flex items-center gap-2">
                <span>Listed IPO Price Alerts</span>
                {activeAlerts.length > 0 && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-500 border border-blue-500/30">
                    {activeAlerts.length} Watching
                  </span>
                )}
              </h2>
              <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Auto-monitored against live NSE / BSE exchange prices every 30s
              </p>
            </div>
          </div>

          <button
            onClick={closeAlertModal}
            className={`p-1.5 rounded-lg transition ${
              isDark ? 'hover:bg-slate-800 text-slate-400 hover:text-white' : 'hover:bg-slate-200 text-slate-500 hover:text-slate-900'
            }`}
            aria-label="Close price alert modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs & Notification Controls */}
        <div
          className={`px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 ${
            isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('CREATE')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                activeTab === 'CREATE'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : isDark
                  ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Set Price Alert</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('MANAGE')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                activeTab === 'MANAGE'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : isDark
                  ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Bell className="h-3.5 w-3.5" />
              <span>My Alerts ({alerts.length})</span>
              {unreadTriggeredCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold bg-amber-500 text-slate-950">
                  {unreadTriggeredCount}
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={`p-1.5 rounded-lg border text-[11px] font-mono flex items-center gap-1 transition ${
                soundEnabled
                  ? isDark
                    ? 'bg-emerald-950/40 border-emerald-800 text-emerald-300'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : isDark
                  ? 'bg-slate-800 border-slate-700 text-slate-400'
                  : 'bg-slate-100 border-slate-300 text-slate-500'
              }`}
              title={soundEnabled ? 'Mute alert chime' : 'Enable alert chime'}
            >
              {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            </button>

            {notificationPermission !== 'unsupported' && (
              <button
                type="button"
                onClick={() => void toggleBrowserNotifications()}
                className={`px-2 py-1.5 rounded-lg border text-[11px] font-mono flex items-center gap-1 transition ${
                  browserNotificationsEnabled && notificationPermission === 'granted'
                    ? isDark
                      ? 'bg-blue-950/50 border-blue-800 text-blue-300'
                      : 'bg-blue-50 border-blue-200 text-blue-700'
                    : isDark
                    ? 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
                    : 'bg-slate-100 border-slate-300 text-slate-600 hover:text-slate-900'
                }`}
                title="Enable desktop/browser notifications when price targets trigger"
              >
                <Bell className="h-3 w-3" />
                <span>
                  {notificationPermission === 'denied'
                    ? 'Browser Blocked'
                    : browserNotificationsEnabled && notificationPermission === 'granted'
                    ? 'Desktop Push: On'
                    : 'Desktop Push'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {activeTab === 'CREATE' ? (
            <form onSubmit={handleCreateSubmit} className="space-y-4">
              {/* Stock Selector */}
              <div>
                <label className={`block text-[11px] font-mono uppercase tracking-wider font-semibold mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  Listed IPO / Equity (NSE / BSE)
                </label>
                <select
                  value={selectedStock?.company.cin || ''}
                  onChange={(e) => handleSelectStockChange(e.target.value)}
                  className={`w-full px-3 py-2.5 rounded-lg border text-xs font-medium outline-none focus:ring-2 focus:ring-blue-500/40 ${
                    isDark
                      ? 'bg-slate-950 border-slate-700 text-white'
                      : 'bg-white border-slate-300 text-slate-900'
                  }`}
                >
                  {listedIPOs.map((stock) => (
                    <option key={stock.company.cin} value={stock.company.cin}>
                      {stock.company.name} ({stock.company.ticker}) — ₹{stock.liveQuote?.cmp.toFixed(2)} ({stock.liveQuote?.exchangeName || 'NSE'})
                    </option>
                  ))}
                </select>

                {selectedStock?.liveQuote && (
                  <div
                    className={`mt-2 px-3 py-2 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-xs font-mono ${
                      isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>
                        Live {selectedStock.liveQuote.exchangeName || 'NSE'}:
                      </span>
                      <span className="font-bold text-sm tabular-nums">
                        ₹{selectedStock.liveQuote.cmp.toFixed(2)}
                      </span>
                      <span
                        className={`text-[11px] font-semibold tabular-nums ${
                          selectedStock.liveQuote.change >= 0 ? 'text-emerald-500' : 'text-rose-500'
                        }`}
                      >
                        ({selectedStock.liveQuote.change >= 0 ? '+' : ''}
                        {selectedStock.liveQuote.changePct.toFixed(2)}%)
                      </span>
                    </div>
                    {selectedStock.issue.priceBandHigh > 0 && (
                      <span className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        IPO Issue: ₹{selectedStock.issue.priceBandHigh.toFixed(2)}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Entry vs Exit Selector */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleAlertTypeChange('ENTRY')}
                  className={`p-3 rounded-xl border text-left transition ${
                    alertType === 'ENTRY'
                      ? isDark
                        ? 'bg-emerald-950/50 border-emerald-600 text-emerald-300'
                        : 'bg-emerald-50 border-emerald-500 text-emerald-800'
                      : isDark
                      ? 'bg-slate-950/40 border-slate-800 text-slate-400 hover:border-slate-700'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <TrendingDown className="h-3.5 w-3.5 text-emerald-500" />
                    <span>Target Entry Price</span>
                  </div>
                  <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Accumulate on pullback or breakout
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => handleAlertTypeChange('EXIT')}
                  className={`p-3 rounded-xl border text-left transition ${
                    alertType === 'EXIT'
                      ? isDark
                        ? 'bg-amber-950/50 border-amber-500 text-amber-300'
                        : 'bg-amber-50 border-amber-500 text-amber-800'
                      : isDark
                      ? 'bg-slate-950/40 border-slate-800 text-slate-400 hover:border-slate-700'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <TrendingUp className="h-3.5 w-3.5 text-amber-500" />
                    <span>Target Exit Price</span>
                  </div>
                  <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Book listing profit or stop-loss trigger
                  </p>
                </button>
              </div>

              {/* Trigger Condition & Target Price */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={`block text-[11px] font-mono uppercase tracking-wider font-semibold mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    Trigger Condition
                  </label>
                  <select
                    value={condition}
                    onChange={(e) => setCondition(e.target.value as PriceAlertCondition)}
                    className={`w-full px-3 py-2.5 rounded-lg border text-xs font-medium outline-none focus:ring-2 focus:ring-blue-500/40 ${
                      isDark
                        ? 'bg-slate-950 border-slate-700 text-white'
                        : 'bg-white border-slate-300 text-slate-900'
                    }`}
                  >
                    <option value="BELOW_OR_EQUAL">Price drops to or below (≤)</option>
                    <option value="ABOVE_OR_EQUAL">Price rises to or above (≥)</option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className={`text-[11px] font-mono uppercase tracking-wider font-semibold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      Target Price (₹)
                    </label>
                    {isValidTarget && cmp > 0 && (
                      <span
                        className={`text-[11px] font-mono font-bold tabular-nums ${
                          pctDiffFromCmp >= 0 ? 'text-emerald-500' : 'text-rose-500'
                        }`}
                      >
                        {pctDiffFromCmp >= 0 ? '+' : ''}
                        {pctDiffFromCmp.toFixed(2)}% vs CMP
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <span className={`absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      ₹
                    </span>
                    <input
                      type="number"
                      step="0.05"
                      min="0.05"
                      required
                      value={targetPriceInput}
                      onChange={(e) => {
                        setTargetPriceInput(e.target.value);
                        setFeedbackMsg(null);
                      }}
                      placeholder="0.00"
                      className={`w-full pl-7 pr-3 py-2.5 rounded-lg border text-sm font-mono font-bold tabular-nums outline-none focus:ring-2 focus:ring-blue-500/40 ${
                        isDark
                          ? 'bg-slate-950 border-slate-700 text-white'
                          : 'bg-white border-slate-300 text-slate-900'
                      }`}
                    />
                  </div>
                </div>
              </div>

              {/* Quick Percentage Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`text-[10px] font-mono uppercase mr-1 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                  Quick Set:
                </span>
                {[-10, -5, -2, 5, 10, 20].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => applyPreset(pct)}
                    className={`px-2 py-1 rounded text-[11px] font-mono font-semibold border transition ${
                      isDark
                        ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
                        : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                    }`}
                  >
                    {pct > 0 ? `+${pct}%` : `${pct}%`}
                  </button>
                ))}
                {selectedStock && selectedStock.issue.priceBandHigh > 0 && (
                  <button
                    type="button"
                    onClick={applyIpoPricePreset}
                    className={`px-2 py-1 rounded text-[11px] font-mono font-semibold border transition ${
                      isDark
                        ? 'bg-blue-950/60 hover:bg-blue-900/60 border-blue-800 text-blue-300'
                        : 'bg-blue-50 hover:bg-blue-100 border-blue-200 text-blue-700'
                    }`}
                  >
                    IPO Price (₹{selectedStock.issue.priceBandHigh})
                  </button>
                )}
              </div>

              {/* Optional Strategy Note */}
              <div>
                <label className={`block text-[11px] font-mono uppercase tracking-wider font-semibold mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  Alert Note (Optional)
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder={
                    alertType === 'ENTRY'
                      ? 'e.g. Accumulate 1st tranche near 5% pullback'
                      : 'e.g. Book 50% listing gains above resistance'
                  }
                  className={`w-full px-3 py-2 rounded-lg border text-xs outline-none focus:ring-2 focus:ring-blue-500/40 ${
                    isDark
                      ? 'bg-slate-950 border-slate-700 text-white placeholder:text-slate-600'
                      : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                  }`}
                />
              </div>

              {wouldTriggerImmediately && (
                <div
                  className={`p-2.5 rounded-lg border text-xs flex items-start gap-2 ${
                    isDark
                      ? 'bg-amber-950/40 border-amber-800/70 text-amber-300'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
                >
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
                  <span>
                    Live CMP (₹{cmp.toFixed(2)}) already satisfies this condition — creating this alert will trigger a prompt immediately.
                  </span>
                </div>
              )}

              {feedbackMsg && (
                <div
                  className={`p-2.5 rounded-lg border text-xs flex items-center gap-2 ${
                    feedbackMsg.type === 'success'
                      ? isDark
                        ? 'bg-emerald-950/50 border-emerald-800 text-emerald-300'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : isDark
                      ? 'bg-rose-950/50 border-rose-800 text-rose-300'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{feedbackMsg.text}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={closeAlertModal}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold border transition ${
                    isDark
                      ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                      : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white shadow-sm flex items-center gap-1.5 transition"
                >
                  <Target className="h-3.5 w-3.5" />
                  <span>Save {alertType === 'ENTRY' ? 'Entry' : 'Exit'} Price Alert</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {alerts.length === 0 ? (
                <div
                  className={`py-10 px-6 text-center rounded-xl border border-dashed ${
                    isDark ? 'border-slate-800 text-slate-400' : 'border-slate-300 text-slate-500'
                  }`}
                >
                  <Bell className="h-8 w-8 mx-auto mb-2 opacity-40" />
                  <p className="text-sm font-semibold">No price alerts configured yet</p>
                  <p className="text-xs mt-1">
                    Set target entry or exit levels on any listed NSE/BSE stock to get instant prompts.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('CREATE')}
                    className="mt-4 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition"
                  >
                    + Create First Alert
                  </button>
                </div>
              ) : (
                <>
                  {/* Triggered Alerts Section */}
                  {triggeredAlerts.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-mono uppercase tracking-wider font-bold text-amber-500 flex items-center gap-1.5">
                          <BellRing className="h-3.5 w-3.5" />
                          Triggered Targets ({triggeredAlerts.length})
                        </span>
                        <div className="flex items-center gap-2 text-[11px] font-mono">
                          {unreadTriggeredCount > 0 && (
                            <button
                              type="button"
                              onClick={acknowledgeAll}
                              className="text-blue-500 hover:underline"
                            >
                              Mark Read
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={clearTriggeredAlerts}
                            className="text-rose-500 hover:underline"
                          >
                            Clear Hit
                          </button>
                        </div>
                      </div>

                      {triggeredAlerts.map((alert) => (
                        <div
                          key={alert.id}
                          className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                            isDark
                              ? 'bg-amber-950/25 border-amber-700/60'
                              : 'bg-amber-50/80 border-amber-300'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                                  alert.alertType === 'ENTRY'
                                    ? 'bg-emerald-500/20 text-emerald-500'
                                    : 'bg-amber-500/20 text-amber-500'
                                }`}
                              >
                                {alert.alertType} HIT
                              </span>
                              <span className="text-xs font-bold">{alert.companyName}</span>
                              <span className={`text-[10px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                ({alert.exchangeName}: {alert.ticker})
                              </span>
                            </div>
                            <p className="text-xs font-mono tabular-nums">
                              Target {alert.condition === 'ABOVE_OR_EQUAL' ? '≥' : '≤'}{' '}
                              <strong>₹{alert.targetPrice.toFixed(2)}</strong> • Triggered at{' '}
                              <strong className="text-emerald-500">
                                ₹{(alert.triggeredPrice ?? alert.targetPrice).toFixed(2)}
                              </strong>
                            </p>
                            {alert.note && (
                              <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                                Note: {alert.note}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleOpenStock(alert.cin)}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1 transition"
                            >
                              <span>Open</span>
                              <ArrowUpRight className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => rearmAlert(alert.id)}
                              className={`p-1.5 rounded-lg border transition ${
                                isDark
                                  ? 'border-slate-700 hover:bg-slate-800 text-slate-300'
                                  : 'border-slate-300 hover:bg-white text-slate-600'
                              }`}
                              title="Re-arm alert"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeAlert(alert.id)}
                              className={`p-1.5 rounded-lg border transition ${
                                isDark
                                  ? 'border-slate-700 hover:bg-rose-950/60 text-slate-400 hover:text-rose-400'
                                  : 'border-slate-300 hover:bg-rose-50 text-slate-500 hover:text-rose-600'
                              }`}
                              title="Delete alert"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Active Watching Alerts Section */}
                  {activeAlerts.length > 0 && (
                    <div className="space-y-2">
                      <span className={`text-[11px] font-mono uppercase tracking-wider font-bold block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        Active Price Watchlist ({activeAlerts.length})
                      </span>

                      {activeAlerts.map((alert) => {
                        const liveCmp = getLiveCmpForCin(alert.cin);
                        const awayPct =
                          liveCmp && liveCmp > 0
                            ? ((alert.targetPrice - liveCmp) / liveCmp) * 100
                            : null;

                        return (
                          <div
                            key={alert.id}
                            className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                              isDark
                                ? 'bg-slate-950/60 border-slate-800'
                                : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                                    alert.alertType === 'ENTRY'
                                      ? isDark
                                        ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800'
                                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : isDark
                                      ? 'bg-amber-950/60 text-amber-300 border-amber-800'
                                      : 'bg-amber-50 text-amber-700 border-amber-200'
                                  }`}
                                >
                                  {alert.alertType}
                                </span>
                                <span className="text-xs font-bold">{alert.companyName}</span>
                                <span className={`text-[10px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                  ({alert.exchangeName}: {alert.ticker})
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                                <span>
                                  Target {alert.condition === 'ABOVE_OR_EQUAL' ? '≥' : '≤'}{' '}
                                  <strong>₹{alert.targetPrice.toFixed(2)}</strong>
                                </span>
                                {liveCmp !== null && (
                                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>
                                    CMP: ₹{liveCmp.toFixed(2)}
                                    {awayPct !== null && (
                                      <span
                                        className={`ml-1 font-semibold ${
                                          awayPct >= 0 ? 'text-emerald-500' : 'text-rose-500'
                                        }`}
                                      >
                                        ({awayPct >= 0 ? '+' : ''}
                                        {awayPct.toFixed(1)}%)
                                      </span>
                                    )}
                                  </span>
                                )}
                              </div>
                              {alert.note && (
                                <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                                  Note: {alert.note}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleOpenStock(alert.cin)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border flex items-center gap-1 transition ${
                                  isDark
                                    ? 'border-slate-700 hover:bg-slate-800 text-slate-200'
                                    : 'border-slate-300 hover:bg-white text-slate-700'
                                }`}
                              >
                                <span>View</span>
                                <ArrowUpRight className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeAlert(alert.id)}
                                className={`p-1.5 rounded-lg border transition ${
                                  isDark
                                    ? 'border-slate-700 hover:bg-rose-950/60 text-slate-400 hover:text-rose-400'
                                    : 'border-slate-300 hover:bg-rose-50 text-slate-500 hover:text-rose-600'
                                }`}
                                title="Remove price alert"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
