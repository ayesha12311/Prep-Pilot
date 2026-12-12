import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function GuestRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();
  if (loading) return null;
  // After logging in, go back to the protected page that sent the user here
  // (same target as Login.jsx); otherwise logged-in users go to the dashboard.
  const from = location.state?.from?.pathname || '/dashboard';
  return isAuthenticated ? <Navigate to={from} replace /> : (children ?? <Outlet />);
}

