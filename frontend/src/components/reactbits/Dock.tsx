import React from 'react';
import { NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';

export interface DockItem {
  to: string;
  label: string;
  icon: React.ReactNode;
}

/** React Bits floating glass Dock for effortless role navigation. */
export const Dock: React.FC<{ items: DockItem[]; className?: string }> = ({ items, className = '' }) => (
  <nav
    aria-label="Workspace dock"
    className={`surface-glass fixed bottom-5 left-1/2 z-40 hidden -translate-x-1/2 items-center gap-1.5 rounded-full px-2.5 py-2 shadow-2xl shadow-black/15 md:flex ${className}`}
  >
    {items.map((item) => (
      <NavLink key={item.to} to={item.to} end={item.to === '/'}>
        {({ isActive }) => (
          <motion.div
            whileHover={{ y: -3, scale: 1.06 }}
            whileTap={{ scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            className={`relative flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-medium transition-colors ${
              isActive
                ? 'text-[var(--surface-bg)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {isActive && (
              <motion.span
                layoutId="dock-pill"
                className="absolute inset-0 -z-10 rounded-full bg-[var(--text-primary)]"
                transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              />
            )}
            <span className="h-3.5 w-3.5">{item.icon}</span>
            <span>{item.label}</span>
          </motion.div>
        )}
      </NavLink>
    ))}
  </nav>
);
