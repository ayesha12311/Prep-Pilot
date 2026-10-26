import React, { useEffect, useState, useCallback } from 'react';
import {
  FileText,
  RotateCw,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Info,
  Sparkles,
  GraduationCap,
  Briefcase,
  Code,
  Award,
  Lightbulb,
  ArrowRight,
  Target,
} from 'lucide-react';
import { api } from '../../services/api';

/**
 * ResumeAnalysisCard — Member 3: Resume Parsing + ATS Scoring
 *
 * Displays the comprehensive Resume Analysis report inside the Unified Dashboard.
 * Strictly adheres to Member 3 responsibilities and the Phase 1 matte design tokens.
 *
 * States handled:
 *   checking   — loading status
 *   incomplete — profile missing resume or JD → shows "Go to Profile Setup"
 *   ready      — profile complete, no report yet → shows "Run Analysis"
 *   analyzing  — analysis in progress → shows matte spinner & status
 *   success    — report available → shows full structured report
 *   error      — shows readable error + Retry
 *
 * Props:
 *   sessionId       — int (from parent dashboard)
 *   onGoToSetup     — function() — navigate user to Profile Setup
 *   initialReport   — optional ResumeReport object from dashboard data fetch
 */
export default function ResumeAnalysisCard({ sessionId, onGoToSetup, initialReport }) {
  const [state, setState] = useState('checking'); // checking | incomplete | ready | analyzing | success | error
  const [report, setReport] = useState(null);
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('overview');

  const checkStatus = useCallback(async () => {
    if (sessionId == null) return; // auth still loading
    try {
      setState('checking');
      const s = await api.getResumeStatus(sessionId);
      setStatus(s);
      if (!s.profile_complete || !s.has_resume) {
        setReport(null);
        setState('incomplete');
      } else {
        // Fetch authoritative current report from backend
        try {
          const r = await api.getResumeReport(sessionId);
          setReport(r);
          setState('success');
        } catch {
          // Report absent or invalidated for current resume/JD
          setReport(null);
          setState('ready');
        }
      }
    } catch (err) {
      setReport(null);
      setError(err.message || 'Could not check profile status.');
      setState('error');
    }
  }, [sessionId]);

  useEffect(() => {
    checkStatus();
  }, [checkStatus]);

  const handleRunAnalysis = async () => {
    try {
      setState('analyzing');
      setError('');
      setReport(null);
      const r = await api.analyzeResume(sessionId);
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
    checkStatus();
  };

  // -------------------------------------------------------------------------
  // Helper styling & utilities
  // -------------------------------------------------------------------------
  const getScoreColor = (score) => {
    if (score >= 75) return { stroke: '#10B981', text: 'text-emerald-500 dark:text-emerald-400', badge: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' };
    if (score >= 50) return { stroke: '#F59E0B', text: 'text-amber-500 dark:text-amber-400', badge: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20' };
    return { stroke: '#EF4444', text: 'text-rose-500 dark:text-rose-400', badge: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20' };
  };

  const getScoreTier = (score) => {
    if (score >= 85) return 'Strong Match';
    if (score >= 70) return 'Good Match';
    if (score >= 50) return 'Moderate Match';
    return 'Action Needed';
  };

  const SeverityBadge = ({ sev }) => {
    const config = {
      error: { text: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-500/10 border-rose-500/25', label: 'Error' },
      warning: { text: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-500/10 border-amber-500/25', label: 'Warning' },
      info: { text: 'text-indigo-600 dark:text-indigo-400', bg: 'bg-indigo-500/10 border-indigo-500/25', label: 'Notice' },
    };
    const c = config[sev] || config.info;
    return (
      <span className={`text-[10px] px-2 py-0.5 rounded font-semibold uppercase tracking-wider border ${c.bg} ${c.text}`}>
        {c.label}
      </span>
    );
  };

  // -------------------------------------------------------------------------
  // Sub‑components for cleaner rendering
  // -------------------------------------------------------------------------
  const ScoreHeader = ({ atsScore, role, analyzedAt }) => {
    const scoreInfo = getScoreColor(atsScore);
    const radius = 38;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (Math.min(atsScore, 100) / 100) * circumference;
    return (
      <div className="bg-theme-inner border border-theme-subtle rounded-xl p-5 flex flex-col sm:flex-row items-center justify-between gap-5">
        <div className="flex items-center space-x-4 w-full sm:w-auto">
          <div className="relative w-20 h-20 flex-shrink-0 flex items-center justify-center">
            <svg className="w-20 h-20 -rotate-90" viewBox="0 0 96 96">
              <circle cx="48" cy="48" r={radius} stroke="currentColor" strokeWidth="7" className="text-theme-subtle opacity-30 fill-none" />
              <circle cx="48" cy="48" r={radius} stroke={scoreInfo.stroke} strokeWidth="7" strokeDasharray={circumference} strokeDashoffset={offset} strokeLinecap="round" className="fill-none transition-all duration-700 ease-out" />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className={`text-xl font-extrabold tracking-tight ${scoreInfo.text}`}>{atsScore}</span>
              <span className="text-[9px] font-bold text-theme-muted uppercase tracking-wider -mt-1">/ 100</span>
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center space-x-2">
              <h3 className="text-base font-bold text-theme-primary tracking-tight">ATS Match Score</h3>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border ${scoreInfo.badge}`}>{getScoreTier(atsScore)}</span>
            </div>
            <p className="text-xs text-theme-secondary mt-1">{role ? `Anchored to target role: ${role}` : 'Evaluated against job requirements'}</p>
            {analyzedAt && (
              <p className="text-[11px] text-theme-muted mt-0.5">
                Evaluated: {new Date(analyzedAt).toLocaleDateString()} {new Date(analyzedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </p>
            )}
          </div>
        </div>
        <button
          onClick={handleRunAnalysis}
          className="w-full sm:w-auto px-3.5 py-2 bg-theme-surface hover:bg-theme-elevated text-theme-primary border border-theme-subtle text-xs font-semibold rounded-lg transition shadow-xs flex items-center justify-center space-x-1.5"
          title="Re‑run the ATS parsing and matching pipeline"
        >
          <RotateCw className="w-3.5 h-3.5 text-theme-muted" />
          <span>Re‑analyse</span>
        </button>
      </div>
    );
  };

  const ScoreBreakdown = ({ breakdown }) => {
    if (!breakdown || Object.keys(breakdown).filter(k => !k.startsWith('_')).length === 0) return null;
    const components = [
      ['text_similarity', 'TF‑IDF Similarity', 60],
      ['skill_match', 'Skill Match', 25],
      ['resume_structure', 'Structure', 10],
      ['completeness', 'Completeness', 5],
    ];
    return (
      <div className="bg-theme-inner border border-theme-subtle rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-theme-muted flex items-center space-x-1.5">
            <Target className="w-3.5 h-3.5 text-indigo-500" />
            <span>Score Breakdown</span>
          </span>
          <span className="text-[11px] text-theme-muted">Weighted algorithm (100% total)</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {components.map(([key, label, max]) => {
            const val = breakdown[key];
            if (val === undefined) return null;
            const pct = Math.min((val / max) * 100, 100);
            return (
              <div key={key} className="bg-theme-surface/70 border border-theme-subtle/80 rounded-lg p-3 space-y-1.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-medium text-theme-secondary">{label}</span>
                  <span className="font-semibold text-theme-primary">
                    {val} <span className="text-theme-muted font-normal text-[10px]">/ {max}</span>
                  </span>
                </div>
                <div className="w-full h-1.5 bg-theme-elevated rounded-full overflow-hidden">
                  <div className="h-full bg-indigo-500 rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const OverviewTab = ({ matched, missing, under, role }) => (
    <div className="space-y-4 text-xs">
      {/* Matched Skills */}
      <div className="bg-theme-inner border border-theme-subtle rounded-xl p-4 space-y-2.5">
        <div className="flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          <h4 className="font-semibold text-theme-primary text-xs uppercase tracking-wider">Matched Skills ({matched.length})</h4>
        </div>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {matched.length > 0 ? matched.map((s, i) => (
            <span key={i} className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 px-2.5 py-1 rounded-md text-xs font-medium">✓ {s}</span>
          )) : <span className="text-theme-muted italic text-xs">No explicit matching skills found.</span>}
        </div>
      </div>
      {/* Missing Skills */}
      <div className="bg-theme-inner border border-theme-subtle rounded-xl p-4 space-y-2.5">
        <div className="flex items-center space-x-2">
          <XCircle className="w-4 h-4 text-rose-500" />
          <h4 className="font-semibold text-theme-primary text-xs uppercase tracking-wider">Missing Skills ({missing.length})</h4>
        </div>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {missing.length > 0 ? missing.map((s, i) => (
            <span key={i} className="bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20 px-2.5 py-1 rounded-md text-xs font-medium">✗ {s}</span>
          )) : <span className="text-emerald-600 dark:text-emerald-400 font-medium text-xs">✓ All required skills matched.</span>}
        </div>
      </div>
      {/* Under‑represented Skills */}
      <div className="bg-theme-inner border border-theme-subtle rounded-xl p-4 space-y-2.5">
        <div className="flex items-center space-x-2">
          <AlertTriangle className="w-4 h-4 text-amber-500" />
          <h4 className="font-semibold text-theme-primary text-xs uppercase tracking-wider">Under‑Represented Skills ({under.length})</h4>
        </div>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {under.length > 0 ? under.map((s, i) => (
            <span key={i} className="bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 px-2.5 py-1 rounded-md text-xs font-medium">⚠ {s}</span>
          )) : <span className="text-theme-muted italic text-xs">No under‑represented skills detected.</span>}
        </div>
      </div>
    </div>
  );

  const SkillsTab = ({ parsedSkills, suggestions }) => (
    <div className="space-y-4 text-xs">
      {/* Extracted Skills */}
      <div className="bg-theme-inner border border-theme-subtle rounded-xl p-4 space-y-2.5">
        <h4 className="font-semibold text-theme-primary text-xs uppercase tracking-wider flex items-center space-x-2">
          <FileText className="w-4 h-4 text-indigo-500" />
          <span>All Extracted Resume Skills ({(parsedSkills || []).length})</span>
        </h4>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {(parsedSkills || []).length > 0 ? parsedSkills.map((s, i) => (
            <span key={i} className="bg-theme-surface text-theme-primary border border-theme-subtle px-2.5 py-1 rounded-md text-xs font-medium shadow-2xs">
              {s}
            </span>
          )) : <span className="text-theme-muted italic text-xs">No skills extracted from candidate resume.</span>}
        </div>
      </div>
      {/* Suggestions */}
      {suggestions.length > 0 && (
        <div className="bg-theme-inner border border-theme-subtle rounded-xl p-4 space-y-3">
          <h4 className="font-semibold text-theme-primary text-xs uppercase tracking-wider flex items-center space-x-2 text-indigo-600 dark:text-indigo-400">
            <Lightbulb className="w-4 h-4" />
            <span>Actionable Optimization Suggestions</span>
          </h4>
          <div className="space-y-2 pt-1">
            {suggestions.map((s, i) => (
              <div key={i} className="flex items-start space-x-2.5 bg-theme-surface/70 border border-theme-subtle/80 rounded-lg p-2.5 text-theme-secondary leading-relaxed">
                <span className="text-indigo-500 font-bold text-xs mt-0.5">•</span>
                <span>{s}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const DetailsTab = ({ edu, exp, projects, certs }) => (
    <div className="space-y-4 text-xs">
      {/* Education */}
      {edu.length > 0 && (
        <div className="bg-theme-inner border border-theme-subtle rounded-xl p-4 space-y-3">
          <h4 className="font-semibold text-theme-primary text-xs uppercase tracking-wider flex items-center space-x-2">
            <GraduationCap className="w-4 h-4 text-indigo-500" />
            <span>Education</span>
          </h4>
          <div className="space-y-2">
            {edu.map((e, i) => (
              <div key={i} className="bg-theme-surface/70 border border-theme-subtle/80 rounded-lg p-3">
                <div className="font-semibold text-theme-primary text-sm">{e.degree || e.raw_line || 'Education Record'}</div>
                {e.field && <div className="text-theme-secondary text-xs mt-0.5">Field of Study: {e.field}</div>}
                <div className="flex justify-between items-center text-theme-muted text-[11px] mt-1">
                  <span>{e.institution || 'Institution unspecified'}</span>
                  {e.year && <span>{e.year}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {/* Experience */}
      {exp.length > 0 && (
        <div className="bg-theme-inner border border-theme-subtle rounded-xl p-4 space-y-3">
          <h4 className="font-semibold text-theme-primary text-xs uppercase tracking-wider flex items-center space-x-2">
            <Briefcase className="w-4 h-4 text-indigo-500" />
            <span>Professional Experience</span>
          </h4>
          <div className="space-y-2.5">
            {exp.map((e, i) => (
              <div key={i} className="bg-theme-surface/70 border border-theme-subtle/80 rounded-lg p-3 space-y-1">
                <div className="flex justify-between items-start">
                  <span className="font-semibold text-theme-primary text-sm">{e.role || 'Role'}</span>
                  {e.duration && (
                    <span className="text-[10px] px-2 py-0.5 bg-theme-inner border border-theme-subtle rounded text-theme-muted">{e.duration}</span>
                  )}
                </div>
                {e.company && <div className="text-xs text-theme-secondary font-medium">{e.company}</div>}
                {e.description && (
                  <p className="text-[11px] text-theme-muted mt-1 leading-relaxed">
                    {e.description.slice(0, 160)}{e.description.length > 160 ? '…' : ''}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      {/* Projects */}
      {projects.length > 0 && (
        <div className="bg-theme-inner border border-theme-subtle rounded-xl p-4 space-y-3">
          <h4 className="font-semibold text-theme-primary text-xs uppercase tracking-wider flex items-center space-x-2">
            <Code className="w-4 h-4 text-indigo-500" />
            <span>Key Projects</span>
          </h4>
          <div className="space-y-2">
            {projects.map((p, i) => (
              <div key={i} className="bg-theme-surface/70 border border-theme-subtle/80 rounded-lg p-3 space-y-1">
                <div className="font-semibold text-theme-primary">{p.title}</div>
                {p.technologies && <div className="text-[11px] text-indigo-600 dark:text-indigo-400 font-mono">{p.technologies}</div>}
                {p.description && (
                  <p className="text-[11px] text-theme-muted mt-0.5 leading-relaxed">
                    {p.description.slice(0, 140)}{p.description.length > 140 ? '…' : ''}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      {/* Certifications */}
      {certs.length > 0 && (
        <div className="bg-theme-inner border border-theme-subtle rounded-xl p-4 space-y-2.5">
          <h4 className="font-semibold text-theme-primary text-xs uppercase tracking-wider flex items-center space-x-2">
            <Award className="w-4 h-4 text-indigo-500" />
            <span>Certifications & Credentials</span>
          </h4>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {certs.map((c, i) => (
              <span key={i} className="bg-theme-surface text-theme-primary border border-theme-subtle px-2.5 py-1 rounded-md text-xs font-medium">{c}</span>
            ))}
          </div>
        </div>
      )}
      {/* Empty State */}
      {edu.length === 0 && exp.length === 0 && projects.length === 0 && certs.length === 0 && (
        <div className="text-theme-muted italic text-center py-6 bg-theme-inner border border-theme-subtle rounded-xl">
          No structured details extracted from resume text.
        </div>
      )}
    </div>
  );

  const IssuesTab = ({ issues }) => (
    <div className="space-y-3 text-xs">
      {issues.length === 0 ? (
        <div className="p-6 text-center bg-emerald-500/10 border border-emerald-500/20 rounded-xl space-y-1">
          <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" />
          <p className="font-semibold text-emerald-700 dark:text-emerald-400 text-sm">Zero Quality Issues Detected</p>
          <p className="text-theme-muted text-xs">Your resume structure and section layout meet standard ATS guidelines.</p>
        </div>
      ) : (
        issues.map((issue, i) => (
          <div key={i} className="bg-theme-inner border border-theme-subtle rounded-xl p-3.5 flex items-start space-x-3">
            <SeverityBadge sev={issue.severity} />
            <div className="min-w-0 flex-1">
              <p className="font-medium text-theme-primary text-xs leading-relaxed">{issue.message}</p>
              {issue.section && (
                <span className="inline-block mt-1 text-[10px] text-theme-muted font-medium uppercase tracking-wider">
                  Section: {issue.section}
                </span>
              )}
            </div>
          </div>
        ))
      )}
    </div>
  );

  // -------------------------------------------------------------------------
  // Render helpers for each state (unchanged)
  // -------------------------------------------------------------------------
  const renderChecking = () => (
    <div className="flex flex-col items-center justify-center py-14 space-y-3 text-theme-secondary text-sm">
      <div className="animate-spin w-7 h-7 border-2 border-indigo-500 border-t-transparent rounded-full" />
      <span className="font-medium">Verifying candidate profile &amp; resume status…</span>
    </div>
  );

  const renderIncomplete = () => (
    <div className="py-10 px-4 text-center max-w-md mx-auto space-y-4">
      <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center mx-auto text-amber-500">
        <AlertTriangle className="w-6 h-6" />
      </div>
      <div>
        <h3 className="text-base font-semibold text-theme-primary">{status?.message || 'Profile Setup Required'}</h3>
        <p className="text-theme-muted text-xs mt-1.5 leading-relaxed">
          Upload your resume and paste your target Job Description in Profile Setup to unlock in-depth ATS scoring and gap analysis.
        </p>
      </div>
      <button
        onClick={onGoToSetup}
        className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white text-xs sm:text-sm font-semibold rounded-xl shadow-xs transition inline-flex items-center space-x-2"
      >
        <span>Complete Profile Setup</span>
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );

  const renderReady = () => (
    <div className="py-10 px-4 text-center max-w-md mx-auto space-y-4">
      <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mx-auto text-emerald-500">
        <CheckCircle2 className="w-6 h-6" />
      </div>
      <div>
        <h3 className="text-base font-semibold text-theme-primary">Resume &amp; Target JD Ready</h3>
        {status?.target_role && (
          <span className="inline-block mt-1 px-2.5 py-0.5 bg-theme-inner border border-theme-subtle rounded-md text-xs text-theme-secondary">
            Target Role: <strong className="text-theme-primary">{status.target_role}</strong>
          </span>
        )}
        <p className="text-theme-muted text-xs mt-2">
          {status?.resume_filename ? `Source: ${status.resume_filename}` : 'Candidate resume text loaded'}
        </p>
      </div>
      <button
        onClick={handleRunAnalysis}
        className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white text-xs sm:text-sm font-semibold rounded-xl shadow-xs transition inline-flex items-center space-x-2"
      >
        <Sparkles className="w-4 h-4" />
        <span>Run Full ATS Analysis</span>
      </button>
    </div>
  );

  const renderAnalyzing = () => (
    <div className="flex flex-col items-center justify-center py-14 space-y-3.5 text-theme-secondary text-sm">
      <div className="animate-spin w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full" />
      <div className="text-center">
        <p className="font-semibold text-theme-primary">Analyzing candidate resume…</p>
        <p className="text-xs text-theme-muted mt-1">Parsing sections, extracting skills, and calculating ATS match.</p>
      </div>
    </div>
  );

  const renderError = () => (
    <div className="py-8 px-4 text-center max-w-md mx-auto space-y-3">
      <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center mx-auto text-rose-500">
        <XCircle className="w-6 h-6" />
      </div>
      <div>
        <h3 className="text-sm font-semibold text-theme-primary">Analysis Encountered an Issue</h3>
        <p className="text-xs text-rose-500 dark:text-rose-400 mt-1">{error}</p>
      </div>
      <button
        onClick={handleRetry}
        className="px-4 py-2 bg-theme-inner hover:bg-theme-elevated text-theme-primary border border-theme-subtle text-xs font-semibold rounded-lg transition inline-flex items-center space-x-1.5"
      >
        <RotateCw className="w-3.5 h-3.5" />
        <span>Retry Analysis</span>
      </button>
    </div>
  );

  const renderSuccess = () => {
    if (!report) return null;
    const bd = report.score_breakdown || {};
    const gaps = report.skill_gaps || {};
    const matched = gaps.matched || [];
    const missing = gaps.missing || [];
    const under = report.underrepresented_skills || gaps.underrepresented || [];
    const issues = report.resume_issues || [];
    const edu = report.parsed_education || [];
    const exp = report.parsed_experience || [];
    const projects = report.projects || [];
    const certs = report.certifications || [];
    const suggestions = report.suggestions || [];
    const role = report.analysis_metadata?.target_role || status?.target_role;
    const analyzedAt = report.analysis_metadata?.analyzed_at || report.analyzed_at;

    const tabs = [
      { id: 'overview', label: 'Match Overview' },
      { id: 'skills', label: 'Skills & Suggestions' },
      { id: 'details', label: 'Experience & Edu' },
      { id: 'issues', label: `Quality Checks${issues.length > 0 ? ` (${issues.length})` : ''}` },
    ];

    return (
      <div className="space-y-6">
        {/* Header */}
        <ScoreHeader atsScore={report.ats_score} role={role} analyzedAt={analyzedAt} />
        {/* Breakdown */}
        <ScoreBreakdown breakdown={bd} />
        {/* Tabs */}
        <div className="flex border-b border-theme-subtle gap-2 overflow-x-auto">
          {tabs.map((t) => {
            const isActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`pb-2.5 px-3 text-xs font-semibold whitespace-nowrap transition border-b-2 -mb-[1px] flex items-center space-x-1.5 ${
                  isActive
                    ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                    : 'border-transparent text-theme-muted hover:text-theme-primary'
                }`}
              >
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
        {/* Tab Panels */}
        {activeTab === 'overview' && (
          <OverviewTab matched={matched} missing={missing} under={under} role={role} />
        )}
        {activeTab === 'skills' && (
          <SkillsTab parsedSkills={report.parsed_skills} suggestions={suggestions} />
        )}
        {activeTab === 'details' && (
          <DetailsTab edu={edu} exp={exp} projects={projects} certs={certs} />
        )}
        {activeTab === 'issues' && <IssuesTab issues={issues} />}
      </div>
    );
  };

  // -------------------------------------------------------------------------
  // Main Card Wrapper
  // -------------------------------------------------------------------------
  return (
    <div className="bg-theme-surface border border-theme-subtle rounded-2xl p-6 shadow-xs flex flex-col space-y-5">
      {/* Top Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-500">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-theme-primary tracking-tight">Resume Analysis &amp; ATS Scoring</h2>
            <p className="text-xs text-theme-muted">Member 3: Comprehensive parsing &amp; match evaluation</p>
          </div>
        </div>
        {/* State Badge */}
        <span
          className={`text-xs px-2.5 py-1 rounded-md border font-medium ${
            state === 'success'
              ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20'
              : state === 'analyzing'
              ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20'
              : state === 'incomplete'
              ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
              : 'bg-theme-inner text-theme-muted border-theme-subtle'
          }`}
        >
          {state === 'success'
            ? `${report?.ats_score ?? '--'}% ATS Score`
            : state === 'analyzing'
            ? 'Analyzing…'
            : state === 'incomplete'
            ? 'Setup Needed'
            : state === 'ready'
            ? 'Ready to Analyze'
            : 'Checking…'}
        </span>
      </div>

      {/* State-specific render */}
      {state === 'checking' && renderChecking()}
      {state === 'incomplete' && renderIncomplete()}
      {state === 'ready' && renderReady()}
      {state === 'analyzing' && renderAnalyzing()}
      {state === 'success' && renderSuccess()}
      {state === 'error' && renderError()}
    </div>
  );
}
