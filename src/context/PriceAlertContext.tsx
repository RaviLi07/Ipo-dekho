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
import { CreatePriceAlertInput, PriceAlert } from '../types/priceAlert';

const STORAGE_KEY = 'ipo_dekho_price_alerts_v1';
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

function loadStoredAlerts(): PriceAlert[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PriceAlert =>
        Boolean(
          item &&
            typeof item.id === 'string' &&
            typeof item.cin === 'string' &&
            typeof item.targetPrice === 'number' &&
            item.targetPrice > 0
        )
    );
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
        typeof parsed.browserNotificationsEnabled === 'boolean'
          ? parsed.browserNotificationsEnabled
          : false,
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

    const notes = [880, 1174.66]; // Crisp A5 -> D6 market chime
    notes.forEach((freq, idx) => {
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
    // Ignore browser autoplay restrictions gracefully
  }
}

function dispatchBrowserNotification(alert: PriceAlert, cmp: number): void {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;
  try {
    const actionLabel = alert.alertType === 'ENTRY' ? 'Entry Target Hit' : 'Exit Target Hit';
    const conditionWord = alert.condition === 'ABOVE_OR_EQUAL' ? 'reached / crossed above' : 'dropped to / below';
    new Notification(`${actionLabel}: ${alert.companyName} (${alert.ticker})`, {
      body: `${alert.exchangeName} CMP ₹${cmp.toFixed(2)} ${conditionWord} your target ₹${alert.targetPrice.toFixed(2)}.${alert.note ? ` Note: ${alert.note}` : ''}`,
      icon: '/favicon.ico',
      tag: `ipo-dekho-alert-${alert.id}`,
    });
  } catch {
    // Some embedded contexts restrict Notification constructor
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
    if (typeof window === 'undefined' || typeof Notification === 'undefined') {
      return 'unsupported';
    }
    return Notification.permission;
  });

  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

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

    if (prefsRef.current.soundEnabled) {
      playAlertChime();
    }
    if (prefsRef.current.browserNotificationsEnabled) {
      newlyTriggered.forEach((alert) => {
        dispatchBrowserNotification(alert, alert.triggeredPrice ?? alert.targetPrice);
      });
    }
  }, []);

  const addAlert = useCallback(
    (input: CreatePriceAlertInput): PriceAlert => {
      const target = Number(input.targetPrice.toFixed(2));
      const createdPrice = Number(input.createdPrice.toFixed(2));
      const nowIso = new Date().toISOString();

      const isImmediatelyHit =
        createdPrice > 0 &&
        ((input.condition === 'ABOVE_OR_EQUAL' && createdPrice >= target) ||
          (input.condition === 'BELOW_OR_EQUAL' && createdPrice <= target));

      const newAlert: PriceAlert = {
        id: `PA-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
        cin: input.cin,
        companyName: input.companyName,
        ticker: input.ticker,
        exchangeName: input.exchangeName || 'NSE',
        alertType: input.alertType,
        condition: input.condition,
        targetPrice: target,
        createdPrice,
        note: input.note?.trim() ? input.note.trim().slice(0, 120) : undefined,
        status: isImmediatelyHit ? 'TRIGGERED' : 'ACTIVE',
        createdAt: nowIso,
        triggeredAt: isImmediatelyHit ? nowIso : undefined,
        triggeredPrice: isImmediatelyHit ? createdPrice : undefined,
        acknowledged: false,
      };

      setAlerts((prev) => [newAlert, ...prev]);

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
              acknowledged: false,
            }
          : a
      )
    );
    setToastAlerts((prev) => prev.filter((t) => t.id !== id));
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

      const byCin = new Map<string, IPORecord>();
      const byTicker = new Map<string, IPORecord>();
      for (const ipo of ipos) {
        if (ipo.issue.status !== 'LISTED' || !ipo.liveQuote || ipo.liveQuote.cmp <= 0) continue;
        byCin.set(ipo.company.cin.toUpperCase(), ipo);
        if (ipo.company.ticker) {
          byTicker.set(ipo.company.ticker.toUpperCase(), ipo);
        }
      }

      if (byCin.size === 0) return;

      const newlyTriggered: PriceAlert[] = [];

      setAlerts((prev) => {
        let changed = false;
        const next = prev.map((alert) => {
          if (alert.status !== 'ACTIVE') return alert;
          const matched =
            byCin.get(alert.cin.toUpperCase()) ||
            (alert.ticker ? byTicker.get(alert.ticker.toUpperCase()) : undefined);
          if (!matched || !matched.liveQuote) return alert;

          const cmp = matched.liveQuote.cmp;
          const hit =
            (alert.condition === 'ABOVE_OR_EQUAL' && cmp >= alert.targetPrice) ||
            (alert.condition === 'BELOW_OR_EQUAL' && cmp <= alert.targetPrice);

          if (!hit) return alert;

          changed = true;
          const updated: PriceAlert = {
            ...alert,
            exchangeName: matched.liveQuote.exchangeName || alert.exchangeName,
            status: 'TRIGGERED',
            triggeredAt: new Date().toISOString(),
            triggeredPrice: cmp,
            acknowledged: false,
          };
          newlyTriggered.push(updated);
          return updated;
        });

        return changed ? next : prev;
      });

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
  if (!ctx) {
    throw new Error('usePriceAlerts must be used within a PriceAlertProvider');
  }
  return ctx;
}
