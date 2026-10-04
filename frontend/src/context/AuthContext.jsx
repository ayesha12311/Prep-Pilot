/* oxlint-disable react/only-export-components */
import React, { createContext, useContext, useState, useEffect } from 'react';
import apiClient from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  // Restore session from localStorage on application load
  useEffect(() => {
    const restoreSession = async () => {
      const storedToken = localStorage.getItem('prep_pilot_token');
      const storedUser = localStorage.getItem('prep_pilot_user');

      if (storedToken) {
        setToken(storedToken);
        if (storedUser) {
          try {
            setUser(JSON.parse(storedUser));
          } catch (e) {
            console.error('Failed to parse cached user data', e);
          }
        }
      }
      setLoading(false);
    };

    restoreSession();
  }, []);

  // Candidate login action
  const login = async (email, password) => {
    const response = await apiClient.post('/auth/login', { email, password });
    const { access_token, user: candidateData } = response.data;

    localStorage.setItem('prep_pilot_token', access_token);
    localStorage.setItem('prep_pilot_user', JSON.stringify(candidateData));
    setToken(access_token);
    setUser(candidateData);

    return candidateData;
  };

  // Candidate signup action
  const signup = async (name, email, password) => {
    const response = await apiClient.post('/auth/register', { full_name: name, email, password });
    const { access_token, user: candidateData } = response.data;

    if (access_token) {
      localStorage.setItem('prep_pilot_token', access_token);
      localStorage.setItem('prep_pilot_user', JSON.stringify(candidateData));
      setToken(access_token);
      setUser(candidateData);
    }

    return candidateData;
  };

  // NEW: Google / GitHub / Microsoft login - swap one-time code for our login token
  const loginWithOAuthCode = async (code) => {
    const response = await apiClient.post('/auth/oauth/exchange', { code });
    const { access_token, user: candidateData } = response.data;

    localStorage.setItem('prep_pilot_token', access_token);
    localStorage.setItem('prep_pilot_user', JSON.stringify(candidateData));
    setToken(access_token);
    setUser(candidateData);

    return candidateData;
  };

  // Candidate logout action
  const logout = () => {
    localStorage.removeItem('prep_pilot_token');
    localStorage.removeItem('prep_pilot_user');
    setToken(null);
    setUser(null);
  };

  const value = {
    user,
    token,
    loading,
    isAuthenticated: Boolean(token && user),
    login,
    signup,
    loginWithOAuthCode, // NEW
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