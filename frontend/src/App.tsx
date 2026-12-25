import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { DineYatraProvider } from './context/DineYatraContext';
import { ToastHost } from './components/ToastHost';
import { LandingPage } from './routes/LandingPage';
import { HostPage } from './routes/HostPage';
import { KdsPage } from './routes/KdsPage';
import { GuestPage } from './routes/GuestPage';
import { OwnerPage } from './routes/OwnerPage';

export default function App() {
  return (
    <DineYatraProvider>
      <ToastHost />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/host" element={<HostPage />} />
        <Route path="/kds" element={<KdsPage />} />
        <Route path="/guest" element={<GuestPage />} />
        <Route path="/owner" element={<OwnerPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </DineYatraProvider>
  );
}
