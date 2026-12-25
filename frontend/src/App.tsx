import React, { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastHost } from './components/ToastHost';
import { DineYatraProvider } from './context/DineYatraContext';
import { LandingPage } from './routes/LandingPage';

const HostPage = lazy(() => import('./routes/HostPage').then((m) => ({ default: m.HostPage })));
const KdsPage = lazy(() => import('./routes/KdsPage').then((m) => ({ default: m.KdsPage })));
const GuestPage = lazy(() => import('./routes/GuestPage').then((m) => ({ default: m.GuestPage })));
const OwnerPage = lazy(() => import('./routes/OwnerPage').then((m) => ({ default: m.OwnerPage })));
const PrivacyPage = lazy(() => import('./routes/PrivacyPage').then((m) => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import('./routes/TermsPage').then((m) => ({ default: m.TermsPage })));
const NotFoundPage = lazy(() => import('./routes/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));

const RouteFallback: React.FC = () => (
  <div className="flex min-h-screen items-center justify-center bg-[var(--surface-bg)] text-xs text-[var(--text-tertiary)]">
    Loading DineYatra…
  </div>
);

export default function App() {
  return (
    <ErrorBoundary>
      <DineYatraProvider>
        <ToastHost />
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/host" element={<HostPage />} />
            <Route path="/kds" element={<KdsPage />} />
            <Route path="/guest" element={<GuestPage />} />
            <Route path="/owner" element={<OwnerPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </DineYatraProvider>
    </ErrorBoundary>
  );
}
