import React from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { BRANDING } from '../constants/branding';

/*
  Theme note:
  ThemeContext adds the "dark" class to <html>, and index.css enables
  Tailwind's `dark:` variant for it. So every colour on this page is written
  as  "light-colour dark:dark-colour"  and switches automatically.
*/

export default function LandingPage() {
  return (
    <div className="min-h-screen transition-colors duration-300 bg-slate-50 text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100 selection:bg-indigo-500 selection:text-white flex flex-col font-sans">
      <Navbar />

      {/* ================= Hero Section ================= */}
      <section className="relative isolate overflow-hidden pt-12 pb-20 lg:pt-20 lg:pb-32">
        {/* Soft background ambient gradients */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-[500px] pointer-events-none -z-10 opacity-70">
          <div className="absolute top-10 left-10 w-96 h-96 rounded-full blur-3xl bg-sky-200/50 dark:bg-sky-500/10" />
          <div className="absolute top-20 right-10 w-96 h-96 rounded-full blur-3xl bg-purple-200/40 dark:bg-purple-500/10" />
          <div className="absolute -top-10 left-1/3 w-80 h-80 rounded-full blur-3xl bg-indigo-200/40 dark:bg-indigo-500/10" />
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">

            {/* Left Column: Hero Text */}
            <div className="lg:col-span-6 space-y-6 text-center lg:text-left">
              {/* Badge */}
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold tracking-wide uppercase shadow-xs bg-indigo-50 border border-indigo-200/60 text-indigo-700 dark:bg-indigo-500/10 dark:border-indigo-400/30 dark:text-indigo-300">
                <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
                {BRANDING.badge}
              </div>

              {/* Main Headline */}
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.12] text-slate-950 dark:text-white">
                {BRANDING.hero.titlePrefix}
                <br />
                <span className="bg-gradient-to-r from-sky-500 via-indigo-600 to-purple-600 dark:from-sky-400 dark:via-indigo-400 dark:to-purple-400 bg-clip-text text-transparent">
                  {BRANDING.hero.titleHighlight}
                </span>
              </h1>

              {/* Subtitle */}
              <p className="text-base sm:text-lg leading-relaxed max-w-xl mx-auto lg:mx-0 text-slate-600 dark:text-slate-300">
                {BRANDING.hero.subtitle}
              </p>

              {/* CTAs */}
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4">
                <Link
                  to="/signup"
                  className="w-full sm:w-auto px-8 py-4 rounded-xl font-bold text-white bg-gradient-to-r from-sky-500 via-indigo-600 to-purple-600 hover:from-sky-600 hover:via-indigo-700 hover:to-purple-700 shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/35 transition-all hover:-translate-y-0.5 active:translate-y-0 text-center"
                >
                  {BRANDING.hero.primaryCta} →
                </Link>

                <a
                  href="#features"
                  className="w-full sm:w-auto px-7 py-4 rounded-xl font-semibold shadow-sm transition-all text-center border text-slate-700 bg-white hover:bg-slate-100 border-slate-200 dark:text-slate-200 dark:bg-slate-900/70 dark:hover:bg-slate-800 dark:border-slate-700"
                >
                  {BRANDING.hero.secondaryCta}
                </a>
              </div>

              {/* Key Highlights */}
              <div className="pt-4 flex flex-wrap items-center justify-center lg:justify-start gap-6 text-xs font-medium text-slate-500 dark:text-slate-400">
                <div className="flex items-center gap-1.5">
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">✓</span> Target-Role Focused
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">✓</span> Modular Evaluation
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">✓</span> Independent Reports
                </div>
              </div>
            </div>

            {/* Right Column: Dashboard-Style Visual Preview */}
            <div className="lg:col-span-6 relative">
              <div className="relative mx-auto max-w-lg lg:max-w-none rounded-3xl p-6 sm:p-7 transition-all border bg-white border-slate-200/80 shadow-2xl shadow-indigo-950/10 hover:shadow-indigo-950/15 dark:bg-[#111827] dark:border-slate-800 dark:shadow-black/50">

                {/* Header of Mock Dashboard */}
                <div className="flex items-center justify-between border-b pb-4 mb-5 border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-sky-400 to-indigo-600 flex items-center justify-center text-white text-lg shadow-sm">
                      🎓
                    </div>
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                        Candidate Dashboard Preview
                      </div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        Target: Software Development Engineer
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/30">
                    Active Session
                  </span>
                </div>

                {/* Readiness Banner (already dark in both themes) */}
                <div className="bg-gradient-to-r from-indigo-900 to-slate-900 text-white rounded-2xl p-4 sm:p-5 mb-5 shadow-inner dark:ring-1 dark:ring-indigo-500/20">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs text-indigo-200 uppercase tracking-wider font-semibold">
                        Placement Readiness Overview
                      </p>
                      <h4 className="text-xl font-extrabold mt-0.5">
                        Structured Preparation Track
                      </h4>
                      <p className="text-xs text-slate-300 mt-1">
                        3 independent modules completed
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl sm:text-3xl font-black text-sky-400">
                        Ready
                      </div>
                      <span className="text-[11px] text-indigo-300">Modular Status</span>
                    </div>
                  </div>

                  {/* Progress track bar */}
                  <div className="w-full bg-white/20 rounded-full h-2 mt-4 overflow-hidden">
                    <div className="bg-gradient-to-r from-sky-400 via-indigo-400 to-purple-400 h-2 rounded-full w-3/4" />
                  </div>
                </div>

                {/* Independent Report Cards (do NOT merge into one score) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 mb-5">

                  {/* Module 1: Resume */}
                  <div className="rounded-xl p-3.5 transition-all border bg-sky-50/50 border-sky-100 hover:bg-sky-50 dark:bg-sky-500/5 dark:border-sky-500/20 dark:hover:bg-sky-500/10">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-lg">📄</span>
                      <span className="text-xs font-bold px-2 py-0.5 rounded-md text-sky-700 bg-sky-100/70 dark:text-sky-300 dark:bg-sky-500/15">
                        ATS 84%
                      </span>
                    </div>
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-100">Resume Report</div>
                    <div className="text-[11px] mt-1 text-slate-500 dark:text-slate-400">
                      7 matched keywords, 2 format improvements
                    </div>
                  </div>

                  {/* Module 2: Aptitude */}
                  <div className="rounded-xl p-3.5 transition-all border bg-blue-50/50 border-blue-100 hover:bg-blue-50 dark:bg-blue-500/5 dark:border-blue-500/20 dark:hover:bg-blue-500/10">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-lg">📊</span>
                      <span className="text-xs font-bold px-2 py-0.5 rounded-md text-blue-700 bg-blue-100/70 dark:text-blue-300 dark:bg-blue-500/15">
                        Score 78%
                      </span>
                    </div>
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-100">Aptitude Report</div>
                    <div className="text-[11px] mt-1 text-slate-500 dark:text-slate-400">
                      Quant 85% · Logical 75% · Verbal 72%
                    </div>
                  </div>

                  {/* Module 3: Interview */}
                  <div className="rounded-xl p-3.5 transition-all border bg-purple-50/50 border-purple-100 hover:bg-purple-50 dark:bg-purple-500/5 dark:border-purple-500/20 dark:hover:bg-purple-500/10">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-lg">👥</span>
                      <span className="text-xs font-bold px-2 py-0.5 rounded-md text-purple-700 bg-purple-100/70 dark:text-purple-300 dark:bg-purple-500/15">
                        Score 88%
                      </span>
                    </div>
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-100">Interview Report</div>
                    <div className="text-[11px] mt-1 text-slate-500 dark:text-slate-400">
                      Strong clarity & structured answers
                    </div>
                  </div>

                </div>

                {/* Footer note inside preview */}
                <div className="flex items-center justify-between pt-3 border-t text-xs border-slate-100 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                    Independent module breakdown (No arbitrary merged score)
                  </span>
                  <Link
                    to="/signup"
                    className="font-semibold flex items-center gap-1 text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
                  >
                    Try it out →
                  </Link>
                </div>

              </div>
            </div>

          </div>
        </div>
      </section>

      {/* ================= Features Section ================= */}
      <section id="features" className="py-20 border-y bg-white border-slate-200/80 dark:bg-[#0F1524] dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

          <div className="text-center max-w-3xl mx-auto mb-16">
            <span className="text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full text-indigo-600 bg-indigo-50 dark:text-indigo-300 dark:bg-indigo-500/10">
              Core Modules
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold mt-4 tracking-tight text-slate-950 dark:text-white">
              {BRANDING.featuresSection.heading}
            </h2>
            <p className="text-base sm:text-lg mt-3 text-slate-600 dark:text-slate-400">
              {BRANDING.featuresSection.subheading}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {BRANDING.featuresSection.features.map((feature) => (
              <div
                key={feature.id}
                className="rounded-2xl p-7 border transition-all group flex flex-col justify-between bg-slate-50 hover:bg-white border-slate-200/80 hover:border-indigo-300 hover:shadow-xl hover:shadow-indigo-900/5 dark:bg-slate-900/60 dark:hover:bg-slate-900 dark:border-slate-800 dark:hover:border-indigo-500/50 dark:hover:shadow-black/40"
              >
                <div>
                  <div className={`w-14 h-14 rounded-2xl bg-gradient-to-tr ${feature.accentColor} flex items-center justify-center text-2xl shadow-md text-white mb-6 group-hover:scale-110 transition-transform`}>
                    {feature.icon}
                  </div>
                  <h3 className="text-xl font-bold mb-2.5 text-slate-900 dark:text-white">
                    {feature.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {feature.description}
                  </p>
                </div>
                <div className="pt-6 mt-6 border-t flex items-center text-xs font-semibold border-slate-200/60 text-indigo-600 group-hover:text-indigo-700 dark:border-slate-800 dark:text-indigo-400 dark:group-hover:text-indigo-300">
                  <span>Explore module</span>
                  <span className="ml-1 transition-transform group-hover:translate-x-1">→</span>
                </div>
              </div>
            ))}
          </div>

        </div>
      </section>

      {/* ================= How It Works Section ================= */}
      <section id="how-it-works" className="py-20 bg-slate-50 dark:bg-[#0B0F19]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

          <div className="text-center max-w-3xl mx-auto mb-16">
            <span className="text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full text-sky-600 bg-sky-50 dark:text-sky-300 dark:bg-sky-500/10">
              Structured Roadmap
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold mt-4 tracking-tight text-slate-950 dark:text-white">
              {BRANDING.howItWorks.heading}
            </h2>
            <p className="text-base sm:text-lg mt-3 text-slate-600 dark:text-slate-400">
              {BRANDING.howItWorks.subheading}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {BRANDING.howItWorks.steps.map((step, idx) => (
              <div
                key={idx}
                className="relative rounded-2xl p-7 border shadow-xs bg-white border-slate-200/80 dark:bg-slate-900/60 dark:border-slate-800"
              >
                <div className="text-3xl font-black bg-gradient-to-r from-sky-500 to-indigo-600 dark:from-sky-400 dark:to-indigo-400 bg-clip-text text-transparent mb-4">
                  {step.stepNumber}
                </div>
                <h3 className="text-lg font-bold mb-2 text-slate-900 dark:text-white">
                  {step.title}
                </h3>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {step.description}
                </p>
              </div>
            ))}
          </div>

        </div>
      </section>

      {/* ================= About Section ================= */}
      <section id="about" className="py-20 border-t bg-white border-slate-200/80 dark:bg-[#0F1524] dark:border-slate-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* This card is dark in both themes - only a subtle border is added in dark mode */}
          <div className="bg-gradient-to-br from-indigo-900 via-slate-900 to-indigo-950 rounded-3xl p-8 sm:p-12 text-white shadow-xl relative overflow-hidden dark:ring-1 dark:ring-indigo-500/20">
            <div className="absolute right-0 top-0 w-80 h-80 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />

            <div className="relative z-10 max-w-2xl">
              <span className="text-xs font-semibold text-sky-400 uppercase tracking-widest">
                Our Core Philosophy
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold mt-2 mb-4 leading-snug">
                Why Prep-Pilot Keeps Reports Independent
              </h2>
              <p className="text-slate-300 text-sm sm:text-base leading-relaxed mb-6">
                Most platforms blend resume keyword scores, multiple-choice quiz grades, and interview ratings into a single confusing number. In real campus placements, recruiters evaluate your ATS resume, your written aptitude, and your verbal communication as distinct capabilities.
              </p>
              <p className="text-slate-300 text-sm sm:text-base leading-relaxed mb-6">
                Prep-Pilot preserves three separate, deep reports — <strong>Resume Report</strong>, <strong>Aptitude Report</strong>, and <strong>Interview Report</strong> — so you can target your effort exactly where improvement is needed.
              </p>
              <div className="flex items-center gap-4 pt-2">
                <Link
                  to="/signup"
                  className="px-6 py-3 rounded-xl bg-white text-slate-950 font-bold hover:bg-slate-100 transition-colors text-sm"
                >
                  Join Prep-Pilot
                </Link>
                <Link
                  to="/login"
                  className="px-6 py-3 rounded-xl border border-white/20 text-white font-medium hover:bg-white/10 transition-colors text-sm"
                >
                  Candidate Login
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= Final CTA Banner ================= */}
      <section className="py-16 bg-gradient-to-r from-sky-50 via-indigo-50 to-purple-50 dark:from-sky-950/40 dark:via-indigo-950/50 dark:to-purple-950/40 dark:border-t dark:border-slate-800">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {BRANDING.finalCta.heading}
          </h2>
          <p className="text-base sm:text-lg mt-3 max-w-2xl mx-auto text-slate-600 dark:text-slate-300">
            {BRANDING.finalCta.subheading}
          </p>
          <div className="mt-8">
            <Link
              to="/signup"
              className="inline-block px-8 py-4 rounded-xl font-bold text-white bg-gradient-to-r from-sky-500 via-indigo-600 to-purple-600 hover:opacity-95 shadow-lg shadow-indigo-500/25 transition-transform hover:-translate-y-0.5 active:translate-y-0"
            >
              {BRANDING.finalCta.ctaButton} →
            </Link>
          </div>
        </div>
      </section>

      {/* ================= Footer ================= */}
      <footer className="border-t py-12 mt-auto bg-white border-slate-200/80 dark:bg-[#0B0F19] dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-gradient-to-br from-sky-400 to-indigo-600 text-white text-lg">
                🎓
              </div>
              <div>
                <span className="font-bold text-slate-900 dark:text-white">{BRANDING.name}</span>
                <p className="text-xs text-slate-500 dark:text-slate-400">{BRANDING.tagline}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-6 text-sm text-slate-500 dark:text-slate-400">
              <a href="#features" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">Features</a>
              <a href="#how-it-works" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">How It Works</a>
              <a href="#about" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">About</a>
              <Link to="/login" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">Login</Link>
              <Link to="/signup" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">Sign Up</Link>
            </div>

            <p className="text-xs text-slate-400 dark:text-slate-500">
              &copy; {new Date().getFullYear()} {BRANDING.name}. Campus Placement Preparation.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}