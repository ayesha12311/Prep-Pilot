import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Mic } from 'lucide-react';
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
    <div role="alert" className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-xl text-xs flex items-center gap-2">
      <AlertCircle className="w-4 h-4 shrink-0" />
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

  return (
    <section className={`max-w-3xl mx-auto rounded-2xl border shadow-xl p-6 sm:p-8 space-y-6 transition-colors duration-200 ${
      isDark ? 'bg-[#0d111d] border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
    }`}>
      <h1 className="text-2xl font-bold">Interview Setup</h1>
      <div className={`p-4 rounded-xl border space-y-2 text-sm break-words ${
        isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-slate-50 border-slate-200'
      }`}>
        {loadError ? (
          <>
            <Alert>{loadError}</Alert>
            <button className={secondary} onClick={() => setAttempt(n => n + 1)}>Retry</button>
          </>
        ) : profile === undefined ? <p role="status">Loading profile…</p> : (
          <>
            {role && <h2 className="font-bold">{role}</h2>}
            {description && <p>{description.length > 240 ? description.slice(0, 240) + '…' : description}</p>}
            {missing && <p>{missing} <Link className="font-semibold underline" to={VIEW_PATHS.setup}>Open profile setup</Link></p>}
          </>
        )}
      </div>
      <div className="space-y-3 text-sm">
        <h2 className="font-semibold">Microphone check</h2>
        <p>Allow microphone access to continue. The microphone turns off as soon as the check ends.</p>
        <div className="flex flex-wrap items-center gap-3">
          <button className={secondary} disabled={locked || mic === 'checking'} onClick={checkMic}>
            <Mic className="inline w-4 h-4 mr-2" />
            {mic === 'checking' ? 'Checking…' : 'Check microphone'}
          </button>
          <span role="status" className="text-emerald-600 dark:text-emerald-400">{mic === 'passed' && 'Microphone check passed'}</span>
        </div>
        {micError && <Alert>{micError}</Alert>}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={camera} disabled={locked} onChange={event => setCamera(event.target.checked)} />
        Use camera during the interview (optional)
      </label>
      {startError && <Alert>{startError}</Alert>}
      <div className="pt-5 border-t border-slate-200 dark:border-slate-700/50 flex justify-end">
        {count !== null ? (
          <p role="status" className="font-semibold">Interview created · {count} {count === 1 ? 'question' : 'questions'}</p>
        ) : (
          <button disabled={!canStart} onClick={start} className="px-6 py-2.5 bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white text-xs font-bold rounded-xl transition shadow-md shadow-cyan-500/20 disabled:opacity-50 disabled:cursor-not-allowed">
            {starting ? 'Starting…' : 'Start interview'}
          </button>
        )}
      </div>
    </section>
  );
}
