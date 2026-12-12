import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, Briefcase, Mic, Video } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { VIEW_PATHS } from '../../constants/routes';
import { api } from '../../services/api';

const messages = {
  PROFILE_REQUIRED: 'Complete your profile and add a target role before starting.',
  JOB_DESCRIPTION_REQUIRED: 'Add a job description to your profile before starting.',
  QUESTION_GENERATION_FAILED: 'We couldn’t generate interview questions. Please try again.',
};

function errorMessage(error) {
  if (error.status === 401) return 'Your session has expired. Please sign in again.';
  return messages[error.code] || error.message;
}

function Alert({ children }) {
  return (
    <div role="alert" className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-xl text-sm flex items-center gap-2">
      <AlertCircle className="w-4 h-4 shrink-0 text-cyan-500" />
      {children}
    </div>
  );
}

export default function InterviewSetup() {
  const { sessionId } = useAuth();
  return <SetupForm key={sessionId} sessionId={sessionId} />;
}

function SetupForm({ sessionId }) {
  const { isDark } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const [profile, setProfile] = useState(undefined);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [mic, setMic] = useState('idle');
  const [micError, setMicError] = useState('');
  const [camera, setCamera] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState('');
  const [count, setCount] = useState(null);
  const submitted = useRef(false);
  const stream = useRef(null);

  useEffect(() => {
    let cancelled = false;
    setLoadError('');
    api.getProfile(sessionId).then(data => {
      if (!cancelled) setProfile(data ?? null);
    }).catch(error => {
      if (cancelled) return;
      if (error.status === 404) setProfile(null);
      else setLoadError(errorMessage(error));
    });
    return () => { cancelled = true; };
  }, [sessionId, attempt]);

  function releaseMic() {
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
  }

  useEffect(() => releaseMic, []);

  async function checkMic() {
    setMicError('');
    setMic('checking');
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new DOMException('Microphone unavailable', 'NotSupportedError');
      }
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      setMic('passed');
    } catch (error) {
      setMic('idle');
      const errors = {
        NotAllowedError: 'Microphone access denied. Allow access in your browser and try again.',
        NotFoundError: 'No microphone found. Connect one and check again.',
        NotSupportedError: 'Microphone access is unavailable. Use a supported browser on HTTPS or localhost.',
      };
      setMicError(errors[error.name] || 'Couldn’t access the microphone. Close other audio apps and try again.');
    } finally {
      releaseMic();
    }
  }

  const role = profile?.target_role?.trim();
  const description = profile?.job_description?.trim();
  const missing = !role ? messages.PROFILE_REQUIRED : !description ? messages.JOB_DESCRIPTION_REQUIRED : '';
  const locked = starting || count !== null;
  const canStart = !missing && mic === 'passed' && !locked;

  async function start() {
    if (!canStart || submitted.current) return;
    submitted.current = true;
    setStarting(true);
    setStartError('');
    try {
      const result = await api.startAiInterview(sessionId, camera);
      setCount(result.questions_count);
    } catch (error) {
      submitted.current = false;
      if (error.code === 'PROFILE_REQUIRED') setProfile(null);
      else if (error.code === 'JOB_DESCRIPTION_REQUIRED') setProfile({ ...profile, job_description: '' });
      else setStartError(errorMessage(error));
    } finally {
      setStarting(false);
    }
  }

  const secondary = `px-4 py-2 text-xs font-semibold rounded-xl border transition disabled:opacity-50 ${
    isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-300 text-slate-700 hover:bg-slate-100'
  }`;
  const gradient = 'bg-gradient-to-r from-cyan-500 to-indigo-600';
  const divider = isDark ? 'border-slate-800' : 'border-slate-200';
  const surface = `rounded-2xl border shadow-md ${
    isDark ? 'bg-[#0d111d] border-slate-800' : 'bg-white border-slate-200'
  }`;
  const card = `min-w-0 p-5 sm:p-6 ${surface}`;
  const muted = 'text-slate-600 dark:text-slate-400';
  const bodyText = `${muted} text-sm`;
  const labelText = `text-xs font-semibold ${muted}`;
  const descriptionRef = useRef(null);
  const [longDescription, setLongDescription] = useState(false);

  useEffect(() => {
    const preview = descriptionRef.current;
    if (!preview || expanded) return;
    const measure = () => setLongDescription(preview.scrollHeight > preview.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(preview);
    return () => observer.disconnect();
  }, [description, expanded]);

  const micStatus = micError ? 'Blocked' : {
    idle: 'Not checked', checking: 'Checking…', passed: 'Working',
  }[mic];
  const hint = loadError ? 'Retry loading your profile to continue.'
    : profile === undefined ? 'Waiting for your profile to load…'
    : missing || (mic === 'checking' ? 'Waiting for the microphone check…'
      : micError ? 'Resolve the microphone issue and check again.'
      : 'Check your microphone to start the interview.');

  return (
    <section className={`max-w-5xl mx-auto px-4 py-5 space-y-4 text-sm animate-fadeIn ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
      <header className="rounded-2xl border border-transparent shadow-md bg-gradient-to-r from-[#078aa5] via-[#2563ab] to-[#3f36b1] text-white">
        <div className="rounded-2xl p-5 sm:p-7 space-y-3">
          <p className={`flex items-center gap-2 text-xs font-semibold text-white`}>
            <Briefcase className="w-4 h-4 text-cyan-200" /> Interview setup
          </p>
          <h1 className="text-2xl font-bold text-white break-words">
            {role || 'Set up your interview'}
          </h1>
          {loadError ? (
            <>
              <Alert>{loadError}</Alert>
              <button className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-slate-700" onClick={() => setAttempt(n => n + 1)}>Retry</button>
            </>
          ) : profile === undefined ? <p role="status" className="text-white">Loading profile…</p> : (
            <div className="space-y-2 break-words">
              {description && (
                <div>
                  <h2 className="sr-only">Job description</h2>
                  <p ref={descriptionRef} id="job-description" className={`text-sm text-white ${expanded ? 'whitespace-pre-line' : 'line-clamp-2'}`}>
                    {description}
                  </p>
                  {longDescription && (
                    <button aria-expanded={expanded} aria-controls="job-description" onClick={() => setExpanded(value => !value)}
                      className="mt-2 text-xs text-white hover:text-cyan-100 font-semibold underline">
                      {expanded ? 'Show less' : 'Show more'}
                    </button>
                  )}
                </div>
              )}
              {missing && <p>{missing} <Link className="font-semibold underline" to={VIEW_PATHS.setup}>Open profile setup</Link></p>}
            </div>
          )}
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <section className={card}>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-200">Get ready</h2>
          <div className={`py-5 border-b space-y-3 ${divider}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className={`flex items-center gap-2 ${labelText}`}>
                  <Mic className="w-5 h-5 text-cyan-500" /> Microphone
                </h3>
                <span role="status" className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  micError ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400'
                    : mic === 'passed' ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                    : `bg-slate-500/10 ${muted}`
                }`}>{micStatus}</span>
              </div>
              <button className={secondary} disabled={locked || mic === 'checking'} onClick={checkMic}>
                {mic === 'checking' ? 'Checking…' : mic === 'passed' ? 'Check again' : 'Check microphone'}
              </button>
            </div>
            <p className={bodyText}>Allow microphone access when prompted. Your mic turns off as soon as the check ends.</p>
            {micError && <Alert>{micError}</Alert>}
          </div>

          <div className="py-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h3 className={`flex items-center gap-2 ${labelText}`}>
                  <Video className="w-5 h-5 text-cyan-500" /> Camera
                </h3>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold bg-slate-500/10 ${muted}`}>Optional</span>
              </div>
              <label className="inline-flex self-start items-center gap-3 min-h-9 cursor-pointer">
                <input type="checkbox" className="sr-only peer"
                  aria-describedby="camera-info" checked={camera} disabled={locked} onChange={event => setCamera(event.target.checked)} />
                <span aria-hidden="true" className="flex items-center w-11 h-6 p-0.5 rounded-full bg-slate-400 dark:bg-slate-600
                  peer-checked:bg-indigo-600 dark:peer-checked:bg-indigo-500 peer-focus-visible:ring-2 peer-focus-visible:ring-cyan-500
                  peer-focus-visible:ring-offset-2 peer-disabled:opacity-60 transition-colors after:content-[''] after:w-5 after:h-5
                  after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5" />
                <span className={labelText}>{camera ? 'Turn camera off' : 'Turn camera on'}</span>
              </label>
            </div>
            <p id="camera-info" className={bodyText}>Used for eye contact and posture feedback. Your video is not uploaded.</p>
          </div>

          <div className="space-y-3 text-center">
            {startError && <Alert>{startError}</Alert>}
            {count !== null ? (
              <p role="status" className="font-semibold">Interview created · {count} {count === 1 ? 'question' : 'questions'}</p>
            ) : (
              <>
                <button disabled={!canStart} onClick={start} aria-describedby="start-hint"
                  className={`flex w-full items-center justify-center gap-2 px-5 py-3 text-sm font-bold rounded-xl transition ${
                    canStart
                      ? `${gradient} hover:from-cyan-400 hover:to-indigo-500 text-white shadow-lg shadow-cyan-500/20`
                      : 'cursor-not-allowed bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-200'
                  }`}>
                  {starting ? 'Starting…' : 'Start interview'}
                  {!starting && <ArrowRight className={`w-4 h-4 ${canStart ? 'text-cyan-50' : 'text-cyan-700 dark:text-cyan-300'}`} />}
                </button>
                <p id="start-hint" className={bodyText}>
                  {starting ? 'Preparing your questions…' : canStart ? 'Your microphone is ready.' : hint}
                </p>
              </>
            )}
          </div>
        </section>

        <section className={`${card} flex flex-col`}>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-200">How it works</h2>
          <ol className="relative flex flex-1 flex-col mt-6 gap-6 lg:my-8 lg:justify-between before:absolute before:left-5 before:inset-y-5 before:w-px before:bg-cyan-500/40">
            {['Listen to the question', 'Answer out loud', 'Get a follow-up'].map((step, index) => (
              <li key={step} className="relative flex items-center gap-4">
                <span aria-hidden="true" className="relative grid place-items-center w-10 h-10 shrink-0 rounded-full bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300 text-xs font-bold">
                  {index + 1}
                </span>
                <span className="text-slate-900 dark:text-slate-100 font-medium text-base">{step}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </section>
  );
}
