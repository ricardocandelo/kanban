import axios from 'axios';
import {
  ACCESS_TOKEN_KEY,
  isRefreshSessionExpired,
  isTokenExpired,
  setStoredRefreshExpiration,
} from '../utils/authToken.js';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

const PUBLIC_AUTH_ENDPOINTS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
  '/auth/forgot-password',
  '/auth/reset-password',
];

const isPublicEndpoint = (url?: string): boolean => {
  if (!url) return false;
  if (PUBLIC_AUTH_ENDPOINTS.some((endpoint) => url.includes(endpoint))) return true;
  if (/^\/invite\/[^/]+$/.test(url)) return true;
  return false;
};

type SessionHandlers = {
  onExpired?: () => void;
  onRefreshed?: (token: string, refreshExpiresAt?: string) => void;
};

let sessionHandlers: SessionHandlers = {};
let refreshPromise: Promise<string> | null = null;

export const setSessionHandlers = (handlers: SessionHandlers) => {
  sessionHandlers = handlers;
};

export const createSessionExpiredError = (message = 'Sesión expirada') => {
  const err: any = new Error(message);
  err.isSessionExpired = true;
  err.response = { status: 401, data: { success: false, message } };
  return err;
};

export const isSessionExpiredError = (error: any): boolean => {
  return Boolean(error?.isSessionExpired || error?.response?.status === 401);
};

export const refreshAccessToken = async (): Promise<string> => {
  if (isRefreshSessionExpired()) {
    sessionHandlers.onExpired?.();
    throw createSessionExpiredError();
  }

  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const { data } = await axios.post(
        `${API_BASE_URL}/auth/refresh`,
        {},
        { withCredentials: true }
      );

      const newAccessToken: string = data.data.accessToken;
      const refreshExpiresAt: string | undefined = data.data.refreshExpiresAt;

      localStorage.setItem(ACCESS_TOKEN_KEY, newAccessToken);
      setStoredRefreshExpiration(refreshExpiresAt);
      api.defaults.headers.common.Authorization = `Bearer ${newAccessToken}`;
      sessionHandlers.onRefreshed?.(newAccessToken, refreshExpiresAt);

      return newAccessToken;
    } catch (error: any) {
      const status = error?.response?.status;
      if (status === 401 || status === 403 || !error?.response) {
        sessionHandlers.onExpired?.();
      }
      throw createSessionExpiredError();
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
};

// Interceptor de Petición: Adjuntar Access Token vigente o refrescar proactivamente
api.interceptors.request.use(async (config) => {
  if (isPublicEndpoint(config.url)) {
    return config;
  }

  let token = localStorage.getItem(ACCESS_TOKEN_KEY);

  if (!token || isRefreshSessionExpired()) {
    sessionHandlers.onExpired?.();
    return Promise.reject(createSessionExpiredError());
  }

  // Si el access token ya expiró o vence en los próximos 5 segundos, renovar antes de enviar
  if (isTokenExpired(token, 5000)) {
    token = await refreshAccessToken();
  }

  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

// Interceptor de Respuesta: Manejo automático de Refresh Token y expiración inmediata
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config as any;

    if (error.response?.status === 401 && originalRequest) {
      if (isPublicEndpoint(originalRequest.url)) {
        return Promise.reject(error);
      }

      if (originalRequest._retry) {
        sessionHandlers.onExpired?.();
        return Promise.reject(createSessionExpiredError());
      }

      originalRequest._retry = true;

      try {
        const newAccessToken = await refreshAccessToken();
        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        }
        return api(originalRequest);
      } catch (refreshError) {
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);
