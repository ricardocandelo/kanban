export const ACCESS_TOKEN_KEY = 'flowboard_access_token';
export const USER_STORAGE_KEY = 'flowboard_user';
export const WORKSPACE_STORAGE_KEY = 'flowboard_current_workspace';
export const REFRESH_EXPIRES_KEY = 'flowboard_refresh_expires_at';

export interface DecodedJwtPayload {
  userId?: string;
  email?: string;
  exp?: number;
  iat?: number;
}

export function decodeJwtPayload(token: string | null | undefined): DecodedJwtPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const json = atob(padded);
    return JSON.parse(json) as DecodedJwtPayload;
  } catch {
    return null;
  }
}

export function getTokenExpirationMs(token: string | null | undefined): number | null {
  const payload = decodeJwtPayload(token);
  if (!payload || typeof payload.exp !== 'number') return null;
  return payload.exp * 1000;
}

export function isTokenExpired(token: string | null | undefined, bufferMs = 0): boolean {
  const expMs = getTokenExpirationMs(token);
  if (expMs === null) return true;
  return Date.now() + bufferMs >= expMs;
}

export function getRefreshExpirationMs(): number | null {
  const raw = localStorage.getItem(REFRESH_EXPIRES_KEY);
  if (!raw) return null;
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? null : parsed;
}

export function isRefreshSessionExpired(): boolean {
  const refreshExpMs = getRefreshExpirationMs();
  if (refreshExpMs === null) return false;
  return Date.now() >= refreshExpMs;
}

export function setStoredRefreshExpiration(isoDate?: string | null): void {
  if (isoDate) {
    localStorage.setItem(REFRESH_EXPIRES_KEY, isoDate);
  }
}

export function clearStoredAuthData(): void {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(USER_STORAGE_KEY);
  localStorage.removeItem(WORKSPACE_STORAGE_KEY);
  localStorage.removeItem(REFRESH_EXPIRES_KEY);
}

export function isPublicAuthRoute(pathname: string): boolean {
  return (
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/forgot-password' ||
    pathname === '/reset-password' ||
    pathname.startsWith('/invite/')
  );
}
