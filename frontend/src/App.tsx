import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { DineYatraProvider } from './context/DineYatraContext';
import { ToastHost } from './components/ToastHost';
import { LandingPage } from './routes/LandingPage';
import { HostPage } from './routes/HostPage';
import { KdsPage } from './routes/KdsPage';
import { GuestPage } from './routes/GuestPage';
import { AppShell } from './components/AppShell';

const OwnerPlaceholder: React.FC = () => (
  <AppShell title="Owner Analytics" subtitle="SimPy rush charts & alerts arriving in Step 6">
    <div className="surface-card rounded-3xl p-12 text-center">
      <h2 className="text-2xl font-semibold tracking-tight">Owner Lab</h2>
      <p className="mt-2 text-sm text-[var(--text-secondary)]">
        Recharts Rush benchmark &amp; alert feed will mount here next.
      </p>
    </div>
  </AppShell>
);

export default function App() {
  return (
    <DineYatraProvider>
      <ToastHost />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/host" element={<HostPage />} />
        <Route path="/kds" element={<KdsPage />} />
        <Route path="/guest" element={<GuestPage />} />
        <Route path="/owner" element={<OwnerPlaceholder />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </DineYatraProvider>
  );
}
