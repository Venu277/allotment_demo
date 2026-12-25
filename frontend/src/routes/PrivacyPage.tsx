import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { DineYatraLogo } from '../components/DineYatraLogo';
import { Footer } from '../components/Footer';

export const PrivacyPage: React.FC = () => (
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
          <ShieldCheck className="h-3.5 w-3.5" /> Privacy Notice
        </div>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight">Privacy Policy</h1>
        <p className="mt-2 text-xs text-[var(--text-tertiary)]">Last updated: {new Date().getFullYear()}</p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-[var(--text-secondary)]">
          <section>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Zero Tracking Cookies</h2>
            <p className="mt-2">
              DineYatra does not set advertising cookies, cross-site trackers, or third-party behavioral analytics
              pixels. We use browser <code className="rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 text-xs">localStorage</code>{' '}
              strictly for local UI preferences (such as dark/light theme selection).
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Operational Data</h2>
            <p className="mt-2">
              When connected to a live backend, party names, table preferences, orders, waiter calls, and optional
              visit feedback are stored only to operate restaurant seating and kitchen display workflows. Aggregate
              funnel counters contain no personally identifiable information (PII).
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Right to Delete Your Data</h2>
            <p className="mt-2">
              Guests may request anonymization of their party record and removal of linked feedback, rewards, and
              service-call records at any time via the venue host or the API endpoint{' '}
              <code className="rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 text-xs">DELETE /parties/&#123;id&#125;/data</code>.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Contact</h2>
            <p className="mt-2">
              Questions about this notice can be sent to{' '}
              <a href="mailto:hello@dineyatra.demo" className="text-[var(--accent)] hover:underline">
                hello@dineyatra.demo
              </a>
              .
            </p>
          </section>
        </div>
      </div>
    </main>

    <Footer />
  </div>
);
