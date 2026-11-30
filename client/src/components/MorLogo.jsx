import React from 'react';

export function MorLogo({ size = 40 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Mor logo"
    >
      <rect width="64" height="64" rx="16" fill="#C2410C" />
      {/* Minimal four-way mor crossroads */}
      <path d="M32 9V55" stroke="#FFEDD5" strokeWidth="4" strokeLinecap="round" opacity="0.38" />
      <path d="M9 32H55" stroke="#FFEDD5" strokeWidth="4" strokeLinecap="round" opacity="0.38" />
      {/* Clean static bus silhouette at the crossroads */}
      <rect x="19" y="18" width="26" height="26" rx="6" fill="#FFFFFF" />
      <rect x="23" y="22" width="18" height="10" rx="2.5" fill="#C2410C" />
      <circle cx="25" cy="38" r="2.3" fill="#C2410C" />
      <circle cx="39" cy="38" r="2.3" fill="#C2410C" />
      <rect x="23" y="45" width="4" height="3.5" rx="1.5" fill="#FFEDD5" />
      <rect x="37" y="45" width="4" height="3.5" rx="1.5" fill="#FFEDD5" />
    </svg>
  );
}
