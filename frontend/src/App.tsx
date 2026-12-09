import React, { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { useAuthStore } from './stores/authStore.js';
import { AppLayout } from './layouts/AppLayout.js';
import { SessionManager } from './components/SessionManager.js';
import { refreshAccessToken } from './api/client.js';
import { ACCESS_TOKEN_KEY, isRefreshSessionExpired, isTokenExpired } from './utils/authToken.js';
import { LoginPage } from './pages/LoginPage.js';
import { RegisterPage } from './pages/RegisterPage.js';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage.js';
import { ResetPasswordPage } from './pages/ResetPasswordPage.js';
import { DashboardPage } from './pages/DashboardPage.js';
import { BoardPage } from './pages/BoardPage.js';
import { InvitePage } from './pages/InvitePage.js';
import { AdminAnalyticsPage } from './pages/AdminAnalyticsPage.js';
import { AdminUsersPage } from './pages/AdminUsersPage.js';
import { useThemeStore } from './stores/themeStore.js';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 1000 * 30, // 30s
      retry: (failureCount, error: any) => {
        const status = error?.response?.status;
        if (status === 401 || status === 403 || status === 404 || error?.isSessionExpired) {
          return false;
        }
        return failureCount < 1;
      },
    },
  },
});

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, accessToken, isLoading, expireSession } = useAuthStore();
  const location = useLocation();
  const [isVerifyingToken, setIsVerifyingToken] = useState(false);

  const token = accessToken || localStorage.getItem(ACCESS_TOKEN_KEY);
  const refreshExpired = isRefreshSessionExpired();
  const tokenNeedsRefresh = Boolean(user && token && !refreshExpired && isTokenExpired(token, 0));

  useEffect(() => {
    if (isLoading) return;

    if (!user || !token || refreshExpired) {
      if (user || token) {
        expireSession(false);
      }
      return;
    }

    if (tokenNeedsRefresh) {
      setIsVerifyingToken(true);
      refreshAccessToken()
        .catch(() => {})
        .finally(() => setIsVerifyingToken(false));
    }
  }, [location.pathname, isLoading, user, token, refreshExpired, tokenNeedsRefresh, expireSession]);

  if (isLoading || isVerifyingToken || tokenNeedsRefresh) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user || !token || refreshExpired) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <>{children}</>;
};

export const App: React.FC = () => {
  const { checkAuth } = useAuthStore();
  const { theme } = useThemeStore();

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <SessionManager />
        <Routes>
          {/* Rutas Públicas */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/invite/:token" element={<InvitePage />} />

          {/* Rutas Protegidas */}
          <Route
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/boards/:boardId" element={<BoardPage />} />
            <Route path="/admin/analytics" element={<AdminAnalyticsPage />} />
            <Route path="/admin/users" element={<AdminUsersPage />} />
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>

      {/* Notificaciones Toast adaptables */}
      <Toaster
        position="bottom-right"
        toastOptions={{
          duration: 3500,
          style: {
            background: theme === 'dark' ? '#0f172a' : '#ffffff',
            color: theme === 'dark' ? '#f8fafc' : '#0f172a',
            border: theme === 'dark' ? '1px solid #1e293b' : '1px solid #e2e8f0',
            borderRadius: '1rem',
            fontSize: '0.8rem',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1)',
          },
          success: {
            iconTheme: {
              primary: '#10b981',
              secondary: theme === 'dark' ? '#0f172a' : '#ffffff',
            },
          },
          error: {
            iconTheme: {
              primary: '#ef4444',
              secondary: theme === 'dark' ? '#0f172a' : '#ffffff',
            },
          },
        }}
      />
    </QueryClientProvider>
  );
};
