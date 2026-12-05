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
  Plus,
  Flame,
  Activity,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { IPORecord } from '../types/ipo';
import { useTheme } from '../context/ThemeContext';
import { usePriceAlerts } from '../context/PriceAlertContext';
import { AlertDeliveryChannel, PriceAlertCondition, PriceAlertType } from '../types/priceAlert';

interface PriceAlertModalProps {
  allIPOs: IPORecord[];
  onSelectIPO: (ipo: IPORecord) => void;
}

const ALERT_TYPE_LABELS: Record<PriceAlertType, string> = {
  QIB_DAY3_SURGE: 'QIB Surge',
  GMP_THRESHOLD: 'GMP Alert',
  ALLOTMENT_OUT: 'Allotment Out',
  ENTRY: 'CMP Entry',
  EXIT: 'CMP Exit',
};

export const PriceAlertModal: React.FC<PriceAlertModalProps> = ({ allIPOs, onSelectIPO }) => {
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

  const [activeTab, setActiveTab] = useState<'CREATE' | 'MANAGE'>('CREATE');
  const [selectedCin, setSelectedCin] = useState<string>('');
  const [alertType, setAlertType] = useState<PriceAlertType>('QIB_DAY3_SURGE');
  const [condition, setCondition] = useState<PriceAlertCondition>('ABOVE_OR_EQUAL');
  const [thresholdInput, setThresholdInput] = useState<string>('5');
  const [channel, setChannel] = useState<AlertDeliveryChannel>('WEB_PUSH');
  const [emailInput, setEmailInput] = useState<string>('');
  const [noteInput, setNoteInput] = useState<string>('');
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const selectedIpo = useMemo(() => {
    if (!selectedCin) return allIPOs[0] || null;
    return allIPOs.find((i) => i.company.cin === selectedCin) || allIPOs[0] || null;
  }, [allIPOs, selectedCin]);

  const isSelectedListed = Boolean(
    selectedIpo && selectedIpo.issue.status === 'LISTED' && selectedIpo.liveQuote && selectedIpo.liveQuote.cmp > 0
  );

  // Sync defaults when opened
  useEffect(() => {
    if (!isModalOpen) return;
    setFeedbackMsg(null);
    setNoteInput('');

    const target = modalInitialIPO || allIPOs[0] || null;
    if (target) {
      setSelectedCin(target.company.cin);
      if (target.issue.status === 'LISTED' && target.liveQuote?.cmp) {
        setAlertType('ENTRY');
        setCondition('BELOW_OR_EQUAL');
        setThresholdInput((target.liveQuote.cmp * 0.95).toFixed(2));
      } else {
        setAlertType('QIB_DAY3_SURGE');
        setCondition('ABOVE_OR_EQUAL');
        setThresholdInput('5');
      }
    }

    if (modalDefaultTab === 'MANAGE' && alerts.length > 0) {
      setActiveTab('MANAGE');
    } else if (modalInitialIPO) {
      setActiveTab('CREATE');
    } else {
      setActiveTab(alerts.length > 0 ? 'MANAGE' : 'CREATE');
    }
  }, [isModalOpen, modalInitialIPO, modalDefaultTab]);

  const handleSelectIpoChange = (newCin: string) => {
    setSelectedCin(newCin);
    setFeedbackMsg(null);
    const target = allIPOs.find((i) => i.company.cin === newCin);
    if (!target) return;
    if (target.issue.status === 'LISTED' && target.liveQuote?.cmp) {
      setAlertType('ENTRY');
      setCondition('BELOW_OR_EQUAL');
      setThresholdInput((target.liveQuote.cmp * 0.95).toFixed(2));
    } else {
      setAlertType('QIB_DAY3_SURGE');
      setCondition('ABOVE_OR_EQUAL');
      setThresholdInput('5');
    }
  };

  const handleAlertTypeChange = (nextType: PriceAlertType) => {
    setAlertType(nextType);
    setFeedbackMsg(null);
    const cmp = selectedIpo?.liveQuote?.cmp || 0;
    const gmp = selectedIpo?.gmpQuotes?.[0]?.gmp || 0;
    if (nextType === 'QIB_DAY3_SURGE') {
      setCondition('ABOVE_OR_EQUAL');
      setThresholdInput('5');
    } else if (nextType === 'GMP_THRESHOLD') {
      setCondition('ABOVE_OR_EQUAL');
      setThresholdInput(String(Math.max(10, Math.round(gmp > 0 ? gmp * 1.15 : 25))));
    } else if (nextType === 'ALLOTMENT_OUT') {
      setCondition('EVENT');
      setThresholdInput('0');
    } else if (nextType === 'ENTRY') {
      setCondition('BELOW_OR_EQUAL');
      if (cmp > 0) setThresholdInput((cmp * 0.95).toFixed(2));
    } else {
      setCondition('ABOVE_OR_EQUAL');
      if (cmp > 0) setThresholdInput((cmp * 1.1).toFixed(2));
    }
  };

  if (!isModalOpen) return null;

  const parsedThreshold = Number(thresholdInput);
  const isEventTrigger = alertType === 'ALLOTMENT_OUT';

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIpo) {
      setFeedbackMsg({ type: 'error', text: 'Select an IPO or listed issue first.' });
      return;
    }
    if (!isEventTrigger && (!Number.isFinite(parsedThreshold) || parsedThreshold <= 0)) {
      setFeedbackMsg({ type: 'error', text: 'Enter a valid positive threshold value.' });
      return;
    }
    if ((channel === 'EMAIL' || channel === 'BOTH') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailInput.trim())) {
      setFeedbackMsg({ type: 'error', text: 'Please enter a valid email address for Email alert delivery.' });
      return;
    }

    const created = addAlert({
      cin: selectedIpo.company.cin,
      companyName: selectedIpo.company.name,
      ticker: selectedIpo.company.ticker || selectedIpo.company.name.slice(0, 8).toUpperCase(),
      exchangeName: selectedIpo.liveQuote?.exchangeName || 'NSE / BSE',
      alertType,
      condition: isEventTrigger ? 'EVENT' : condition,
      targetPrice: isEventTrigger ? 0 : parsedThreshold,
      createdPrice: selectedIpo.liveQuote?.cmp || 0,
      channel,
      email: emailInput.trim() || undefined,
      note: noteInput,
    });

    setNoteInput('');
    setFeedbackMsg({
      type: 'success',
      text: `Persisted ${ALERT_TYPE_LABELS[created.alertType]} alert for ${created.companyName} (${channel === 'BOTH' ? 'Email + Web Push' : channel === 'EMAIL' ? 'Email' : 'Web Push'}).`,
    });
  };

  const handleOpenIpo = (cin: string) => {
    const found = allIPOs.find((i) => i.company.cin.toUpperCase() === cin.toUpperCase());
    if (found) {
      onSelectIPO(found);
      closeAlertModal();
    }
  };

  const formatAlertSummary = (alert: (typeof alerts)[number]): string => {
    if (alert.alertType === 'QIB_DAY3_SURGE') return `Day-3 QIB Surge ≥ ${alert.targetPrice}x`;
    if (alert.alertType === 'GMP_THRESHOLD')
      return `GMP ${alert.condition === 'BELOW_OR_EQUAL' ? '≤' : '≥'} ₹${alert.targetPrice}`;
    if (alert.alertType === 'ALLOTMENT_OUT') return 'Notify when Registrar Allotment is Published';
    return `CMP ${alert.condition === 'ABOVE_OR_EQUAL' ? '≥' : '≤'} ₹${alert.targetPrice.toFixed(2)}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in"
      onClick={closeAlertModal}
    >
      <div
        className={`w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] ${
          isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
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
            <div className="h-9 w-9 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-500 shrink-0">
              <BellRing className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-tight flex items-center gap-2">
                <span>Primary &amp; Listed IPO Alerts</span>
                {activeAlerts.length > 0 && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-500 border border-blue-500/30">
                    {activeAlerts.length} Persisted
                  </span>
                )}
              </h2>
              <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Server-monitored QIB Surge (&gt;5x), GMP Crossings, Allotment Out &amp; Listed CMP triggers
              </p>
            </div>
          </div>

          <button
            onClick={closeAlertModal}
            className={`p-1.5 rounded-lg transition cursor-pointer ${
              isDark ? 'hover:bg-slate-800 text-slate-400 hover:text-white' : 'hover:bg-slate-200 text-slate-500 hover:text-slate-900'
            }`}
            aria-label="Close alerts modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs & Controls */}
        <div
          className={`px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 ${
            isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('CREATE')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                activeTab === 'CREATE'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : isDark
                  ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Alert</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('MANAGE')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                activeTab === 'MANAGE'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : isDark
                  ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Bell className="h-3.5 w-3.5" />
              <span>Saved Alerts ({alerts.length})</span>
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
              className={`p-1.5 rounded-lg border text-[11px] font-mono transition cursor-pointer ${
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
                className={`px-2 py-1.5 rounded-lg border text-[11px] font-mono flex items-center gap-1 transition cursor-pointer ${
                  browserNotificationsEnabled && notificationPermission === 'granted'
                    ? isDark
                      ? 'bg-blue-950/50 border-blue-800 text-blue-300'
                      : 'bg-blue-50 border-blue-200 text-blue-700'
                    : isDark
                    ? 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
                    : 'bg-slate-100 border-slate-300 text-slate-600 hover:text-slate-900'
                }`}
              >
                <Bell className="h-3 w-3" />
                <span>
                  {notificationPermission === 'denied'
                    ? 'Push Blocked'
                    : browserNotificationsEnabled && notificationPermission === 'granted'
                    ? 'Web Push: On'
                    : 'Enable Web Push'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {activeTab === 'CREATE' ? (
            <form onSubmit={handleCreateSubmit} className="space-y-4">
              {/* IPO Selector */}
              <div>
                <label className={`block text-[11px] font-mono uppercase tracking-wider font-semibold mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  Select IPO / Listed Issue
                </label>
                <select
                  value={selectedIpo?.company.cin || ''}
                  onChange={(e) => handleSelectIpoChange(e.target.value)}
                  className={`w-full px-3 py-2.5 rounded-lg border text-xs font-medium outline-none focus:ring-2 focus:ring-blue-500/40 ${
                    isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                  }`}
                >
                  {allIPOs.map((item) => (
                    <option key={item.company.cin} value={item.company.cin}>
                      [{item.issue.status}] {item.company.name} {item.company.ticker ? `(${item.company.ticker})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Trigger Type Grid */}
              <div>
                <label className={`block text-[11px] font-mono uppercase tracking-wider font-semibold mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  Alert Trigger Rule
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    {
                      key: 'QIB_DAY3_SURGE' as const,
                      title: 'Day-3 QIB Surge',
                      desc: 'QIB > 5x institutional demand',
                      icon: Flame,
                    },
                    {
                      key: 'GMP_THRESHOLD' as const,
                      title: 'GMP Threshold',
                      desc: 'Grey market premium ₹ level',
                      icon: Activity,
                    },
                    {
                      key: 'ALLOTMENT_OUT' as const,
                      title: 'Allotment Out',
                      desc: 'Basis of allotment live alert',
                      icon: ShieldCheck,
                    },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = alertType === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => handleAlertTypeChange(opt.key)}
                        className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                          active
                            ? isDark
                              ? 'bg-emerald-950/50 border-emerald-500 text-emerald-300'
                              : 'bg-emerald-50 border-emerald-500 text-emerald-800'
                            : isDark
                            ? 'bg-slate-950/40 border-slate-800 text-slate-400 hover:border-slate-700'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span>{opt.title}</span>
                        </div>
                        <p className="text-[10px] opacity-80 mt-0.5">{opt.desc}</p>
                      </button>
                    );
                  })}
                </div>

                {isSelectedListed && (
                  <div className="grid grid-cols-2 gap-2 mt-2">
                    <button
                      type="button"
                      onClick={() => handleAlertTypeChange('ENTRY')}
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                        alertType === 'ENTRY'
                          ? isDark
                            ? 'bg-blue-950/50 border-blue-500 text-blue-300'
                            : 'bg-blue-50 border-blue-500 text-blue-800'
                          : isDark
                          ? 'bg-slate-950/40 border-slate-800 text-slate-400'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        <TrendingDown className="h-3.5 w-3.5 text-emerald-500" />
                        <span>Listed Entry CMP (₹)</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAlertTypeChange('EXIT')}
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                        alertType === 'EXIT'
                          ? isDark
                            ? 'bg-amber-950/50 border-amber-500 text-amber-300'
                            : 'bg-amber-50 border-amber-500 text-amber-800'
                          : isDark
                          ? 'bg-slate-950/40 border-slate-800 text-slate-400'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        <TrendingUp className="h-3.5 w-3.5 text-amber-500" />
                        <span>Listed Exit CMP (₹)</span>
                      </div>
                    </button>
                  </div>
                )}
              </div>

              {/* Threshold & Condition */}
              {!isEventTrigger && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={`block text-[11px] font-mono uppercase tracking-wider font-semibold mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      Condition
                    </label>
                    <select
                      value={condition}
                      onChange={(e) => setCondition(e.target.value as PriceAlertCondition)}
                      className={`w-full px-3 py-2.5 rounded-lg border text-xs font-medium ${
                        isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                      }`}
                    >
                      <option value="ABOVE_OR_EQUAL">Rises to or above (≥)</option>
                      <option value="BELOW_OR_EQUAL">Drops to or below (≤)</option>
                    </select>
                  </div>

                  <div>
                    <label className={`block text-[11px] font-mono uppercase tracking-wider font-semibold mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {alertType === 'QIB_DAY3_SURGE'
                        ? 'QIB Multiplier Threshold (x)'
                        : alertType === 'GMP_THRESHOLD'
                        ? 'Target GMP (₹)'
                        : 'Target CMP (₹)'}
                    </label>
                    <input
                      type="number"
                      step={alertType === 'QIB_DAY3_SURGE' ? '0.5' : '1'}
                      min="0.1"
                      required
                      value={thresholdInput}
                      onChange={(e) => setThresholdInput(e.target.value)}
                      className={`w-full px-3 py-2.5 rounded-lg border text-sm font-mono font-bold tabular-nums ${
                        isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                      }`}
                    />
                  </div>
                </div>
              )}

              {/* Delivery Channel & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={`block text-[11px] font-mono uppercase tracking-wider font-semibold mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    Delivery Channel
                  </label>
                  <select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value as AlertDeliveryChannel)}
                    className={`w-full px-3 py-2.5 rounded-lg border text-xs font-medium ${
                      isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                    }`}
                  >
                    <option value="WEB_PUSH">In-App &amp; Web Push</option>
                    <option value="EMAIL">Email Notification</option>
                    <option value="BOTH">Email + Web Push</option>
                  </select>
                </div>

                {(channel === 'EMAIL' || channel === 'BOTH') && (
                  <div>
                    <label className={`block text-[11px] font-mono uppercase tracking-wider font-semibold mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      Alert Email Address
                    </label>
                    <div className="relative">
                      <Mail className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="desk@fund.in"
                        className={`w-full pl-8 pr-3 py-2.5 rounded-lg border text-xs ${
                          isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                        }`}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className={`block text-[11px] font-mono uppercase tracking-wider font-semibold mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  Note (Optional)
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="e.g. Apply retail lot only if Day-3 QIB crosses 5x"
                  className={`w-full px-3 py-2 rounded-lg border text-xs ${
                    isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                  }`}
                />
              </div>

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
                  className={`px-4 py-2 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                    isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white shadow-sm flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Target className="h-3.5 w-3.5" />
                  <span>Save Persisted Alert</span>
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
                  <p className="text-sm font-semibold">No persisted IPO alerts yet</p>
                  <p className="text-xs mt-1">
                    Track Day-3 QIB surges (&gt;5x), GMP crossings, allotment publications, or listed CMP targets.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('CREATE')}
                    className="mt-4 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition cursor-pointer"
                  >
                    + Create First Alert
                  </button>
                </div>
              ) : (
                <>
                  {triggeredAlerts.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-mono uppercase tracking-wider font-bold text-amber-500 flex items-center gap-1.5">
                          <BellRing className="h-3.5 w-3.5" />
                          Triggered ({triggeredAlerts.length})
                        </span>
                        <div className="flex items-center gap-2 text-[11px] font-mono">
                          {unreadTriggeredCount > 0 && (
                            <button type="button" onClick={acknowledgeAll} className="text-blue-500 hover:underline cursor-pointer">
                              Mark Read
                            </button>
                          )}
                          <button type="button" onClick={clearTriggeredAlerts} className="text-rose-500 hover:underline cursor-pointer">
                            Clear Hit
                          </button>
                        </div>
                      </div>
                      {triggeredAlerts.map((alert) => (
                        <div
                          key={alert.id}
                          className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                            isDark ? 'bg-amber-950/25 border-amber-700/60' : 'bg-amber-50/80 border-amber-300'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400">
                                {ALERT_TYPE_LABELS[alert.alertType]} HIT
                              </span>
                              <span className="text-xs font-bold">{alert.companyName}</span>
                            </div>
                            <p className="text-xs font-mono text-emerald-400">
                              {alert.triggeredMetricLabel || formatAlertSummary(alert)}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleOpenIpo(alert.cin)}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1 cursor-pointer"
                            >
                              Open <ArrowUpRight className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => rearmAlert(alert.id)}
                              className="p-1.5 rounded-lg border border-slate-700 text-slate-300 cursor-pointer"
                              title="Re-arm"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeAlert(alert.id)}
                              className="p-1.5 rounded-lg border border-slate-700 text-slate-400 hover:text-rose-400 cursor-pointer"
                              title="Delete"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeAlerts.length > 0 && (
                    <div className="space-y-2">
                      <span className={`text-[11px] font-mono uppercase tracking-wider font-bold block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        Active Watchlist ({activeAlerts.length})
                      </span>
                      {activeAlerts.map((alert) => (
                        <div
                          key={alert.id}
                          className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                            isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border border-emerald-700/60 bg-emerald-950/50 text-emerald-300">
                                {ALERT_TYPE_LABELS[alert.alertType]}
                              </span>
                              <span className="text-xs font-bold">{alert.companyName}</span>
                              {alert.channel && (
                                <span className="text-[10px] font-mono text-slate-400">
                                  ({alert.channel === 'BOTH' ? 'Email+Push' : alert.channel})
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-mono tabular-nums">{formatAlertSummary(alert)}</div>
                            {alert.note && (
                              <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                                Note: {alert.note}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleOpenIpo(alert.cin)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border flex items-center gap-1 cursor-pointer ${
                                isDark ? 'border-slate-700 text-slate-200 hover:bg-slate-800' : 'border-slate-300 text-slate-700 hover:bg-white'
                              }`}
                            >
                              View <ArrowUpRight className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeAlert(alert.id)}
                              className="p-1.5 rounded-lg border border-slate-700 text-slate-400 hover:text-rose-400 cursor-pointer"
                              title="Remove alert"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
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
