import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../services/api';
import { connectSocket, disconnectSocket } from '../sockets/socket';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('connectx_token'));
  const [loading, setLoading] = useState(true);

  const applyAppearance = useCallback((u) => {
    const prefs = u?.appearanceSettings || {};
    const theme = prefs.theme || 'dark';
    document.documentElement.setAttribute('data-cx-theme', theme);
    document.documentElement.setAttribute('data-bs-theme', theme === 'light' ? 'light' : 'dark');
    document.documentElement.setAttribute('data-cx-font', prefs.fontSize || 'md');
    document.documentElement.setAttribute('data-cx-compact', String(Boolean(prefs.compactMode)));
  }, []);

  const refreshUser = useCallback(async () => {
    const storedToken = localStorage.getItem('connectx_token');
    if (!storedToken) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      applyAppearance(data.user);
      connectSocket(storedToken);
      return data.user;
    } catch {
      localStorage.removeItem('connectx_token');
      setToken(null);
      setUser(null);
      disconnectSocket();
      return null;
    } finally {
      setLoading(false);
    }
  }, [applyAppearance]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (emailOrUsername, password) => {
    const { data } = await api.post('/auth/login', { emailOrUsername, password });
    localStorage.setItem('connectx_token', data.token);
    setToken(data.token);
    setUser(data.user);
    applyAppearance(data.user);
    connectSocket(data.token);
    return data;
  };

  const register = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    localStorage.setItem('connectx_token', data.token);
    setToken(data.token);
    setUser(data.user);
    applyAppearance(data.user);
    connectSocket(data.token);
    return data;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignore network errors on logout
    }
    localStorage.removeItem('connectx_token');
    setToken(null);
    setUser(null);
    disconnectSocket();
  };

  const updateUserLocal = (updatedUser) => {
    setUser(updatedUser);
    applyAppearance(updatedUser);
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
