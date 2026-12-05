import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import { IPORecord } from '../types/ipo';
import { CreatePriceAlertInput, PriceAlert, PriceAlertType } from '../types/priceAlert';

const STORAGE_KEY = 'ipo_dekho_price_alerts_v2';
const PREFS_STORAGE_KEY = 'ipo_dekho_price_alert_prefs_v1';

interface AlertPreferences {
  soundEnabled: boolean;
  browserNotificationsEnabled: boolean;
}

interface PriceAlertContextValue {
  alerts: PriceAlert[];
  activeAlerts: PriceAlert[];
  triggeredAlerts: PriceAlert[];
  unreadTriggeredCount: number;
  toastAlerts: PriceAlert[];
  soundEnabled: boolean;
  browserNotificationsEnabled: boolean;
  notificationPermission: NotificationPermission | 'unsupported';
  isModalOpen: boolean;
  modalInitialIPO: IPORecord | null;
  modalDefaultTab: 'CREATE' | 'MANAGE';
  setSoundEnabled: (enabled: boolean) => void;
  toggleBrowserNotifications: () => Promise<void>;
  openAlertModal: (ipo?: IPORecord | null, defaultTab?: 'CREATE' | 'MANAGE') => void;
  closeAlertModal: () => void;
  addAlert: (input: CreatePriceAlertInput) => PriceAlert;
  removeAlert: (id: string) => void;
  rearmAlert: (id: string) => void;
  acknowledgeAlert: (id: string) => void;
  acknowledgeAll: () => void;
  clearTriggeredAlerts: () => void;
  dismissToast: (id: string) => void;
  evaluateAgainstIPOs: (ipos: IPORecord[]) => void;
  getAlertsForCin: (cin: string) => PriceAlert[];
}

const PriceAlertContext = createContext<PriceAlertContextValue | null>(null);

function mapServerTriggerToClientType(triggerType: string): PriceAlertType {
  if (triggerType === 'PRICE_ENTRY') return 'ENTRY';
  if (triggerType === 'PRICE_EXIT') return 'EXIT';
  if (triggerType === 'QIB_DAY3_SURGE') return 'QIB_DAY3_SURGE';
  if (triggerType === 'GMP_THRESHOLD') return 'GMP_THRESHOLD';
  if (triggerType === 'ALLOTMENT_OUT') return 'ALLOTMENT_OUT';
  return 'ENTRY';
}

function mapClientTypeToServerTrigger(alertType: PriceAlertType): string {
  if (alertType === 'ENTRY') return 'PRICE_ENTRY';
  if (alertType === 'EXIT') return 'PRICE_EXIT';
  return alertType;
}

function loadStoredAlerts(): PriceAlert[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is PriceAlert => Boolean(item && typeof item.id === 'string' && typeof item.cin === 'string'));
  } catch {
    return [];
  }
}

function loadStoredPrefs(): AlertPreferences {
  if (typeof window === 'undefined') {
    return { soundEnabled: true, browserNotificationsEnabled: false };
  }
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { soundEnabled: true, browserNotificationsEnabled: false };
    const parsed = JSON.parse(raw);
    return {
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      browserNotificationsEnabled:
        typeof parsed.browserNotificationsEnabled === 'boolean' ? parsed.browserNotificationsEnabled : false,
    };
  } catch {
    return { soundEnabled: true, browserNotificationsEnabled: false };
  }
}

function playAlertChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [880, 1174.66].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      gain.gain.setValueAtTime(0.001, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.3);
    });
  } catch {
    // Ignore autoplay blocks
  }
}

function dispatchBrowserNotification(alert: PriceAlert): void {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;
  try {
    const body =
      alert.triggeredMetricLabel ||
      `${alert.exchangeName} target reached for ${alert.companyName} (${alert.ticker}).`;
    new Notification(`IPO Dekho Alert: ${alert.companyName}`, {
      body,
      icon: '/favicon.ico',
      tag: `ipo-dekho-alert-${alert.id}`,
    });
  } catch {
    // Ignore restricted contexts
  }
}

export const PriceAlertProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [alerts, setAlerts] = useState<PriceAlert[]>(loadStoredAlerts);
  const [prefs, setPrefs] = useState<AlertPreferences>(loadStoredPrefs);
  const [toastAlerts, setToastAlerts] = useState<PriceAlert[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalInitialIPO, setModalInitialIPO] = useState<IPORecord | null>(null);
  const [modalDefaultTab, setModalDefaultTab] = useState<'CREATE' | 'MANAGE'>('CREATE');
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission;
  });

  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const alertsRef = useRef(alerts);
  alertsRef.current = alerts;

  // Hydrate durable server-persisted alerts on mount
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/v1/alerts', { cache: 'no-store' });
        if (!res.ok) return;
        const payload = await res.json();
        if (!active || !payload?.success || !Array.isArray(payload.data)) return;
        const serverAlerts: PriceAlert[] = payload.data.map((row: any) => ({
          id: row.id,
          cin: row.cin,
          companyName: row.companyName,
          ticker: row.ticker || '',
          exchangeName: 'NSE / BSE',
          alertType: mapServerTriggerToClientType(row.triggerType),
          condition: row.condition || 'ABOVE_OR_EQUAL',
          targetPrice: Number(row.thresholdValue) || 0,
          createdPrice: 0,
          channel: row.channel || 'WEB_PUSH',
          email: row.email,
          note: row.note,
          status: row.status === 'TRIGGERED' ? 'TRIGGERED' : 'ACTIVE',
          createdAt: row.createdAtIso || new Date().toISOString(),
          triggeredAt: row.triggeredAtIso,
          triggeredMetricLabel: row.triggeredMetricLabel,
          acknowledged: row.status !== 'TRIGGERED',
        }));
        if (serverAlerts.length > 0) {
          setAlerts((prev) => {
            const byId = new Map<string, PriceAlert>();
            for (const s of serverAlerts) byId.set(s.id, s);
            for (const p of prev) {
              if (!byId.has(p.id)) byId.set(p.id, p);
            }
            return Array.from(byId.values());
          });
        }
      } catch {
        // Offline fallback keeps local cache intact
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(alerts));
    } catch {
      // Ignore quota errors
    }
  }, [alerts]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore quota errors
    }
  }, [prefs]);

  const setSoundEnabled = useCallback((enabled: boolean) => {
    setPrefs((prev) => ({ ...prev, soundEnabled: enabled }));
  }, []);

  const toggleBrowserNotifications = useCallback(async () => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') {
      setNotificationPermission('unsupported');
      return;
    }
    if (prefsRef.current.browserNotificationsEnabled) {
      setPrefs((prev) => ({ ...prev, browserNotificationsEnabled: false }));
      return;
    }
    let perm: NotificationPermission = Notification.permission;
    if (perm === 'default') {
      try {
        perm = await Notification.requestPermission();
      } catch {
        perm = Notification.permission;
      }
    }
    setNotificationPermission(perm);
    if (perm === 'granted') {
      setPrefs((prev) => ({ ...prev, browserNotificationsEnabled: true }));
    }
  }, []);

  const openAlertModal = useCallback(
    (ipo: IPORecord | null = null, defaultTab?: 'CREATE' | 'MANAGE') => {
      setModalInitialIPO(ipo);
      setModalDefaultTab(defaultTab || (ipo ? 'CREATE' : 'MANAGE'));
      setIsModalOpen(true);
    },
    []
  );

  const closeAlertModal = useCallback(() => {
    setIsModalOpen(false);
  }, []);

  const notifyTriggeredBatch = useCallback((newlyTriggered: PriceAlert[]) => {
    if (newlyTriggered.length === 0) return;
    setToastAlerts((prev) => {
      const existingIds = new Set(prev.map((t) => t.id));
      const uniqueNew = newlyTriggered.filter((a) => !existingIds.has(a.id));
      return [...uniqueNew, ...prev].slice(0, 5);
    });
    if (prefsRef.current.soundEnabled) playAlertChime();
    if (prefsRef.current.browserNotificationsEnabled) {
      newlyTriggered.forEach((alert) => dispatchBrowserNotification(alert));
    }
  }, []);

  const addAlert = useCallback(
    (input: CreatePriceAlertInput): PriceAlert => {
      const target = Number((input.targetPrice || 0).toFixed(2));
      const createdPrice = Number((input.createdPrice || 0).toFixed(2));
      const nowIso = new Date().toISOString();

      const isPriceAlert = input.alertType === 'ENTRY' || input.alertType === 'EXIT';
      const isImmediatelyHit =
        isPriceAlert &&
        createdPrice > 0 &&
        ((input.condition === 'ABOVE_OR_EQUAL' && createdPrice >= target) ||
          (input.condition === 'BELOW_OR_EQUAL' && createdPrice <= target));

      const tempId = `ALR-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
      const newAlert: PriceAlert = {
        id: tempId,
        cin: input.cin,
        companyName: input.companyName,
        ticker: input.ticker,
        exchangeName: input.exchangeName || 'NSE / BSE',
        alertType: input.alertType,
        condition: input.alertType === 'ALLOTMENT_OUT' ? 'EVENT' : input.condition,
        targetPrice: input.alertType === 'ALLOTMENT_OUT' ? 0 : target,
        createdPrice,
        channel: input.channel || 'WEB_PUSH',
        email: input.email?.trim() || undefined,
        note: input.note?.trim() ? input.note.trim().slice(0, 120) : undefined,
        status: isImmediatelyHit ? 'TRIGGERED' : 'ACTIVE',
        createdAt: nowIso,
        triggeredAt: isImmediatelyHit ? nowIso : undefined,
        triggeredPrice: isImmediatelyHit ? createdPrice : undefined,
        triggeredMetricLabel: isImmediatelyHit
          ? `CMP ₹${createdPrice.toFixed(2)} crossed target ₹${target.toFixed(2)}`
          : undefined,
        acknowledged: false,
      };

      setAlerts((prev) => [newAlert, ...prev]);

      // Persist durably to backend /api/v1/alerts
      void fetch('/api/v1/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cin: newAlert.cin,
          companyName: newAlert.companyName,
          ticker: newAlert.ticker,
          triggerType: mapClientTypeToServerTrigger(newAlert.alertType),
          channel: newAlert.channel,
          email: newAlert.email || '',
          condition: newAlert.condition,
          thresholdValue: newAlert.targetPrice,
          note: newAlert.note,
        }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((payload) => {
          if (payload?.success && payload.data?.id) {
            setAlerts((prev) =>
              prev.map((a) =>
                a.id === tempId
                  ? {
                      ...a,
                      id: payload.data.id,
                      status: payload.data.status === 'TRIGGERED' ? 'TRIGGERED' : a.status,
                      triggeredAt: payload.data.triggeredAtIso || a.triggeredAt,
                      triggeredMetricLabel: payload.data.triggeredMetricLabel || a.triggeredMetricLabel,
                    }
                  : a
              )
            );
          }
        })
        .catch(() => {});

      if (isImmediatelyHit) {
        notifyTriggeredBatch([newAlert]);
      }

      return newAlert;
    },
    [notifyTriggeredBatch]
  );

  const removeAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
    setToastAlerts((prev) => prev.filter((t) => t.id !== id));
    void fetch(`/api/v1/alerts/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
  }, []);

  const rearmAlert = useCallback((id: string) => {
    setAlerts((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              status: 'ACTIVE',
              triggeredAt: undefined,
              triggeredPrice: undefined,
              triggeredMetricLabel: undefined,
              acknowledged: false,
            }
          : a
      )
    );
    setToastAlerts((prev) => prev.filter((t) => t.id !== id));
    void fetch(`/api/v1/alerts/${encodeURIComponent(id)}/rearm`, { method: 'PATCH' }).catch(() => {});
  }, []);

  const acknowledgeAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, acknowledged: true } : a)));
    setToastAlerts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const acknowledgeAll = useCallback(() => {
    setAlerts((prev) => prev.map((a) => (a.status === 'TRIGGERED' ? { ...a, acknowledged: true } : a)));
    setToastAlerts([]);
  }, []);

  const clearTriggeredAlerts = useCallback(() => {
    const toDelete = alertsRef.current.filter((a) => a.status === 'TRIGGERED');
    if (toDelete.length > 0) {
      toDelete.forEach((a) => {
        void fetch(`/api/v1/alerts/${encodeURIComponent(a.id)}`, { method: 'DELETE' }).catch(() => {});
      });
    }
    setAlerts((prev) => prev.filter((a) => a.status !== 'TRIGGERED'));
    setToastAlerts([]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToastAlerts((prev) => prev.filter((t) => t.id !== id));
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, acknowledged: true } : a)));
  }, []);

  const evaluateAgainstIPOs = useCallback(
    (ipos: IPORecord[]) => {
      if (!ipos || ipos.length === 0) return;
      const currentAlerts = alertsRef.current;
      if (currentAlerts.length === 0) return;

      const byCin = new Map<string, IPORecord>();
      const byTicker = new Map<string, IPORecord>();
      for (const ipo of ipos) {
        byCin.set(ipo.company.cin.toUpperCase(), ipo);
        if (ipo.company.ticker) byTicker.set(ipo.company.ticker.toUpperCase(), ipo);
      }

      const newlyTriggered: PriceAlert[] = [];
      let changed = false;

      const nextAlerts = currentAlerts.map((alert) => {
        if (alert.status !== 'ACTIVE') return alert;
        const matched =
          byCin.get(alert.cin.toUpperCase()) ||
          (alert.ticker ? byTicker.get(alert.ticker.toUpperCase()) : undefined);
        if (!matched) return alert;

        let hit = false;
        let metricLabel = '';
        let triggeredValue: number | undefined;

        if (alert.alertType === 'QIB_DAY3_SURGE') {
          const qib =
            matched.subscriptions.find(
              (s) => s.category.toLowerCase().includes('qib') || s.category.toLowerCase().includes('qualified')
            )?.multiplier || 0;
          if (qib >= alert.targetPrice && alert.targetPrice > 0) {
            hit = true;
            triggeredValue = qib;
            metricLabel = `QIB subscribed ${qib.toFixed(2)}x (≥ ${alert.targetPrice}x)`;
          }
        } else if (alert.alertType === 'GMP_THRESHOLD') {
          const gmp = matched.gmpQuotes[0]?.gmp;
          if (gmp !== undefined) {
            hit =
              alert.condition === 'BELOW_OR_EQUAL'
                ? gmp <= alert.targetPrice
                : gmp >= alert.targetPrice;
            if (hit) {
              triggeredValue = gmp;
              metricLabel = `GMP hit ₹${gmp} (target ${alert.condition === 'BELOW_OR_EQUAL' ? '≤' : '≥'} ₹${alert.targetPrice})`;
            }
          }
        } else if (alert.alertType === 'ALLOTMENT_OUT') {
          if (matched.issue.status === 'ALLOTMENT_OUT' || matched.issue.status === 'LISTED') {
            hit = true;
            metricLabel = `Allotment status active (${matched.issue.status}) via ${matched.issue.registrarName}`;
          }
        } else if (matched.issue.status === 'LISTED' && matched.liveQuote && matched.liveQuote.cmp > 0) {
          const cmp = matched.liveQuote.cmp;
          hit =
            (alert.condition === 'ABOVE_OR_EQUAL' && cmp >= alert.targetPrice) ||
            (alert.condition === 'BELOW_OR_EQUAL' && cmp <= alert.targetPrice);
          if (hit) {
            triggeredValue = cmp;
            metricLabel = `CMP ₹${cmp.toFixed(2)} crossed target ₹${alert.targetPrice.toFixed(2)}`;
          }
        }

        if (!hit) return alert;

        changed = true;
        const updated: PriceAlert = {
          ...alert,
          exchangeName: matched.liveQuote?.exchangeName || alert.exchangeName,
          status: 'TRIGGERED',
          triggeredAt: new Date().toISOString(),
          triggeredPrice: triggeredValue,
          triggeredMetricLabel: metricLabel,
          acknowledged: false,
        };
        newlyTriggered.push(updated);
        return updated;
      });

      if (changed) {
        setAlerts(nextAlerts);
      }

      if (newlyTriggered.length > 0) {
        notifyTriggeredBatch(newlyTriggered);
      }
    },
    [notifyTriggeredBatch]
  );

  const activeAlerts = useMemo(() => alerts.filter((a) => a.status === 'ACTIVE'), [alerts]);
  const triggeredAlerts = useMemo(() => alerts.filter((a) => a.status === 'TRIGGERED'), [alerts]);
  const unreadTriggeredCount = useMemo(
    () => triggeredAlerts.filter((a) => !a.acknowledged).length,
    [triggeredAlerts]
  );

  const getAlertsForCin = useCallback(
    (cin: string) => alerts.filter((a) => a.cin.toUpperCase() === cin.toUpperCase()),
    [alerts]
  );

  const value: PriceAlertContextValue = {
    alerts,
    activeAlerts,
    triggeredAlerts,
    unreadTriggeredCount,
    toastAlerts,
    soundEnabled: prefs.soundEnabled,
    browserNotificationsEnabled: prefs.browserNotificationsEnabled,
    notificationPermission,
    isModalOpen,
    modalInitialIPO,
    modalDefaultTab,
    setSoundEnabled,
    toggleBrowserNotifications,
    openAlertModal,
    closeAlertModal,
    addAlert,
    removeAlert,
    rearmAlert,
    acknowledgeAlert,
    acknowledgeAll,
    clearTriggeredAlerts,
    dismissToast,
    evaluateAgainstIPOs,
    getAlertsForCin,
  };

  return <PriceAlertContext.Provider value={value}>{children}</PriceAlertContext.Provider>;
};

export function usePriceAlerts(): PriceAlertContextValue {
  const ctx = useContext(PriceAlertContext);
  if (!ctx) throw new Error('usePriceAlerts must be used within a PriceAlertProvider');
  return ctx;
}
