import React from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, ChefHat, Home, LayoutGrid, Smartphone } from 'lucide-react';
import { DineYatraLogo } from './DineYatraLogo';
import { ThemeToggle } from './ThemeToggle';
import { Dock } from './reactbits/Dock';

const DOCK_ITEMS = [
  { to: '/', label: 'Home', icon: <Home className="h-3.5 w-3.5" /> },
  { to: '/host', label: 'Host', icon: <LayoutGrid className="h-3.5 w-3.5" /> },
  { to: '/kds', label: 'KDS', icon: <ChefHat className="h-3.5 w-3.5" /> },
  { to: '/guest', label: 'Guest', icon: <Smartphone className="h-3.5 w-3.5" /> },
  { to: '/owner', label: 'Owner', icon: <BarChart3 className="h-3.5 w-3.5" /> },
];

interface AppShellProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  showDock?: boolean;
}

export const AppShell: React.FC<AppShellProps> = ({
  children,
  title,
  subtitle,
  headerRight,
  showDock = true,
}) => (
  <div className="min-h-screen bg-[var(--surface-bg)] text-[var(--text-primary)]">
    <header className="surface-glass sticky top-0 z-30 border-b border-[var(--border-subtle)] px-4 sm:px-6 lg:px-8">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link to="/" className="flex shrink-0 items-center gap-2 text-[var(--text-primary)]">
            <DineYatraLogo className="h-5 w-5" />
            <span className="text-sm font-semibold tracking-tight">DineYatra</span>
          </Link>
          {title && (
            <>
              <span className="hidden text-[var(--border-strong)] sm:inline">/</span>
              <div className="hidden min-w-0 sm:block">
                <h1 className="truncate text-sm font-medium text-[var(--text-primary)]">{title}</h1>
                {subtitle && <p className="truncate text-[11px] text-[var(--text-tertiary)]">{subtitle}</p>}
              </div>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {headerRight}
          <ThemeToggle compact />
        </div>
      </div>
    </header>

    <main className="mx-auto max-w-7xl px-4 pt-6 pb-28 sm:px-6 lg:px-8">{children}</main>

    {showDock && <Dock items={DOCK_ITEMS} />}
  </div>
);
