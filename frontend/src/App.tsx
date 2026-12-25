import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { LandingPage } from './routes/LandingPage';
import { AppShell } from './components/AppShell';

const PlaceholderView: React.FC<{ title: string; subtitle: string }> = ({ title, subtitle }) => (
  <AppShell title={title} subtitle={subtitle}>
    <div className="surface-card rounded-3xl p-12 text-center">
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      <p className="mt-2 text-sm text-[var(--text-secondary)]">{subtitle}</p>
    </div>
  </AppShell>
);

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/host" element={<PlaceholderView title="Host Console" subtitle="Live SVG floor map & 2+2 merge" />} />
      <Route path="/kds" element={<PlaceholderView title="Kitchen Display" subtitle="Station ticket board" />} />
      <Route path="/guest" element={<PlaceholderView title="Guest QR" subtitle="Menu, ETA, WiFi & rating" />} />
      <Route path="/owner" element={<PlaceholderView title="Owner Analytics" subtitle="Load telemetry & Rush lab" />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
