import React from 'react';

interface ShinyTextProps {
  text: string;
  className?: string;
}

/** React Bits ShinyText: restrained metallic sheen label. */
export const ShinyText: React.FC<ShinyTextProps> = ({ text, className = '' }) => (
  <span className={`shiny-text inline-block font-medium tracking-tight ${className}`}>{text}</span>
);
