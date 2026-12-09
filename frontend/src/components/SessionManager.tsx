import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore, registerAuthUiCallbacks } from '../stores/authStore.js';
import { refreshAccessToken } from '../api/client.js';
import {
  ACCESS_TOKEN_KEY,
  getRefreshExpirationMs,
  getTokenExpirationMs,
  isPublicAuthRoute,
  isRefreshSessionExpired,
  isTokenExpired,
} from '../utils/authToken.js';

const MAX_TIMEOUT_MS = 2_147_483_647;

export const SessionManager: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, accessToken, sessionRevision, expireSession, clearAuthState } = useAuthStore();

  useEffect(() => {
    registerAuthUiCallbacks({
      navigateToLogin: () => navigate('/login', { replace: true }),
      clearQueryCache: () => {
        queryClient.cancelQueries();
        queryClient.clear();
      },
    });
  }, [navigate, queryClient]);

  // Vigilancia proactiva de expiración de Access Token y Refresh Session
  useEffect(() => {
    if (!user) return;

    const token = accessToken || localStorage.getItem(ACCESS_TOKEN_KEY);
    if (!token || isRefreshSessionExpired()) {
      expireSession(true);
      return;
    }

    const accessExpMs = getTokenExpirationMs(token);
    if (accessExpMs === null) {
      expireSession(true);
      return;
    }

    const timers: ReturnType<typeof setTimeout>[] = [];

    const refreshExpMs = getRefreshExpirationMs();
    if (refreshExpMs !== null) {
      const refreshRemaining = refreshExpMs - Date.now();
      if (refreshRemaining <= 0) {
        expireSession(true);
        return;
      }
      if (refreshRemaining <= MAX_TIMEOUT_MS) {
        timers.push(
          setTimeout(() => {
            expireSession(true);
          }, refreshRemaining)
        );
      }
    }

    // Intentar renovar 5s antes de que venza el access token (o inmediatamente si ya venció).
    // Si el refresh token expiró o fue revocado en backend, refreshAccessToken() dispara expireSession().
    const accessLeadMs = Math.max(0, accessExpMs - Date.now() - 5000);
    const scheduleAccessCheck = (delay: number) => {
      const clampedDelay = Math.min(delay, MAX_TIMEOUT_MS);
      const timer = setTimeout(() => {
        if (delay > MAX_TIMEOUT_MS) {
          const latestToken = localStorage.getItem(ACCESS_TOKEN_KEY);
          const latestExp = getTokenExpirationMs(latestToken);
          if (!latestExp) {
            expireSession(true);
            return;
          }
          scheduleAccessCheck(Math.max(0, latestExp - Date.now() - 5000));
          return;
        }
        refreshAccessToken().catch(() => {
          // expireSession ya se ejecuta desde refreshAccessToken cuando corresponde
        });
      }, clampedDelay);
      timers.push(timer);
    };

    scheduleAccessCheck(accessLeadMs);

    return () => {
      timers.forEach(clearTimeout);
    };
  }, [user, accessToken, sessionRevision, expireSession]);

  // Verificación al volver a la pestaña/ventana y sincronización entre pestañas
  useEffect(() => {
    const verifyActiveSession = () => {
      if (!useAuthStore.getState().user) return;
      const token = localStorage.getItem(ACCESS_TOKEN_KEY);

      if (!token || isRefreshSessionExpired()) {
        expireSession(true);
        return;
      }

      if (isTokenExpired(token, 5000)) {
        refreshAccessToken().catch(() => {});
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        verifyActiveSession();
      }
    };

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === ACCESS_TOKEN_KEY) {
        if (!event.newValue) {
          clearAuthState();
          if (!isPublicAuthRoute(window.location.pathname)) {
            navigate('/login', { replace: true });
          }
        } else {
          useAuthStore.setState((state) => ({
            accessToken: event.newValue,
            sessionRevision: state.sessionRevision + 1,
          }));
        }
      }
    };

    window.addEventListener('focus', verifyActiveSession);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.removeEventListener('focus', verifyActiveSession);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [clearAuthState, expireSession, navigate]);

  return null;
};
