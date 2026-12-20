import React from 'react';

/** Minimalist %Arabica / Blue Bottle inspired QAF crest monogram */
export const QafBrandMark: React.FC<{ className?: string; light?: boolean }> = ({
  className = 'w-10 h-10',
  light = false,
}) => (
  <div
    className={`relative flex items-center justify-center rounded-2xl select-none ${
      light
        ? 'bg-oat/10 text-oat border border-oat/20'
        : 'bg-espresso text-oat shadow-sm'
    } ${className}`}
  >
    <svg
      viewBox="0 0 40 40"
      fill="none"
      className="w-6 h-6"
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle cx="20" cy="21" r="10.5" stroke="currentColor" strokeWidth="2.1" />
      <path
        d="M15.8 14.5C18.6 17.8 18.4 23.8 23.8 27.6"
        stroke="#C06C3E"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="17.2" cy="7.5" r="1.7" fill="#C06C3E" />
      <circle cx="22.8" cy="7.5" r="1.7" fill="#C06C3E" />
    </svg>
  </div>
);

/** Custom tactile ink-stamp coffee bean emblem inside filled stamp slots */
export const CoffeeInkStampIcon: React.FC<{ className?: string }> = ({
  className = 'w-5 h-5',
}) => (
  <svg
    viewBox="0 0 28 28"
    fill="none"
    className={className}
    xmlns="http://www.w3.org/2000/svg"
  >
    <ellipse
      cx="14"
      cy="14"
      rx="8.2"
      ry="10.2"
      transform="rotate(-24 14 14)"
      fill="currentColor"
      fillOpacity="0.16"
      stroke="currentColor"
      strokeWidth="1.9"
    />
    <path
      d="M10.8 6.4C13.6 10.6 13.8 16.9 17.2 21.6"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

/** Google Wallet native-inspired emblem */
export const GoogleWalletBadgeIcon: React.FC<{ className?: string }> = ({
  className = 'w-5 h-5',
}) => (
  <svg viewBox="0 0 28 22" fill="none" className={className}>
    <rect x="1" y="3" width="26" height="17" rx="4.5" fill="#4A6B53" />
    <rect x="2.5" y="5.5" width="23" height="12" rx="3.5" fill="#C06C3E" />
    <rect x="4" y="8" width="20" height="10.5" rx="3" fill="#2C1E16" />
    <circle cx="20" cy="13.2" r="1.8" fill="#EFEAE1" />
  </svg>
);
