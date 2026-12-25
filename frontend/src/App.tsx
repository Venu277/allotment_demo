import React, { Suspense, lazy, useCallback, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { IntroSplash } from './components/IntroSplash';
import { ToastHost } from './components/ToastHost';
import { DineYatraProvider } from './context/DineYatraContext';
import { LandingPage } from './routes/LandingPage';

const IntroPage = lazy(() => import('./routes/IntroPage').then((m) => ({ default: m.IntroPage })));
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

function shouldShowIntro(): boolean {
  try {
    if (window.location.pathname !== '/') return false;
    return window.sessionStorage.getItem('dy_intro_seen') !== '1';
  } catch {
    return false;
  }
}

export default function App() {
  const [showIntro, setShowIntro] = useState<boolean>(shouldShowIntro);

  const handleIntroDone = useCallback(() => {
    setShowIntro(false);
    try {
      window.sessionStorage.setItem('dy_intro_seen', '1');
    } catch {
      // sessionStorage unavailable
    }
  }, []);

  return (
    <ErrorBoundary>
      <DineYatraProvider>
        <IntroSplash visible={showIntro} onComplete={handleIntroDone} autoCloseMs={2800} />
        <ToastHost />
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/intro" element={<IntroPage />} />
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
