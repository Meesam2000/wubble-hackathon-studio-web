import { useState, useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import AuthPage from './pages/Auth';
import StudioPage from './pages/Studio';
import { getCredits } from './api';
import { verifySessionToken } from './utils/authSession';
import type { UserData } from './types/auth';

function App() {
  const [userData, setUserData] = useState<UserData | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  // Auto-login if we have a Wubble JWT session
  useEffect(() => {
    const checkExistingSession = async () => {
      try {
        const sessionToken = localStorage.getItem('wubble_session_jwt');
        if (sessionToken) {
          const session = await verifySessionToken(sessionToken);
          if (session) {
            try {
              // Attempt to refresh credits while we're at it
              const creds = await getCredits();
              setUserData({
                ...session.user,
                credits: creds.credits !== undefined ? creds.credits : session.user.credits
              });
            } catch (error) {
              console.warn("Session found but credit refresh failed, using cached data:", error);
              setUserData(session.user);
            }
          } else {
            localStorage.removeItem('wubble_session_jwt');
            localStorage.removeItem('wubble_api_key');
            setUserData(null);
          }
        } else {
          setUserData(null);
        }
      } catch (err) {
        console.error("Critical error during session restoration:", err);
        setUserData(null);
      } finally {
        setCheckingAuth(false);
      }
    };

    checkExistingSession();
  }, []);

  if (checkingAuth) {
    return (
      <div className="loading-screen">
        <div className="spinner"></div>
        <p>Restoring Studio Session...</p>
      </div>
    );
  }

  return (
    <div className="app-container">
      <Routes>
        <Route 
          path="/auth" 
          element={
            userData ? <Navigate to="/studio" replace /> : <AuthPage onLogin={setUserData} />
          } 
        />
        
        <Route 
          path="/studio" 
          element={
            userData ? (
              <StudioPage 
                userData={userData}
                setUserData={setUserData}
              />
            ) : (
              <Navigate to="/auth" replace />
            )
          } 
        />

        <Route path="/" element={<Navigate to={userData ? "/studio" : "/auth"} replace />} />
      </Routes>
    </div>
  );
}

export default App;
