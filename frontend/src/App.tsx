import React, { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { DineYatraProvider } from './context/DineYatraContext';
import { ToastHost } from './components/ToastHost';
import { LandingPage } from './routes/LandingPage';

const HostPage = lazy(() => import('./routes/HostPage').then((m) => ({ default: m.HostPage })));
const KdsPage = lazy(() => import('./routes/KdsPage').then((m) => ({ default: m.KdsPage })));
const GuestPage = lazy(() => import('./routes/GuestPage').then((m) => ({ default: m.GuestPage })));
const OwnerPage = lazy(() => import('./routes/OwnerPage').then((m) => ({ default: m.OwnerPage })));

const RouteFallback: React.FC = () => (
  <div className="flex min-h-screen items-center justify-center bg-[var(--surface-bg)] text-xs text-[var(--text-tertiary)]">
    Loading DineYatra…
  </div>
);

export default function App() {
  return (
    <DineYatraProvider>
      <ToastHost />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/host" element={<HostPage />} />
          <Route path="/kds" element={<KdsPage />} />
          <Route path="/guest" element={<GuestPage />} />
          <Route path="/owner" element={<OwnerPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </DineYatraProvider>
  );
}
