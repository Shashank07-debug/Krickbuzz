import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { MatchPage } from './pages/MatchPage';
import { LoginPage } from './pages/LoginPage';
import { SignupPage } from './pages/SignupPage';
import { AuthCallbackPage } from './pages/AuthCallbackPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { useAuthStore } from './stores/useAuthStore';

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
          <Route path="/" element={<Navigate to="/match/demo" replace />} />
          <Route path="/match/:id" element={<MatchPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route
            path="/admin"
            element={
              <PlaceholderPage
                title="Match control"
                detail="Admin simulator controls (START, PAUSE, INJECT_EVENT) land in Phase 6."
              />
            }
          />
          <Route path="*" element={<Navigate to="/match/demo" replace />} />
        </Routes>
      </div>
    </>
  );
}
