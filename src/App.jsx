import './App.css';
import React, { useState, useEffect } from 'react';
import { useNavigate, Route, Routes, Navigate } from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './services/firebase';
import {
  migrateLegacyOwnerDataIfNeeded,
  clearLocalUserSession
} from './utils/userDb';
import Login from './pages/Login';
import Register from './pages/Register';
import Expense from './pages/Expense';
import { ThemeProvider } from './contexts/ThemeContext';
import { LuCrown } from 'react-icons/lu';

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        await migrateLegacyOwnerDataIfNeeded(firebaseUser);
        setIsAuthenticated(true);
      } else {
        clearLocalUserSession();
        setIsAuthenticated(false);
      }
      setAuthReady(true);
    });

    return () => unsubscribe();
  }, []);

  if (!authReady) {
    return (
      <ThemeProvider>
        <div className="min-h-screen w-full flex flex-col items-center justify-center bg-[#070A12] text-slate-200 gap-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-400/15 border border-amber-400/30 text-amber-400 flex items-center justify-center shadow-[0_0_32px_rgba(245,158,11,0.2)] animate-pulse">
            <LuCrown className="w-6 h-6" />
          </div>
          <p className="text-[13px] font-medium text-slate-400">Verifying secure session...</p>
        </div>
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider>
      <div className="App">
        <Routes>
          <Route
            path="/"
            element={
              isAuthenticated ? (
                <Navigate to="/expense" replace />
              ) : (
                <Login setIsAuthenticated={setIsAuthenticated} />
              )
            }
          />
          <Route
            path="/register"
            element={
              isAuthenticated ? (
                <Navigate to="/expense" replace />
              ) : (
                <Register setIsAuthenticated={setIsAuthenticated} />
              )
            }
          />
          <Route
            path="/expense/*"
            element={
              <PrivateRoute isAuthenticated={isAuthenticated}>
                <Expense setIsAuthenticated={setIsAuthenticated} />
              </PrivateRoute>
            }
          />
          <Route
            path="*"
            element={
              isAuthenticated ? <Navigate to="/expense" replace /> : <Navigate to="/" replace />
            }
          />
        </Routes>
      </div>
    </ThemeProvider>
  );
}

const PrivateRoute = ({ isAuthenticated, children }) => {
  const navigate = useNavigate();

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/');
    }
  }, [isAuthenticated, navigate]);

  return isAuthenticated ? children : null;
};

export default App;
