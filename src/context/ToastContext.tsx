import React, { createContext, useCallback, useContext, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import {
  NotificationToast,
  NotificationToastItem,
  NotificationTone,
} from '../components/NotificationToast';

// Accept both semantic tones and legacy tone aliases cleanly
export type ToastTone =
  | NotificationTone
  | 'sage'
  | 'caramel'
  | 'espresso';

function normalizeTone(tone: ToastTone): NotificationTone {
  switch (tone) {
    case 'success':
    case 'sage':
      return 'success';
    case 'reward':
    case 'caramel':
      return 'reward';
    case 'error':
      return 'error';
    case 'info':
    case 'espresso':
    default:
      return 'info';
  }
}

interface ToastContextValue {
  showToast: (
    title: string,
    subtitle?: string,
    tone?: ToastTone,
    durationMs?: number
  ) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [toasts, setToasts] = useState<NotificationToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (
      title: string,
      subtitle?: string,
      tone: ToastTone = 'info',
      durationMs = 4600
    ) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const nextItem: NotificationToastItem = {
        id,
        title,
        subtitle,
        tone: normalizeTone(tone),
        durationMs,
      };
      // Keep stack concise (max 2 visible) so mobile headers & QR buttons are never obscured
      setToasts((prev) => [nextItem, ...prev].slice(0, 2));
    },
    []
  );

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}

      {/* Mobile: top-center (safe-area friendly like iOS). Desktop (RTL): bottom-left */}
      <div
        aria-label="إشعارات التطبيق"
        className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-[60] flex flex-col items-center gap-2.5 px-3.5 sm:inset-x-auto sm:top-auto sm:bottom-6 sm:left-6 sm:items-start sm:px-0 sm:w-[390px]"
      >
        <AnimatePresence mode="popLayout">
          {toasts.map((toast) => (
            <NotificationToast
              key={toast.id}
              toast={toast}
              onDismiss={dismissToast}
            />
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
