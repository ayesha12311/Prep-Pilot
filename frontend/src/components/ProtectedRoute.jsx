import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-full border-4 border-indigo-200 border-t-indigo-600 animate-spin" />
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            Checking authentication...
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    // Redirect to /login and remember where the user was going
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Works both ways:
  //   <ProtectedRoute><Page /></ProtectedRoute>          -> renders children
  //   <Route element={<ProtectedRoute />}>...</Route>    -> renders nested routes
  return children ?? <Outlet />;
}
