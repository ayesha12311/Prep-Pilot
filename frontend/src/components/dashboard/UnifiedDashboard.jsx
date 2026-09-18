import React, { useState, useEffect, useRef } from 'react';
import {
  ChevronRight,
  ChevronDown,
  FileText,
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  X,
  User
} from 'lucide-react';
import { api } from '../../services/api';

const DEFAULT_ROLES = [
  'Software Engineer',
  'Frontend Developer',
  'Backend Developer',
  'Full Stack Developer',
  'Data Analyst',
  'Data Scientist',
  'Machine Learning Engineer',
  'DevOps Engineer',
  'Cybersecurity Analyst',
  'UI/UX Designer'
];

export default function UnifiedDashboard({ sessionId = 1 }) {
  const [targetRole, setTargetRole] = useState('Software Engineer');
  const [jobDescription, setJobDescription] = useState('');
  const [resumeFile, setResumeFile] = useState(null);
  const [existingResumeName, setExistingResumeName] = useState('');
  const [hasExistingResume, setHasExistingResume] = useState(false);
  const [jdMode, setJdMode] = useState('paste'); // 'paste' | 'upload'
  const [jdFileName, setJdFileName] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [error, setError] = useState('');

  const resumeInputRef = useRef(null);
  const jdFileInputRef = useRef(null);

  // Load candidate's current setup & status
  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      try {
        setLoading(true);
        setError('');

        const [dashboardRes, statusRes] = await Promise.allSettled([
          api.getDashboard(sessionId),
          api.getResumeStatus(sessionId)
        ]);

        if (!isMounted) return;

        if (dashboardRes.status === 'fulfilled' && dashboardRes.value) {
          const d = dashboardRes.value;
          if (d.target_role && d.target_role !== 'Not Configured') {
            setTargetRole(d.target_role);
          }
          if (d.job_description && d.job_description !== 'Not Configured') {
            setJobDescription(d.job_description);
          }
        }

        if (statusRes.status === 'fulfilled' && statusRes.value) {
          const s = statusRes.value;
          if (s.has_resume) {
            setHasExistingResume(true);
            setExistingResumeName(s.resume_filename || 'Uploaded_Resume.pdf');
          }
          if (s.target_role && (!targetRole || targetRole === 'Software Engineer')) {
            setTargetRole(s.target_role);
          }
        }
      } catch (err) {
        if (isMounted) {
          setError(err.message || 'Failed to fetch existing placement data.');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadData();

    return () => {
      isMounted = false;
    };
  }, [sessionId]);

  // Handle JD File Selection
  const handleJdFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setJdFileName(file.name);
    setSavedFeedback(false);

    // If it's a text-based file, read content directly
    if (file.type.includes('text') || file.name.endsWith('.txt') || file.name.endsWith('.md')) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setJobDescription(event.target.result || '');
      };
      reader.readAsText(file);
    } else {
      if (!jobDescription.trim()) {
        setJobDescription(`Job Description from file: ${file.name}`);
      }
    }
  };

  // Handle Resume File Selection
  const handleResumeFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate format
    const validExtensions = ['.pdf', '.docx', '.doc'];
    const lowerName = file.name.toLowerCase();
    const isValid = validExtensions.some((ext) => lowerName.endsWith(ext));

    if (!isValid) {
      setError('Please upload a PDF or DOCX resume.');
      return;
    }

    setError('');
    setResumeFile(file);
    setSavedFeedback(false);
  };

  // Check if all setup fields are present
  const isRoleValid = Boolean(targetRole && targetRole.trim());
  const isJdValid = Boolean(jobDescription && jobDescription.trim());
  const isResumeValid = Boolean(resumeFile || hasExistingResume);
  const isFormComplete = isRoleValid && isJdValid && isResumeValid;

  // Handle Save Information
  const handleSave = async () => {
    if (!isFormComplete || saving) return;

    try {
      setSaving(true);
      setError('');

      const formData = new FormData();
      formData.append('target_role', targetRole.trim());
      formData.append('job_description', jobDescription.trim());
      formData.append('session_id', String(sessionId));

      if (resumeFile) {
        formData.append('file', resumeFile);
      }

      await api.setupProfile(formData);

      if (resumeFile) {
        setHasExistingResume(true);
        setExistingResumeName(resumeFile.name);
        setResumeFile(null);
      }

      setSavedFeedback(true);
    } catch (err) {
      setError(err.message || 'Failed to save information. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  // Available roles for select dropdown
  const roleOptions = DEFAULT_ROLES.includes(targetRole)
    ? DEFAULT_ROLES
    : targetRole
    ? [targetRole, ...DEFAULT_ROLES]
    : DEFAULT_ROLES;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[360px] text-theme-secondary text-sm">
        <div className="w-8 h-8 mb-4 border-2 border-[#2F6FE0] border-t-transparent rounded-full animate-spin" />
        <span>Loading placement readiness parameters...</span>
      </div>
    );
  }

  return (
    <div className="max-w-[1240px] mx-auto space-y-4 pt-1 pb-6 px-1 sm:px-0">
      {/* ---------------- HEADER ---------------- */}
      <div className="space-y-1">
        {/* Title & Subtitle */}
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-theme-primary">
          Welcome back!
        </h1>
        <p className="text-xs sm:text-sm text-theme-secondary">
          Let's get you placement ready.
        </p>
        <p className="text-xs sm:text-sm text-theme-secondary">
          Set your target role, job description, and resume. This information will be used across all modules.
        </p>
      </div>

      {/* ---------------- MAIN CONTENT ---------------- */}
      <div className="grid grid-cols-1 lg:grid-cols-[65%_35%] gap-4">
        {/* LEFT CARD – INPUT FORM */}
        <div className="bg-theme-surface border border-theme-subtle rounded-2xl p-5 sm:p-6 shadow-card space-y-5">
          <h2 className="text-base sm:text-lg font-bold text-theme-primary tracking-tight">
            Setup Your Placement Information
          </h2>

          {/* 1. TARGET JOB ROLE */}
          <div className="space-y-1.5">
            <label
              htmlFor="target-role-select"
              className="block text-xs sm:text-sm font-semibold text-theme-primary"
            >
              Target Job Role *
            </label>
            <div className="relative">
              <select
                id="target-role-select"
                value={targetRole}
                onChange={(e) => {
                  setTargetRole(e.target.value);
                  setSavedFeedback(false);
                }}
                className="w-full appearance-none bg-theme-inner border border-theme-subtle rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-theme-primary focus:outline-none focus:border-[#2F6FE0] focus:ring-1 focus:ring-[#2F6FE0] transition cursor-pointer pr-10"
              >
                <option value="" disabled>
                  Select your target job role...
                </option>
                {roleOptions.map((role) => (
                  <option key={role} value={role} className="bg-theme-surface text-theme-primary">
                    {role}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-theme-muted absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* 2. JOB DESCRIPTION */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs sm:text-sm font-semibold text-theme-primary">
                Job Description *
              </label>
              {/* Compact Mode Switch */}
              <div className="inline-flex rounded-lg bg-theme-inner p-0.5 border border-theme-subtle">
                <button
                  type="button"
                  onClick={() => setJdMode('paste')}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition cursor-pointer ${
                    jdMode === 'paste'
                      ? 'bg-theme-surface text-theme-primary shadow-2xs font-semibold'
                      : 'text-theme-muted hover:text-theme-secondary'
                  }`}
                >
                  Paste JD
                </button>
                <button
                  type="button"
                  onClick={() => setJdMode('upload')}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition cursor-pointer ${
                    jdMode === 'upload'
                      ? 'bg-theme-surface text-theme-primary shadow-2xs font-semibold'
                      : 'text-theme-muted hover:text-theme-secondary'
                  }`}
                >
                  Upload JD
                </button>
              </div>
            </div>

            {jdMode === 'paste' ? (
              <div>
                <textarea
                  rows={3}
                  value={jobDescription}
                  onChange={(e) => {
                    setJobDescription(e.target.value);
                    setSavedFeedback(false);
                  }}
                  placeholder="Paste the target job description or requirements here..."
                  className="w-full bg-theme-inner border border-theme-subtle rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-theme-primary placeholder:text-theme-muted focus:outline-none focus:border-[#2F6FE0] focus:ring-1 focus:ring-[#2F6FE0] transition resize-y leading-relaxed"
                />
              </div>
            ) : (
              <div>
                <input
                  type="file"
                  ref={jdFileInputRef}
                  onChange={handleJdFileChange}
                  accept=".txt,.md,.pdf,.docx,.doc"
                  className="hidden"
                />
                <div
                  onClick={() => jdFileInputRef.current?.click()}
                  className="w-full bg-theme-inner hover:bg-theme-elevated/70 border border-dashed border-theme-subtle hover:border-[#2F6FE0]/40 rounded-xl p-4 text-center cursor-pointer transition flex flex-col items-center justify-center space-y-1.5 group"
                >
                  <UploadCloud className="w-5 h-5 text-theme-muted group-hover:text-[#2F6FE0] transition" />
                  <div className="text-xs font-semibold text-theme-primary">
                    {jdFileName ? jdFileName : 'Upload Job Description'}
                  </div>
                  <div className="text-[11px] text-theme-muted">
                    Supports .txt, .md, .pdf, or .docx
                  </div>
                </div>
                {jobDescription.trim() && (
                  <p className="mt-1 text-[11px] text-theme-secondary truncate px-1">
                    Preview: {jobDescription.slice(0, 80)}...
                  </p>
                )}
              </div>
            )}
          </div>

          {/* 3. RESUME */}
          <div className="space-y-1.5">
            <label className="block text-xs sm:text-sm font-semibold text-theme-primary">Resume *</label>

            <input
              type="file"
              ref={resumeInputRef}
              onChange={handleResumeFileChange}
              accept=".pdf,.docx,.doc"
              className="hidden"
            />

            {resumeFile || hasExistingResume ? (
              <div className="bg-theme-inner border border-theme-subtle rounded-xl p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center space-x-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#2F6FE0]/10 border border-[#2F6FE0]/25 flex items-center justify-center text-[#2F6FE0] flex-shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-semibold text-theme-primary truncate">
                      {resumeFile ? resumeFile.name : existingResumeName || 'Resume.pdf'}
                    </div>
                    <div className="text-[11px] text-emerald-500 dark:text-emerald-400 font-medium flex items-center mt-0.5">
                      <span>✓ Uploaded</span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => resumeInputRef.current?.click()}
                  className="px-3 py-1.5 bg-theme-surface hover:bg-theme-elevated border border-theme-subtle text-theme-secondary hover:text-theme-primary text-xs font-medium rounded-lg transition flex-shrink-0 cursor-pointer"
                >
                  Change File
                </button>
              </div>
            ) : (
              <div
                onClick={() => resumeInputRef.current?.click()}
                className="w-full bg-theme-inner hover:bg-theme-elevated/70 border border-dashed border-theme-subtle hover:border-[#2F6FE0]/40 rounded-xl p-4 text-center cursor-pointer transition flex flex-col items-center justify-center space-y-1.5 group"
              >
                <UploadCloud className="w-5 h-5 text-theme-muted group-hover:text-[#2F6FE0] transition" />
                <div className="text-xs font-semibold text-theme-primary">
                  Upload Resume
                </div>
                <div className="text-[11px] text-theme-muted">
                  Supported formats: PDF / DOCX
                </div>
              </div>
            )}
          </div>

          {/* 4. SAVE BUTTON */}
          <div className="pt-3 border-t border-theme-subtle flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center min-h-[22px]">
              {savedFeedback ? (
                <span className="text-xs font-semibold text-emerald-500 dark:text-emerald-400 flex items-center">
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1.5 flex-shrink-0" />
                  Saved successfully
                </span>
              ) : !isFormComplete ? (
                <span className="text-[11px] text-theme-muted">
                  Please select target role, enter JD, and upload resume.
                </span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={handleSave}
              disabled={!isFormComplete || saving}
              className="w-full sm:w-auto px-6 py-2.5 bg-[#2F6FE0] hover:bg-[#255ec4] active:bg-[#1d4bb0] text-white text-xs sm:text-sm font-semibold rounded-xl shadow-xs transition duration-150 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center space-x-2 cursor-pointer"
            >
              {saving ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-1.5" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Save Information</span>
              )}
            </button>
          </div>
        </div>

        {/* RIGHT CARD – INPUT STATUS */}
        <div className="bg-theme-surface border border-theme-subtle rounded-2xl p-6 shadow-card space-y-4">
          <h2 className="text-lg font-bold text-theme-primary tracking-tight">
            Input Status
          </h2>
          <p className="text-sm text-theme-secondary mb-4">
            Track the information used across your placement modules.
          </p>

          {/* Role status block */}
          <div className="bg-theme-inner border border-theme-subtle rounded-lg p-4 flex flex-col space-y-2">
            <div className="flex items-center space-x-2">
              <User className="w-4 h-4 text-theme-muted flex-shrink-0" />
              <span className="font-medium uppercase text-xs text-theme-primary">Target Job Role</span>
            </div>
            <p className="text-sm font-medium text-theme-primary truncate">
              {targetRole && targetRole.trim() ? targetRole : 'Not selected'}
            </p>
            {targetRole && targetRole.trim() ? (
              <div className="flex items-center text-emerald-500 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4 mr-1 flex-shrink-0" />
                <span className="font-medium">Selected</span>
              </div>
            ) : (
              <div className="flex items-center text-theme-muted">
                <AlertCircle className="w-4 h-4 mr-1 flex-shrink-0" />
                <span className="font-medium">Required</span>
              </div>
            )}
          </div>

          {/* Job Description status block */}
          <div className="bg-theme-inner border border-theme-subtle rounded-lg p-4 flex flex-col space-y-2">
            <div className="flex items-center space-x-2">
              <FileText className="w-4 h-4 text-theme-muted flex-shrink-0" />
              <span className="font-medium uppercase text-xs text-theme-primary">Job Description</span>
            </div>
            <p className="text-sm font-medium text-theme-primary truncate">
              {jobDescription && jobDescription.trim()
                ? `${jobDescription.length} characters`
                : 'Not added'}
            </p>
            {jobDescription && jobDescription.trim() ? (
              <div className="flex items-center text-emerald-500 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4 mr-1 flex-shrink-0" />
                <span className="font-medium">Added</span>
              </div>
            ) : (
              <div className="flex items-center text-theme-muted">
                <AlertCircle className="w-4 h-4 mr-1 flex-shrink-0" />
                <span className="font-medium">Required</span>
              </div>
            )}
          </div>

          {/* Resume status block */}
          <div className="bg-theme-inner border border-theme-subtle rounded-lg p-4 flex flex-col space-y-2">
            <div className="flex items-center space-x-2">
              <UploadCloud className="w-4 h-4 text-theme-muted flex-shrink-0" />
              <span className="font-medium uppercase text-xs text-theme-primary">Resume</span>
            </div>
            <p className="text-sm font-medium text-theme-primary truncate">
              {resumeFile ? resumeFile.name : hasExistingResume ? existingResumeName : 'No resume uploaded'}
            </p>
            {resumeFile || hasExistingResume ? (
              <div className="flex items-center text-emerald-500 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4 mr-1 flex-shrink-0" />
                <span className="font-medium">Uploaded</span>
              </div>
            ) : (
              <div className="flex items-center text-theme-muted">
                <AlertCircle className="w-4 h-4 mr-1 flex-shrink-0" />
                <span className="font-medium">Required</span>
              </div>
            )}
          </div>

          {/* Completion summary */}
          <div className="bg-theme-inner border border-theme-subtle rounded-lg p-4">
            {isRoleValid && isJdValid && isResumeValid ? (
              <div className="flex items-center text-emerald-500 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4 mr-1 flex-shrink-0" />
                <span className="font-medium">Placement information ready</span>
              </div>
            ) : (
              <div className="flex flex-col text-theme-muted">
                <span className="font-medium">Complete the required information</span>
                <span className="text-xs">Add your role, JD and resume to continue.</span>
              </div>
            )}
          </div>

          <p className="text-xs text-theme-secondary mt-3">
            You can update this information anytime. It will be used across all modules.
          </p>
        </div>
      </div>
    </div>
  );
}
