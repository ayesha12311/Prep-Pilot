import React, { useState, useEffect, useRef } from 'react';
import { api } from '../../services/api';
import { useTheme } from '../../context/ThemeContext';
import { useMicrophoneCheck } from '../../hooks/interview';
import {
  Mic,
  Video,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  RefreshCw
} from 'lucide-react';

// How long the "resuming" notice stays visible before handing over to the parent.
const RESUME_NOTICE_MS = 1500;

const STEPS = [
  ['Listen to the question', 'The AI reads each one aloud.'],
  ['Answer out loud', 'Speak naturally, as in a real interview.'],
  ['Get a follow-up', 'The AI asks more based on your answer.']
];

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

  const cardClass = `max-w-3xl mx-auto [&_button]:min-h-10 rounded-2xl border shadow-xl p-6 sm:p-8 space-y-6 transition-colors duration-200 ${
    isDark ? 'bg-[#0d111d] border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
  }`;
  const secondaryButtonClass = `px-4 py-2 text-sm font-semibold rounded-xl border transition ${
    isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-300 text-slate-700 hover:bg-slate-100'
  }`;
  const header = (
    <div className="border-b pb-5 border-slate-200 dark:border-slate-700/50">
      <div className="flex items-center space-x-3.5">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-500 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-purple-500/20">
          <Mic className="w-5 h-5 text-white" />
        </div>
        <div>
          <h2 className="text-2xl font-bold">AI Interview Setup</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Check your microphone and confirm the role you are interviewing for.
          </p>
        </div>
      </div>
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
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading your profile…</p>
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
        <div className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-xl text-sm flex items-center gap-2">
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
            className="px-5 py-2 bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-400 hover:to-indigo-500 text-white text-sm font-bold rounded-xl transition shadow-md shadow-purple-500/20 flex items-center gap-2"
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
          <div className="text-sm space-y-1">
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
              className="px-5 py-2 bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-400 hover:to-indigo-500 text-white text-sm font-bold rounded-xl transition shadow-md shadow-purple-500/20"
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
  const gradient = 'bg-gradient-to-r from-cyan-700 to-indigo-700 text-white';
  const panel = 'rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-lg shadow-slate-900/5 dark:border-slate-800 dark:bg-[#0d111d]';
  const icon = 'rounded-xl bg-violet-100 p-2 text-violet-700 dark:bg-violet-900/50 dark:text-violet-300';
  const note = 'text-sm text-slate-600 dark:text-slate-300';

  return (
    <div className="mx-auto flex max-w-7xl flex-col lg:min-h-[calc(100dvh-14.5rem)] [&_button]:min-h-10 text-slate-900 dark:text-slate-100 [&_button:focus-visible]:outline [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-4">
      <section className={`${gradient} space-y-2 rounded-2xl px-5 py-4 sm:px-8`}>
        <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm font-bold">
          <span>AI interview setup · Target role</span>
          {onGoToSetup && (
            <button type="button" onClick={onGoToSetup} className="underline">
              Edit in Profile Setup
            </button>
          )}
        </div>
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-bold sm:text-3xl [overflow-wrap:anywhere]">{targetRole}</h1>
          <svg aria-hidden="true" viewBox="0 0 140 44" className="w-20 shrink-0 text-cyan-200 sm:w-32">
            {[8, 16, 32, 18, 26, 38, 18, 10, 28, 16, 22, 7].map((height, i) => (
              <rect key={i} x={2 + i * 12} y={22 - height / 2} width="4" height={height} rx="2" fill="currentColor" />
            ))}
          </svg>
        </div>
        <p id="job-description" className={`max-w-3xl whitespace-pre-wrap break-words text-sm ${expanded ? '' : 'line-clamp-3'}`}>
          {jobDescription}
        </p>
        <button type="button" className="text-sm font-semibold underline" aria-controls="job-description"
          aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Collapse description' : 'Show full description'}
        </button>
      </section>

      <div className="mt-5 grid flex-1 gap-5 lg:grid-cols-[1.75fr_1fr]">
        <section className={`${panel} flex flex-col justify-between gap-3`}>
          <h2 className="text-lg font-bold">Get ready</h2>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className={icon}><Mic size={18} aria-hidden="true" /></span>
            <strong>Microphone</strong>
            <span className="rounded-full bg-violet-100 px-2.5 py-1 text-sm text-violet-800 dark:bg-violet-900/50 dark:text-violet-200">Required</span>
            <span role="status" className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-sm ${mic.chip}`}>
              {micReady && <CheckCircle2 size={14} />}
              {mic.label}
            </span>
            <button type="button" onClick={checkMicrophone} disabled={micStatus === 'checking' || starting}
              className="ml-auto rounded-xl border border-violet-300 px-3 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-50 disabled:opacity-60 dark:border-violet-700 dark:text-violet-300 dark:hover:bg-violet-950">
              {micStatus === 'checking' ? 'Testing…' : micReady ? 'Test again' : 'Test microphone'}
            </button>
          </div>
          <p className={note}>
            Your browser will ask for permission. This check records nothing, and the mic is released straight away.
          </p>
          {micError && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{micError}</p>}

          <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3 text-sm dark:border-slate-700">
            <span className={icon}><Video size={18} aria-hidden="true" /></span>
            <strong>Camera</strong>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-sm dark:bg-slate-800">Optional</span>
            <button type="button" role="switch" aria-label="Camera" aria-checked={cameraOptIn}
              disabled={starting} onClick={() => setCameraOptIn(!cameraOptIn)}
              className="ml-auto flex items-center rounded-full">
              <span className={`block rounded-full p-1 ${cameraOptIn ? 'bg-indigo-600' : 'bg-slate-500'}`}>
                <span className={`block h-5 w-5 rounded-full bg-white transition-transform mr-5 ${cameraOptIn ? 'translate-x-5' : ''}`} />
              </span>
            </button>
          </div>
          <p className={note}>
            If you opt in, your browser asks for camera permission separately during the interview, and you can still say no.
          </p>
          <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
            Your video stays in this browser. You can turn the camera off at any time.
          </p>
          {startError && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{startError}</p>}
          {resumeMessage && <p role="status" className={note}>{resumeMessage}</p>}
          <button type="button" onClick={handleStart} disabled={!canStart}
            title={!micReady ? 'Test your microphone to enable the interview.' : undefined}
            className={`${gradient} w-full rounded-xl py-3 text-sm font-bold enabled:hover:brightness-110 disabled:cursor-not-allowed disabled:saturate-75`}>
            {starting ? (resumeMessage ? 'Resuming interview…' : 'Preparing questions…') : 'Start interview'}
          </button>
        </section>

        <aside className={`${panel} flex flex-col justify-between gap-3`}>
          <h2 className="text-lg font-bold">How it works</h2>
          <ol className="flex flex-1 flex-col justify-between">
            {STEPS.map(([title, detail], index) => (
              <li key={title}>
                <div className="flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-violet-100 text-sm font-bold text-violet-700 dark:bg-violet-900/50 dark:text-violet-200">
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="text-sm font-bold">{title}</h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300">{detail}</p>
                  </div>
                </div>
                {index < STEPS.length - 1 && (
                  <svg aria-hidden="true" viewBox="0 0 72 48" fill="none" stroke="currentColor" strokeWidth="2"
                    strokeLinecap="round" className="mx-auto h-12 w-[72px] text-violet-500 dark:text-violet-400">
                    <path strokeDasharray="5 5" d={index === 0
                      ? "M3 2 C100 6 69 34 34 23 C7 12 83 5 36 45"
                      : "M69 2 C-28 6 3 34 38 23 C65 12 -11 5 36 45"} />
                    <path d={index === 0 ? "M36 34 L35 46 L47 45" : "M36 34 L37 46 L25 45"} />
                  </svg>
                )}
              </li>
            ))}
          </ol>
          <p className="rounded-xl bg-violet-50 p-3 text-sm text-violet-800 dark:bg-violet-950/60 dark:text-violet-200">
            <strong>Tip</strong> — Find a quiet spot and take a moment to think before you answer.
          </p>
        </aside>
      </div>
    </div>
  );
}
