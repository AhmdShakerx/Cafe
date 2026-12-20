import React, { useEffect, useRef, useState } from 'react';
import { motion, PanInfo } from 'framer-motion';
import {
  AlertCircle,
  Check,
  Coffee,
  Gift,
  Sparkles,
  X,
} from 'lucide-react';

export type NotificationTone = 'success' | 'reward' | 'error' | 'info';

export interface NotificationToastItem {
  id: string;
  title: string;
  subtitle?: string;
  tone: NotificationTone;
  durationMs?: number;
}

interface NotificationToastProps {
  toast: NotificationToastItem;
  onDismiss: (id: string) => void;
}

const TONE_STYLES: Record<
  NotificationTone,
  {
    badgeBg: string;
    iconColor: string;
    barColor: string;
    glowClass: string;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  success: {
    badgeBg: '#EEF4EF',
    iconColor: '#4A6B53',
    barColor: '#4A6B53',
    glowClass: '',
    Icon: Check,
  },
  reward: {
    badgeBg: '#FDF6E9',
    iconColor: '#C06C3E',
    barColor: '#C06C3E',
    glowClass: 'ring-1 ring-[#C06C3E]/25',
    Icon: Gift,
  },
  error: {
    badgeBg: '#FCEFE9',
    iconColor: '#B4533C',
    barColor: '#B4533C',
    glowClass: '',
    Icon: AlertCircle,
  },
  info: {
    badgeBg: '#F4EFE8',
    iconColor: '#6B574B',
    barColor: '#C06C3E',
    glowClass: '',
    Icon: Coffee,
  },
};

export const NotificationToast: React.FC<NotificationToastProps> = ({
  toast,
  onDismiss,
}) => {
  const duration = toast.durationMs ?? 4500;
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(100);
  const remainingRef = useRef<number>(duration);
  const lastTickRef = useRef<number>(performance.now());

  useEffect(() => {
    remainingRef.current = duration;
    lastTickRef.current = performance.now();
    setProgress(100);
  }, [toast.id, duration]);

  useEffect(() => {
    if (paused) return;

    lastTickRef.current = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const delta = now - lastTickRef.current;
      lastTickRef.current = now;
      remainingRef.current = Math.max(0, remainingRef.current - delta);

      const pct = (remainingRef.current / duration) * 100;
      setProgress(pct);

      if (remainingRef.current <= 0) {
        onDismiss(toast.id);
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [paused, duration, onDismiss, toast.id]);

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (info.offset.y < -28 || info.velocity.y < -240) {
      onDismiss(toast.id);
    }
  };

  const style = TONE_STYLES[toast.tone] || TONE_STYLES.info;
  const Icon = style.Icon;

  return (
    <motion.div
      layout
      dir="rtl"
      role="status"
      aria-live="polite"
      drag="y"
      dragConstraints={{ top: -110, bottom: 10 }}
      dragElastic={{ top: 0.45, bottom: 0.1 }}
      onDragEnd={handleDragEnd}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
      initial={{ opacity: 0, y: -20, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -16, scale: 0.96, transition: { duration: 0.18 } }}
      transition={{
        type: 'spring',
        stiffness: 340,
        damping: 26,
        mass: 0.85,
      }}
      style={{
        backgroundColor: 'rgba(255, 252, 248, 0.92)',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        boxShadow: '0 12px 32px rgba(44, 30, 22, 0.12)',
        border: '1px solid rgba(44, 30, 22, 0.08)',
      }}
      className={`pointer-events-auto relative w-full max-w-[390px] overflow-hidden rounded-[20px] px-4 py-3 text-espresso cursor-grab active:cursor-grabbing select-none ${style.glowClass}`}
    >
      {/* Subtle warm honey shimmer for unlocked 11th free reward */}
      {toast.tone === 'reward' && (
        <div
          className="pointer-events-none absolute -top-10 -left-10 h-28 w-28 rounded-full opacity-45 blur-2xl"
          style={{
            background: 'radial-gradient(circle, #E9B97A 0%, transparent 70%)',
          }}
        />
      )}

      <div className="relative z-10 flex items-center gap-3">
        {/* Soft circular icon badge */}
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
          style={{
            backgroundColor: style.badgeBg,
            color: style.iconColor,
          }}
        >
          {toast.tone === 'reward' ? (
            <Sparkles className="h-[18px] w-[18px]" />
          ) : (
            <Icon className="h-[18px] w-[18px]" />
          )}
        </div>

        {/* Clean Arabic RTL Typography (max 2 lines) */}
        <div className="min-w-0 flex-1 text-right">
          <p className="text-[13px] font-extrabold leading-snug text-espresso line-clamp-1">
            {toast.title}
          </p>
          {toast.subtitle && (
            <p className="mt-0.5 text-[11.5px] font-medium leading-snug text-walnut line-clamp-2">
              {toast.subtitle}
            </p>
          )}
        </div>

        {/* Understated close button */}
        <button
          type="button"
          onClick={() => onDismiss(toast.id)}
          aria-label="إغلاق الإشعار"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-walnut/55 transition hover:bg-espresso/[0.06] hover:text-espresso"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Ultra-thin 2px muted caramel progress bar */}
      <div className="absolute inset-x-3 bottom-0 h-[2px] overflow-hidden rounded-full bg-espresso/[0.06]">
        <div
          className="h-full rounded-full transition-[width] duration-75 ease-linear"
          style={{
            width: `${progress}%`,
            backgroundColor: style.barColor,
            opacity: 0.72,
          }}
        />
      </div>
    </motion.div>
  );
};
