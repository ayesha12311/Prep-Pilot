import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  FileText,
  RotateCw,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Info,
  Sparkles,
  ArrowRight,
  Upload,
  Code,
  Building2,
  ChevronRight,
  X,
  Lightbulb,
  TrendingUp,
  GraduationCap,
  AlertCircle,
} from 'lucide-react';
import { api } from '../../services/api';

/**
 * ResumeStudioPage — Member 3: Resume Parsing + ATS Scoring / Resume Analysis
 *
 * Dedicated Resume Analysis page matching the reference design in both Dark & Light themes.
 * Uses 100% real API data. Zero mock data.
 *
 * States:
 *   checking   — loading status
 *   incomplete — profile missing resume or JD -> shows Complete Profile Setup
 *   ready      — profile complete, no report yet -> shows Run Full ATS Analysis
 *   analyzing  — analysis in progress -> shows spinner & status
 *   success    — report available -> shows complete target design
 *   error      — shows error & retry button
 */
export default function ResumeStudioPage({ sessionId, onGoToSetup, onNavigate }) {
  const [state, setState] = useState('checking');
  const [report, setReport] = useState(null);
  const [status, setStatus] = useState(null);
  const [dashboardData, setDashboardData] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const fileInputRef = useRef(null);
  const [error, setError] = useState('');
  const [showJdModal, setShowJdModal] = useState(false);
  const [showDetailsSection, setShowDetailsSection] = useState(false);
  const [expandedMatched, setExpandedMatched] = useState(false);
  const [expandedMissing, setExpandedMissing] = useState(false);

  // File selection handler
  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
    if (!['.pdf', '.docx', '.doc'].includes(ext)) {
      setError('Please select a valid resume document (.pdf or .docx).');
      return;
    }
    setError('');
    setSelectedFile(file);
    if (state !== 'ready') {
      setState('ready');
    }
  };

  // Load status, report, and dashboard metadata
  const loadData = useCallback(async () => {
    if (sessionId == null) return; // auth still loading
    try {
      setState('checking');
      setError('');

      // 1. Fetch Resume Status
      try {
        const statusRes = await api.getResumeStatus(sessionId);
        setStatus(statusRes);
      } catch (e) {
        // Status check fallback
      }

      // 2. Try fetching dashboard data for profile JD/role
      try {
        const dash = await api.getDashboard(sessionId);
        setDashboardData(dash);
      } catch {
        // dashboard fetch optional
      }

      // 3. Try fetching existing resume report
      try {
        const reportRes = await api.getResumeReport(sessionId);
        setReport(reportRes);
        setState('success');
      } catch {
        // No report generated yet for current resume
        setReport(null);
        setState('ready');
      }
    } catch (err) {
      setReport(null);
      setError(err.message || 'Could not verify profile status.');
      setState('error');
    }
  }, [sessionId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRunAnalysis = async () => {
    if (!selectedFile && !status?.has_resume) {
      setError('Please choose a resume file (.pdf or .docx) to analyze.');
      return;
    }
    try {
      setState('analyzing');
      setError('');
      setReport(null);
      const r = await api.analyzeResume(sessionId, selectedFile);
      setReport(r);
      setState('success');
    } catch (err) {
      setReport(null);
      setError(err.message || 'Analysis failed. Please try again.');
      setState('error');
    }
  };

  const handleRetry = () => {
    setError('');
    loadData();
  };

  // Helper score categorization
  const getScoreColor = (score) => {
    if (score >= 75) {
      return {
        stroke: '#10B981',
        text: 'text-emerald-500 dark:text-emerald-400',
        badge: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
        dot: 'bg-emerald-500',
      };
    }
    if (score >= 50) {
      return {
        stroke: '#F59E0B',
        text: 'text-amber-500 dark:text-amber-400',
        badge: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
        dot: 'bg-amber-500',
      };
    }
    return {
      stroke: '#EF4444',
      text: 'text-rose-500 dark:text-rose-400',
      badge: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20',
      dot: 'bg-rose-500',
    };
  };

  const getScoreTier = (score) => {
    if (score >= 85) return 'Strong Match';
    if (score >= 70) return 'Good Match';
    if (score >= 50) return 'Moderate Match';
    return 'Needs Improvement';
  };

  const getScoreExplanation = (score) => {
    if (score >= 75) {
      return 'Your resume is strongly aligned with the target job description. Maintain keyword density and highlight recent measurable accomplishments.';
    }
    if (score >= 50) {
      return 'Your resume has moderate alignment with the job description. Incorporating the highlighted missing skills will significantly improve your match.';
    }
    return 'Your resume is partially aligned with the job description. Address the missing skills and improve key sections to increase your score.';
  };

  // Profile data values
  const targetRole =
    report?.analysis_metadata?.target_role ||
    status?.target_role ||
    dashboardData?.target_role ||
    'Software Engineer';

  const companyName = 'Not specified';

  const jdText = dashboardData?.job_description || '';
  const jdLength = jdText.length;

  const scrollToSuggestions = () => {
    const el = document.getElementById('suggestions-card');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  // ---------------------------------------------------------------------------
  // Render Non-Success States
  // ---------------------------------------------------------------------------
  if (state === 'checking') {
    return (
      <div className="max-w-[1240px] mx-auto py-20 flex flex-col items-center justify-center space-y-3 text-theme-secondary">
        <div className="animate-spin w-8 h-8 border-3 border-[#2F6FE0] border-t-transparent rounded-full" />
        <p className="text-sm font-medium text-theme-primary">Verifying candidate profile &amp; resume status…</p>
      </div>
    );
  }

  if (state === 'incomplete') {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4">
        {/* Breadcrumb */}
        <div className="flex items-center space-x-2 text-xs text-theme-muted mb-6">
          <span>Prep-Pilot</span>
          <ChevronRight className="w-3.5 h-3.5 text-theme-muted" />
          <span className="text-theme-primary font-semibold">Resume Analysis</span>
        </div>

        <div className="bg-theme-surface border border-theme-subtle rounded-[16px] p-8 text-center space-y-5 shadow-2xs">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center mx-auto text-amber-500">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-theme-primary">{status?.message || 'Profile Setup Required'}</h2>
            <p className="text-theme-secondary text-xs sm:text-sm max-w-md mx-auto mt-2 leading-relaxed">
              Upload your resume and provide your target Job Description in Profile Setup to enable full ATS parsing and match scoring.
            </p>
          </div>
          <button
            onClick={onGoToSetup}
            className="px-6 py-2.5 bg-gradient-to-r from-[#2F6FE0] to-[#7B3FF2] hover:opacity-95 text-white text-xs sm:text-sm font-semibold rounded-xl shadow-xs transition inline-flex items-center space-x-2 cursor-pointer"
          >
            <span>Complete Profile Setup</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  if (state === 'ready') {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4">
        {/* Hidden real file input */}
        <input
          type="file"
          ref={fileInputRef}
          accept=".pdf,.doc,.docx"
          onChange={handleFileChange}
          className="hidden"
        />

        {/* Breadcrumb */}
        <div className="flex items-center space-x-2 text-xs text-theme-muted mb-6">
          <span>Prep-Pilot</span>
          <ChevronRight className="w-3.5 h-3.5 text-theme-muted" />
          <span className="text-theme-primary font-semibold">Resume Analysis</span>
        </div>

        <div className="bg-theme-surface border border-theme-subtle rounded-[16px] p-8 text-center space-y-6 shadow-2xs">
          <div className="w-14 h-14 rounded-2xl bg-[#2F6FE0]/10 border border-[#2F6FE0]/20 flex items-center justify-center mx-auto text-[#2F6FE0]">
            <Sparkles className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-theme-primary">Resume ATS Analysis Studio</h2>
            <p className="text-theme-secondary text-xs sm:text-sm max-w-md mx-auto mt-1.5 leading-relaxed">
              Candidate profile is configured for <strong className="text-theme-primary">{targetRole}</strong>.
              Select your resume to run deep keyword matching, gap extraction, and ATS readiness scoring against the target Job Description.
            </p>
          </div>

          {/* Interactive File Selection Area */}
          {selectedFile ? (
            <div className="flex items-center justify-between p-4 bg-theme-inner border border-[#2F6FE0]/30 rounded-xl max-w-md mx-auto text-left shadow-2xs">
              <div className="flex items-center space-x-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#2F6FE0]/15 flex items-center justify-center text-[#2F6FE0] flex-shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-theme-primary truncate">{selectedFile.name}</div>
                  <div className="text-[11px] text-theme-muted">
                    {(selectedFile.size / 1024).toFixed(1)} KB • Ready for analysis
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs text-[#2F6FE0] hover:underline font-semibold ml-3 flex-shrink-0 cursor-pointer"
              >
                Change
              </button>
            </div>
          ) : (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="p-6 border-2 border-dashed border-theme-subtle hover:border-[#2F6FE0]/60 rounded-2xl max-w-md mx-auto cursor-pointer transition text-center space-y-2.5 bg-theme-inner/30 hover:bg-theme-inner/60 group"
            >
              <div className="w-11 h-11 rounded-xl bg-[#2F6FE0]/10 flex items-center justify-center text-[#2F6FE0] mx-auto group-hover:scale-105 transition-transform">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs font-bold text-theme-primary block">Click to choose a resume</span>
                <p className="text-[11px] text-theme-muted mt-0.5">Supports PDF or DOCX format</p>
              </div>
              <span className="inline-block px-2.5 py-1 bg-theme-inner border border-theme-subtle rounded-md text-[11px] text-theme-muted font-medium">
                No resume selected
              </span>
            </div>
          )}

          {error && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-500 rounded-xl text-xs max-w-md mx-auto">
              {error}
            </div>
          )}

          <div>
            <button
              type="button"
              onClick={handleRunAnalysis}
              disabled={!selectedFile && !status?.has_resume}
              className={`px-6 py-2.5 font-semibold rounded-xl shadow-xs transition inline-flex items-center space-x-2 text-xs sm:text-sm ${
                selectedFile || status?.has_resume
                  ? 'bg-gradient-to-r from-[#2F6FE0] to-[#7B3FF2] hover:opacity-95 text-white cursor-pointer'
                  : 'bg-theme-inner text-theme-muted border border-theme-subtle cursor-not-allowed opacity-60'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>Run Full ATS Analysis</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (state === 'analyzing') {
    return (
      <div className="max-w-2xl mx-auto py-24 px-4 text-center space-y-4">
        <div className="animate-spin w-10 h-10 border-3 border-[#2F6FE0] border-t-transparent rounded-full mx-auto" />
        <div>
          <h3 className="text-lg font-bold text-theme-primary">Analyzing candidate resume…</h3>
          <p className="text-theme-secondary text-xs sm:text-sm mt-1">
            Cleaning text, detecting sections, matching skills against JD, and calculating weighted ATS compatibility score.
          </p>
        </div>
      </div>
    );
  }

  if (state === 'error') {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4">
        <div className="bg-theme-surface border border-rose-500/30 rounded-[16px] p-8 text-center space-y-4 shadow-2xs">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center mx-auto text-rose-500">
            <XCircle className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base font-bold text-theme-primary">Analysis Encountered an Issue</h3>
            <p className="text-xs sm:text-sm text-rose-500 dark:text-rose-400 mt-1">{error}</p>
          </div>
          <button
            onClick={handleRetry}
            className="px-4 py-2 bg-theme-inner hover:bg-theme-elevated text-theme-primary border border-theme-subtle text-xs font-semibold rounded-xl transition inline-flex items-center space-x-1.5 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Retry Analysis</span>
          </button>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Success State — Structured Data Mapping
  // ---------------------------------------------------------------------------
  const atsScore = report?.ats_score ?? 0;
  const scoreColor = getScoreColor(atsScore);
  const scoreTier = getScoreTier(atsScore);
  const scoreExplanation = getScoreExplanation(atsScore);

  const bd = report?.score_breakdown || {};
  const gaps = report?.skill_gaps || {};
  const matched = gaps.matched || gaps.matched_skills || [];
  const missing = gaps.missing || gaps.missing_skills || [];
  const underrepresented = gaps.underrepresented || report?.underrepresented_skills || [];
  const missingDetails = gaps.missing_details || [];
  const needsImprovement = gaps.needs_improvement || [];
  const skillCoverage = gaps.skill_coverage || {};
  const categoryBreakdown = gaps.category_breakdown || {};
  const coveragePct = skillCoverage.overall_percentage ?? null;
  const suggestions = report?.suggestions || [];

  // Breakdown metrics
  const tfidfVal = bd.text_similarity ?? 0;
  const skillVal = bd.skill_match ?? 0;
  const structVal = bd.resume_structure ?? 0;
  const compVal = bd.completeness ?? 0;

  // Percentage for progress bars
  const tfidfPct = Math.min((tfidfVal / 60) * 100, 100);
  const skillPct = Math.min((skillVal / 25) * 100, 100);
  const structPct = Math.min((structVal / 10) * 100, 100);
  const compPct = Math.min((compVal / 5) * 100, 100);

  // SVG Gauge calculations (clean thin ring)
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (Math.min(atsScore, 100) / 100) * circumference;

  // Primary recommendation text
  const primaryRecommendation =
    suggestions.length > 0
      ? suggestions[0]
      : 'Your resume demonstrates solid fundamentals. Focus on adding missing skills, quantifying your achievements, and using relevant keywords from the JD to improve your match score.';

  const displayedMatched = expandedMatched ? matched : matched.slice(0, 8);
  const displayedMissing = expandedMissing ? missing : missing.slice(0, 8);

  return (
    <div className="max-w-[1240px] mx-auto space-y-4 sm:space-y-5 pb-8">
      {/* Hidden file input for Upload New Resume */}
      <input
        type="file"
        ref={fileInputRef}
        accept=".pdf,.doc,.docx"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* ------------------------------------------------------------------- */}
      {/* 1. Breadcrumb + Upload New Resume */}
      {/* ------------------------------------------------------------------- */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center space-x-2 text-xs text-theme-muted">
          <span className="hover:text-theme-secondary transition cursor-default">Prep-Pilot</span>
          <ChevronRight className="w-3.5 h-3.5 text-theme-muted" />
          <span className="text-theme-primary font-semibold">Resume Analysis</span>
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="self-start sm:self-auto px-3.5 py-1.5 bg-theme-surface hover:bg-theme-elevated text-theme-primary border border-theme-subtle rounded-xl text-xs font-semibold transition flex items-center space-x-2 shadow-2xs cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5 text-theme-muted" />
          <span>Upload New Resume</span>
        </button>
      </div>

      {/* ------------------------------------------------------------------- */}
      {/* 2. Large Resume Analysis Hero Card */}
      {/* ------------------------------------------------------------------- */}
      <div className="relative overflow-hidden min-h-[195px] lg:h-[195px] bg-gradient-to-r from-blue-50/70 via-indigo-50/40 to-purple-50/60 dark:from-[#0B132B]/80 dark:via-[#111C35]/70 dark:to-[#181533]/80 border border-theme-subtle rounded-[16px] p-6 sm:px-7 sm:py-6 shadow-2xs flex items-center">
        {/* Soft radial background glow */}
        <div className="absolute -top-12 -right-12 w-64 h-64 bg-[#2F6FE0]/[0.08] rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-10 left-1/3 w-48 h-48 bg-[#7B3FF2]/[0.08] rounded-full blur-2xl pointer-events-none" />

        <div className="relative w-full flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Hero Left Content */}
          <div className="max-w-xl space-y-2.5">
            <div className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full bg-[#2F6FE0]/10 border border-[#2F6FE0]/25 text-[#2F6FE0] dark:text-[#5B95F5] text-[11px] font-semibold">
              <FileText className="w-3.5 h-3.5" />
              <span>Resume Analysis</span>
            </div>

            <h1 className="text-2xl sm:text-[26px] lg:text-[28px] font-extrabold tracking-tight text-theme-primary leading-tight">
              Make Your Resume{' '}
              <span className="bg-gradient-to-r from-[#2F6FE0] to-[#7B3FF2] bg-clip-text text-transparent">
                Stand Out
              </span>
            </h1>

            <p className="text-xs sm:text-[13px] text-theme-secondary leading-relaxed max-w-lg">
              Get intelligent insights, match your resume with the job description, and receive personalized suggestions to boost your chances.
            </p>
          </div>

          {/* Hero Right Visual Composition: Floating UI Illustration */}
          <div className="hidden sm:flex items-center justify-center lg:justify-end gap-3 select-none flex-shrink-0">
            {/* 1. Resume Document Card */}
            <div className="w-[92px] h-[122px] bg-theme-surface border border-theme-subtle rounded-xl p-2.5 shadow-sm -rotate-6 hover:rotate-0 transition-transform duration-300 flex flex-col justify-between flex-shrink-0">
              <div className="space-y-1.5">
                <div className="flex items-center space-x-1.5">
                  <div className="w-4 h-4 rounded bg-[#2F6FE0]/15 flex items-center justify-center">
                    <span className="text-[7px] font-extrabold text-[#2F6FE0]">CV</span>
                  </div>
                  <span className="text-[9px] font-bold text-theme-primary">Your Resume</span>
                </div>
                <div className="space-y-1 pt-1">
                  <div className="w-full h-1 bg-theme-elevated rounded-full" />
                  <div className="w-4/5 h-1 bg-theme-elevated rounded-full" />
                  <div className="w-3/5 h-1 bg-theme-elevated rounded-full" />
                </div>
              </div>
              <div className="space-y-1 pt-1.5 border-t border-theme-subtle">
                <div className="w-full h-1 bg-theme-elevated rounded-full" />
                <div className="w-3/4 h-1 bg-theme-elevated rounded-full" />
              </div>
            </div>

            {/* Connecting Arrow */}
            <div className="flex flex-col items-center">
              <span className="text-xs font-bold text-[#2F6FE0]/60 select-none">→</span>
            </div>

            {/* 2. AI Analysis Central Hub */}
            <div className="relative flex flex-col items-center justify-center flex-shrink-0">
              <div className="w-14 h-14 rounded-full bg-gradient-to-tr from-[#2F6FE0] to-[#7B3FF2] text-white p-[2px] shadow-sm flex items-center justify-center flex-shrink-0">
                <div className="w-full h-full rounded-full bg-theme-surface flex flex-col items-center justify-center">
                  <Sparkles className="w-4 h-4 text-[#7B3FF2]" />
                  <span className="text-[8px] font-bold text-theme-primary leading-none mt-0.5">AI</span>
                  <span className="text-[7px] text-theme-muted leading-none mt-0.5">Analysis</span>
                </div>
              </div>
            </div>

            {/* Connecting Arrow */}
            <div className="flex flex-col items-center">
              <span className="text-xs font-bold text-[#7B3FF2]/60 select-none">→</span>
            </div>

            {/* 3. Output Checklist Card */}
            <div className="relative flex-shrink-0">
              <div className="w-[124px] bg-theme-surface border border-theme-subtle rounded-xl p-2.5 shadow-sm space-y-1.5 rotate-3 hover:rotate-0 transition-transform duration-300">
                <div className="flex items-center space-x-1.5 text-[10px] font-semibold text-emerald-500">
                  <CheckCircle2 className="w-3 h-3 flex-shrink-0" />
                  <span className="text-theme-primary">ATS Score</span>
                </div>
                <div className="flex items-center space-x-1.5 text-[10px] font-semibold text-[#2F6FE0]">
                  <CheckCircle2 className="w-3 h-3 flex-shrink-0" />
                  <span className="text-theme-primary">Skill Match</span>
                </div>
                <div className="flex items-center space-x-1.5 text-[10px] font-semibold text-[#7B3FF2]">
                  <CheckCircle2 className="w-3 h-3 flex-shrink-0" />
                  <span className="text-theme-primary">Suggestions</span>
                </div>
              </div>

              {/* Playful callout badge */}
              <div className="absolute -top-3.5 -right-2">
                <span className="text-[9px] font-bold text-[#7B3FF2] dark:text-[#A78BFA] whitespace-nowrap bg-theme-surface px-2 py-0.5 rounded-md border border-[#7B3FF2]/30 shadow-2xs">
                  Better Opportunities Ahead ↗
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------------- */}
      {/* 3. Profile / JD Information Strip */}
      {/* ------------------------------------------------------------------- */}
      <div className="bg-theme-surface border border-theme-subtle rounded-[14px] p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 shadow-2xs">
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-theme-subtle flex-1">
          {/* Target Role */}
          <div className="flex items-center space-x-3 pr-4 py-1.5 md:py-0">
            <div className="w-[38px] h-[38px] rounded-xl bg-[#2F6FE0]/10 border border-[#2F6FE0]/20 flex items-center justify-center text-[#2F6FE0] flex-shrink-0">
              <Code className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold text-theme-muted uppercase tracking-wider">Target Role</div>
              <div className="text-xs sm:text-[13px] font-bold text-theme-primary truncate">{targetRole}</div>
            </div>
          </div>

          {/* Company */}
          <div className="flex items-center space-x-3 px-0 md:px-4 py-1.5 md:py-0">
            <div className="w-[38px] h-[38px] rounded-xl bg-[#2F6FE0]/10 border border-[#2F6FE0]/20 flex items-center justify-center text-[#2F6FE0] flex-shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold text-theme-muted uppercase tracking-wider">Company</div>
              <div className="text-xs sm:text-[13px] font-bold text-theme-primary truncate">{companyName}</div>
            </div>
          </div>

          {/* Job Description */}
          <div className="flex items-center space-x-3 px-0 md:px-4 py-1.5 md:py-0">
            <div className="w-[38px] h-[38px] rounded-xl bg-[#2F6FE0]/10 border border-[#2F6FE0]/20 flex items-center justify-center text-[#2F6FE0] flex-shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold text-theme-muted uppercase tracking-wider">Job Description</div>
              <div className="text-xs sm:text-[13px] font-bold text-theme-primary truncate">
                {jdLength > 0 ? `Attached (${jdLength.toLocaleString()} characters)` : 'Attached (text loaded)'}
              </div>
            </div>
          </div>
        </div>

        {/* View JD Button */}
        <div className="pl-0 md:pl-4 flex items-center justify-end">
          <button
            onClick={() => setShowJdModal(true)}
            className="w-full md:w-auto px-4 py-2 bg-theme-inner hover:bg-theme-elevated text-theme-primary border border-theme-subtle rounded-xl text-xs font-semibold transition flex items-center justify-center space-x-1.5 shadow-2xs flex-shrink-0 cursor-pointer"
          >
            <span>View JD</span>
          </button>
        </div>
      </div>

      {/* ------------------------------------------------------------------- */}
      {/* 4. Main Analysis Area: 2 Columns */}
      {/* ------------------------------------------------------------------- */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.8fr)_minmax(330px,0.8fr)] gap-4 sm:gap-5 items-stretch">
        {/* LEFT / MAIN CARD: ATS Match Score & Breakdown */}
        <div className="bg-theme-surface border border-theme-subtle rounded-[16px] p-5 sm:p-6 shadow-2xs flex flex-col justify-between space-y-5">
          {/* Top: Score Gauge & Tier */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-theme-primary tracking-tight">ATS Match Score</h3>
              <button
                onClick={handleRunAnalysis}
                className="px-2.5 py-1 bg-theme-inner hover:bg-theme-elevated text-theme-secondary hover:text-theme-primary border border-theme-subtle rounded-lg text-[11px] font-medium transition flex items-center space-x-1 cursor-pointer"
                title="Re-run the ATS parsing and matching pipeline"
              >
                <RotateCw className="w-3 h-3" />
                <span>Re-analyse</span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-5 sm:gap-6 pt-1">
              {/* Circular Gauge */}
              <div className="relative w-32 h-32 flex-shrink-0 flex items-center justify-center">
                <svg className="w-32 h-32 -rotate-90" viewBox="0 0 120 120">
                  {/* Background Track */}
                  <circle
                    cx="60"
                    cy="60"
                    r={radius}
                    stroke="currentColor"
                    strokeWidth="7"
                    className="text-theme-inner fill-none"
                  />
                  {/* Animated Value Arc */}
                  <circle
                    cx="60"
                    cy="60"
                    r={radius}
                    stroke={scoreColor.stroke}
                    strokeWidth="7"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="round"
                    className="fill-none transition-all duration-1000 ease-out"
                  />
                </svg>
                {/* Score Number in Center */}
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-3xl font-extrabold tracking-tight text-theme-primary">
                    {atsScore}
                  </span>
                  <span className="text-[10px] font-bold text-theme-muted uppercase tracking-wider -mt-0.5">
                    / 100
                  </span>
                </div>
              </div>

              {/* Score Info & Tier */}
              <div className="space-y-2 text-center sm:text-left flex-1 min-w-0">
                <div className={`inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full border text-xs font-semibold ${scoreColor.badge}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${scoreColor.dot}`} />
                  <span className={scoreColor.text}>{scoreTier}</span>
                </div>
                <p className="text-xs text-theme-secondary leading-relaxed pt-1">
                  {scoreExplanation}
                </p>
              </div>
            </div>
          </div>

          {/* Divider */}
          <div className="border-t border-theme-subtle" />

          {/* Bottom: Score Breakdown with 4 Horizontal Progress Bars */}
          <div className="space-y-3">
            <h4 className="text-xs sm:text-sm font-bold text-theme-primary">Score Breakdown</h4>

            <div className="space-y-2.5">
              {/* 1. TF-IDF Similarity (60%) */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-medium text-theme-secondary">TF-IDF Similarity</span>
                  <span className="font-semibold text-theme-primary">
                    {tfidfVal} <span className="text-theme-muted font-normal text-[11px]">/ 60</span>
                  </span>
                </div>
                <div className="w-full h-1.5 bg-theme-inner rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#2F6FE0] rounded-full transition-all duration-700 ease-out"
                    style={{ width: `${tfidfPct}%` }}
                  />
                </div>
              </div>

              {/* 2. Skill Match (25%) */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-medium text-theme-secondary">Skill Match</span>
                  <span className="font-semibold text-theme-primary">
                    {skillVal} <span className="text-theme-muted font-normal text-[11px]">/ 25</span>
                  </span>
                </div>
                <div className="w-full h-1.5 bg-theme-inner rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#7B3FF2] rounded-full transition-all duration-700 ease-out"
                    style={{ width: `${skillPct}%` }}
                  />
                </div>
              </div>

              {/* 3. Structure (10%) */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-medium text-theme-secondary">Structure</span>
                  <span className="font-semibold text-theme-primary">
                    {structVal} <span className="text-theme-muted font-normal text-[11px]">/ 10</span>
                  </span>
                </div>
                <div className="w-full h-1.5 bg-theme-inner rounded-full overflow-hidden">
                  <div
                    className="h-full bg-teal-500 rounded-full transition-all duration-700 ease-out"
                    style={{ width: `${structPct}%` }}
                  />
                </div>
              </div>

              {/* 4. Completeness (5%) */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-medium text-theme-secondary">Completeness</span>
                  <span className="font-semibold text-theme-primary">
                    {compVal} <span className="text-theme-muted font-normal text-[11px]">/ 5</span>
                  </span>
                </div>
                <div className="w-full h-1.5 bg-theme-inner rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all duration-700 ease-out"
                    style={{ width: `${compPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT CARD: AI Recommendation */}
        <div className="bg-theme-surface border border-theme-subtle rounded-[16px] p-5 sm:p-6 shadow-2xs flex flex-col justify-between h-full space-y-5">
          <div className="space-y-4">
            <div className="flex items-center space-x-2 text-[#7B3FF2] dark:text-purple-400">
              <Sparkles className="w-4 h-4" />
              <h3 className="text-base font-bold text-theme-primary tracking-tight">AI Recommendation</h3>
            </div>

            <div className="flex items-start space-x-3 pt-1">
              <div className="w-8 h-8 rounded-xl bg-[#7B3FF2]/10 border border-[#7B3FF2]/20 flex items-center justify-center flex-shrink-0 text-[#7B3FF2] mt-0.5">
                <Lightbulb className="w-4 h-4" />
              </div>
              <div className="space-y-2 flex-1">
                <p className="text-xs sm:text-[13px] text-theme-secondary leading-relaxed">
                  {primaryRecommendation}
                </p>
                {suggestions.length > 1 && (
                  <p className="text-[11px] text-theme-muted italic">
                    +{suggestions.length - 1} additional tailored recommendation{suggestions.length > 2 ? 's' : ''} available below.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Action CTA Button */}
          <div className="mt-auto pt-4">
            <button
              onClick={scrollToSuggestions}
              className="w-full py-2.5 bg-gradient-to-r from-[#2F6FE0] to-[#7B3FF2] hover:opacity-95 text-white text-xs sm:text-sm font-semibold rounded-xl shadow-xs transition flex items-center justify-center space-x-2 cursor-pointer"
            >
              <span>View All Suggestions</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------------- */}
      {/* 5. Bottom Content: Three Equal Columns */}
      {/* ------------------------------------------------------------------- */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5 items-stretch">
        {/* 1. Matched Skills Card */}
        <div className="bg-theme-surface border border-theme-subtle rounded-[16px] p-5 shadow-2xs flex flex-col justify-between space-y-3.5">
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <h4 className="text-sm font-bold text-theme-primary">
                  Matched Skills ({matched.length})
                </h4>
              </div>
              {coveragePct !== null && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  {coveragePct}% Coverage
                </span>
              )}
            </div>
            <p className="text-xs text-theme-muted">
              These skills are present in your resume and match the JD.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {matched.length > 0 ? (
              <>
                {displayedMatched.map((s, i) => {
                  const skillName = typeof s === 'string' ? s : s.skill;
                  return (
                    <span
                      key={i}
                      className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 px-2.5 py-1 rounded-full text-xs font-medium inline-flex items-center space-x-1"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5" />
                      <span>{skillName}</span>
                    </span>
                  );
                })}
                {matched.length > 8 && (
                  <button
                    onClick={() => setExpandedMatched(!expandedMatched)}
                    className="text-xs text-[#2F6FE0] dark:text-blue-400 font-semibold px-2 py-1 hover:underline cursor-pointer"
                  >
                    {expandedMatched ? 'Show less' : `+${matched.length - 8} more`}
                  </button>
                )}
              </>
            ) : (
              <span className="text-theme-muted italic text-xs">No explicit matching skills found.</span>
            )}
          </div>
        </div>

        {/* 2. Missing Skills Card */}
        <div className="bg-theme-surface border border-theme-subtle rounded-[16px] p-5 shadow-2xs flex flex-col justify-between space-y-3.5">
          <div className="space-y-1">
            <div className="flex items-center space-x-2">
              <XCircle className="w-4 h-4 text-rose-500" />
              <h4 className="text-sm font-bold text-theme-primary">
                Missing Skills ({missing.length})
              </h4>
            </div>
            <p className="text-xs text-theme-muted">
              Prioritized skills required by the target job description.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {missing.length > 0 ? (
              <>
                {displayedMissing.map((s, i) => {
                  const skillName = typeof s === 'string' ? s : s.skill;
                  const detail = missingDetails.find((d) => (d.skill || d) === skillName);
                  const priority = detail?.priority || s.priority || 'Medium';
                  const category = detail?.category || s.category;

                  return (
                    <span
                      key={i}
                      className="bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20 px-2 py-1 rounded-full text-xs font-medium inline-flex items-center gap-1.5"
                      title={category ? `Category: ${category}` : undefined}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                      <span>{skillName}</span>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.2 rounded uppercase ${
                          priority === 'High'
                            ? 'bg-rose-500/20 text-rose-700 dark:text-rose-200 border border-rose-500/30'
                            : priority === 'Low'
                            ? 'bg-slate-500/15 text-slate-600 dark:text-slate-400 border border-slate-500/20'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        {priority}
                      </span>
                    </span>
                  );
                })}
                {missing.length > 8 && (
                  <button
                    onClick={() => setExpandedMissing(!expandedMissing)}
                    className="text-xs text-[#2F6FE0] dark:text-blue-400 font-semibold px-2 py-1 hover:underline cursor-pointer"
                  >
                    {expandedMissing ? 'Show less' : `+${missing.length - 8} more`}
                  </button>
                )}
              </>
            ) : (
              <span className="text-emerald-600 dark:text-emerald-400 font-medium text-xs">
                ✓ All required skills matched.
              </span>
            )}
          </div>
        </div>

        {/* 3. Suggestions Card */}
        <div id="suggestions-card" className="bg-theme-surface border border-theme-subtle rounded-[16px] p-5 shadow-2xs flex flex-col justify-between space-y-3.5">
          <div className="space-y-1">
            <div className="flex items-center space-x-2">
              <Info className="w-4 h-4 text-[#2F6FE0]" />
              <h4 className="text-sm font-bold text-theme-primary">Suggestions</h4>
            </div>
            <p className="text-xs text-theme-muted">
              Actionable recommendations for a better resume.
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            {suggestions.length > 0 ? (
              suggestions.map((s, i) => (
                <div key={i} className="flex items-start space-x-2.5 text-xs text-theme-secondary leading-relaxed bg-theme-inner/40 dark:bg-theme-inner/20 border border-theme-subtle/70 rounded-xl p-2.5">
                  <TrendingUp className="w-3.5 h-3.5 text-[#2F6FE0] flex-shrink-0 mt-0.5" />
                  <span>{s}</span>
                </div>
              ))
            ) : (
              <div className="text-xs text-theme-muted italic">
                No actionable improvement suggestions generated. Resume matches target requirements.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 5b. Needs Improvement / Under-represented Skills Section */}
      {underrepresented.length > 0 && (
        <div className="bg-theme-surface border border-amber-500/25 rounded-[16px] p-4.5 sm:p-5 shadow-2xs space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
            <div className="flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-amber-500" />
              <h4 className="text-xs sm:text-sm font-bold text-theme-primary">
                Skills Needing Stronger Evidence ({underrepresented.length})
              </h4>
            </div>
            <span className="text-[11px] text-theme-muted">
              Mentioned in summary or header without supporting project or work experience
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {underrepresented.map((s, i) => {
              const name = typeof s === 'string' ? s : s.skill;
              return (
                <span
                  key={i}
                  className="bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25 px-2.5 py-1 rounded-full text-xs font-medium inline-flex items-center gap-1.5"
                  title="Add project or work experience bullet points demonstrating practical usage."
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                  <span>{name}</span>
                  <span className="text-[9px] font-semibold text-amber-600/90 dark:text-amber-400/90 uppercase tracking-wider">
                    Needs Evidence
                  </span>
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------- */}
      {/* 6. Technical Drilldown Toggle */}
      {/* ------------------------------------------------------------------- */}
      <div className="pt-2 text-center">
        <button
          onClick={() => setShowDetailsSection(!showDetailsSection)}
          className="text-xs font-semibold text-theme-muted hover:text-theme-primary transition inline-flex items-center space-x-1.5 cursor-pointer py-1.5 px-3 rounded-lg hover:bg-theme-inner"
        >
          <span>
            {showDetailsSection
              ? 'Hide Detailed Quality Checks & Extracted Data'
              : 'View Detailed Quality Checks & Extracted Data →'}
          </span>
          {showDetailsSection && (
            <ArrowRight className="w-3.5 h-3.5 rotate-90 transition-transform duration-200" />
          )}
        </button>

        {showDetailsSection && (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-5 p-6 bg-theme-surface border border-theme-subtle rounded-[16px] text-left shadow-2xs animate-in fade-in duration-200">
            {/* Quality Checks */}
            <div className="space-y-3">
              <h5 className="text-xs font-bold uppercase tracking-wider text-theme-primary flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 text-[#2F6FE0]" />
                <span>Resume Quality Issues ({(report?.resume_issues || []).length})</span>
              </h5>
              <div className="space-y-2">
                {(report?.resume_issues || []).length === 0 ? (
                  <p className="text-xs text-emerald-600 dark:text-emerald-400">✓ No ATS structure or formatting issues detected.</p>
                ) : (
                  report.resume_issues.map((issue, idx) => (
                    <div key={idx} className="p-2.5 rounded-xl bg-theme-inner border border-theme-subtle text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-theme-primary uppercase text-[10px]">{issue.severity}</span>
                        {issue.section && <span className="text-theme-muted text-[10px]">{issue.section}</span>}
                      </div>
                      <p className="text-theme-secondary">{issue.message}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Extracted Education & Experience */}
            <div className="space-y-3">
              <h5 className="text-xs font-bold uppercase tracking-wider text-theme-primary flex items-center space-x-2">
                <GraduationCap className="w-4 h-4 text-[#2F6FE0]" />
                <span>Extracted Credentials</span>
              </h5>
              <div className="space-y-2">
                <div className="p-2.5 rounded-xl bg-theme-inner border border-theme-subtle text-xs">
                  <span className="font-semibold text-theme-primary block mb-1">Education Records:</span>
                  {(report?.parsed_education || []).length > 0 ? (
                    report.parsed_education.map((e, idx) => (
                      <div key={idx} className="text-theme-secondary text-[11px] py-0.5">
                        • {e.degree || e.raw_line} {e.institution ? `(${e.institution})` : ''}
                      </div>
                    ))
                  ) : (
                    <span className="text-theme-muted italic text-[11px]">No formal education records parsed.</span>
                  )}
                </div>

                <div className="p-2.5 rounded-xl bg-theme-inner border border-theme-subtle text-xs">
                  <span className="font-semibold text-theme-primary block mb-1">Experience Entries:</span>
                  {(report?.parsed_experience || []).length > 0 ? (
                    report.parsed_experience.map((e, idx) => (
                      <div key={idx} className="text-theme-secondary text-[11px] py-0.5">
                        • {e.role || 'Role'} {e.company ? `@ ${e.company}` : ''}
                      </div>
                    ))
                  ) : (
                    <span className="text-theme-muted italic text-[11px]">No formal experience entries parsed.</span>
                  )}
                </div>
              </div>
            </div>

            {/* 3. Category Breakdown */}
            {Object.keys(categoryBreakdown).length > 0 && (
              <div className="md:col-span-2 space-y-3 pt-3 border-t border-theme-subtle">
                <h5 className="text-xs font-bold uppercase tracking-wider text-theme-primary flex items-center space-x-2">
                  <Code className="w-4 h-4 text-[#2F6FE0]" />
                  <span>Skill Category Coverage</span>
                </h5>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {Object.entries(categoryBreakdown).map(([cat, data], idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-theme-inner border border-theme-subtle text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-theme-primary truncate">{cat}</span>
                        <span className="font-bold text-[#2F6FE0] text-[11px]">
                          {data.coverage_percentage ?? 0}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-theme-surface rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#2F6FE0] to-[#7B3FF2] rounded-full"
                          style={{ width: `${Math.min(data.coverage_percentage ?? 0, 100)}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-theme-muted">
                        <span>{data.matched} matched</span>
                        <span>{data.missing} missing</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ------------------------------------------------------------------- */}
      {/* 7. View JD Modal */}
      {/* ------------------------------------------------------------------- */}
      {showJdModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-theme-surface border border-theme-subtle rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-xl animate-in fade-in zoom-in duration-150">
            {/* Modal Header */}
            <div className="p-5 border-b border-theme-subtle flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <FileText className="w-5 h-5 text-indigo-500" />
                <h3 className="text-base font-bold text-theme-primary">Target Job Description</h3>
              </div>
              <button
                onClick={() => setShowJdModal(false)}
                className="p-1 rounded-lg text-theme-muted hover:text-theme-primary hover:bg-theme-inner transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-4">
              <div className="flex items-center justify-between text-xs text-theme-muted">
                <span>Role: <strong className="text-theme-primary">{targetRole}</strong></span>
                <span>{jdLength.toLocaleString()} characters</span>
              </div>
              <div className="bg-theme-inner border border-theme-subtle rounded-xl p-4 text-xs sm:text-sm text-theme-secondary whitespace-pre-wrap leading-relaxed font-mono">
                {jdText || 'No Job Description text found in profile.'}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-theme-subtle flex justify-end">
              <button
                onClick={() => setShowJdModal(false)}
                className="px-4 py-2 bg-theme-inner hover:bg-theme-elevated text-theme-primary border border-theme-subtle rounded-lg text-xs font-semibold transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
