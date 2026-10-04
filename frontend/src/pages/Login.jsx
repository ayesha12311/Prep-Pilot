import React, { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import {
  GoogleIcon,
  MicrosoftIcon,
  GitHubIcon,
  MailIcon,
  LockIcon,
  EyeIcon,
  PrepPilotLogo,
  MountainFlagIcon,
} from "../components/Icons";
import { OAUTH_RETURN_KEY, OAUTH_PROVIDER_KEY } from "../constants/routes";


   // Backend address for Google/GitHub/Microsoft login (must be "localhost", not 127.0.0.1)
 const OAUTH_BASE = import.meta.env.VITE_OAUTH_BASE_URL || 'http://localhost:8000/api/v1';

export default function Login() {
  const { login } = useAuth();
  const { toggleTheme, isDark } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [socialNotice, setSocialNotice] = useState("");

  const validateForm = () => {
    const errors = {};
    if (!email.trim()) {
      errors.email = "Email address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = "Please enter a valid email address.";
    }

    if (!password) {
      errors.password = "Password is required.";
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage("");
    setSocialNotice("");

    if (!validateForm()) {
      return;
    }

    setLoading(true);
    try {
      await login(email.trim(), password);
      const from = location.state?.from?.pathname || "/dashboard";
      navigate(from, { replace: true });
    } catch (err) {
      if (err.response) {
        if (err.response.status === 401) {
          setErrorMessage(
            "Invalid email or password. Please check your credentials.",
          );
        } else if (err.response.data?.detail) {
          setErrorMessage(
            typeof err.response.data.detail === "string"
              ? err.response.data.detail
              : "Authentication failed.",
          );
        } else {
          setErrorMessage("Unable to log in. Please try again later.");
        }
      } else if (err.request) {
        setErrorMessage(
          "Cannot connect to backend server. Please make sure FastAPI is running.",
        );
      } else {
        setErrorMessage("An unexpected error occurred.");
      }
    } finally {
      setLoading(false);
    }
  };

  // Start Google/GitHub/Microsoft login: browser goes to backend -> provider -> back to /auth/callback.
  // The page the user originally asked for is remembered so the callback can return them there.
  const startOAuthLogin = (provider, label) => {
    try {
      sessionStorage.setItem(OAUTH_RETURN_KEY, location.state?.from?.pathname || "/dashboard");
      sessionStorage.setItem(OAUTH_PROVIDER_KEY, label);
    } catch {
      // storage unavailable - callback falls back to /dashboard
    }
    window.location.href = `${OAUTH_BASE}/auth/${provider}/login`;
  };

  const handleGoogleLogin = () => startOAuthLogin("google", "Google");
  const handleMicrosoftLogin = () => startOAuthLogin("microsoft", "Microsoft");
  const handleGitHubLogin = () => startOAuthLogin("github", "GitHub");

  return (
    <div
      className={`min-h-screen transition-colors duration-300 ${
        isDark ? "bg-[#0B0F19] text-slate-100" : "bg-[#F4F7FC] text-slate-900"
      } flex flex-col justify-between font-sans selection:bg-indigo-500 selection:text-white relative overflow-x-hidden`}
    >
      {/* Background Soft Organic Waves (as seen in screenshots) */}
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

      {/* Header matching exact layout */}
      <header className="w-full max-w-7xl mx-auto px-6 sm:px-10 py-6 flex items-center justify-between z-20">
        {/* Brand Left */}
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-3 group">
            <PrepPilotLogo className="w-10 h-10" />
            <div>
              <span className="text-xl font-bold tracking-tight">
                Prep-Pilot
              </span>
              <p
                className={`text-[11px] font-medium tracking-wide ${
                  isDark ? "text-slate-400" : "text-slate-500"
                }`}
              >
                Plan · Practice · Progress
              </p>
            </div>
          </Link>

          {/* Nav links (Plan, Practice, Progress, About) */}
          <nav
            className={`hidden md:flex items-center gap-6 text-sm font-medium border-l pl-6 ${
              isDark
                ? "border-slate-800 text-slate-400"
                : "border-slate-200 text-slate-500"
            }`}
          >
            <Link
              to="/#features"
              className="hover:text-indigo-500 transition-colors"
            >
              Plan
            </Link>
            <Link
              to="/#features"
              className="hover:text-indigo-500 transition-colors"
            >
              Practice
            </Link>
            <Link
              to="/#how-it-works"
              className="hover:text-indigo-500 transition-colors"
            >
              Progress
            </Link>
            <Link
              to="/#about"
              className="hover:text-indigo-500 transition-colors"
            >
              About
            </Link>
          </nav>
        </div>

        {/* Right Controls: Theme Toggle + Auth Link */}
        <div className="flex items-center gap-4 sm:gap-6">
          {/* Light / Dark Mode Toggle Icon */}
          <button
            onClick={toggleTheme}
            className={`p-2 rounded-xl transition-all cursor-pointer ${
              isDark
                ? "text-amber-300 hover:bg-slate-800/80"
                : "text-slate-600 hover:bg-slate-200/60"
            }`}
            title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
            aria-label="Toggle Theme"
          >
            {isDark ? (
              // Sun Icon
              <svg
                className="w-5 h-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
                />
              </svg>
            ) : (
              // Moon Icon
              <svg
                className="w-5 h-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
                />
              </svg>
            )}
          </button>

          {/* Member Prompt & Button */}
          <div className="flex items-center gap-3">
            <span
              className={`hidden sm:inline text-xs font-medium ${
                isDark ? "text-slate-400" : "text-slate-500"
              }`}
            >
              {isDark ? "New here?" : "Not a member yet?"}
            </span>
            <Link
              to="/signup"
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all border ${
                isDark
                  ? "border-indigo-500/40 text-indigo-300 hover:bg-indigo-950/40"
                  : "border-indigo-300 text-indigo-600 bg-white hover:bg-indigo-50/50 shadow-xs"
              }`}
            >
              Create Account
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 sm:px-10 py-6 lg:py-8 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          {/* LEFT COLUMN: Headlines, Feature Cards & 3D Desk Illustration */}
          <div className="lg:col-span-7 relative">
            {/* Top Tag */}
            <div className="mb-3">
              <span
                className={`text-[11px] font-bold tracking-widest uppercase ${
                  isDark ? "text-sky-400" : "text-indigo-600"
                }`}
              >
                AI-POWERED PLACEMENT PREPARATION
              </span>
            </div>

            {/* Main Headline */}
            <h1 className="text-3xl sm:text-4xl lg:text-[46px] font-extrabold tracking-tight leading-[1.14]">
              {isDark ? (
                <>
                  Prepare today
                  <br />
                  for a{" "}
                  <span className="bg-gradient-to-r from-sky-400 via-blue-400 to-purple-400 bg-clip-text text-transparent">
                    brighter
                  </span>{" "}
                  tomorrow.
                </>
              ) : (
                <>
                  Your
                  <br />
                  Placement Journey,
                  <br />
                  <span className="relative inline-block bg-gradient-to-r from-sky-400 via-blue-500 to-purple-500 bg-clip-text text-transparent">
                    Simplified
                    {/* Hand-drawn style purple accent underline */}
                    <svg
                      className="absolute -bottom-2 left-0 w-full h-3 text-indigo-400/80"
                      viewBox="0 0 100 12"
                      preserveAspectRatio="none"
                    >
                      <path
                        d="M0 6 Q 50 12, 100 6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>
                </>
              )}
            </h1>

            {/* Subtitle */}
            <p
              className={`mt-4 text-xs sm:text-sm max-w-md leading-relaxed ${
                isDark ? "text-slate-400" : "text-slate-600"
              }`}
            >
              {isDark
                ? "One platform. Everything you need — resume analysis, aptitude practice, and mock interviews, all tailored to your dream role."
                : "AI-powered resume analysis, tailored aptitude practice and realistic interview preparation — all in one place."}
            </p>

            {/* Left Column Content Layout: Feature Items + Desk Illustration */}
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
              {/* 4 Feature Items */}
              <div className="sm:col-span-7 space-y-3">
                {/* 1. Resume Analysis */}
                <div
                  className={`flex items-center gap-3.5 p-2.5 rounded-2xl transition-all ${
                    isDark
                      ? "bg-slate-900/60 border border-slate-800/80 hover:border-slate-700"
                      : "bg-white/80 border border-slate-100/90 shadow-xs hover:shadow-sm"
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-sky-100 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.8}
                        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                      />
                    </svg>
                  </div>
                  <div>
                    <h4 className="text-xs font-bold">Resume Analysis</h4>
                    <p
                      className={`text-[11px] ${isDark ? "text-slate-400" : "text-slate-500"}`}
                    >
                      Get ATS insights and improvement suggestions
                    </p>
                  </div>
                </div>

                {/* 2. Aptitude Practice */}
                <div
                  className={`flex items-center gap-3.5 p-2.5 rounded-2xl transition-all ${
                    isDark
                      ? "bg-slate-900/60 border border-slate-800/80 hover:border-slate-700"
                      : "bg-white/80 border border-slate-100/90 shadow-xs hover:shadow-sm"
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.8}
                        d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                      />
                    </svg>
                  </div>
                  <div>
                    <h4 className="text-xs font-bold">Aptitude Practice</h4>
                    <p
                      className={`text-[11px] ${isDark ? "text-slate-400" : "text-slate-500"}`}
                    >
                      Role-specific questions with AI
                    </p>
                  </div>
                </div>

                {/* 3. Mock Interviews */}
                <div
                  className={`flex items-center gap-3.5 p-2.5 rounded-2xl transition-all ${
                    isDark
                      ? "bg-slate-900/60 border border-slate-800/80 hover:border-slate-700"
                      : "bg-white/80 border border-slate-100/90 shadow-xs hover:shadow-sm"
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-teal-950/60 text-indigo-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.8}
                        d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
                      />
                    </svg>
                  </div>
                  <div>
                    <h4 className="text-xs font-bold">Mock Interviews</h4>
                    <p
                      className={`text-[11px] ${isDark ? "text-slate-400" : "text-slate-500"}`}
                    >
                      Practice with AI or real interviewers
                    </p>
                  </div>
                </div>

                {/* 4. Track Your Progress */}
                <div
                  className={`flex items-center gap-3.5 p-2.5 rounded-2xl transition-all ${
                    isDark
                      ? "bg-slate-900/60 border border-slate-800/80 hover:border-slate-700"
                      : "bg-white/80 border border-slate-100/90 shadow-xs hover:shadow-sm"
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-teal-100 dark:bg-amber-950/60 text-teal-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.8}
                        d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"
                      />
                    </svg>
                  </div>
                  <div>
                    <h4 className="text-xs font-bold">Track Your Progress</h4>
                    <p
                      className={`text-[11px] ${isDark ? "text-slate-400" : "text-slate-500"}`}
                    >
                      Detailed reports and readiness score
                    </p>
                  </div>
                </div>
              </div>

              {/* 3D Student Desk Illustration */}
              <div className="sm:col-span-5 flex justify-center items-center">
                <div className="relative group max-w-[240px] sm:max-w-none">
                  <img
                    src={
                      isDark
                        ? "/assets/desk-dark-blended.png"
                        : "/assets/desk-light-blended.png"
                    }
                    alt="Prep-Pilot Workspace"
                    className="w-full h-auto object-contain rounded-2xl transition-transform duration-500 group-hover:scale-105 filter drop-shadow-md"
                    loading="eager"
                  />
                </div>
              </div>
            </div>

            {/* Bottom Playful Handwriting / Quote Annotation */}
            <div className="mt-8 flex items-center justify-between text-xs">
              <div
                className={`italic font-serif tracking-wide ${
                  isDark ? "text-slate-500" : "text-indigo-400"
                }`}
              >
                {isDark ? (
                  '"Discipline today, better opportunities tomorrow."'
                ) : (
                  <>
                    <span className="block font-sans text-xs not-italic font-bold tracking-wider text-indigo-400/80">
                      Better Preparation · Brighter Opportunities
                    </span>
                  </>
                )}
              </div>
              {isDark && (
                <span className="text-[10px] tracking-widest text-slate-600 uppercase font-mono">
                  SAME GOAL HIGHER YOU
                </span>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: Floating Login Card */}
          <div className="lg:col-span-5 flex justify-center lg:justify-end">
            <div
              className={`w-full max-w-[420px] rounded-3xl p-7 sm:p-9 transition-all duration-300 ${
                isDark
                  ? "bg-[#111827]/90 backdrop-blur-xl border border-slate-800/80 shadow-2xl shadow-black/60"
                  : "bg-white border border-slate-100 shadow-[0_20px_60px_-15px_rgba(79,70,229,0.12)]"
              }`}
            >
              {/* Card Header with Logo + Title */}
              <div className="text-left mb-6">
                <div className="flex items-center gap-3 mb-4">
                  <PrepPilotLogo className="w-10 h-10" />
                  <span className="text-lg font-extrabold tracking-tight">
                    Prep-Pilot
                  </span>
                </div>
                <h2 className="text-2xl font-bold tracking-tight">
                  {isDark ? "Welcome back!" : "Welcome back"}
                </h2>
                <p
                  className={`text-xs mt-1 ${
                    isDark ? "text-slate-400" : "text-slate-500"
                  }`}
                >
                  {isDark
                    ? "Log in to continue your placement journey."
                    : "Log in to continue your journey"}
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
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                {/* Email address field */}
                <div>
                  <label
                    htmlFor="email"
                    className={`block text-xs font-semibold mb-1.5 ${
                      isDark ? "text-slate-300" : "text-slate-700"
                    }`}
                  >
                    Email address
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                      <MailIcon />
                    </span>
                    <input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (fieldErrors.email)
                          setFieldErrors({ ...fieldErrors, email: "" });
                      }}
                      placeholder="you@example.com"
                      disabled={loading}
                      className={`w-full pl-10 pr-4 py-3 rounded-xl text-xs sm:text-sm transition-all outline-none border ${
                        fieldErrors.email
                          ? "border-rose-500 ring-1 ring-rose-500"
                          : isDark
                            ? "bg-slate-900/80 border-slate-800 text-white placeholder:text-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                            : "bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                      }`}
                      autoComplete="email"
                      required
                    />
                  </div>
                  {fieldErrors.email && (
                    <p className="mt-1 text-[11px] text-rose-500">
                      {fieldErrors.email}
                    </p>
                  )}
                </div>

                {/* Password field with Show/Hide toggle */}
                <div>
                  <label
                    htmlFor="password"
                    className={`block text-xs font-semibold mb-1.5 ${
                      isDark ? "text-slate-300" : "text-slate-700"
                    }`}
                  >
                    Password
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                      <LockIcon />
                    </span>
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (fieldErrors.password)
                          setFieldErrors({ ...fieldErrors, password: "" });
                      }}
                      placeholder="Enter your password"
                      disabled={loading}
                      className={`w-full pl-10 pr-10 py-3 rounded-xl text-xs sm:text-sm transition-all outline-none border ${
                        fieldErrors.password
                          ? "border-rose-500 ring-1 ring-rose-500"
                          : isDark
                            ? "bg-slate-900/80 border-slate-800 text-white placeholder:text-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                            : "bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                      }`}
                      autoComplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                    >
                      <EyeIcon open={showPassword} />
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p className="mt-1 text-[11px] text-rose-500">
                      {fieldErrors.password}
                    </p>
                  )}
                </div>

                {/* Checkbox & Forgot Password row */}
                <div className="flex items-center justify-between text-xs pt-0.5">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={keepSignedIn}
                      onChange={(e) => setKeepSignedIn(e.target.checked)}
                      className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 dark:border-slate-700 dark:bg-slate-900"
                    />
                    <span
                      className={isDark ? "text-slate-300" : "text-slate-600"}
                    >
                      Keep me signed in
                    </span>
                  </label>
                  <Link
                    to="/forgot-password"
                    className="font-medium text-indigo-500 hover:text-indigo-600 dark:text-indigo-400"
                  >
                    Forgot password?
                  </Link>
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
                      <span>Logging in...</span>
                    </>
                  ) : (
                    <span>Log in →</span>
                  )}
                </button>
              </form>

              {/* Divider: "or continue with" */}
              <div className="relative my-5 text-center">
                <div className="absolute inset-0 flex items-center">
                  <div
                    className={`w-full border-t ${
                      isDark ? "border-slate-800" : "border-slate-200"
                    }`}
                  />
                </div>
                <span
                  className={`relative px-3 text-[11px] uppercase tracking-wider font-medium ${
                    isDark
                      ? "bg-[#111827] text-slate-500"
                      : "bg-white text-slate-400"
                  }`}
                >
                  or continue with
                </span>
              </div>

              {/* 3 Social Buttons: Google, Microsoft, GitHub */}
              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                    isDark
                      ? "border-slate-800 bg-slate-900/60 hover:bg-slate-800 text-slate-200"
                      : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-2xs"
                  }`}
                >
                  <GoogleIcon className="w-4 h-4 shrink-0" />
                  <span>Google</span>
                </button>

                <button
                  type="button"
                  onClick={handleMicrosoftLogin}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                    isDark
                      ? "border-slate-800 bg-slate-900/60 hover:bg-slate-800 text-slate-200"
                      : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-2xs"
                  }`}
                >
                  <MicrosoftIcon className="w-4 h-4 shrink-0" />
                  <span>Microsoft</span>
                </button>

                <button
                  type="button"
                  onClick={handleGitHubLogin}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                    isDark
                      ? "border-slate-800 bg-slate-900/60 hover:bg-slate-800 text-slate-200"
                      : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-2xs"
                  }`}
                >
                  <GitHubIcon className="w-4 h-4 shrink-0" />
                  <span>GitHub</span>
                </button>
              </div>

              {/* Bottom Quote Banner (matching Image 1) or Signup link (matching Image 2) */}
              {!isDark ? (
                <div className="mt-6 p-3.5 rounded-2xl bg-slate-50/90 border border-slate-100 flex items-center justify-between">
                  <p className="text-[11px] text-slate-600 font-medium italic">
                    "Discipline today,
                    <br />a dream placement tomorrow."
                  </p>
                  <MountainFlagIcon className="w-14 h-9 text-indigo-400/80 shrink-0" />
                </div>
              ) : (
                <div className="mt-6 text-center text-xs text-slate-400">
                  Don't have an account?{" "}
                  <Link
                    to="/signup"
                    className="font-bold text-indigo-400 hover:text-indigo-300 underline"
                  >
                    Create Account
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Subtle Footer */}
      <footer
        className={`w-full py-4 text-center text-[11px] ${
          isDark ? "text-slate-600" : "text-slate-400"
        }`}
      >
        &copy; {new Date().getFullYear()} Prep-Pilot · Plan · Practice ·
        Progress
      </footer>
    </div>
  );
}
