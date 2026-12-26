import { Suspense, lazy, useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { HubPage } from './pages/HubPage';
import { MatchPage } from './pages/MatchPage';
import { LoginPage } from './pages/LoginPage';
import { SignupPage } from './pages/SignupPage';
import { AuthCallbackPage } from './pages/AuthCallbackPage';
import { PwaUpdatePrompt } from './components/PwaUpdatePrompt';
import { useAuthStore } from './stores/useAuthStore';

const LazyAdminPage = lazy(() => import('./pages/AdminPage'));

export function App() {
  const verifySession = useAuthStore((s) => s.verifySession);

  useEffect(() => {
    void verifySession();
  }, [verifySession]);

  return (
    <>
      <div className="floodlight-backdrop" aria-hidden="true" />
      <div className="floodlight-grain" aria-hidden="true" />
      <div className="relative z-10 min-h-dvh">
        <Routes>
          <Route path="/" element={<HubPage />} />
          <Route path="/match/:id" element={<MatchPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route
            path="/admin"
            element={
              <Suspense
                fallback={
                  <main className="mx-auto flex min-h-dvh max-w-[480px] items-center justify-center px-4 font-mono text-[12px] text-muted">
                    Loading match control...
                  </main>
                }
              >
                <LazyAdminPage />
              </Suspense>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
      <PwaUpdatePrompt />
    </>
  );
}
