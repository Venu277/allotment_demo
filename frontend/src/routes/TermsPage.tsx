import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, FileText } from 'lucide-react';
import { DineYatraLogo } from '../components/DineYatraLogo';
import { Footer } from '../components/Footer';

export const TermsPage: React.FC = () => (
  <div className="flex min-h-screen flex-col bg-[var(--surface-bg)] text-[var(--text-primary)]">
    <header className="border-b border-[var(--border-subtle)] bg-[var(--surface-glass)] px-6 py-4 backdrop-blur-md">
      <div className="mx-auto flex max-w-4xl items-center justify-between">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold">
          <DineYatraLogo className="h-5 w-5" />
          DineYatra
        </Link>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Home
        </Link>
      </div>
    </header>

    <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-14">
      <div className="surface-card rounded-3xl p-8 md:p-10">
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-bg)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]">
          <FileText className="h-3.5 w-3.5" /> Terms of Use
        </div>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight">Terms of Use</h1>
        <p className="mt-2 text-xs text-[var(--text-tertiary)]">Last updated: {new Date().getFullYear()}</p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-[var(--text-secondary)]">
          <section>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Demo &amp; Software License</h2>
            <p className="mt-2">
              DineYatra is provided as-is under the MIT License for demonstration, evaluation, and restaurant workflow
              prototyping. Availability and uptime of any hosted preview environment are not guaranteed.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Simulated Metrics Notice</h2>
            <p className="mt-2">
              Rush simulation benchmarks, wait-time deltas, and no-show risk scores displayed in DineYatra are
              synthetic, simulated outputs generated for demonstration purposes and do not represent measured results
              from live venues.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Acceptable Use &amp; Reviews</h2>
            <p className="mt-2">
              Users must not attempt to abuse ordering endpoints, bypass authentication controls, or interfere with
              other dining parties. Public review links are presented equally to all guests regardless of star rating;
              incentivizing or gating reviews is prohibited.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Data Deletion</h2>
            <p className="mt-2">
              For details on local browser storage and guest data deletion rights, please read our{' '}
              <Link to="/privacy" className="text-[var(--accent)] hover:underline">
                Privacy Policy
              </Link>
              .
            </p>
          </section>
        </div>
      </div>
    </main>

    <Footer />
  </div>
);
