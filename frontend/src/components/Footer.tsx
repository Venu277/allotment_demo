import React from 'react';
import { Link } from 'react-router-dom';
import { DineYatraLogo } from './DineYatraLogo';
import { useTheme } from '../context/ThemeContext';

export const Footer: React.FC = () => {
  const { theme } = useTheme();

  return (
    <footer className="border-t border-[var(--border-subtle)] bg-[var(--surface-bg)] px-6 py-16 transition-colors md:px-10">
      <div className="mx-auto max-w-6xl">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="md:col-span-5">
            <Link to="/" className="inline-flex items-center gap-2.5 text-[var(--text-primary)]">
              <DineYatraLogo className="h-6 w-6" />
              <span className="text-base font-semibold tracking-tight">DineYatra</span>
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-[var(--text-secondary)]">
              Kitchen-aware seating intelligence for modern dining rooms. Unifying guest QR ordering, live kitchen
              load telemetry, adaptive 2+2 table merging, and rush simulation in a single calm interface.
            </p>
            <p className="mt-4 text-xs text-[var(--text-tertiary)]">
              Theme active: {theme === 'dark' ? 'Obsidian Dark' : 'Alabaster Light'} · Built for Venu277/allotment_demo
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7">
            <div>
              <h3 className="text-xs font-semibold tracking-wider text-[var(--text-primary)] uppercase">Workspace</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-[var(--text-secondary)]">
                <li>
                  <Link to="/host" className="transition-colors hover:text-[var(--text-primary)]">
                    Host Console
                  </Link>
                </li>
                <li>
                  <Link to="/kds" className="transition-colors hover:text-[var(--text-primary)]">
                    Kitchen Display
                  </Link>
                </li>
                <li>
                  <Link to="/guest" className="transition-colors hover:text-[var(--text-primary)]">
                    Guest QR Menu
                  </Link>
                </li>
                <li>
                  <Link to="/owner" className="transition-colors hover:text-[var(--text-primary)]">
                    Owner Analytics
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold tracking-wider text-[var(--text-primary)] uppercase">Platform</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-[var(--text-secondary)]">
                <li>
                  <a href={`${import.meta.env.BASE_URL}#features`} className="transition-colors hover:text-[var(--text-primary)]">
                    Features
                  </a>
                </li>
                <li>
                  <a href={`${import.meta.env.BASE_URL}#architecture`} className="transition-colors hover:text-[var(--text-primary)]">
                    Closed Loop
                  </a>
                </li>
                <li>
                  <a href={`${import.meta.env.BASE_URL}#try-now`} className="transition-colors hover:text-[var(--text-primary)]">
                    Try Now
                  </a>
                </li>
                <li>
                  <a
                    href="https://github.com/Venu277/allotment_demo"
                    target="_blank"
                    rel="noreferrer"
                    className="transition-colors hover:text-[var(--text-primary)]"
                  >
                    GitHub Repo
                  </a>
                </li>
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <h3 className="text-xs font-semibold tracking-wider text-[var(--text-primary)] uppercase">Company</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-[var(--text-secondary)]">
                <li>DineYatra Labs</li>
                <li>Bengaluru &amp; Global</li>
                <li>
                  <a
                    href="mailto:hello@dineyatra.demo"
                    className="transition-colors hover:text-[var(--text-primary)]"
                  >
                    hello@dineyatra.demo
                  </a>
                </li>
                <li className="text-xs text-[var(--text-tertiary)]">React · Vite · FastAPI · OR-Tools</li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-6 text-xs text-[var(--text-tertiary)] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-4">
            <p>© {new Date().getFullYear()} DineYatra · allotment_demo. MIT License.</p>
            <Link to="/privacy" className="transition-colors hover:text-[var(--text-primary)]">
              Privacy
            </Link>
            <Link to="/terms" className="transition-colors hover:text-[var(--text-primary)]">
              Terms
            </Link>
          </div>
          <p className="max-w-lg sm:text-right">
            Simulation &amp; policy notice: Rush benchmarks and no-show risk scores use synthetic simulated data (not
            measured venue results). Review links are always shown equally to all guests.
          </p>
        </div>
      </div>
    </footer>
  );
};
