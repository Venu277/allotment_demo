import React from 'react';

export const DineYatraLogo: React.FC<{ className?: string }> = ({ className = 'h-6 w-6' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="3" y="3" width="26" height="26" rx="8" stroke="currentColor" strokeWidth="1.6" strokeOpacity="0.22" />
    <rect x="8.5" y="10" width="6.2" height="12" rx="2.6" fill="currentColor" />
    <rect x="17.3" y="10" width="6.2" height="12" rx="2.6" fill="currentColor" fillOpacity="0.48" />
    <path d="M13 16H19" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);
