import React, { useState, useEffect, useRef } from 'react';
import { api } from '../../services/api';
import { useTheme } from '../../context/ThemeContext';
import { useMicrophoneCheck } from '../../hooks/interview';
import {
  Mic,
  MicOff,
  Video,
  ShieldCheck,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Briefcase,
  FileText,
  Info
} from 'lucide-react';

// How long the "resuming" notice stays visible before handing over to the parent.
const RESUME_NOTICE_MS = 1500;

const MIC_STATUS = {
  idle: { label: 'Not tested', chip: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30' },
  checking: { label: 'Waiting for permission…', chip: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30' },
  granted: { label: 'Microphone ready', chip: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
  denied: { label: 'Access blocked', chip: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30' },
  unsupported: { label: 'Not supported', chip: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
  error: { label: 'Check failed', chip: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30' }
};

export default function InterviewSetup({ sessionId, onStarted, onGoToSetup, onCancel }) {
  const { isDark } = useTheme();
  const { status: micStatus, error: micError, checkMicrophone } = useMicrophoneCheck();

  // Profile: 'loading' | 'ready' | 'missing' | 'error'
  const [profile, setProfile] = useState(null);
  const [profileState, setProfileState] = useState('loading');
  const [profileError, setProfileError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [expanded, setExpanded] = useState(false);
  const [cameraOptIn, setCameraOptIn] = useState(false); // never on by default
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState('');
  const [resumeMessage, setResumeMessage] = useState('');
  const startingRef = useRef(false); // blocks double clicks before state updates land
  const resumeTimerRef = useRef(null);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true; // set here (not at init) so StrictMode's remount works
    return () => {
      mountedRef.current = false;
      if (resumeTimerRef.current) {
        clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
      startingRef.current = false;
    };
  }, []);

  // Load the candidate's role + JD from the backend profile
  useEffect(() => {
    if (sessionId == null) {
      // Auth still loading (or logged out): drop any profile from a previous session
      setProfile(null);
      setProfileState('loading');
      setProfileError('');
      return;
    }
    let isMounted = true;
    setProfileState('loading');
    setProfileError('');
    api.getProfile(sessionId)
      .then((data) => {
        if (!isMounted) return;
        setProfile(data || null);
        setProfileState(data ? 'ready' : 'missing');
      })
      .catch((err) => {
        if (!isMounted) return;
        setProfile(null);
        if (err?.status === 404) {
          setProfileState('missing');
        } else {
          setProfileState('error');
          setProfileError(err?.message || 'Could not load your profile.');
        }
      });
    return () => { isMounted = false; };
  }, [sessionId, reloadKey]);

  const targetRole = (profile?.target_role || '').trim();
  const jobDescription = (profile?.job_description || '').trim();
  const profileComplete = profileState === 'ready' && Boolean(targetRole) && Boolean(jobDescription);
  const micReady = micStatus === 'granted';
  const canStart = profileComplete && micReady && !starting;

  const handleStart = async () => {
    if (startingRef.current || !profileComplete || !micReady) return;
    startingRef.current = true;
    setStarting(true);
    setStartError('');
    setResumeMessage('');
    try {
      const response = await api.startAIInterview(sessionId, cameraOptIn);
      if (!mountedRef.current) return; // screen closed while waiting: ignore the result
      if (/resum/i.test(response?.message || '')) {
        // Show the notice briefly so the candidate knows they are continuing, then hand over.
        setResumeMessage(response.message);
        resumeTimerRef.current = setTimeout(() => {
          resumeTimerRef.current = null;
          if (mountedRef.current && onStarted) onStarted(response, cameraOptIn);
        }, RESUME_NOTICE_MS);
        return; // stay in the "starting" state until handed over
      }
      if (onStarted) onStarted(response, cameraOptIn);
    } catch (err) {
      if (!mountedRef.current) return;
      setStartError(err?.message || 'Could not start the interview. Please try again.');
      startingRef.current = false;
      setStarting(false);
    }
  };

  const cardClass = `max-w-3xl mx-auto rounded-2xl border shadow-xl p-6 sm:p-8 space-y-6 transition-colors duration-200 ${
    isDark ? 'bg-[#0d111d] border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
  }`;
  const secondaryButtonClass = `px-4 py-2 text-xs font-semibold rounded-xl border transition ${
    isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-300 text-slate-700 hover:bg-slate-100'
  }`;
  const sectionClass = `p-4 rounded-xl border space-y-3 ${
    isDark ? 'bg-slate-900/40 border-slate-800' : 'bg-slate-50 border-slate-200'
  }`;

  const header = (
    <div className="flex items-center justify-between border-b pb-5 border-slate-200 dark:border-slate-700/50">
      <div className="flex items-center space-x-3.5">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-500 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-purple-500/20">
          <Mic className="w-5 h-5 text-white" />
        </div>
        <div>
          <h2 className="text-xl font-extrabold tracking-tight">AI Interview Setup</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Check your microphone and confirm the role you are interviewing for.
          </p>
        </div>
      </div>
      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className={`text-xs font-semibold underline transition ${
            isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          ← Back
        </button>
      )}
    </div>
  );

  // ---------------------------------------------------------------------------
  // Loading (auth or profile)
  // ---------------------------------------------------------------------------
  if (sessionId == null || profileState === 'loading') {
    return (
      <div className={cardClass}>
        {header}
        <div className="flex flex-col items-center justify-center py-10 gap-3" role="status">
          <div className="animate-spin w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full" />
          <p className="text-xs text-slate-500 dark:text-slate-400">Loading your profile…</p>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Profile could not be loaded (server/network error)
  // ---------------------------------------------------------------------------
  if (profileState === 'error') {
    return (
      <div className={cardClass}>
        {header}
        <div className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-xl text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{profileError}</span>
        </div>
        <div className="flex justify-end gap-3">
          {onCancel && (
            <button type="button" onClick={onCancel} className={secondaryButtonClass}>
              Cancel
            </button>
          )}
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="px-5 py-2 bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-400 hover:to-indigo-500 text-white text-xs font-bold rounded-xl transition shadow-md shadow-purple-500/20 flex items-center gap-2"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Profile missing or incomplete
  // ---------------------------------------------------------------------------
  if (!profileComplete) {
    const missingParts = [];
    if (!targetRole) missingParts.push('target role');
    if (!jobDescription) missingParts.push('job description');
    return (
      <div className={cardClass}>
        {header}
        <div className={`p-4 rounded-xl border flex items-start gap-3.5 ${
          isDark ? 'bg-amber-950/30 border-amber-800/60 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-900'
        }`}>
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-bold">
              {profileState === 'missing'
                ? 'You have not set up your candidate profile yet.'
                : `Your profile is missing a ${missingParts.join(' and a ')}.`}
            </p>
            <p className="text-slate-600 dark:text-slate-400">
              The interview questions are based on your target role and job description. Add them in Profile Setup, then come back here.
            </p>
          </div>
        </div>
        <div className="flex justify-end gap-3">
          {onCancel && (
            <button type="button" onClick={onCancel} className={secondaryButtonClass}>
              Cancel
            </button>
          )}
          {onGoToSetup && (
            <button
              type="button"
              onClick={onGoToSetup}
              className="px-5 py-2 bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-400 hover:to-indigo-500 text-white text-xs font-bold rounded-xl transition shadow-md shadow-purple-500/20"
            >
              Complete Profile Setup
            </button>
          )}
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Ready
  // ---------------------------------------------------------------------------
  const mic = MIC_STATUS[micStatus] || MIC_STATUS.idle;
  const startHint = !micReady
    ? 'Test your microphone to enable the interview.'
    : 'Microphone ready. Start when you are ready.';

  return (
    <div className={cardClass}>
      {header}

      {startError && (
        <div className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-xl text-xs flex items-center gap-2" role="alert">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{startError}</span>
        </div>
      )}

      {resumeMessage && (
        <div className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
          isDark ? 'bg-cyan-950/30 border-cyan-800/60 text-cyan-200' : 'bg-cyan-50 border-cyan-200 text-cyan-900'
        }`} role="status">
          <Info className="w-4 h-4 shrink-0" />
          <span>{resumeMessage}</span>
        </div>
      )}

      {/* Role + JD (read-only) */}
      <div className={sectionClass}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <Briefcase className="w-4 h-4 text-purple-500" />
            <span>Target Role</span>
          </div>
          {onGoToSetup && (
            <button
              type="button"
              onClick={onGoToSetup}
              className={`text-[11px] font-semibold underline transition ${
                isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Edit in Profile Setup
            </button>
          )}
        </div>
        <p className="text-sm font-bold text-slate-900 dark:text-white">{targetRole}</p>

        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 pt-1">
          <FileText className="w-4 h-4 text-purple-500" />
          <span>Job Description</span>
        </div>
        <div
          tabIndex={0}
          aria-label="Job description (read-only)"
          className={`${expanded ? '' : 'max-h-40 overflow-y-auto'} whitespace-pre-wrap break-words text-xs leading-relaxed rounded-lg border px-3 py-2 focus:outline-none focus:border-purple-500 ${
            isDark ? 'bg-slate-950/60 border-slate-800 text-slate-300' : 'bg-white border-slate-200 text-slate-700'
          }`}
        >
          {jobDescription}
        </div>
        <button type="button" className="text-xs underline" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Collapse description' : 'Show full description'}
        </button>
      </div>

      {/* Microphone check */}
      <div className={sectionClass}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
            {micStatus === 'denied' || micStatus === 'unsupported' || micStatus === 'error'
              ? <MicOff className="w-4 h-4 text-rose-500" />
              : <Mic className="w-4 h-4 text-purple-500" />}
            <span>Microphone (required)</span>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-mono border flex items-center gap-1 ${mic.chip}`}
            aria-live="polite"
          >
            {micReady && <CheckCircle2 className="w-3 h-3" />}
            {mic.label}
          </span>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Your browser will ask for microphone permission. This check does not record anything; the microphone is released straight away.
        </p>
        {micError && (
          <p className="text-xs text-rose-600 dark:text-rose-400 flex items-start gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{micError}</span>
          </p>
        )}
        <button
          type="button"
          onClick={checkMicrophone}
          disabled={micStatus === 'checking' || starting}
          className={`${secondaryButtonClass} flex items-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed`}
        >
          <Mic className="w-3.5 h-3.5" />
          <span>
            {micStatus === 'checking' ? 'Testing…' : micReady ? 'Test Again' : 'Test Microphone'}
          </span>
        </button>
      </div>

      {/* Camera consent (separate, optional, off by default) */}
      <div className={sectionClass}>
        <label htmlFor="interview-camera-opt-in" className="flex items-start gap-3 cursor-pointer">
          <input
            id="interview-camera-opt-in"
            type="checkbox"
            checked={cameraOptIn}
            onChange={(e) => setCameraOptIn(e.target.checked)}
            disabled={starting}
            className="w-4 h-4 mt-0.5 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 dark:border-slate-700 dark:bg-slate-900"
          />
          <span className="space-y-1">
            <span className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <Video className="w-4 h-4 text-purple-500" />
              Use my camera for a local preview (optional)
            </span>
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              Your camera stays off on this screen. If you opt in, your browser will ask for camera permission separately during the interview, and you can still say no.
            </span>
          </span>
        </label>
        <div className={`flex items-start gap-2 text-[11px] rounded-lg p-2.5 ${
          isDark ? 'bg-slate-950/50 text-slate-400' : 'bg-white text-slate-600'
        }`}>
          <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-500" />
          <span>
            Your video stays in this browser. You can turn the camera off at any time.
          </span>
        </div>
      </div>

      {/* Actions */}
      <div className="pt-5 border-t border-slate-200 dark:border-slate-700/50 flex flex-wrap items-center justify-between gap-3">
        <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5" />
          <span>{startHint}</span>
        </div>

        <div className="flex items-center space-x-3">
          {onCancel && (
            <button type="button" onClick={onCancel} disabled={starting} className={`${secondaryButtonClass} disabled:opacity-60`}>
              Cancel
            </button>
          )}
          <button
            type="button"
            onClick={handleStart}
            disabled={!canStart}
            className="px-6 py-2.5 bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-400 hover:to-indigo-500 text-white text-xs font-bold rounded-xl transition shadow-md shadow-purple-500/20 flex items-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {starting ? (
              <>
                <div className="animate-spin w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full" />
                <span>{resumeMessage ? 'Resuming interview…' : 'Preparing questions...'}</span>
              </>
            ) : (
              <span>Start Interview</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
