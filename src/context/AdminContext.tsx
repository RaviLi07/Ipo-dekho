import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  AdminRole,
  AdminSession,
  AuditLogEntry,
  DEFAULT_COMPLIANCE_CONFIG,
  GlobalComplianceConfig,
  formatCurrentISTTimestamp,
} from '../types/admin';

export interface AdminToast {
  id: string;
  tone: 'success' | 'warning' | 'error' | 'info';
  title: string;
  detail?: string;
}

interface AdminContextValue {
  session: AdminSession | null;
  isAuthenticated: boolean;
  isAdminView: boolean;
  isAuthModalOpen: boolean;
  openAdminConsole: () => void;
  exitAdminConsole: () => void;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  setSessionFromServer: (session: AdminSession) => void;
  logout: () => Promise<void>;
  auditLog: AuditLogEntry[];
  appendAuditEntries: (entries: AuditLogEntry[]) => void;
  refreshAuditLog: () => Promise<void>;
  complianceConfig: GlobalComplianceConfig;
  saveComplianceConfig: (next: GlobalComplianceConfig) => Promise<boolean>;
  toasts: AdminToast[];
  pushToast: (toast: Omit<AdminToast, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const AdminContext = createContext<AdminContextValue | undefined>(undefined);

function isAdminPathname(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.replace(/\/+$/, '') === '/admin';
}

export const AdminProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Security: Bearer session token lives strictly in React memory (never persisted to localStorage/sessionStorage)
  const [session, setSession] = useState<AdminSession | null>(null);
  const [isAdminView, setIsAdminView] = useState<boolean>(() => isAdminPathname());
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(() => isAdminPathname());
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([]);
  const [complianceConfig, setComplianceConfig] = useState<GlobalComplianceConfig>(DEFAULT_COMPLIANCE_CONFIG);
  const [toasts, setToasts] = useState<AdminToast[]>([]);

  const pushToast = useCallback((toast: Omit<AdminToast, 'id'>) => {
    const id = `TOAST-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Load live global compliance config on mount
  useEffect(() => {
    fetch('/api/v1/compliance', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (payload?.success && payload.data) {
          setComplianceConfig(payload.data);
        }
      })
      .catch(() => {});
  }, []);

  // Keep /admin URL synced with browser back/forward navigation
  useEffect(() => {
    const handlePopState = () => {
      const onAdmin = isAdminPathname();
      setIsAdminView(onAdmin);
      if (onAdmin && !session) {
        setIsAuthModalOpen(true);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [session]);

  const refreshAuditLog = useCallback(async () => {
    if (!session?.token) return;
    try {
      const res = await fetch('/api/v1/admin/audit', {
        headers: { Authorization: `Bearer ${session.token}` },
        cache: 'no-store',
      });
      if (!res.ok) return;
      const payload = await res.json();
      if (payload?.success && Array.isArray(payload.data)) {
        setAuditLog(payload.data);
      }
    } catch {
      // Keep local audit log
    }
  }, [session?.token]);

  useEffect(() => {
    if (session?.token) {
      void refreshAuditLog();
    }
  }, [session?.token, refreshAuditLog]);

  const appendAuditEntries = useCallback((entries: AuditLogEntry[]) => {
    if (!entries.length) return;
    setAuditLog((prev) => [...entries, ...prev].slice(0, 500));
  }, []);

  const openAdminConsole = useCallback(() => {
    if (typeof window !== 'undefined' && !isAdminPathname()) {
      window.history.pushState({}, '', '/admin');
    }
    if (session) {
      setIsAdminView(true);
      setIsAuthModalOpen(false);
    } else {
      setIsAdminView(true);
      setIsAuthModalOpen(true);
    }
  }, [session]);

  const exitAdminConsole = useCallback(() => {
    setIsAdminView(false);
    setIsAuthModalOpen(false);
    if (typeof window !== 'undefined' && isAdminPathname()) {
      window.history.pushState({}, '', '/');
    }
  }, []);

  const openAuthModal = useCallback(() => {
    setIsAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
    if (!session && isAdminView) {
      setIsAdminView(false);
      if (typeof window !== 'undefined' && isAdminPathname()) {
        window.history.pushState({}, '', '/');
      }
    }
  }, [session, isAdminView]);

  const setSessionFromServer = useCallback(
    (nextSession: AdminSession) => {
      setSession(nextSession);
      setIsAuthModalOpen(false);
      setIsAdminView(true);
      if (typeof window !== 'undefined' && !isAdminPathname()) {
        window.history.pushState({}, '', '/admin');
      }
      pushToast({
        tone: 'success',
        title: `Signed in as ${nextSession.operatorName}`,
        detail: `Role: ${nextSession.role.replace(/_/g, ' ')} • ${nextSession.signedInAtIst}`,
      });
    },
    [pushToast]
  );

  const logout = useCallback(async () => {
    const token = session?.token;
    setSession(null);
    setIsAdminView(false);
    setIsAuthModalOpen(false);
    if (typeof window !== 'undefined' && isAdminPathname()) {
      window.history.pushState({}, '', '/');
    }
    if (token) {
      try {
        await fetch('/api/v1/admin/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Ignore network error on logout
      }
    }
    pushToast({ tone: 'info', title: 'Admin session closed', detail: 'Returned to public terminal.' });
  }, [session?.token, pushToast]);

  const saveComplianceConfig = useCallback(
    async (next: GlobalComplianceConfig): Promise<boolean> => {
      if (!session?.token) return false;
      try {
        const res = await fetch('/api/v1/admin/compliance', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify(next),
        });
        const payload = await res.json();
        if (!res.ok || !payload?.success) {
          pushToast({
            tone: 'error',
            title: 'Compliance update rejected',
            detail: payload?.error || 'Super Admin privileges required.',
          });
          return false;
        }
        setComplianceConfig(payload.data);
        if (payload.auditEntry) {
          appendAuditEntries([payload.auditEntry]);
        }
        pushToast({
          tone: 'success',
          title: 'Global compliance & banner updated',
          detail: `Published live at ${formatCurrentISTTimestamp()}`,
        });
        return true;
      } catch {
        pushToast({ tone: 'error', title: 'Network error saving compliance config' });
        return false;
      }
    },
    [session?.token, appendAuditEntries, pushToast]
  );

  return (
    <AdminContext.Provider
      value={{
        session,
        isAuthenticated: !!session,
        isAdminView,
        isAuthModalOpen,
        openAdminConsole,
        exitAdminConsole,
        openAuthModal,
        closeAuthModal,
        setSessionFromServer,
        logout,
        auditLog,
        appendAuditEntries,
        refreshAuditLog,
        complianceConfig,
        saveComplianceConfig,
        toasts,
        pushToast,
        dismissToast,
      }}
    >
      {children}
    </AdminContext.Provider>
  );
};

export function useAdmin(): AdminContextValue {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error('useAdmin must be used within AdminProvider');
  return ctx;
}

export type { AdminRole };
