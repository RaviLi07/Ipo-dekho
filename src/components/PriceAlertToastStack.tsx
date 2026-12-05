import React from 'react';
import { BellRing, X, ArrowUpRight, TrendingUp, TrendingDown } from 'lucide-react';
import { IPORecord } from '../types/ipo';
import { useTheme } from '../context/ThemeContext';
import { usePriceAlerts } from '../context/PriceAlertContext';

interface PriceAlertToastStackProps {
  allIPOs: IPORecord[];
  onSelectIPO: (ipo: IPORecord) => void;
}

export const PriceAlertToastStack: React.FC<PriceAlertToastStackProps> = ({
  allIPOs,
  onSelectIPO,
}) => {
  const { isDark } = useTheme();
  const { toastAlerts, dismissToast, openAlertModal } = usePriceAlerts();

  if (toastAlerts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
      aria-live="polite"
    >
      {toastAlerts.map((alert) => {
        const isEntry = alert.alertType === 'ENTRY';
        return (
          <div
            key={alert.id}
            className={`pointer-events-auto rounded-xl border p-3.5 shadow-2xl backdrop-blur animate-in fade-in slide-in-from-bottom-3 ${
              isDark
                ? 'bg-slate-900/95 border-amber-500/60 text-slate-100'
                : 'bg-white/95 border-amber-400 text-slate-900'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`p-1.5 rounded-lg ${
                    isEntry
                      ? 'bg-emerald-500/15 text-emerald-500'
                      : 'bg-amber-500/15 text-amber-500'
                  }`}
                >
                  <BellRing className="h-4 w-4 animate-bounce" />
                </span>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded ${
                        isEntry
                          ? 'bg-emerald-500/20 text-emerald-500'
                          : 'bg-amber-500/20 text-amber-500'
                      }`}
                    >
                      {alert.alertType === 'ENTRY'
                        ? 'Entry Target Hit'
                        : alert.alertType === 'EXIT'
                        ? 'Exit Target Hit'
                        : alert.alertType === 'QIB_DAY3_SURGE'
                        ? 'QIB Surge Alert'
                        : alert.alertType === 'GMP_THRESHOLD'
                        ? 'GMP Threshold Hit'
                        : 'Allotment Published'}
                    </span>
                    <span className={`text-[10px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      {alert.exchangeName}: {alert.ticker}
                    </span>
                  </div>
                  <p className="text-xs font-bold mt-0.5">{alert.companyName}</p>
                </div>
              </div>

              <button
                onClick={() => dismissToast(alert.id)}
                className={`p-1 rounded transition ${
                  isDark ? 'text-slate-400 hover:bg-slate-800 hover:text-white' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                }`}
                aria-label="Dismiss price alert notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div
              className={`mt-2.5 p-2 rounded-lg border text-xs font-mono flex items-center justify-between gap-2 tabular-nums ${
                isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              {alert.triggeredMetricLabel ? (
                <span className="font-semibold text-emerald-500">{alert.triggeredMetricLabel}</span>
              ) : (
                <>
                  <span className="flex items-center gap-1">
                    {alert.condition === 'ABOVE_OR_EQUAL' ? (
                      <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <TrendingDown className="h-3.5 w-3.5 text-rose-500" />
                    )}
                    Target {alert.condition === 'ABOVE_OR_EQUAL' ? '≥' : '≤'} ₹{alert.targetPrice.toFixed(2)}
                  </span>
                  <span className="font-bold text-emerald-500">
                    CMP ₹{(alert.triggeredPrice ?? alert.targetPrice).toFixed(2)}
                  </span>
                </>
              )}
            </div>

            {alert.note && (
              <p className={`mt-1.5 text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Note: {alert.note}
              </p>
            )}

            <div className="mt-2.5 flex items-center justify-end gap-2">
              <button
                onClick={() => {
                  dismissToast(alert.id);
                  openAlertModal(null, 'MANAGE');
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition ${
                  isDark
                    ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                All Alerts
              </button>
              <button
                onClick={() => {
                  const found = allIPOs.find(
                    (i) => i.company.cin.toUpperCase() === alert.cin.toUpperCase()
                  );
                  if (found) onSelectIPO(found);
                  dismissToast(alert.id);
                }}
                className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1 transition"
              >
                <span>Open Stock</span>
                <ArrowUpRight className="h-3 w-3" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
