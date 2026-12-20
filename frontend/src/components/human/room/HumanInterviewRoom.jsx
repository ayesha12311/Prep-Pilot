import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Clock, Video, VideoOff } from 'lucide-react';
import { endRoom, getRoomJoinInfo, startRoom } from '../../../services/human/roomApi';
import { countdown, formatIST, secondsUntil, utcMillis } from './roomTime';
import { useJitsi } from './useJitsi';

const messages = {
  INTERVIEW_NOT_FOUND: 'We couldn’t find this interview. Check your booking link.',
  NOT_PARTICIPANT: 'This interview is only available to its participants.',
  INTERVIEW_CANCELLED: 'This interview was cancelled.',
  INTERVIEW_NO_SHOW: 'No one joined before the interview window closed.',
  INTERVIEW_ENDED: 'The interviewer ended the interview',
  JOIN_WINDOW_CLOSED: 'The time to join this interview has passed.',
};
const primary = 'rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:ring-4 focus-visible:ring-indigo-300';
const back = <Link className="text-sm font-semibold text-indigo-700 underline dark:text-indigo-300" to="/dashboard">Back to dashboard</Link>;

function Panel({ icon: Icon, title, children }) {
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-4 text-center text-slate-900 dark:bg-slate-950 dark:text-white">
      <section className="flex w-full max-w-lg flex-col items-center gap-5 rounded-3xl border border-slate-200 bg-white px-5 py-10 shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <Icon aria-hidden="true" className="h-10 w-10 text-indigo-500" />
        <p className="text-xs font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-300">Live interview</p>
        <h1 aria-live="polite" className="text-2xl font-bold">{title}</h1>
        {children}
      </section>
    </main>
  );
}

function Waiting({ info, offset, refresh }) {
  const remaining = () => secondsUntil(info.join_opens_at, Date.now(), offset);
  const [seconds, setSeconds] = useState(remaining);
  useEffect(() => {
    const timer = setInterval(() => {
      const left = remaining();
      setSeconds(left);
      if (left === 0) {
        clearInterval(timer);
        clearInterval(fallback);
        refresh();
      }
    }, 1000);
    const fallback = setInterval(() => {
      if (remaining() > 0) refresh();
    }, 30000);
    return () => {
      clearInterval(timer);
      clearInterval(fallback);
    };
  }, [info, offset, refresh]);

  return (
    <Panel icon={Clock} title="Your interview is scheduled">
      <p>{formatIST(info.scheduled_start)}</p>
      <div className="w-full rounded-2xl bg-indigo-50 py-6 text-indigo-950 dark:bg-indigo-950 dark:text-indigo-100">
        <p className="text-sm">Room opens in</p>
        <p role="timer" className="mt-2 text-4xl font-bold tabular-nums">{countdown(seconds)}</p>
      </div>
      <p className="text-sm">Keep this tab open. The video preview will appear automatically.</p>
      {back}
    </Panel>
  );
}

function Call({ info, onJoined, rejoin, finish, startFailed }) {
  const { container, status, mediaError, dismissMediaError } = useJitsi(info, onJoined);
  const [ending, setEnding] = useState(false);
  const [endFailed, setEndFailed] = useState(false);
  const interviewer = info.role === 'interviewer';
  const interrupted = status === 'Disconnected' || status === 'Reconnecting';

  useEffect(() => {
    let active = true;
    let pending = false;
    const timer = setInterval(async () => {
      if (pending) return;
      pending = true;
      try {
        await getRoomJoinInfo(info.human_interview_id);
      } catch (error) {
        // A temporary outage or a stale window response must not tear down live video.
        if (active && messages[error.code] && error.code !== 'JOIN_WINDOW_CLOSED') finish(error.code);
      } finally {
        pending = false;
      }
    }, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [info, finish]);

  async function end() {
    if (!window.confirm('End this interview for both participants?')) return;
    setEnding(true);
    setEndFailed(false);
    try {
      await endRoom(info.human_interview_id);
      finish('INTERVIEW_ENDED');
    } catch (error) {
      if (messages[error.code]) finish(error.code);
      else setEndFailed(true);
    } finally {
      setEnding(false);
    }
  }

  return (
    <main className="flex h-[100dvh] flex-col gap-4 overflow-auto bg-slate-950 p-3 text-white sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Video aria-hidden="true" className="text-indigo-300" />
          <div>
            <h1 className="font-semibold">{info.purpose === 'practice' ? 'Practice interview' : 'Live interview'}</h1>
            <p className="text-sm text-slate-300">{interviewer ? 'Interviewer' : 'Candidate'} · {info.display_name}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span role="status" aria-live="polite" className="flex items-center gap-2 text-sm">
            <span className={`h-2 w-2 rounded-full ${status === 'Connected' ? 'bg-emerald-400' : 'bg-amber-400'}`} />
            {status}
          </span>
          {interrupted && <button className={primary} disabled={ending} onClick={rejoin}>Rejoin</button>}
          {interviewer && (
            <button className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold hover:bg-red-700 disabled:opacity-60" onClick={end} disabled={ending}>
              {ending ? 'Ending…' : 'End interview'}
            </button>
          )}
        </div>
      </header>
      {startFailed && <p role="alert" className="text-sm text-amber-200">We couldn’t save the start time. You can continue the call.</p>}
      {endFailed && <p role="alert" className="text-sm text-amber-200">Couldn’t confirm the interview ended. Try ending it again.</p>}
      {mediaError && (
        <div role="alert" className="rounded-xl bg-amber-100 p-4 text-sm text-amber-950">
          Check that your camera and microphone are connected and available. Open site settings beside the address bar and allow camera and microphone access.
          <div className="mt-2 flex flex-wrap gap-4">
            <button className="font-bold underline" disabled={ending} onClick={rejoin}>Retry and rejoin</button>
            <button className="underline" onClick={dismissMediaError}>Stay in call</button>
          </div>
        </div>
      )}
      {status === 'Disconnected' && <p role="alert">Video is unavailable or you left the call. Check your connection and select Rejoin.</p>}
      <div ref={container} className="h-[75dvh] min-h-[320px] flex-1 overflow-hidden rounded-2xl bg-slate-900 [&_iframe]:block [&_iframe]:h-full [&_iframe]:w-full" />
    </main>
  );
}

function Room({ id }) {
  const [snapshot, setSnapshot] = useState(null);
  const [code, setCode] = useState(null);
  const [startFailed, setStartFailed] = useState(false);
  const started = useRef(false);
  const request = useRef(0);
  const finish = useCallback(reason => {
    request.current++;
    setCode(reason);
  }, []);

  const refresh = useCallback(async () => {
    const current = ++request.current;
    try {
      const info = await getRoomJoinInfo(id);
      if (current === request.current) {
        setSnapshot({ info, offset: utcMillis(info.server_time) - Date.now() });
      }
    } catch (error) {
      if (current !== request.current) return;
      if (error.status === 404 || error.status === 422) finish('INTERVIEW_NOT_FOUND');
      else finish(messages[error.code] ? error.code : 'NETWORK');
    }
  }, [id, finish]);

  useEffect(() => {
    refresh();
    return () => { request.current++; };
  }, [refresh]);

  const joined = useCallback(() => {
    if (started.current) return;
    started.current = true;
    startRoom(id).catch(() => setStartFailed(true));
  }, [id]);

  function rejoin() {
    setSnapshot(null);
    setCode(null);
    refresh();
  }

  const info = snapshot?.info;
  if (code) {
    const ended = code === 'INTERVIEW_ENDED';
    const interviewer = info?.role === 'interviewer';
    return (
      <Panel icon={VideoOff} title={ended && interviewer ? 'Interview ended' : messages[code] || 'Couldn’t load the interview room'}>
        {ended && info && (
          <Link className={primary} to={`/interview/human/${interviewer ? 'feedback' : 'report'}/${id}`}>
            {interviewer ? 'Give feedback' : 'View interview report'}
          </Link>
        )}
        {code === 'NETWORK' && <button className={primary} onClick={rejoin}>Retry</button>}
        {back}
      </Panel>
    );
  }
  if (!info) return <Panel icon={Video} title="Loading interview room…" />;
  if (info.join_state === 'not_open') return <Waiting {...snapshot} refresh={refresh} />;
  return <Call info={info} onJoined={joined} rejoin={rejoin} finish={finish} startFailed={startFailed} />;
}

export default function HumanInterviewRoom() {
  const { humanInterviewId } = useParams();
  return <Room key={humanInterviewId} id={humanInterviewId} />;
}
