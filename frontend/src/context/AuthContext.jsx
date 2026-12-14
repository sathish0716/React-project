import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../services/api';
import { connectSocket, disconnectSocket } from '../sockets/socket';

const TOKEN_KEY = 'connectx_token';
const USER_KEY = 'connectx_user';

const AuthContext = createContext(null);

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    localStorage.removeItem(USER_KEY);
    return null;
  }
}

function sanitizeStoredUser(userObj) {
  if (!userObj || typeof userObj !== 'object') return null;
  const {
    password: _p,
    passwordResetToken: _prt,
    emailVerificationToken: _evt,
    ...safeUser
  } = userObj;
  return safeUser;
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(() => {
    const storedToken = localStorage.getItem(TOKEN_KEY);
    return storedToken ? readStoredUser() : null;
  });
  const [loading, setLoading] = useState(true);

  const applyAppearance = useCallback((u) => {
    const prefs = u?.appearanceSettings || {};
    const theme = prefs.theme || 'dark';
    document.documentElement.setAttribute('data-cx-theme', theme);
    document.documentElement.setAttribute('data-bs-theme', theme === 'light' ? 'light' : 'dark');
    document.documentElement.setAttribute('data-cx-font', prefs.fontSize || 'md');
    document.documentElement.setAttribute('data-cx-compact', String(Boolean(prefs.compactMode)));
  }, []);

  const persistSession = useCallback(
    (nextToken, nextUser) => {
      const safeUser = sanitizeStoredUser(nextUser);
      if (nextToken) {
        localStorage.setItem(TOKEN_KEY, nextToken);
        setToken(nextToken);
      }
      if (safeUser) {
        localStorage.setItem(USER_KEY, JSON.stringify(safeUser));
        setUser(safeUser);
        applyAppearance(safeUser);
      }
      if (nextToken) {
        connectSocket(nextToken);
      }
    },
    [applyAppearance]
  );

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken(null);
    setUser(null);
    disconnectSocket();
  }, []);

  const refreshUser = useCallback(async () => {
    const storedToken = localStorage.getItem(TOKEN_KEY);
    const cachedUser = readStoredUser();

    if (cachedUser && storedToken) {
      applyAppearance(cachedUser);
    }

    try {
      const { data } = await api.get('/auth/me');
      const safeUser = sanitizeStoredUser(data.user);
      const effectiveToken = storedToken || 'cookie_session';
      localStorage.setItem(USER_KEY, JSON.stringify(safeUser));
      if (storedToken) {
        localStorage.setItem(TOKEN_KEY, storedToken);
      }
      setToken(effectiveToken);
      connectSocket(storedToken || undefined);
      setUser(safeUser);
      applyAppearance(safeUser);
      return safeUser;
    } catch (err) {
      const status = err.response?.status;
      if (status === 401 || !storedToken || !cachedUser) {
        clearSession();
        return null;
      }
      // Keep cached session on transient network/5xx error so users aren't logged out unnecessarily
      connectSocket(storedToken);
      setToken(storedToken);
      setUser(cachedUser);
      return cachedUser;
    } finally {
      setLoading(false);
    }
  }, [applyAppearance, clearSession]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  // Synchronize auth state across open browser tabs & handle 401 expiry
  useEffect(() => {
    const onStorageChange = (e) => {
      if (e.key === TOKEN_KEY || e.key === USER_KEY) {
        const nextToken = localStorage.getItem(TOKEN_KEY);
        const nextUser = readStoredUser();
        if (!nextToken) {
          setToken(null);
          setUser(null);
          disconnectSocket();
        } else {
          setToken(nextToken);
          if (nextUser) {
            setUser(nextUser);
            applyAppearance(nextUser);
          } else {
            refreshUser();
          }
          connectSocket(nextToken);
        }
      }
    };

    const onUnauthorized = () => {
      clearSession();
      setLoading(false);
    };

    window.addEventListener('storage', onStorageChange);
    window.addEventListener('connectx:unauthorized', onUnauthorized);
    return () => {
      window.removeEventListener('storage', onStorageChange);
      window.removeEventListener('connectx:unauthorized', onUnauthorized);
    };
  }, [applyAppearance, clearSession, refreshUser]);

  const login = async (emailOrUsername, password) => {
    const { data } = await api.post('/auth/login', { emailOrUsername, password });
    persistSession(data.token, data.user);
    return data;
  };

  const register = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    persistSession(data.token, data.user);
    return data;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignore network errors on logout
    }
    clearSession();
  };

  const updateUserLocal = (updatedUser) => {
    const safeUser = sanitizeStoredUser(updatedUser);
    if (safeUser) {
      localStorage.setItem(USER_KEY, JSON.stringify(safeUser));
    }
    setUser(safeUser);
    applyAppearance(safeUser);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(user && token),
        login,
        register,
        logout,
        refreshUser,
        updateUserLocal,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
