import { create } from 'zustand';
import { User, Workspace } from '../types/index.js';
import { api, setSessionHandlers } from '../api/client.js';
import { useBoardStore } from './boardStore.js';
import {
  ACCESS_TOKEN_KEY,
  USER_STORAGE_KEY,
  WORKSPACE_STORAGE_KEY,
  clearStoredAuthData,
  isPublicAuthRoute,
  isRefreshSessionExpired,
  setStoredRefreshExpiration,
} from '../utils/authToken.js';
import toast from 'react-hot-toast';

interface AuthState {
  user: User | null;
  accessToken: string | null;
  workspaces: Workspace[];
  currentWorkspace: Workspace | null;
  isLoading: boolean;
  sessionRevision: number;
  setAuth: (
    user: User,
    token: string,
    workspaces?: Workspace[],
    refreshExpiresAt?: string
  ) => void;
  updateUser: (user: User) => void;
  setCurrentWorkspace: (workspace: Workspace) => void;
  addWorkspace: (workspace: Workspace) => void;
  removeWorkspace: (workspaceId: string) => void;
  checkAuth: () => Promise<void>;
  clearAuthState: () => void;
  expireSession: (showToast?: boolean) => void;
  logout: () => Promise<void>;
}

type UiCallbacks = {
  navigateToLogin?: () => void;
  clearQueryCache?: () => void;
};

let uiCallbacks: UiCallbacks = {};
let isHandlingExpiry = false;

export const registerAuthUiCallbacks = (callbacks: UiCallbacks) => {
  uiCallbacks = callbacks;
};

const readStoredUser = (): User | null => {
  const token = localStorage.getItem(ACCESS_TOKEN_KEY);
  if (!token || isRefreshSessionExpired()) {
    return null;
  }
  try {
    return JSON.parse(localStorage.getItem(USER_STORAGE_KEY) || 'null');
  } catch {
    return null;
  }
};

const readStoredWorkspace = (): Workspace | null => {
  const token = localStorage.getItem(ACCESS_TOKEN_KEY);
  if (!token || isRefreshSessionExpired()) {
    return null;
  }
  try {
    return JSON.parse(localStorage.getItem(WORKSPACE_STORAGE_KEY) || 'null');
  } catch {
    return null;
  }
};

export const useAuthStore = create<AuthState>((set, get) => ({
  user: readStoredUser(),
  accessToken: localStorage.getItem(ACCESS_TOKEN_KEY),
  workspaces: [],
  currentWorkspace: readStoredWorkspace(),
  isLoading: true,
  sessionRevision: 0,

  setAuth: (user, token, workspaces = [], refreshExpiresAt) => {
    isHandlingExpiry = false;
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    localStorage.setItem(ACCESS_TOKEN_KEY, token);
    setStoredRefreshExpiration(refreshExpiresAt);
    api.defaults.headers.common.Authorization = `Bearer ${token}`;

    const activeWs = workspaces[0] || null;
    if (activeWs) {
      localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(activeWs));
    } else {
      localStorage.removeItem(WORKSPACE_STORAGE_KEY);
    }

    set((state) => ({
      user,
      accessToken: token,
      workspaces,
      currentWorkspace: activeWs,
      isLoading: false,
      sessionRevision: state.sessionRevision + 1,
    }));
  },

  updateUser: (user) => {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    set({ user });
  },

  setCurrentWorkspace: (workspace) => {
    localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspace));
    set({ currentWorkspace: workspace });
  },

  addWorkspace: (workspace) => {
    const workspaces = [workspace, ...get().workspaces.filter((item) => item.id !== workspace.id)];
    localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspace));
    set({ workspaces, currentWorkspace: workspace });
  },

  removeWorkspace: (workspaceId) => {
    const workspaces = get().workspaces.filter((workspace) => workspace.id !== workspaceId);
    const currentWorkspace =
      get().currentWorkspace?.id === workspaceId
        ? workspaces[0] || null
        : get().currentWorkspace;

    if (currentWorkspace) {
      localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(currentWorkspace));
    } else {
      localStorage.removeItem(WORKSPACE_STORAGE_KEY);
    }

    set({ workspaces, currentWorkspace });
  },

  clearAuthState: () => {
    clearStoredAuthData();
    delete api.defaults.headers.common.Authorization;
    useBoardStore.getState().setActiveBoard(null);
    useBoardStore.getState().setSelectedTaskId(null);
    uiCallbacks.clearQueryCache?.();

    set((state) => ({
      user: null,
      accessToken: null,
      workspaces: [],
      currentWorkspace: null,
      isLoading: false,
      sessionRevision: state.sessionRevision + 1,
    }));
  },

  expireSession: (showToast = true) => {
    if (isHandlingExpiry) return;
    isHandlingExpiry = true;

    const wasAuthenticated = Boolean(get().user || localStorage.getItem(ACCESS_TOKEN_KEY));
    const onPublicRoute = isPublicAuthRoute(window.location.pathname);

    get().clearAuthState();

    if (!onPublicRoute) {
      if (showToast && wasAuthenticated) {
        toast.error('Tu sesión ha expirado. Inicia sesión nuevamente.', {
          id: 'session-expired',
        });
      }
      if (uiCallbacks.navigateToLogin) {
        uiCallbacks.navigateToLogin();
      } else {
        window.location.replace('/login');
      }
    }

    setTimeout(() => {
      isHandlingExpiry = false;
    }, 500);
  },

  checkAuth: async () => {
    try {
      const token = localStorage.getItem(ACCESS_TOKEN_KEY);
      if (!token || isRefreshSessionExpired()) {
        get().clearAuthState();
        return;
      }

      const { data } = await api.get('/auth/me');
      const user = data.data;
      const latestToken = localStorage.getItem(ACCESS_TOKEN_KEY);
      const workspaces =
        user.workspaces?.map((w: any) => ({
          ...w.workspace,
          role: w.role,
        })) || [];

      let currentWs = get().currentWorkspace;
      if (!currentWs || !workspaces.some((w: any) => w.id === currentWs?.id)) {
        currentWs = workspaces[0] || null;
        if (currentWs) {
          localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(currentWs));
        } else {
          localStorage.removeItem(WORKSPACE_STORAGE_KEY);
        }
      }

      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));

      set((state) => ({
        user,
        accessToken: latestToken,
        workspaces,
        currentWorkspace: currentWs,
        isLoading: false,
        sessionRevision: state.sessionRevision + 1,
      }));
    } catch {
      get().clearAuthState();
    }
  },

  logout: async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignorar error al salir
    } finally {
      get().clearAuthState();
      if (uiCallbacks.navigateToLogin) {
        uiCallbacks.navigateToLogin();
      } else {
        window.location.replace('/login');
      }
    }
  },
}));

// Conectar callbacks del cliente Axios con el store de autenticación
setSessionHandlers({
  onExpired: () => {
    useAuthStore.getState().expireSession(true);
  },
  onRefreshed: (newToken) => {
    useAuthStore.setState((state) => ({
      accessToken: newToken,
      sessionRevision: state.sessionRevision + 1,
    }));
  },
});
