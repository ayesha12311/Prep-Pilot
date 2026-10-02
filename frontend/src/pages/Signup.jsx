import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  GoogleIcon,
  MicrosoftIcon,
  GitHubIcon,
  MailIcon,
  LockIcon,
  UserIcon,
  EyeIcon,
  PrepPilotLogo,
} from '../components/Icons';


// Backend address for Google/GitHub/Microsoft login (must be "localhost", not 127.0.0.1)
const OAUTH_BASE = import.meta.env.VITE_OAUTH_BASE_URL || 'http://localhost:8000/api/v1';

export default function Signup() {
  const { signup } = useAuth();
  const { toggleTheme, isDark } = useTheme();
  const navigate = useNavigate();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(true);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [socialNotice, setSocialNotice] = useState('');

  // Live password validation checklist
  const criteria = {
    length: password.length >= 8,
    uppercase: /[A-Z]/.test(password),
    number: /[0-9]/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  };

  const validateForm = () => {
    const errors = {};

    if (!firstName.trim()) {
      errors.firstName = 'First name is required.';
    }

    if (!lastName.trim()) {
      errors.lastName = 'Last name is required.';
    }

    if (!email.trim()) {
      errors.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = 'Please enter a valid email address.';
    }

    if (!password) {
      errors.password = 'Password is required.';
    } else if (password.length < 8) {
      errors.password = 'Password must be at least 8 characters.';
    }

    if (!confirmPassword) {
      errors.confirmPassword = 'Please confirm your password.';
    } else if (password !== confirmPassword) {
      errors.confirmPassword = 'Passwords do not match.';
    }

    if (!agreeTerms) {
      errors.agreeTerms = 'You must agree to the Terms of Service.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setSocialNotice('');

    if (!validateForm()) {
      return;
    }

    setLoading(true);
    try {
      const fullName = `${firstName.trim()} ${lastName.trim()}`;
      await signup(fullName, email.trim(), password);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      if (err.response) {
        if (err.response.status === 400 || err.response.status === 409) {
          setErrorMessage(
            err.response.data?.detail || 'An account with this email already exists.'
          );
        } else if (err.response.data?.detail) {
          setErrorMessage(
            typeof err.response.data.detail === 'string'
              ? err.response.data.detail
              : 'Signup validation failed.'
          );
        } else {
          setErrorMessage('Unable to create account. Please try again later.');
        }
      } else if (err.request) {
        setErrorMessage('Cannot connect to backend server. Please make sure FastAPI is running.');
      } else {
        setErrorMessage('An unexpected error occurred. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSocialPlaceholder = (provider) => {
    setSocialNotice(`${provider} sign-up is a UI placeholder for MVP.`);
  };

  
  // Sign up with Google: if the account doesn't exist, the backend creates it automatically
  const handleGoogleLogin = () => {
    window.location.href = `${OAUTH_BASE}/auth/google/login`;
  };

  return (
    <div
      className={`min-h-screen transition-colors duration-300 ${
        isDark
          ? 'bg-[#0B0F19] text-slate-100'
          : 'bg-[#F4F7FC] text-slate-900'
      } flex flex-col justify-between font-sans selection:bg-indigo-500 selection:text-white relative overflow-x-hidden`}
    >
      {/* Background Soft Organic Ambient Glow */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden -z-10">
        {isDark ? (
          <>
            <div className="absolute -top-40 -left-40 w-[600px] h-[600px] rounded-full bg-blue-950/30 blur-[120px]" />
            <div className="absolute top-1/3 left-1/4 w-[500px] h-[500px] rounded-full bg-indigo-950/20 blur-[130px]" />
            <div className="absolute -bottom-20 right-0 w-[500px] h-[500px] rounded-full bg-purple-950/25 blur-[120px]" />
          </>
        ) : (
          <>
            <div className="absolute -top-40 -left-40 w-[600px] h-[600px] rounded-full bg-sky-100/70 blur-[100px]" />
            <div className="absolute top-1/4 right-0 w-[650px] h-[650px] rounded-full bg-indigo-100/50 blur-[120px]" />
            <div className="absolute -bottom-20 left-1/3 w-[500px] h-[500px] rounded-full bg-blue-100/60 blur-[100px]" />
          </>
        )}
      </div>

      {/* Header */}
      <header className="w-full max-w-7xl mx-auto px-6 sm:px-10 py-6 flex items-center justify-between z-20">
        
        {/* Brand Left */}
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-3 group">
            <PrepPilotLogo className="w-10 h-10" />
            <div>
              <span className="text-xl font-bold tracking-tight">Prep-Pilot</span>
              <p
                className={`text-[11px] font-medium tracking-wide ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Plan · Practice · Progress
              </p>
            </div>
          </Link>

          {/* Nav links */}
          <nav
            className={`hidden md:flex items-center gap-6 text-sm font-medium border-l pl-6 ${
              isDark
                ? 'border-slate-800 text-slate-400'
                : 'border-slate-200 text-slate-500'
            }`}
          >
            <Link to="/#features" className="hover:text-indigo-500 transition-colors">Plan</Link>
            <Link to="/#features" className="hover:text-indigo-500 transition-colors">Practice</Link>
            <Link to="/#how-it-works" className="hover:text-indigo-500 transition-colors">Progress</Link>
            <Link to="/#about" className="hover:text-indigo-500 transition-colors">About</Link>
          </nav>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-4 sm:gap-6">
          {/* Theme Toggle Icon */}
          <button
            onClick={toggleTheme}
            className={`p-2 rounded-xl transition-all cursor-pointer ${
              isDark
                ? 'text-amber-300 hover:bg-slate-800/80'
                : 'text-slate-600 hover:bg-slate-200/60'
            }`}
            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label="Toggle Theme"
          >
            {isDark ? (
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
              </svg>
            ) : (
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
              </svg>
            )}
          </button>

          {/* Already have account prompt & button */}
          <div className="flex items-center gap-3">
            <span
              className={`hidden sm:inline text-xs font-medium ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              Already have an account?
            </span>
            <Link
              to="/login"
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all border flex items-center gap-1 ${
                isDark
                  ? 'border-indigo-500/40 text-indigo-300 hover:bg-indigo-950/40'
                  : 'border-indigo-300 text-indigo-600 bg-white hover:bg-indigo-50/50 shadow-xs'
              }`}
            >
              Log in →
            </Link>
          </div>
        </div>

      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 sm:px-10 py-6 lg:py-8 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          
          {/* LEFT COLUMN: Headlines, Feature Cards & Desk Illustration */}
          <div className="lg:col-span-7 relative">
            
            {/* Tag */}
            <div className="mb-3">
              <span
                className={`text-[11px] font-bold tracking-widest uppercase ${
                  isDark ? 'text-sky-400' : 'text-indigo-600'
                }`}
              >
                AI-POWERED PLACEMENT PREPARATION
              </span>
            </div>

            {/* Headline */}
            <h1 className="text-3xl sm:text-4xl lg:text-[46px] font-extrabold tracking-tight leading-[1.14]">
              {isDark ? (
                <>
                  Same You.
                  <br />
                  A More{' '}
                  <span className="bg-gradient-to-r from-sky-400 via-blue-400 to-purple-400 bg-clip-text text-transparent">
                    Prepared
                  </span>
                  <br />
                  Tomorrow.
                </>
              ) : (
                <>
                  Start Your
                  <br />
                  <span className="bg-gradient-to-r from-sky-400 via-blue-500 to-purple-500 bg-clip-text text-transparent">
                    Placement Journey
                  </span>
                  <br />
                  Today.
                </>
              )}
            </h1>

            {/* Subtitle */}
            <p
              className={`mt-4 text-xs sm:text-sm max-w-md leading-relaxed ${
                isDark ? 'text-slate-400' : 'text-slate-600'
              }`}
            >
              {isDark
                ? 'Create your account and get started with personalized resume analysis, aptitude practice, and mock interviews — all in one place.'
                : 'Create your account and get access to personalized practice, AI insights and more.'}
            </p>

            {/* Content Layout: 4 Feature Items + Desk Illustration */}
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
              
              {/* Feature Cards */}
              <div className="sm:col-span-7 space-y-3">
                
                {/* 1. Resume / JD */}
                <div
                  className={`flex items-center gap-3.5 p-2.5 rounded-2xl transition-all ${
                    isDark
                      ? 'bg-slate-900/60 border border-slate-800/80 hover:border-slate-700'
                      : 'bg-white/80 border border-slate-100/90 shadow-xs hover:shadow-sm'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-sky-100 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                  </div>
                  <div>
                    <h4 className="text-xs font-bold">{isDark ? 'JD-driven insights' : 'Resume Analysis'}</h4>
                    <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      {isDark ? 'Tailored to your dream role' : 'Get ATS insights and improvement tips'}
                    </p>
                  </div>
                </div>

                {/* 2. Aptitude */}
                <div
                  className={`flex items-center gap-3.5 p-2.5 rounded-2xl transition-all ${
                    isDark
                      ? 'bg-slate-900/60 border border-slate-800/80 hover:border-slate-700'
                      : 'bg-white/80 border border-slate-100/90 shadow-xs hover:shadow-sm'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                    </svg>
                  </div>
                  <div>
                    <h4 className="text-xs font-bold">{isDark ? 'Practice with AI' : 'Aptitude Practice'}</h4>
                    <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      {isDark ? 'Aptitude tests & mock interviews' : 'Role-specific tests with AI'}
                    </p>
                  </div>
                </div>

                {/* 3. Mock Interviews */}
                <div
                  className={`flex items-center gap-3.5 p-2.5 rounded-2xl transition-all ${
                    isDark
                      ? 'bg-slate-900/60 border border-slate-800/80 hover:border-slate-700'
                      : 'bg-white/80 border border-slate-100/90 shadow-xs hover:shadow-sm'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-teal-950/60 text-indigo-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                    </svg>
                  </div>
                  <div>
                    <h4 className="text-xs font-bold">{isDark ? 'Track your growth' : 'Mock Interviews'}</h4>
                    <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      {isDark ? 'Detailed reports and recommendations' : 'Practice with AI or real interviewers'}
                    </p>
                  </div>
                </div>

                {/* 4. Track Progress (Light mode) */}
                {!isDark && (
                  <div className="flex items-center gap-3.5 p-2.5 rounded-2xl bg-white/80 border border-slate-100/90 shadow-xs">
                    <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-600 flex items-center justify-center shrink-0">
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                      </svg>
                    </div>
                    <div>
                      <h4 className="text-xs font-bold">Track Your Progress</h4>
                      <p className="text-[11px] text-slate-500">Detailed reports and readiness score</p>
                    </div>
                  </div>
                )}

              </div>

              {/* Desk Illustration */}
              <div className="sm:col-span-5 flex justify-center items-center">
                <div className="relative group max-w-[240px] sm:max-w-none">
                  <img
                    src={isDark ? '/assets/desk-dark-blended.png' : '/assets/desk-light-blended.png'}
                    alt="Prep-Pilot Workspace"
                    className="w-full h-auto object-contain rounded-2xl transition-transform duration-500 group-hover:scale-105 filter drop-shadow-md"
                    loading="eager"
                  />
                </div>
              </div>

            </div>

            {/* Bottom Playful Text Annotations matching screenshots */}
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
              <span className={`italic font-serif ${isDark ? 'text-slate-500' : 'text-indigo-400'}`}>
                {isDark ? (
                  '"A small step today, a brighter career tomorrow."'
                ) : (
                  'Same Goal · Higher You ♡'
                )}
              </span>
              {!isDark && (
                <span className="text-[10px] tracking-widest text-slate-400 uppercase font-mono">
                  DISCIPLINE TODAY, OPPORTUNITIES TOMORROW
                </span>
              )}
            </div>

          </div>

          {/* RIGHT COLUMN: Floating Signup Card */}
          <div className="lg:col-span-5 flex justify-center lg:justify-end">
            <div
              className={`w-full max-w-[440px] rounded-3xl p-7 sm:p-9 transition-all duration-300 ${
                isDark
                  ? 'bg-[#111827]/90 backdrop-blur-xl border border-slate-800/80 shadow-2xl shadow-black/60'
                  : 'bg-white border border-slate-100 shadow-[0_20px_60px_-15px_rgba(79,70,229,0.12)]'
              }`}
            >
              
              {/* Card Header */}
              <div className="text-left mb-5">
                <div className="flex items-center gap-3 mb-3">
                  <PrepPilotLogo className="w-10 h-10" />
                  <span className="text-lg font-extrabold tracking-tight">Prep-Pilot</span>
                </div>
                <h2 className="text-2xl font-bold tracking-tight">
                  Create your account
                </h2>
                <p
                  className={`text-xs mt-1 ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  {isDark
                    ? 'Start your placement preparation journey today.'
                    : 'Join thousands of students preparing smarter.'}
                </p>
              </div>

              {/* Error Notice */}
              {errorMessage && (
                <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2">
                  <span>⚠️</span>
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Social Notice */}
              {socialNotice && (
                <div className="mb-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-500 text-xs flex items-center gap-2">
                  <span>ℹ️</span>
                  <span>{socialNotice}</span>
                </div>
              )}

              {/* Form */}
              <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
                
                {/* 2-Column: First Name & Last Name (with User icons, as in screenshots) */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="firstName"
                      className={`block text-xs font-semibold mb-1 ${
                        isDark ? 'text-slate-300' : 'text-slate-700'
                      }`}
                    >
                      First name
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                        <UserIcon />
                      </span>
                      <input
                        id="firstName"
                        type="text"
                        value={firstName}
                        onChange={(e) => {
                          setFirstName(e.target.value);
                          if (fieldErrors.firstName) setFieldErrors({ ...fieldErrors, firstName: '' });
                        }}
                        placeholder="Rachana"
                        disabled={loading}
                        className={`w-full pl-9 pr-3 py-2.5 rounded-xl text-xs transition-all outline-none border ${
                          fieldErrors.firstName
                            ? 'border-rose-500 ring-1 ring-rose-500'
                            : isDark
                            ? 'bg-slate-900/80 border-slate-800 text-white placeholder:text-slate-500 focus:border-indigo-500'
                            : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500'
                        }`}
                        required
                      />
                    </div>
                    {fieldErrors.firstName && (
                      <p className="mt-1 text-[10px] text-rose-500">{fieldErrors.firstName}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="lastName"
                      className={`block text-xs font-semibold mb-1 ${
                        isDark ? 'text-slate-300' : 'text-slate-700'
                      }`}
                    >
                      Last name
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                        <UserIcon />
                      </span>
                      <input
                        id="lastName"
                        type="text"
                        value={lastName}
                        onChange={(e) => {
                          setLastName(e.target.value);
                          if (fieldErrors.lastName) setFieldErrors({ ...fieldErrors, lastName: '' });
                        }}
                        placeholder="Bankar"
                        disabled={loading}
                        className={`w-full pl-9 pr-3 py-2.5 rounded-xl text-xs transition-all outline-none border ${
                          fieldErrors.lastName
                            ? 'border-rose-500 ring-1 ring-rose-500'
                            : isDark
                            ? 'bg-slate-900/80 border-slate-800 text-white placeholder:text-slate-500 focus:border-indigo-500'
                            : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500'
                        }`}
                        required
                      />
                    </div>
                    {fieldErrors.lastName && (
                      <p className="mt-1 text-[10px] text-rose-500">{fieldErrors.lastName}</p>
                    )}
                  </div>
                </div>

                {/* Email address */}
                <div>
                  <label
                    htmlFor="signup-email"
                    className={`block text-xs font-semibold mb-1 ${
                      isDark ? 'text-slate-300' : 'text-slate-700'
                    }`}
                  >
                    Email address
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                      <MailIcon />
                    </span>
                    <input
                      id="signup-email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (fieldErrors.email) setFieldErrors({ ...fieldErrors, email: '' });
                      }}
                      placeholder="you@example.com"
                      disabled={loading}
                      className={`w-full pl-10 pr-4 py-2.5 rounded-xl text-xs transition-all outline-none border ${
                        fieldErrors.email
                          ? 'border-rose-500 ring-1 ring-rose-500'
                          : isDark
                          ? 'bg-slate-900/80 border-slate-800 text-white placeholder:text-slate-500 focus:border-indigo-500'
                          : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500'
                      }`}
                      autoComplete="email"
                      required
                    />
                  </div>
                  {fieldErrors.email && (
                    <p className="mt-1 text-[10px] text-rose-500">{fieldErrors.email}</p>
                  )}
                </div>

                {/* Password with Lock & Eye toggle */}
                <div>
                  <label
                    htmlFor="signup-password"
                    className={`block text-xs font-semibold mb-1 ${
                      isDark ? 'text-slate-300' : 'text-slate-700'
                    }`}
                  >
                    Password
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                      <LockIcon />
                    </span>
                    <input
                      id="signup-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (fieldErrors.password) setFieldErrors({ ...fieldErrors, password: '' });
                      }}
                      placeholder="Create a password"
                      disabled={loading}
                      className={`w-full pl-10 pr-10 py-2.5 rounded-xl text-xs transition-all outline-none border ${
                        fieldErrors.password
                          ? 'border-rose-500 ring-1 ring-rose-500'
                          : isDark
                          ? 'bg-slate-900/80 border-slate-800 text-white placeholder:text-slate-500 focus:border-indigo-500'
                          : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500'
                      }`}
                      autoComplete="new-password"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      <EyeIcon open={showPassword} />
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p className="mt-1 text-[10px] text-rose-500">{fieldErrors.password}</p>
                  )}
                </div>

                {/* Password Criteria Checklist Grid (Turn green as criteria are fulfilled!) */}
                <div className="grid grid-cols-2 gap-x-2 gap-y-1 py-1">
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <span className={criteria.length ? 'text-emerald-500 font-bold' : 'text-slate-400'}>
                      {criteria.length ? '✓' : '○'}
                    </span>
                    <span className={criteria.length ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-slate-500'}>
                      At least 8 characters
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px]">
                    <span className={criteria.number ? 'text-emerald-500 font-bold' : 'text-slate-400'}>
                      {criteria.number ? '✓' : '○'}
                    </span>
                    <span className={criteria.number ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-slate-500'}>
                      One number
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px]">
                    <span className={criteria.uppercase ? 'text-emerald-500 font-bold' : 'text-slate-400'}>
                      {criteria.uppercase ? '✓' : '○'}
                    </span>
                    <span className={criteria.uppercase ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-slate-500'}>
                      One uppercase letter
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px]">
                    <span className={criteria.special ? 'text-emerald-500 font-bold' : 'text-slate-400'}>
                      {criteria.special ? '✓' : '○'}
                    </span>
                    <span className={criteria.special ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-slate-500'}>
                      One special character
                    </span>
                  </div>
                </div>

                {/* Confirm Password field */}
                <div>
                  <label
                    htmlFor="signup-confirm-password"
                    className={`block text-xs font-semibold mb-1 ${
                      isDark ? 'text-slate-300' : 'text-slate-700'
                    }`}
                  >
                    Confirm password
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                      <LockIcon />
                    </span>
                    <input
                      id="signup-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (fieldErrors.confirmPassword) setFieldErrors({ ...fieldErrors, confirmPassword: '' });
                      }}
                      placeholder="Confirm your password"
                      disabled={loading}
                      className={`w-full pl-10 pr-10 py-2.5 rounded-xl text-xs transition-all outline-none border ${
                        fieldErrors.confirmPassword
                          ? 'border-rose-500 ring-1 ring-rose-500'
                          : isDark
                          ? 'bg-slate-900/80 border-slate-800 text-white placeholder:text-slate-500 focus:border-indigo-500'
                          : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500'
                      }`}
                      autoComplete="new-password"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                    >
                      <EyeIcon open={showConfirmPassword} />
                    </button>
                  </div>
                  {fieldErrors.confirmPassword && (
                    <p className="mt-1 text-[10px] text-rose-500">{fieldErrors.confirmPassword}</p>
                  )}
                </div>

                {/* Terms checkbox */}
                <div>
                  <label className="flex items-start gap-2 cursor-pointer select-none text-[11px]">
                    <input
                      type="checkbox"
                      checked={agreeTerms}
                      onChange={(e) => {
                        setAgreeTerms(e.target.checked);
                        if (fieldErrors.agreeTerms) setFieldErrors({ ...fieldErrors, agreeTerms: '' });
                      }}
                      className="mt-0.5 w-3.5 h-3.5 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 dark:border-slate-700 dark:bg-slate-900"
                    />
                    <span className={isDark ? 'text-slate-300' : 'text-slate-600'}>
                      I agree to the{' '}
                      <span className="text-indigo-500 underline">Terms of Service</span> and{' '}
                      <span className="text-indigo-500 underline">Privacy Policy</span>
                    </span>
                  </label>
                  {fieldErrors.agreeTerms && (
                    <p className="mt-1 text-[10px] text-rose-500">{fieldErrors.agreeTerms}</p>
                  )}
                </div>

                {/* Submit Gradient Button */}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 px-4 rounded-xl font-bold text-white bg-gradient-to-r from-sky-400 via-blue-500 to-purple-600 hover:opacity-95 shadow-md shadow-indigo-500/25 active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2 text-sm"
                >
                  {loading ? (
                    <>
                      <div className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                      <span>Creating Account...</span>
                    </>
                  ) : (
                    <span>Create Account →</span>
                  )}
                </button>
              </form>

              {/* Divider: "or sign up with" */}
              <div className="relative my-4 text-center">
                <div className="absolute inset-0 flex items-center">
                  <div
                    className={`w-full border-t ${
                      isDark ? 'border-slate-800' : 'border-slate-200'
                    }`}
                  />
                </div>
                <span
                  className={`relative px-3 text-[11px] uppercase tracking-wider font-medium ${
                    isDark
                      ? 'bg-[#111827] text-slate-500'
                      : 'bg-white text-slate-400'
                  }`}
                >
                  or sign up with
                </span>
              </div>

              {/* Social Buttons */}
              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                    isDark
                      ? 'border-slate-800 bg-slate-900/60 hover:bg-slate-800 text-slate-200'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-2xs'
                  }`}
                >
                  <GoogleIcon className="w-4 h-4 shrink-0" />
                  <span>Google</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSocialPlaceholder('Microsoft')}
                  className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                    isDark
                      ? 'border-slate-800 bg-slate-900/60 hover:bg-slate-800 text-slate-200'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-2xs'
                  }`}
                >
                  <MicrosoftIcon className="w-4 h-4 shrink-0" />
                  <span>Microsoft</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSocialPlaceholder('GitHub')}
                  className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                    isDark
                      ? 'border-slate-800 bg-slate-900/60 hover:bg-slate-800 text-slate-200'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-2xs'
                  }`}
                >
                  <GitHubIcon className="w-4 h-4 shrink-0" />
                  <span>GitHub</span>
                </button>
              </div>

            </div>
          </div>

        </div>
      </main>

      {/* Subtle Footer */}
      <footer
        className={`w-full py-4 text-center text-[11px] ${
          isDark ? 'text-slate-600' : 'text-slate-400'
        }`}
      >
        &copy; {new Date().getFullYear()} Prep-Pilot · Plan · Practice · Progress
      </footer>
    </div>
  );
}
