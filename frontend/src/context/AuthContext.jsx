/* oxlint-disable react/only-export-components */
import React, { createContext, useContext, useState, useEffect } from 'react';
import apiClient from '../api/client';

const AuthContext = createContext(null);

const TOKEN_KEY = 'prep_pilot_token';
const USER_KEY = 'prep_pilot_user';
const SESSION_KEY = 'prep_pilot_session';

const clearStoredAuth = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(SESSION_KEY);
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [sessionId, setSessionId] = useState(null);
  const [loading, setLoading] = useState(true);

  // Save a successful login/signup/OAuth response (token + user + the user's real session id)
  const storeAuth = ({ access_token, user: candidateData, session_id }) => {
    localStorage.setItem(TOKEN_KEY, access_token);
    localStorage.setItem(USER_KEY, JSON.stringify(candidateData));
    setToken(access_token);
    setUser(candidateData);
    if (session_id !== null && session_id !== undefined) {
      localStorage.setItem(SESSION_KEY, String(session_id));
      setSessionId(session_id);
    } else {
      localStorage.removeItem(SESSION_KEY);
      setSessionId(null);
    }
  };

  // Restore session on application load, then confirm it with the server (GET /auth/me)
  useEffect(() => {
    let cancelled = false;

    const restoreSession = async () => {
      const storedToken = localStorage.getItem(TOKEN_KEY);
      if (!storedToken) {
        setLoading(false);
        return;
      }

      // Show cached values first so a network error does not log the user out
      setToken(storedToken);
      try {
        const storedUser = localStorage.getItem(USER_KEY);
        if (storedUser) setUser(JSON.parse(storedUser));
      } catch (e) {
        console.error('Failed to parse cached user data', e);
      }
      const storedSession = localStorage.getItem(SESSION_KEY);
      if (storedSession && !Number.isNaN(Number(storedSession))) setSessionId(Number(storedSession));

      try {
        const res = await apiClient.get('/auth/me');
        if (cancelled) return;
        localStorage.setItem(USER_KEY, JSON.stringify(res.data.user));
        localStorage.setItem(SESSION_KEY, String(res.data.session_id));
        setUser(res.data.user);
        setSessionId(res.data.session_id);
      } catch (err) {
        if (cancelled) return;
        if (err.response?.status === 401) {
          // Token expired / invalid / password changed -> logged out
          clearStoredAuth();
          setToken(null);
          setUser(null);
          setSessionId(null);
        }
        // Any other error (e.g. server unreachable): keep the cached user/session
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    restoreSession();
    return () => {
      cancelled = true;
    };
  }, []);

  // Candidate login action
  const login = async (email, password) => {
    const response = await apiClient.post('/auth/login', { email, password });
    storeAuth(response.data);
    return response.data.user;
  };

  // Candidate signup action
  const signup = async (name, email, password) => {
    const response = await apiClient.post('/auth/register', { full_name: name, email, password });
    if (response.data.access_token) storeAuth(response.data);
    return response.data.user;
  };

  // Google / GitHub / Microsoft login - swap one-time code for our login token
  const loginWithOAuthCode = async (code) => {
    const response = await apiClient.post('/auth/oauth/exchange', { code });
    storeAuth(response.data);
    return response.data.user;
  };

  // Candidate logout action
  const logout = () => {
    clearStoredAuth();
    setToken(null);
    setUser(null);
    setSessionId(null);
  };

  const value = {
    user,
    token,
    sessionId,
    loading,
    isAuthenticated: Boolean(token && user),
    login,
    signup,
    loginWithOAuthCode,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
