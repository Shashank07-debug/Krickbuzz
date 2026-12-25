import { Navigate, Route, Routes } from 'react-router-dom';
import { MatchPage } from './pages/MatchPage';
import { PlaceholderPage } from './pages/PlaceholderPage';

export function App() {
  return (
    <>
      <div className="floodlight-backdrop" aria-hidden="true" />
      <div className="floodlight-grain" aria-hidden="true" />
      <div className="relative z-10 min-h-dvh">
        <Routes>
          <Route path="/" element={<Navigate to="/match/demo" replace />} />
          <Route path="/match/:id" element={<MatchPage />} />
          <Route
            path="/login"
            element={
              <PlaceholderPage
                title="Sign in"
                detail="Fan authentication lands in Phase 5. Watching live matches does not require an account."
              />
            }
          />
          <Route
            path="/signup"
            element={
              <PlaceholderPage
                title="Create account"
                detail="Sign up to chat and predict overs. Account creation lands in Phase 5."
              />
            }
          />
          <Route
            path="/auth/callback"
            element={
              <PlaceholderPage
                title="Completing sign in"
                detail="OAuth code exchange lands in Phase 5."
              />
            }
          />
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
