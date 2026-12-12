import React, { useState, useEffect } from 'react';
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

/* ---------- small inline icons for the feature list ---------- */
const DocIcon = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
  </svg>
);
const ChartIcon = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
  </svg>
);
const PeopleIcon = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
  </svg>
);
const TrendIcon = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
  </svg>
);

/* ---------- content that changes with the theme ---------- */
const LIGHT_FEATURES = [
  { icon: <DocIcon />, title: 'Resume Analysis', text: 'Get ATS insights and improvement tips', tile: 'bg-sky-100 text-sky-600' },
  { icon: <ChartIcon />, title: 'Aptitude Practice', text: 'Role-specific tests with AI', tile: 'bg-purple-100 text-purple-600' },
  { icon: <PeopleIcon />, title: 'Mock Interviews', text: 'Practice with AI or real interviewers', tile: 'bg-emerald-100 text-emerald-600' },
  { icon: <TrendIcon />, title: 'Track Your Progress', text: 'Detailed reports and readiness score', tile: 'bg-orange-100 text-orange-500' },
];

const DARK_FEATURES = [
  { icon: <DocIcon />, title: 'JD-driven insights', text: 'Tailored to your dream role', tile: 'bg-slate-800/80 text-sky-400 ring-1 ring-slate-700/60' },
  { icon: <ChartIcon />, title: 'Practice with AI', text: 'Aptitude tests & mock interviews', tile: 'bg-slate-800/80 text-purple-400 ring-1 ring-slate-700/60' },
  { icon: <PeopleIcon />, title: 'Track your growth', text: 'Detailed reports and recommendations', tile: 'bg-slate-800/80 text-teal-400 ring-1 ring-slate-700/60' },
];

export default function Signup() {
  const { signup } = useAuth();
  const { toggleTheme, isDark } = useTheme();
  const navigate = useNavigate();

  // Hide the browser's right-side scrollbar on this page (scrolling still works)
  useEffect(() => {
    document.documentElement.classList.add('hide-scrollbar');
    return () => document.documentElement.classList.remove('hide-scrollbar');
  }, []);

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

  const validateForm = () => {
    const errors = {};

    if (!firstName.trim()) errors.firstName = 'First name is required.';
    if (!lastName.trim()) errors.lastName = 'Last name is required.';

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

    if (!agreeTerms) errors.agreeTerms = 'You must agree to the Terms of Service.';

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setSocialNotice('');

    if (!validateForm()) return;

    setLoading(true);
    try {
      const fullName = `${firstName.trim()} ${lastName.trim()}`;
      await signup(fullName, email.trim(), password);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      if (err.response) {
        if (err.response.status === 400 || err.response.status === 409) {
          setErrorMessage(err.response.data?.detail || 'An account with this email already exists.');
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

  // Sign up with Google, Microsoft, GitHub: if the account doesn't exist, the backend creates it automatically
  const handleGoogleLogin = () => {
    window.location.href = `${OAUTH_BASE}/auth/google/login`;
  };

  const handleMicrosoftLogin = () => {
    window.location.href = `${OAUTH_BASE}/auth/microsoft/login`;
  };

  const handleGitHubLogin = () => {
    window.location.href = `${OAUTH_BASE}/auth/github/login`;
  };


  /* ---------- reusable class strings ---------- */
  const muted = isDark ? 'text-slate-400' : 'text-slate-500';
  const label = `block text-sm font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`;

  const inputClass = (hasError, extra = '') =>
    `w-full ${extra} py-2.5 rounded-xl text-base transition-all outline-none border ${
      hasError
        ? 'border-rose-500 ring-1 ring-rose-500'
        : isDark
        ? 'bg-[#0d1424] border-slate-700/70 text-white placeholder:text-slate-500 focus:border-sky-500 focus:ring-1 focus:ring-sky-500/60'
        : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/60'
    }`;

  const socialBtn = `flex items-center justify-center gap-2.5 py-2.5 px-3 rounded-xl border text-base font-medium transition-all cursor-pointer ${
    isDark
      ? 'border-slate-700/70 bg-slate-900/40 hover:bg-slate-800/70 text-slate-200'
      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-xs'
  }`;

  const features = isDark ? DARK_FEATURES : LIGHT_FEATURES;


  return (
    <div
      className={`relative isolate min-h-screen overflow-hidden font-display transition-colors duration-300 flex flex-col ${
        isDark ? 'bg-[#10162A] text-slate-100' : 'bg-[#F5F7FD] text-slate-900'
      } selection:bg-indigo-500 selection:text-white`}
    >
      {/* ================= Background glows ================= */}
      <div className="absolute inset-0 -z-10 pointer-events-none overflow-hidden">
        {isDark ? (
          <>
            <div className="absolute -top-40 -left-32 w-[620px] h-[620px] rounded-full bg-indigo-900/30 blur-[140px]" />
            <div className="absolute top-1/4 left-[35%] w-[520px] h-[520px] rounded-full bg-blue-950/40 blur-[140px]" />
            <div className="absolute -bottom-32 right-0 w-[560px] h-[560px] rounded-full bg-purple-950/40 blur-[140px]" />
          </>
        ) : (
          <>
            <div className="absolute -top-48 left-[38%] w-[560px] h-[560px] rounded-full bg-indigo-100/80 blur-[110px]" />
            <div className="absolute top-1/3 -left-40 w-[520px] h-[520px] rounded-full bg-sky-100/70 blur-[120px]" />
            <div className="absolute -bottom-40 right-[-80px] w-[600px] h-[600px] rounded-full bg-purple-100/70 blur-[120px]" />
          </>
        )}
      </div>

      {/* ================= Header ================= */}
      <header className="relative z-20 w-full max-w-7xl mx-auto px-6 sm:px-10 py-5 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-3">
            <PrepPilotLogo className="w-10 h-10" />
            <span className="text-2xl font-bold tracking-tight">Prep-Pilot</span>
          </Link>
          <nav
            className={`hidden md:flex items-center gap-7 text-base font-medium border-l pl-6 ${
              isDark ? 'border-slate-800 text-slate-300' : 'border-slate-200 text-slate-600'
            }`}
          >
            <Link to="/#features" className="hover:text-indigo-500 transition-colors">Plan</Link>
            <Link to="/#features" className="hover:text-indigo-500 transition-colors">Practice</Link>
            <Link to="/#how-it-works" className="hover:text-indigo-500 transition-colors">Progress</Link>
            <Link to="/#about" className="hover:text-indigo-500 transition-colors">About</Link>
          </nav>
        </div>

        <div className="flex items-center gap-3 sm:gap-5">
          {/* Theme toggle */}
          <button
            onClick={toggleTheme}
            className={`p-2 rounded-xl transition-all cursor-pointer ${
              isDark ? 'text-amber-300 hover:bg-slate-800/80' : 'text-slate-500 hover:bg-slate-200/60'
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

          <span className={`hidden sm:inline text-base ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Already have an account?
          </span>
          <Link
            to="/login"
            className={
              isDark
                ? 'text-base font-semibold text-sky-400 hover:text-sky-300 transition-colors'
                : 'px-4 py-2 rounded-xl text-base font-semibold border border-purple-300 text-purple-600 bg-white/70 hover:bg-purple-50 transition-all'
            }
          >
            Log in →
          </Link>
        </div>
      </header>

      {/* ================= Main ================= */}
      <main className="relative z-10 flex-1 w-full max-w-7xl mx-auto px-6 sm:px-10 pb-10 lg:pb-14 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-6 items-center">

          {/* ---------- LEFT: headline, features, illustration ---------- */}
          <div className="lg:col-span-7 relative">
            <p className={`text-xs font-semibold uppercase tracking-[0.25em] ${isDark ? 'text-sky-400/90' : 'text-sky-500'}`}>
              AI-Powered Placement Preparation
            </p>

            <h1 className="relative z-10 mt-4 text-4xl sm:text-5xl lg:text-[60px] font-bold tracking-tight leading-[1.08]">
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

            <p className={`relative z-10 mt-5 text-lg leading-relaxed max-w-md ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
              {isDark
                ? 'Create your account and get started with personalized resume analysis, aptitude practice, and mock interviews — all in one place.'
                : 'Create your account and get access to personalized practice, AI insights and more.'}
            </p>

            {/* Feature list (kept narrow on large screens so it sits beside the illustration) */}
            <div className="relative z-10 mt-8 space-y-5 lg:max-w-[52%]">
              {features.map((f) => (
                <div key={f.title} className="flex items-center gap-4">
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${f.tile}`}>
                    {f.icon}
                  </div>
                  <div>
                    <h4 className={`text-base font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>{f.title}</h4>
                    <p className={`text-sm mt-0.5 ${muted}`}>{f.text}</p>
                  </div>
                </div>
              ))}

              {/* Dark theme: quote card */}
              {isDark && (
                <div className="mt-6 max-w-xs rounded-2xl bg-slate-900/60 ring-1 ring-slate-800 px-5 py-4 border-l-2 border-sky-400">
                  <p className="text-base italic text-slate-300 leading-relaxed">
                    “A small step today,
                    <br />
                    a brighter career tomorrow.”
                  </p>
                  <div className="mt-3 w-6 h-px bg-slate-600" />
                </div>
              )}
            </div>

            {/* Desk illustration: below the text on small screens, behind/right of it on large screens */}
            <img
              src={isDark ? '/assets/desk-dark-design.png' : '/assets/desk-light-design.png'}
              alt="Prep-Pilot study desk"
              className="relative z-0 block w-full max-w-md mx-auto mt-10 lg:mt-0 lg:absolute lg:-right-24 lg:top-1/2 lg:-translate-y-1/2 lg:w-[66%] lg:max-w-none pointer-events-none select-none"
              style={{
                WebkitMaskImage: 'radial-gradient(ellipse 70% 70% at 55% 50%, #000 50%, transparent 100%)',
                maskImage: 'radial-gradient(ellipse 70% 70% at 55% 50%, #000 50%, transparent 100%)',
              }}
              loading="eager"
            />
          </div>

          {/* ---------- RIGHT: signup card ---------- */}
          <div className="relative z-10 lg:col-span-5 flex justify-center lg:justify-end">
            <div
              className={`w-full max-w-[460px] rounded-3xl p-7 sm:p-8 transition-all duration-300 ${
                isDark
                  ? 'bg-[#121a2e]/90 backdrop-blur-xl border border-slate-700/60 shadow-2xl shadow-black/50'
                  : 'bg-white/90 backdrop-blur-xl border border-white shadow-[0_24px_70px_-20px_rgba(79,70,229,0.25)]'
              }`}
            >
              {/* Card header */}
              <div className="text-center mb-6">
                <div className="flex items-center justify-center gap-3">
                  <PrepPilotLogo className="w-11 h-11" />
                  <span className="text-[28px] font-bold tracking-tight">Prep-Pilot</span>
                </div>
                <h2 className="mt-4 text-3xl font-bold tracking-tight">Create your account</h2>
                <p className={`text-base mt-1 ${muted}`}>
                  {isDark ? 'Start your placement preparation journey today.' : 'Join thousands of students preparing smarter.'}
                </p>
              </div>

              {/* Error / info notices */}
              {errorMessage && (
                <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-sm flex items-center gap-2">
                  <span>⚠️</span>
                  <span>{errorMessage}</span>
                </div>
              )}
              {socialNotice && (
                <div className="mb-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-500 text-sm flex items-center gap-2">
                  <span>ℹ️</span>
                  <span>{socialNotice}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                {/* First & last name */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="firstName" className={label}>First name</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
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
                        className={inputClass(fieldErrors.firstName, 'pl-10 pr-3')}
                        autoComplete="given-name"
                        required
                      />
                    </div>
                    {fieldErrors.firstName && <p className="mt-1 text-xs text-rose-500">{fieldErrors.firstName}</p>}
                  </div>

                  <div>
                    <label htmlFor="lastName" className={label}>Last name</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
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
                        className={inputClass(fieldErrors.lastName, 'pl-10 pr-3')}
                        autoComplete="family-name"
                        required
                      />
                    </div>
                    {fieldErrors.lastName && <p className="mt-1 text-xs text-rose-500">{fieldErrors.lastName}</p>}
                  </div>
                </div>

                {/* Email */}
                <div>
                  <label htmlFor="signup-email" className={label}>Email address</label>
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
                      className={inputClass(fieldErrors.email, 'pl-10 pr-4')}
                      autoComplete="email"
                      required
                    />
                  </div>
                  {fieldErrors.email && <p className="mt-1 text-xs text-rose-500">{fieldErrors.email}</p>}
                </div>

                {/* Password */}
                <div>
                  <label htmlFor="signup-password" className={label}>Password</label>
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
                      className={inputClass(fieldErrors.password, 'pl-10 pr-10')}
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
                  {fieldErrors.password && <p className="mt-1 text-xs text-rose-500">{fieldErrors.password}</p>}
                </div>

                {/* Confirm password */}
                <div>
                  <label htmlFor="signup-confirm-password" className={label}>Confirm password</label>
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
                      className={inputClass(fieldErrors.confirmPassword, 'pl-10 pr-10')}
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
                    <p className="mt-1 text-xs text-rose-500">{fieldErrors.confirmPassword}</p>
                  )}
                </div>

                {/* Terms */}
                <div>
                  <label className="flex items-center gap-2.5 cursor-pointer select-none text-sm">
                    <input
                      type="checkbox"
                      checked={agreeTerms}
                      onChange={(e) => {
                        setAgreeTerms(e.target.checked);
                        if (fieldErrors.agreeTerms) setFieldErrors({ ...fieldErrors, agreeTerms: '' });
                      }}
                      className={`w-4 h-4 rounded cursor-pointer ${isDark ? 'accent-sky-500' : 'accent-purple-600'}`}
                    />
                    <span className={isDark ? 'text-slate-300' : 'text-slate-600'}>
                      I agree to the{' '}
                      <span className={isDark ? 'text-sky-400' : 'text-indigo-600'}>Terms of Service</span> and{' '}
                      <span className={isDark ? 'text-sky-400' : 'text-indigo-600'}>Privacy Policy</span>
                    </span>
                  </label>
                  {fieldErrors.agreeTerms && <p className="mt-1 text-xs text-rose-500">{fieldErrors.agreeTerms}</p>}
                </div>

                {/* Submit */}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 px-4 rounded-xl font-semibold text-white bg-gradient-to-r from-sky-400 via-blue-500 to-purple-500 hover:opacity-95 shadow-lg shadow-indigo-500/25 active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2 text-base"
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

              {/* Divider */}
              <div className="flex items-center gap-3 my-5">
                <div className={`flex-1 h-px ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                <span className={`text-sm ${muted}`}>or sign up with</span>
                <div className={`flex-1 h-px ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
              </div>

              {/* Social buttons */}
              <div className="grid grid-cols-3 gap-3">
                <button type="button" onClick={handleGoogleLogin} className={socialBtn}>
                  <GoogleIcon className="w-5 h-5 shrink-0" />
                  <span>Google</span>
                </button>
                <button type="button" onClick={handleMicrosoftLogin} className={socialBtn}>
                  <MicrosoftIcon className="w-5 h-5 shrink-0" />
                  <span>Microsoft</span>
                </button>
                <button type="button" onClick={handleGitHubLogin} className={socialBtn}>
                  <GitHubIcon className="w-5 h-5 shrink-0" />
                  <span>GitHub</span>
                </button>

              </div>
            </div>
          </div>
        </div>
      </main>

      {/* ================= Decorative notes (light theme, large screens) ================= */}
      {!isDark && (
        <>
          <div className="hidden xl:block absolute left-10 bottom-8 -rotate-12 font-hand text-2xl leading-6 text-purple-400/90 pointer-events-none">
            Same
            <br />
            Goal
            <br />
            Higher
            <br />
            You <span className="text-lg">♡</span>
            <div className="mt-1 w-20 h-px bg-purple-300 rotate-6" />
          </div>

          <div className="hidden lg:flex absolute bottom-5 left-[28%] flex-col items-center gap-2 pointer-events-none">
            <div className="w-10 h-0.5 rounded-full bg-gradient-to-r from-sky-400 to-purple-400" />
            <span className="text-[10px] tracking-[0.3em] uppercase text-slate-400">
              Discipline today, opportunities tomorrow
            </span>
          </div>

          <div className="hidden xl:block absolute right-8 bottom-8 -rotate-12 font-hand text-xl leading-5 text-purple-400/90 pointer-events-none text-right">
            Prepare
            <br />
            Practice
            <br />
            Progress
            <br />
            Repeat <span className="text-base">♡</span>
          </div>
        </>
      )}
    </div>
  );
}