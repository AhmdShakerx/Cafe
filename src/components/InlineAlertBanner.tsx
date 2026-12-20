import React from 'react';
import { AlertCircle, CheckCircle2, Info, Sparkles } from 'lucide-react';
import { NotificationTone } from './NotificationToast';

interface InlineAlertBannerProps {
  tone?: NotificationTone;
  title?: string;
  message: string;
  action?: React.ReactNode;
  darkSurface?: boolean;
  className?: string;
}

const LIGHT_TONES: Record<
  NotificationTone,
  {
    surface: string;
    border: string;
    badgeBg: string;
    iconColor: string;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  success: {
    surface: 'rgba(255, 252, 248, 0.92)',
    border: 'rgba(74, 107, 83, 0.18)',
    badgeBg: '#EEF4EF',
    iconColor: '#4A6B53',
    Icon: CheckCircle2,
  },
  reward: {
    surface: 'rgba(255, 252, 248, 0.94)',
    border: 'rgba(192, 108, 62, 0.24)',
    badgeBg: '#FDF6E9',
    iconColor: '#C06C3E',
    Icon: Sparkles,
  },
  error: {
    surface: 'rgba(255, 252, 248, 0.94)',
    border: 'rgba(180, 83, 60, 0.2)',
    badgeBg: '#FCEFE9',
    iconColor: '#B4533C',
    Icon: AlertCircle,
  },
  info: {
    surface: 'rgba(255, 252, 248, 0.92)',
    border: 'rgba(44, 30, 22, 0.08)',
    badgeBg: '#F4EFE8',
    iconColor: '#6B574B',
    Icon: Info,
  },
};

export const InlineAlertBanner: React.FC<InlineAlertBannerProps> = ({
  tone = 'info',
  title,
  message,
  action,
  darkSurface = false,
  className = '',
}) => {
  const cfg = LIGHT_TONES[tone];
  const Icon = cfg.Icon;

  if (darkSurface) {
    return (
      <div
        dir="rtl"
        style={{
          backgroundColor:
            tone === 'reward'
              ? 'rgba(253, 246, 233, 0.12)'
              : tone === 'error'
              ? 'rgba(252, 239, 233, 0.11)'
              : 'rgba(248, 245, 240, 0.08)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          border:
            tone === 'reward'
              ? '1px solid rgba(233, 185, 122, 0.32)'
              : tone === 'error'
              ? '1px solid rgba(230, 165, 148, 0.28)'
              : '1px solid rgba(248, 245, 240, 0.12)',
        }}
        className={`rounded-[18px] px-4 py-3 flex items-start gap-3 text-right ${className}`}
      >
        <div
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full mt-0.5"
          style={{
            backgroundColor: cfg.badgeBg,
            color: cfg.iconColor,
          }}
        >
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          {title && (
            <p className="text-xs font-extrabold text-oat leading-snug">{title}</p>
          )}
          <p className="text-xs font-medium text-oat/85 leading-relaxed mt-0.5">
            {message}
          </p>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      style={{
        backgroundColor: cfg.surface,
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        border: `1px solid ${cfg.border}`,
        boxShadow: '0 8px 24px rgba(44, 30, 22, 0.06)',
      }}
      className={`rounded-[18px] px-4 py-3 flex items-start gap-3 text-right ${className}`}
    >
      <div
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
        style={{
          backgroundColor: cfg.badgeBg,
          color: cfg.iconColor,
        }}
      >
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        {title && (
          <p className="text-xs font-extrabold text-espresso leading-snug">{title}</p>
        )}
        <p className="text-xs font-medium text-walnut leading-relaxed mt-0.5">
          {message}
        </p>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
};
