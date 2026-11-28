import React from 'react';

export function MorLogo({ size = 38 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Mor logo"
    >
      <rect width="64" height="64" rx="16" fill="#0F172A" />
      {/* Four-way mor crossroads */}
      <path d="M32 8V56" stroke="#FACC15" strokeWidth="5" strokeLinecap="round" opacity="0.35" />
      <path d="M8 32H56" stroke="#FACC15" strokeWidth="5" strokeLinecap="round" opacity="0.35" />
      {/* Location pin / "o" crossing hub */}
      <circle cx="32" cy="32" r="14" fill="#FACC15" />
      <circle cx="32" cy="32" r="6" fill="#0F172A" />
      <circle cx="32" cy="14" r="3" fill="#FACC15" />
      <circle cx="32" cy="50" r="3" fill="#FACC15" />
      <circle cx="14" cy="32" r="3" fill="#FACC15" />
      <circle cx="50" cy="32" r="3" fill="#FACC15" />
    </svg>
  );
}
