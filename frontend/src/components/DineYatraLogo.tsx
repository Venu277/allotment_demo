import React from 'react';

export const DineYatraLogo: React.FC<{ className?: string }> = ({ className = 'h-7 w-7' }) => (
  <img
    src={`${import.meta.env.BASE_URL}dineyatra-logo.jpg`}
    alt="DineYatra"
    className={`shrink-0 rounded-md bg-white object-contain ring-1 ring-black/10 ${className}`}
  />
);
