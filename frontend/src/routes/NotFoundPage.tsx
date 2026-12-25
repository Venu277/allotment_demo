import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { DineYatraLogo } from '../components/DineYatraLogo';
import { Footer } from '../components/Footer';

export const NotFoundPage: React.FC = () => (
  <div className="flex min-h-screen flex-col bg-[var(--surface-bg)] text-[var(--text-primary)]">
    <main className="flex flex-1 items-center justify-center px-6 py-20">
      <div className="surface-card w-full max-w-md rounded-3xl p-8 text-center">
        <div className="mx-auto mb-5 flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-bg)]">
          <DineYatraLogo className="h-6 w-6" />
        </div>
        <p className="text-xs font-semibold tracking-widest text-[var(--text-tertiary)] uppercase">Error 404</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Page not found</h1>
        <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
          The route you requested does not exist or may have moved.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-[var(--text-primary)] px-5 py-2.5 text-xs font-medium text-[var(--surface-bg)] transition-opacity hover:opacity-88"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Home
        </Link>
      </div>
    </main>
    <Footer />
  </div>
);
