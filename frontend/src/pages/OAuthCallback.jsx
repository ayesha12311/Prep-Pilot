import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

// Friendly messages for errors sent back by the backend
const ERROR_MESSAGES = {
  cancelled: 'Sign-in was cancelled.',
  google_failed: 'Google sign-in failed. Please try again.',
  email_not_verified: 'Your Google email address is not verified.',
};

export default function OAuthCallback() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { loginWithOAuthCode } = useAuth();
  const { isDark } = useTheme();
  const [error, setError] = useState('');

  // React (dev mode) runs effects twice - this makes sure we only log in once
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const code = params.get('code');
    const err = params.get('error');

    if (err) {
      setError(ERROR_MESSAGES[err] || 'Sign-in failed. Please try again.');
      return;
    }
    if (!code) {
      setError('Sign-in code is missing. Please try again.');
      return;
    }

    loginWithOAuthCode(code)
      .then(() => navigate('/dashboard', { replace: true }))
      .catch((e) => {
        setError(e.response?.data?.detail || 'Sign-in failed. Please try again.');
      });
  }, [params, navigate, loginWithOAuthCode]);

  return (
    <div
      className={`min-h-screen flex items-center justify-center ${
        isDark ? 'bg-[#0B0F19] text-slate-100' : 'bg-[#F4F7FC] text-slate-900'
      }`}
    >
      {error ? (
        <div
          className={`max-w-sm w-full mx-4 p-6 rounded-2xl text-center ${
            isDark ? 'bg-[#111827] border border-slate-800' : 'bg-white border border-slate-100 shadow-lg'
          }`}
        >
          <p className="text-3xl mb-2">⚠️</p>
          <p className="text-sm text-rose-500 mb-4">{error}</p>
          <Link
            to="/login"
            replace
            className="inline-block px-4 py-2 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-sky-400 via-blue-500 to-purple-600"
          >
            Back to login
          </Link>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-full border-4 border-indigo-200 border-t-indigo-600 animate-spin" />
          <p className={`text-sm font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Signing you in with Google...
          </p>
        </div>
      )}
    </div>
  );
}