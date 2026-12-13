import React, { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import PermissionsPanel from './PermissionsPanel';
import InterviewerAvatar from './workspace/InterviewerAvatar';
import CompletionSummary from './workspace/CompletionSummary';
import { useCountdown, formatClock, INTERVIEW_DURATION_SECONDS } from './workspace/useCountdown';
import { addHistory } from './workspace/history';
import { practiceService } from './workspace/practiceService';
import { api } from '../../services/api';
import { useTheme } from '../../context/ThemeContext';
import { useSpeechSynthesis, useAudioRecorder } from '../../hooks/interview';
import { useLandmarks } from '../../hooks/useLandmarks';
import { useLiveSpeech, DEFAULT_SPEECH_LANG } from '../../hooks/useLiveSpeech';
import {
  Mic, MicOff, Square, Send, Volume2, Loader2, RefreshCw, Video, VideoOff, MessageSquare,
  ChevronLeft, ChevronRight, Pause, Play, Clock, LogOut, ArrowLeft, AlertCircle,
  AlertTriangle, CheckCircle2, PhoneOff, Activity, Sun, Moon
} from 'lucide-react';

const MAX_FOLLOW_UPS = 2;        // per main question; the backend does not enforce a limit
const DECISION_PAUSE_MS = 600;   // how long the follow_up_or_next step stays visible
const STORAGE_PREFIX = 'prep_pilot_interview_room_';
const STORAGE_VERSION = 2;
const MIC_PREF_KEY = 'prep_pilot_mic_listening';
const LANG_PREF_KEY = 'prep_pilot_speech_lang';
const SPEECH_LANGS = [['en-IN', 'English (India)'], ['en-US', 'English (US)'], ['en-GB', 'English (UK)'], ['hi-IN', 'Hindi']];

const readPref = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const writePref = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the choice lasts until the page is closed.
  }
};
const joinWords = (first, second) => [first.trimEnd(), second].filter(Boolean).join(' ');

function parseUtcTimestampMs(value) {
  if (typeof value !== 'string' || !value.trim()) return NaN;
  const trimmed = value.trim();
  const hasZone = /([Zz]|[+-]\d{2}:?\d{2})$/.test(trimmed);
  return Date.parse(hasZone ? trimmed : `${trimmed}Z`);
}

function computeServerTiming(timing) {
  if (!timing || typeof timing !== 'object') return null;
  const budgetSeconds = Number.isFinite(timing.time_budget_seconds) && timing.time_budget_seconds > 0
    ? Number(timing.time_budget_seconds)
    : INTERVIEW_DURATION_SECONDS;
  const isFinished = timing.status === 'finished';
  const remainingSec = typeof timing.remaining_time_seconds === 'number' && Number.isFinite(timing.remaining_time_seconds)
    ? Math.max(0, timing.remaining_time_seconds)
    : null;
  const isExpired = isFinished || timing.is_expired === true || (remainingSec !== null && remainingSec <= 0);
  let deadlineMs = null;
  if (isExpired) {
    deadlineMs = Date.now();
  } else if (remainingSec !== null) {
    deadlineMs = Date.now() + remainingSec * 1000;
  } else {
    const startedMs = parseUtcTimestampMs(timing.started_at);
    if (Number.isFinite(startedMs)) {
      deadlineMs = startedMs + budgetSeconds * 1000;
    }
  }
  const elapsedSec = typeof timing.elapsed_seconds === 'number' && Number.isFinite(timing.elapsed_seconds)
    ? Math.min(budgetSeconds, Math.max(0, Math.round(timing.elapsed_seconds)))
    : null;
  const derivedExpired = isExpired || (Number.isFinite(deadlineMs) && deadlineMs <= Date.now());
  return { budgetSeconds, deadlineMs, elapsedSeconds: elapsedSec, isExpired: derivedExpired, isFinished };
}

// ---------------------------------------------------------------------------
// sessionStorage progress (this browser tab only; the backend cannot report progress)
// ---------------------------------------------------------------------------
const storageKey = (interviewId) => `${STORAGE_PREFIX}${interviewId}`;
const timerKey = (interviewId) => `${storageKey(interviewId)}_timer`;

function readProgress(interviewId) {
  try {
    const raw = sessionStorage.getItem(storageKey(interviewId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeProgress(interviewId, data) {
  try {
    sessionStorage.setItem(storageKey(interviewId), JSON.stringify(data));
  } catch {
    // Storage full or blocked: the interview still works, it just cannot be restored.
  }
}

function clearProgress(interviewId) {
  try {
    sessionStorage.removeItem(storageKey(interviewId));
    sessionStorage.removeItem(timerKey(interviewId));
  } catch {}
}

function isValidProgress(saved, interviewId, questions) {
  if (!saved || saved.v !== STORAGE_VERSION || String(saved.interviewId) !== String(interviewId)) return false;
  const ids = questions.map((q) => q.id);
  if (!Array.isArray(saved.questionIds) || saved.questionIds.length !== ids.length) return false;
  if (saved.questionIds.some((id, i) => id !== ids[i])) return false;
  if (!Number.isInteger(saved.index) || saved.index < 0 || saved.index >= questions.length) return false;
  if (!Number.isInteger(saved.followUpDepth) || saved.followUpDepth < 0 || saved.followUpDepth > MAX_FOLLOW_UPS) return false;
  if (typeof saved.prompt !== 'string' || !saved.prompt.trim()) return false;
  if (saved.promptKind !== 'question' && saved.promptKind !== 'follow_up') return false;
  if (![saved.answers, saved.done, saved.followUps, saved.drafts].every((v) => v && typeof v === 'object')) return false;
  if (!Array.isArray(saved.transcript)) return false;
  return saved.transcript.every(
    (e) => e && typeof e.text === 'string' && typeof e.kind === 'string' && (e.role === 'interviewer' || e.role === 'candidate')
  );
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------
function describeApiError(err, fallback) {
  if (err instanceof TypeError) return 'Could not reach the server. Check your connection and try again.';
  if (err?.status === 401) return 'Your login session has expired. Please log in again to continue.';
  if (err?.code === 'QUESTION_NOT_FOUND') return 'This question is no longer part of the interview. Please start a new interview.';
  if (err?.status === 404) return 'This interview could not be found. It may belong to another account or no longer exist.';
  return err?.message || fallback;
}

// ---------------------------------------------------------------------------
// State machine. `phase` is one of the five interview states:
//   speaking -> listening -> processing -> follow_up_or_next -> (speaking | finished)
// `reviewing` shows a question that has already been answered.
// Loading and fatal load errors are tracked separately in `status`.
// ---------------------------------------------------------------------------
const initialState = {
  status: 'loading',        // loading | error | ready
  loadError: '',
  loadErrorCode: '',
  questions: [],
  phase: 'speaking',        // speaking | listening | processing | follow_up_or_next | finished
  index: 0,                 // current main question
  followUpDepth: 0,         // follow-ups asked for the current main question
  prompt: '',               // what the interviewer is currently asking
  promptKind: 'question',   // question | follow_up
  probeType: null,
  transcript: [],
  answers: {},              // question id -> [{ kind, prompt, text }] as submitted
  done: {},                 // question id -> true once no further answer is expected
  followUps: {},            // question id -> follow-up still waiting for an answer
  answerError: '',
  restored: false,
  finishStatus: 'idle',     // idle | pending | done | error
  finishResult: null,
  finishError: ''
};

function reducer(state, action) {
  switch (action.type) {
    case 'LOAD_START':
      return { ...initialState };
    case 'LOAD_FAILED':
      return { ...state, status: 'error', loadError: action.message, loadErrorCode: action.code || '' };
    case 'LOADED':
      return { ...state, status: 'ready', questions: action.questions, ...(action.restore || {}), restored: Boolean(action.restore) };
    case 'ASK': {
      const id = state.questions[action.index]?.id;
      return {
        ...state,
        followUps: action.promptKind === 'follow_up'
          ? { ...state.followUps, [id]: { prompt: action.prompt, probeType: action.probeType ?? null, depth: action.depth } }
          : state.followUps,
        phase: 'speaking',
        index: action.index,
        followUpDepth: action.depth,
        prompt: action.prompt,
        promptKind: action.promptKind,
        probeType: action.probeType ?? null,
        transcript: action.entries.length ? [...state.transcript, ...action.entries] : state.transcript,
        answerError: ''
      };
    }
    case 'VIEW':
      return {
        ...state,
        phase: 'reviewing',
        index: action.index,
        followUpDepth: 0,
        prompt: state.questions[action.index].question_text,
        promptKind: 'question',
        probeType: null,
        answerError: ''
      };
    case 'ANSWERED': {
      const followUps = { ...state.followUps };
      if (action.done) delete followUps[action.id];
      return {
        ...state,
        followUps,
        answers: { ...state.answers, [action.id]: [...(state.answers[action.id] || []), action.record] },
        done: action.done ? { ...state.done, [action.id]: true } : state.done
      };
    }
    case 'LISTEN':
      return state.phase === 'speaking' ? { ...state, phase: 'listening' } : state;
    case 'SUBMIT':
      return { ...state, phase: 'processing', answerError: '' };
    case 'SUBMIT_FAILED':
      return state.phase === 'processing' ? { ...state, phase: 'listening', answerError: action.message } : state;
    case 'DECIDED':
      return { ...state, phase: 'follow_up_or_next', transcript: [...state.transcript, ...action.entries] };
    case 'FINISH_START':
      return { ...state, phase: 'finished', finishStatus: 'pending', finishError: '' };
    case 'FINISH_DONE':
      return { ...state, finishStatus: 'done', finishResult: action.result };
    case 'FINISH_FAILED':
      return { ...state, finishStatus: 'error', finishError: action.message };
    default:
      return state;
  }
}

const PHASE_INFO = {
  speaking: { label: 'Speaking', mood: 'speaking' },
  listening: { label: 'Listening', mood: 'listening' },
  processing: { label: 'Reviewing your answer', mood: 'thinking' },
  follow_up_or_next: { label: 'Preparing the next prompt', mood: 'thinking' },
  reviewing: { label: 'Waiting', mood: 'idle' },
  finished: { label: 'Interview complete', mood: 'idle' }
};

const iconButtonClass =
  'flex min-w-[5.5rem] flex-col items-center gap-1 rounded-2xl border border-violet-100 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200';
const secondaryButtonClass =
  'flex items-center gap-2 rounded-xl border border-violet-200 bg-white px-4 py-2 text-sm font-semibold text-violet-700 transition hover:bg-violet-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-violet-200 dark:hover:bg-slate-700';
const primaryButtonClass =
  'flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2 text-sm font-bold text-white shadow-md shadow-violet-500/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50';
const errorBannerClass =
  'flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300';
const panelClass =
  'relative flex min-h-[20rem] flex-col overflow-hidden rounded-3xl border border-violet-100 shadow-xl shadow-violet-500/10 dark:border-slate-800';

export default function InterviewRoom({ sessionId, interviewId, camera, initialTiming = null, practice = false, onFinished, onViewReport, onExit, onRetake, onPractice }) {
  const service = practice ? practiceService : api;
  const { isDark, toggleTheme } = useTheme();
  const [serverTiming, setServerTiming] = useState(() => (!practice ? computeServerTiming(initialTiming) : null));
  const [blockedPrompt, setBlockedPrompt] = useState(null);
  const { speak, cancel, isSupported } = useSpeechSynthesis();
  const {
    start: startRecording,
    stop: stopRecording,
    isRecording, hasRecording, discard,
    error: recorderError
  } = useAudioRecorder();

  const [state, dispatch] = useReducer(reducer, initialState);
  const [drafts, setDrafts] = useState({});   // question id -> unsubmitted text
  const [paused, setPaused] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [micOn, setMicOn] = useState(() => readPref(MIC_PREF_KEY) === 'on');
  const [speechLang, setSpeechLang] = useState(() => readPref(LANG_PREF_KEY) || DEFAULT_SPEECH_LANG);
  const [justRecognized, setJustRecognized] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(false);
  const [cameraStatus, setCameraStatus] = useState({ enabled: false, loading: false });
  const cameraControlRef = useRef(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [endPending, setEndPending] = useState(false);
  const [recordError, setRecordError] = useState('');
  const [recorderBusy, setRecorderBusy] = useState(null); // null | 'starting' | 'stopping'
  const [reloadKey, setReloadKey] = useState(0);

  const stateRef = useRef(state);
  stateRef.current = state;
  const recordingRef = useRef(isRecording);
  recordingRef.current = isRecording;
  const mountedRef = useRef(false);
  const flowRef = useRef(0);             // bumped to invalidate pending speech/decision steps
  const submittingRef = useRef(false);   // one answer request at a time
  const finishingRef = useRef(false);    // one finish request at a time
  const endRequestedRef = useRef(false); // no more answers once the interview is ending
  const timeUpHandledRef = useRef(false); // one expiration sequence per interview
  const startingRecordingRef = useRef(false); // a start() call (e.g. permission prompt) is pending
  const stoppingRecordingRef = useRef(false); // a stop() call is pending
  const pauseTimerRef = useRef(null);
  const nextIdRef = useRef(1);
  const transcriptRef = useRef(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const draftsRef = useRef(drafts);
  draftsRef.current = drafts;
  const durationRef = useRef(0);
  const cameraVideoRef = useRef(null);
  const [cameraActive, setCameraActive] = useState(false);
  const cameraActiveRef = useRef(false);
  const latestVisualSampleRef = useRef(null);
  // Snapshot frozen at the first submit of an answer and reused by retries: { source, payload } or null.
  const heldVisualRef = useRef(null);

  const {
    landmarks,
    metrics: landmarkMetrics,
    isReady: landmarksReady,
    error: landmarksError,
    startDetection,
    stopDetection,
  } = useLandmarks(cameraVideoRef);

  const currentId = state.questions[state.index]?.id;
  const typedAnswer = drafts[currentId] || '';
  const setDraft = (id, text) => setDrafts((all) => ({ ...all, [id]: text }));

  // The candidate's turn. Pausing stops tracking but keeps what was already measured.
  const isTurn =
    state.status === 'ready' &&
    state.phase === 'listening' &&
    !endPending &&
    state.finishStatus === 'idle';
  const isAnswering = isTurn && !paused;

  // Listen on the candidate's turn only, so the interviewer's own voice is never transcribed.
  const speech = useLiveSpeech({
    enabled: micOn && isAnswering && !isRecording && !hasRecording && !recorderBusy,
    lang: speechLang,
    sessionKey: currentId,
    onPhrase: (id, phrase) => setDrafts((all) => ({ ...all, [id]: joinWords(all[id] || '', phrase) }))
  });
  const { takeInterim, recognizedAt } = speech;

  useEffect(() => {
    if (!recognizedAt) return undefined;
    setJustRecognized(true);
    const timer = setTimeout(() => setJustRecognized(false), 2500);
    return () => clearTimeout(timer);
  }, [recognizedAt]);

  // The backend discards visual data unless the candidate opted in at setup,
  // so without that opt-in the camera is a local preview only.
  const handleCameraStream = useCallback(() => {
    if (!camera) return;
    cameraActiveRef.current = true;
    setCameraActive(true);
  }, [camera]);

  const handleCameraDisabled = useCallback(() => {
    cameraActiveRef.current = false;
    latestVisualSampleRef.current = null;
    // Edited in place, so a submission already in flight sees it too.
    if (heldVisualRef.current) heldVisualRef.current.payload = null;
    setCameraActive(false);
    stopDetection();
  }, [stopDetection]);

  // Run browser-only landmark tracking strictly while candidate is answering with camera on.
  useEffect(() => {
    if (!cameraActive || !isAnswering) {
      stopDetection();
      return undefined;
    }
    startDetection();
    return () => {
      stopDetection();
    };
  }, [cameraActive, isAnswering, startDetection, stopDetection]);

  // Reset turn buffer whenever answering stops or camera turns off.
  useEffect(() => {
    if (!cameraActive || !isTurn) {
      latestVisualSampleRef.current = null;
    }
  }, [cameraActive, isTurn]);

  // Capture latest numerical-only coordinates and derived metrics while answering.
  useEffect(() => {
    if (!cameraActive || !isAnswering || !landmarkMetrics) return;
    const hasFace = Boolean(
      landmarkMetrics.faceDetected && Array.isArray(landmarks) && landmarks.length > 263
    );
    const failedNow = Boolean(landmarkMetrics.detectorFailed);
    // Every processed frame counts: a face, no face (zero), or a detector failure.
    if (!hasFace && !failedNow && landmarkMetrics.faceDetected !== false) return;

    const prev = latestVisualSampleRef.current;
    // One failure makes the whole answer's eye contact unknown.
    const detectorFailed = failedNow || Boolean(prev?.eyeStats.failed);
    // Average over every processed frame, so one glance at submit time cannot set the score.
    const eyeSum = (prev?.eyeStats.sum || 0) + (hasFace ? landmarkMetrics.eyeContactPct : 0);
    const eyeCount = (prev?.eyeStats.count || 0) + 1;

    // Coordinates and the other metrics come from the latest frame that had a face.
    let face = prev?.face;
    let postureStats = prev?.postureStats;
    if (hasFace) {
      const hasPosture = typeof landmarkMetrics.postureStability === 'number';
      const postureSum = (postureStats?.sum || 0) + (hasPosture ? landmarkMetrics.postureStability : 0);
      const postureCount = (postureStats?.count || 0) + (hasPosture ? 1 : 0);
      postureStats = { sum: postureSum, count: postureCount };
      const avgPosture = postureCount > 0 ? Math.round(postureSum / postureCount) : undefined;
      face = {
        landmarks: landmarks.map((pt) => ({ x: pt.x, y: pt.y, z: pt.z })),
        metrics: {
          faceDetected: true,
          landmarkCount: landmarkMetrics.landmarkCount,
          headStability: landmarkMetrics.headStability,
          ...(avgPosture !== undefined ? { postureStability: avgPosture } : {}),
          ...(typeof landmarkMetrics.gestureFrequency === 'number'
            ? { gestureFrequency: landmarkMetrics.gestureFrequency }
            : {}),
          timestampMs: landmarkMetrics.timestampMs,
        },
      };
    }

    latestVisualSampleRef.current = {
      face,
      postureStats,
      eyeStats: { sum: eyeSum, count: eyeCount, failed: detectorFailed },
      payload: {
        ...(face ? { landmarks: face.landmarks } : {}),
        metrics: {
          ...(face ? face.metrics : { faceDetected: false }),
          eyeContactPct: detectorFailed ? null : Math.round(eyeSum / eyeCount),
          ...(detectorFailed ? { detectorFailed: true } : {}),
        },
      },
    };
  }, [cameraActive, isAnswering, landmarks, landmarkMetrics]);

  useEffect(() => {
    mountedRef.current = true; // set here (not at init) so StrictMode's remount works
    return () => {
      mountedRef.current = false;
      cameraActiveRef.current = false;
      latestVisualSampleRef.current = null;
      heldVisualRef.current = null;
      flowRef.current += 1;
      if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
      stopDetection();
      cancel();
    };
  }, [cancel, stopDetection]);

  const makeEntry = (role, kind, text, qIndex, extra = {}) => ({
    id: nextIdRef.current++,
    role,
    kind,
    text,
    qIndex,
    ...extra
  });

  const silenceMedia = () => {
    flowRef.current += 1;
    if (pauseTimerRef.current) {
      clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    latestVisualSampleRef.current = null;
    heldVisualRef.current = null;
    stopDetection();
    cancel();
    discard();
  };

  // Show a prompt (if any new entries), speak it, then hand the turn to the candidate.
  const askPrompt = async ({ index, depth, prompt, promptKind, probeType, entries, spokenText }) => {
    const flow = ++flowRef.current;
    dispatch({ type: 'ASK', index, depth, prompt, promptKind, probeType, entries });
    await playPrompt(spokenText || prompt, flow);
  };

  const playPrompt = async (text, flow) => {
    setBlockedPrompt(null);
    const finished = await speak(text);
    if (!mountedRef.current || flow !== flowRef.current || endRequestedRef.current) return;
    if (finished || !isSupported) dispatch({ type: 'LISTEN' });
    else setBlockedPrompt({ text, flow });
  };

  const askMainQuestion = (questions, index, lead = '') => {
    const question = questions[index];
    const alreadyShown = stateRef.current.transcript.some((e) => e.kind === 'question' && e.qIndex === index);
    return askPrompt({
      index,
      depth: 0,
      prompt: question.question_text,
      promptKind: 'question',
      probeType: null,
      entries: alreadyShown ? [] : [makeEntry('interviewer', 'question', question.question_text, index, { questionType: question.type })],
      spokenText: `${lead}${question.question_text}`
    });
  };

  const finishInterview = async () => {
    endRequestedRef.current = true;
    if (finishingRef.current) return;
    if (submittingRef.current) {
      // An answer is still being saved; finish as soon as it settles.
      setEndPending(true);
      return;
    }
    finishingRef.current = true;
    silenceMedia();
    setEndPending(false);
    setPaused(false);
    setConfirmEnd(false);
    dispatch({ type: 'FINISH_START' });
    try {
      const result = await service.finishAIInterview(interviewId);
      const current = stateRef.current;
      addHistory(sessionId, {
        id: practice ? `practice-${Date.now()}` : String(interviewId),
        practice,
        finishedAt: Date.now(),
        durationSeconds: durationRef.current,
        total: current.questions.length,
        attempted: Object.keys(current.answers).length,
        score: typeof result?.overall_score === 'number' ? result.overall_score : null
      });
      clearProgress(interviewId); // the interview is finished on the server even if this screen is gone
      if (!mountedRef.current) return;
      dispatch({ type: 'FINISH_DONE', result });
    } catch (err) {
      finishingRef.current = false;
      if (!mountedRef.current) return;
      dispatch({ type: 'FINISH_FAILED', message: describeApiError(err, 'Could not finish the interview.') });
    }
  };

  // Decide what the interviewer does after the backend's dialogue decision.
  const routeDecision = (response, snapshot) => {
    const { questions, index, followUpDepth, prompt, promptKind, probeType } = snapshot;
    const lead = response.ack ? `${response.ack} ` : '';

    if (response.action === 'follow_up' && followUpDepth < MAX_FOLLOW_UPS && response.spoken_text) {
      const depth = followUpDepth + 1;
      askPrompt({
        index,
        depth,
        prompt: response.spoken_text,
        promptKind: 'follow_up',
        probeType: response.probe_type,
        entries: [makeEntry('interviewer', 'follow_up', response.spoken_text, index, { probeType: response.probe_type, depth })],
        spokenText: `${lead}${response.spoken_text}`
      });
      return;
    }

    if (response.action === 'repeat') {
      askPrompt({
        index,
        depth: followUpDepth,
        prompt,
        promptKind,
        probeType,
        entries: [makeEntry('interviewer', 'repeat', prompt, index, { isFollowUp: promptKind === 'follow_up', probeType })],
        spokenText: `${lead}${prompt}`
      });
      return;
    }

    if (response.action === 'end') {
      finishInterview();
      return;
    }

    // 'next', a follow-up beyond the limit, or anything unexpected: move to the next main question.
    // Later questions first, then any that were skipped.
    const { done, followUps } = stateRef.current;
    const nextIndex = questions
      .map((_, step) => (index + 1 + step) % questions.length)
      .find((i) => !done[questions[i].id]);
    if (nextIndex === undefined) {
      finishInterview();
      return;
    }
    const pending = followUps[questions[nextIndex].id];
    if (pending) {
      askPrompt({ index: nextIndex, depth: pending.depth, prompt: pending.prompt, promptKind: 'follow_up', probeType: pending.probeType, entries: [] });
      return;
    }
    askMainQuestion(questions, nextIndex, lead);
  };

  const submitAnswer = async ({ text, blob }) => {
    const snapshot = stateRef.current;
    if (
      snapshot.status !== 'ready' ||
      snapshot.phase !== 'listening' ||
      submittingRef.current ||
      finishingRef.current ||
      endRequestedRef.current ||
      pausedRef.current
    ) return;

    const question = snapshot.questions[snapshot.index];
    const source = blob ? 'audio' : 'text';
    // Reuse a valid snapshot across retries of the same mode, but refresh if the prior
    // snapshot was null (e.g. captured before frames arrived / camera toggled) or if the
    // candidate fell back from a failed recording to a typed answer.
    if (
      !heldVisualRef.current ||
      heldVisualRef.current.payload == null ||
      heldVisualRef.current.source !== source
    ) {
      heldVisualRef.current = {
        source,
        payload: latestVisualSampleRef.current?.payload ?? heldVisualRef.current?.payload ?? null,
      };
    }
    const held = heldVisualRef.current; // read after transcription: the camera may be turned off meanwhile
    latestVisualSampleRef.current = null;
    stopDetection();

    submittingRef.current = true;
    setRecordError('');
    dispatch({ type: 'SUBMIT' });

    let response;
    try {
      if (blob) {
        // The answer route falls back to a stub without explicit answer_text.
        const result = await service.transcribeInterviewAudio(sessionId, interviewId, blob);
        if (!mountedRef.current) return;
        text = result.transcript?.trim();
        if (!text) throw new Error('No speech detected. Record again or type your answer.');
      }
      const answerPayload = {
        questionId: question.id,
        ...(snapshot.promptKind === 'follow_up' && { isFollowUp: true, probeType: snapshot.probeType }),
        answerText: text,
        audioBlob: blob
      };
      if (held.payload && cameraActiveRef.current) {
        answerPayload.landmarks = held.payload;
      }
      response = await service.submitInterviewAnswer(interviewId, answerPayload);
    } catch (err) {
      submittingRef.current = false;
      if (!mountedRef.current) return;
      if (err?.code === 'INTERVIEW_FINISHED') {
        setTimedOut(true);
        finishInterview();
        return;
      }
      if (endRequestedRef.current) {
        finishInterview();
        return;
      }
      dispatch({ type: 'SUBMIT_FAILED', message: describeApiError(err, 'Your answer could not be submitted.') });
      return;
    }

    submittingRef.current = false;
    if (!mountedRef.current) return;
    heldVisualRef.current = null;
    discard();
    setDraft(question.id, '');

    if (response.action !== 'repeat') {
      const followsUp = response.action === 'follow_up' && snapshot.followUpDepth < MAX_FOLLOW_UPS && Boolean(response.spoken_text);
      dispatch({
        type: 'ANSWERED',
        id: question.id,
        done: !followsUp,
        record: { kind: snapshot.promptKind, prompt: snapshot.prompt, text: response.transcript || text || '(No speech was detected.)' }
      });
    }

    const answerKind = snapshot.promptKind === 'follow_up' ? 'follow_up_answer' : 'answer';
    const entries = [
      makeEntry('candidate', answerKind, response.transcript || text || '(No speech was detected.)', snapshot.index)
    ];
    if (response.ack) entries.push(makeEntry('interviewer', 'ack', response.ack, snapshot.index));
    dispatch({ type: 'DECIDED', entries });

    if (endRequestedRef.current) {
      finishInterview();
      return;
    }

    const flow = ++flowRef.current;
    pauseTimerRef.current = setTimeout(() => {
      pauseTimerRef.current = null;
      if (!mountedRef.current || flow !== flowRef.current || endRequestedRef.current) return;
      routeDecision(response, snapshot);
    }, DECISION_PAUSE_MS);
  };

  // Load questions, synchronize server timing, then restore this tab's progress or start.
  useEffect(() => {
    let active = true;
    timeUpHandledRef.current = false;
    endRequestedRef.current = false;
    finishingRef.current = false;
    dispatch({ type: 'LOAD_START' });
    const timingPromise = !practice && typeof service.getAIInterviewTiming === 'function'
      ? service.getAIInterviewTiming(interviewId).catch(() => null)
      : Promise.resolve(null);

    Promise.all([
      service.getAIInterviewQuestions(sessionId, interviewId),
      timingPromise,
    ])
      .then(([data, timingData]) => {
        if (!active || !mountedRef.current) return;
        const resolvedTiming = !practice
          ? computeServerTiming(timingData) || computeServerTiming(initialTiming)
          : null;
        setServerTiming(resolvedTiming);

        const questions = Array.isArray(data)
          ? [...data].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
          : [];
        if (questions.length === 0) {
          dispatch({ type: 'LOAD_FAILED', message: 'This interview has no questions. Please start a new interview.' });
          return;
        }

        const saved = readProgress(interviewId);
        const validSaved = isValidProgress(saved, interviewId, questions);
        const restore = validSaved ? {
          index: saved.index,
          followUpDepth: saved.followUpDepth,
          prompt: saved.prompt,
          promptKind: saved.promptKind,
          probeType: saved.probeType ?? null,
          transcript: saved.transcript,
          answers: saved.answers,
          done: saved.done,
          followUps: saved.followUps
        } : null;

        if (resolvedTiming?.isExpired || resolvedTiming?.isFinished) {
          timeUpHandledRef.current = true;
          durationRef.current = resolvedTiming.budgetSeconds;
          setTimedOut(!resolvedTiming.isFinished);
          if (restore) {
            nextIdRef.current = saved.transcript.reduce((max, e) => Math.max(max, Number(e.id) || 0), 0) + 1;
            setDrafts(saved.drafts);
            dispatch({ type: 'LOADED', questions, restore });
          } else {
            clearProgress(interviewId);
            nextIdRef.current = 1;
            dispatch({ type: 'LOADED', questions });
          }
          finishInterview();
          return;
        }

        if (restore) {
          nextIdRef.current = saved.transcript.reduce((max, e) => Math.max(max, Number(e.id) || 0), 0) + 1;
          setDrafts(saved.drafts);
          if (saved.done[questions[saved.index].id]) {
            dispatch({ type: 'LOADED', questions, restore: { ...restore, phase: 'reviewing' } });
            return;
          }
          dispatch({ type: 'LOADED', questions, restore });
          // Ask the current prompt again without adding a duplicate bubble.
          askPrompt({ ...restore, depth: saved.followUpDepth, entries: [], spokenText: saved.prompt });
          return;
        }

        clearProgress(interviewId);
        nextIdRef.current = 1;
        dispatch({ type: 'LOADED', questions });
        askMainQuestion(questions, 0);
      })
      .catch((err) => {
        if (!active || !mountedRef.current) return;
        if (err?.code === 'INTERVIEW_FINISHED' || err?.status === 409) {
          clearProgress(interviewId);
          dispatch({ type: 'LOAD_FAILED', code: 'INTERVIEW_FINISHED', message: 'This interview has already finished.' });
          return;
        }
        dispatch({ type: 'LOAD_FAILED', message: describeApiError(err, 'Could not load the interview questions.') });
      });
    return () => { active = false; };
    // askPrompt/askMainQuestion only use refs, dispatch and stable hook functions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, interviewId, reloadKey]);

  // Save progress at stable points (a prompt is being asked or awaiting an answer).
  useEffect(() => {
    if (state.status !== 'ready' || endRequestedRef.current) return;
    if (!['speaking', 'listening', 'reviewing'].includes(state.phase)) return;
    writeProgress(interviewId, {
      v: STORAGE_VERSION,
      interviewId: String(interviewId),
      questionIds: state.questions.map((q) => q.id),
      index: state.index,
      followUpDepth: state.followUpDepth,
      prompt: state.prompt,
      promptKind: state.promptKind,
      probeType: state.probeType,
      transcript: state.transcript,
      answers: state.answers,
      done: state.done,
      followUps: state.followUps,
      drafts,
      savedAt: Date.now()
    });
  }, [interviewId, state.status, state.phase, state.questions, state.index, state.followUpDepth, state.prompt, state.promptKind, state.probeType, state.transcript, state.answers, state.done, state.followUps, drafts]);

  // Keep the newest message in view.
  useEffect(() => {
    const el = transcriptRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [state.transcript.length, state.phase, captionsOn]);

  // ---------------------------------------------------------------------------
  // Handlers
  // ---------------------------------------------------------------------------
  // True while the candidate may still give an answer for the current prompt.
  const canAnswerNow = () =>
    mountedRef.current &&
    stateRef.current.phase === 'listening' &&
    !endRequestedRef.current &&
    !finishingRef.current &&
    !submittingRef.current &&
    !pausedRef.current;

  const handleStartRecording = async () => {
    if (startingRecordingRef.current || stoppingRecordingRef.current || recordingRef.current) return;
    if (!canAnswerNow()) return;
    startingRecordingRef.current = true;
    setRecordError('');
    setRecorderBusy('starting');
    try {
      await startRecording();
    } catch (err) {
      startingRecordingRef.current = false;
      if (!mountedRef.current) return;
      setRecorderBusy(null);
      setRecordError(err?.message || 'Recording could not start. You can type your answer instead.');
      return;
    }
    startingRecordingRef.current = false;
    if (!canAnswerNow()) {
      // Started too late (unmounted, interview ending, or the turn moved on): release it, never submit it.
      if (mountedRef.current) discard();
      if (mountedRef.current) setRecorderBusy(null);
      return;
    }
    // A new recording is a new answer attempt, not a retry of the failed one.
    if (heldVisualRef.current) {
      heldVisualRef.current = null;
      latestVisualSampleRef.current = null;
    }
    setRecorderBusy(null);
  };

  const handleStopAndSubmit = async () => {
    if (stoppingRecordingRef.current || startingRecordingRef.current) return;
    stoppingRecordingRef.current = true;
    setRecorderBusy('stopping');
    let blob;
    try {
      blob = await stopRecording();
    } catch (err) {
      stoppingRecordingRef.current = false;
      if (!mountedRef.current) return;
      setRecorderBusy(null);
      setRecordError(err?.message || 'Recording failed. Please try again or type your answer.');
      return;
    }
    stoppingRecordingRef.current = false;
    if (!mountedRef.current) return;
    setRecorderBusy(null);
    if (!canAnswerNow()) return; // the interview is ending or the turn moved on: discard the recording
    submitAnswer({ blob });
  };

  const handleTypedSubmit = (e) => {
    e.preventDefault();
    if (isRecording || startingRecordingRef.current || stoppingRecordingRef.current || !canAnswerNow()) return;
    // Include words the recognizer has not finalised yet.
    const text = joinWords(typedAnswer, takeInterim()).trim();
    if (!text) return;
    setDraft(currentId, text);
    submitAnswer({ text });
  };

  const handleConfirmEnd = () => {
    setConfirmEnd(false);
    setPaused(false);
    endRequestedRef.current = true;
    silenceMedia();
    if (submittingRef.current) {
      setEndPending(true); // finishInterview runs when the answer request settles
      return;
    }
    finishInterview();
  };

  const handleExit = () => {
    endRequestedRef.current = true;
    silenceMedia();
    clearProgress(interviewId);
    if (onExit) onExit();
  };

  const handleDone = () => {
    clearProgress(interviewId);
    if (onFinished) onFinished(state.finishResult);
  };

  // At 00:00 the answer in progress is sent first (unless paused), then the interview ends.
  const handleTimeUp = async () => {
    if (endRequestedRef.current || finishingRef.current || timeUpHandledRef.current) return;
    timeUpHandledRef.current = true;
    setTimedOut(true);
    if (pausedRef.current) {
      handleConfirmEnd();
      return;
    }
    const current = stateRef.current;
    const text = joinWords(draftsRef.current[current.questions[current.index]?.id] || '', takeInterim()).trim();
    if (current.phase === 'listening' && (recordingRef.current || hasRecording)) await handleStopAndSubmit();
    else if (current.phase === 'listening' && text) submitAnswer({ text });
    if (mountedRef.current && !endRequestedRef.current) handleConfirmEnd();
  };

  const budgetSeconds = !practice ? (serverTiming?.budgetSeconds ?? INTERVIEW_DURATION_SECONDS) : INTERVIEW_DURATION_SECONDS;
  const secondsLeft = useCountdown({
    storageKey: timerKey(interviewId),
    running: state.status === 'ready' && state.phase !== 'finished' && !endPending && (!practice || !paused),
    allowPause: practice,
    serverDeadlineMs: !practice ? serverTiming?.deadlineMs ?? null : null,
    durationSeconds: budgetSeconds,
    onExpire: handleTimeUp
  });
  durationRef.current = !practice && serverTiming?.isFinished && serverTiming.elapsedSeconds !== null
    ? serverTiming.elapsedSeconds
    : !practice && serverTiming?.isExpired
      ? budgetSeconds
      : Math.max(0, Math.min(budgetSeconds, budgetSeconds - secondsLeft));

  const pauseInterview = () => {
    flowRef.current += 1;
    if (pauseTimerRef.current) {
      clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    cancel();
    setPaused(true);
  };

  const resumeInterview = () => {
    setPaused(false);
    setBlockedPrompt(null);
    if (stateRef.current.phase === 'speaking') playPrompt(stateRef.current.prompt, ++flowRef.current);
  };

  const goToQuestion = (index) => {
    const { questions, done, followUps } = stateRef.current;
    if (index < 0 || index >= questions.length || endRequestedRef.current || submittingRef.current) return;
    flowRef.current += 1;
    cancel();
    discard();
    setBlockedPrompt(null);
    setRecordError('');
    heldVisualRef.current = null;
    latestVisualSampleRef.current = null;
    const id = questions[index].id;
    if (done[id]) {
      dispatch({ type: 'VIEW', index });
      return;
    }
    const pending = followUps[id];
    if (pending) {
      askPrompt({ index, depth: pending.depth, prompt: pending.prompt, promptKind: 'follow_up', probeType: pending.probeType, entries: [] });
      return;
    }
    askMainQuestion(questions, index);
  };

  const toggleMic = () => {
    setMicOn(!micOn);
    writePref(MIC_PREF_KEY, micOn ? 'off' : 'on');
    setRecordError('');
  };

  const changeLanguage = (lang) => {
    setSpeechLang(lang);
    writePref(LANG_PREF_KEY, lang);
  };

  const handleLeave = () => {
    flowRef.current += 1;
    cancel();
    onExit?.(); // progress and time left stay saved for this tab
  };

  // ---------------------------------------------------------------------------
  // Loading / fatal error
  // ---------------------------------------------------------------------------
  const pageClass = 'min-h-screen bg-gradient-to-br from-violet-50 via-white to-cyan-50 text-slate-900 dark:from-[#0a0d14] dark:via-[#0d111d] dark:to-[#0a0d14] dark:text-slate-100';

  if (state.status === 'loading' || state.status === 'error') {
    return (
      <div className={`${pageClass} grid place-items-center p-4`}>
        {state.status === 'loading' ? (
          <div className="flex flex-col items-center gap-3" role="status">
            <Loader2 className="h-10 w-10 animate-spin text-violet-500" />
            <p className="text-sm text-slate-500 dark:text-slate-400">Loading interview questions…</p>
          </div>
        ) : (
          <div className="w-full max-w-lg space-y-4 rounded-3xl border border-violet-100 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className={errorBannerClass} role="alert">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{state.loadError}</span>
            </div>
            <div className="flex flex-wrap justify-end gap-3">
              <button type="button" onClick={handleExit} className={secondaryButtonClass}>Back to dashboard</button>
              {state.loadErrorCode === 'INTERVIEW_FINISHED' && !practice && onViewReport ? (
                <button type="button" onClick={onViewReport} className={primaryButtonClass}>
                  View Full Report
                </button>
              ) : (
                <>
                  {onPractice && (
                    <button type="button" onClick={onPractice} className={secondaryButtonClass}>Practise with sample questions</button>
                  )}
                  <button type="button" onClick={() => setReloadKey((k) => k + 1)} className={primaryButtonClass}>
                    <RefreshCw className="h-4 w-4" /> Retry
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Finished
  // ---------------------------------------------------------------------------
  const total = state.questions.length;
  const answeredIds = Object.keys(state.answers);
  const submittedCount = answeredIds.reduce((sum, id) => sum + state.answers[id].length, 0);

  if (state.phase === 'finished') {
    return (
      <div className={pageClass}>
        {state.finishStatus === 'done' ? (
          <CompletionSummary
            result={state.finishResult}
            durationSeconds={durationRef.current}
            total={total}
            attempted={answeredIds.length}
            submitted={submittedCount}
            timedOut={timedOut}
            practice={practice}
            onViewReport={onViewReport}
            onRetake={onRetake || handleDone}
            onDashboard={handleDone}
          />
        ) : (
          <div className="mx-auto w-[94%] max-w-lg space-y-4 py-16">
            {state.finishStatus === 'pending' ? (
              <div className="flex flex-col items-center gap-3 text-sm" role="status">
                <Loader2 className="h-10 w-10 animate-spin text-violet-500" />
                <span>{timedOut ? 'Time is up. ' : ''}Finishing your interview and generating your report…</span>
              </div>
            ) : (
              <>
                <div className={errorBannerClass} role="alert">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{state.finishError}</span>
                </div>
                <div className="flex flex-wrap justify-end gap-3">
                  <button type="button" onClick={handleExit} className={secondaryButtonClass}>
                    <LogOut className="h-4 w-4" /> Leave without finishing
                  </button>
                  <button type="button" onClick={finishInterview} className={primaryButtonClass}>
                    <RefreshCw className="h-4 w-4" /> Retry finishing
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Workspace
  // ---------------------------------------------------------------------------
  const phaseInfo = PHASE_INFO[state.phase];
  const mood = paused ? 'idle' : phaseInfo.mood;
  const isFollowUpPrompt = state.promptKind === 'follow_up';
  const shownRecordError = recorderError || recordError;
  const doneCount = Object.keys(state.done).length;
  const progressPct = total ? Math.round((doneCount / total) * 100) : 0;
  const busy = state.phase === 'processing' || state.phase === 'follow_up_or_next' || endPending;
  const recorderActive = isRecording || hasRecording || Boolean(recorderBusy);
  const navLocked = busy || paused || recorderActive;
  const unsentDrafts = Object.values(drafts).filter((text) => text.trim()).length;
  const micBlocked = micOn && speech.error?.kind === 'denied';
  const speechError = micOn && speech.status === 'error';
  const hearing = speech.status === 'listening' && (speech.soundHeard || Boolean(speech.interim));
  const micLabel = isRecording ? 'Recording'
    : !micOn ? 'Microphone off'
    : micBlocked ? 'Mic blocked'
    : speechError ? 'Recognition error'
    : !speech.isSupported ? 'No speech recognition'
    : state.phase === 'processing' ? 'Processing…'
    : speech.status === 'starting' ? 'Starting mic…'
    : speech.status !== 'listening' ? 'Microphone on'
    : justRecognized ? 'Speech recognized'
    : hearing ? 'Hearing you…'
    : 'Listening…';
  const micHealthy = micOn && !speechError;
  const lowTime = secondsLeft <= 5 * 60;

  return (
    <div className={`${pageClass} flex flex-col lg:h-screen lg:overflow-y-auto`}>
      <header className="border-b border-violet-100 bg-white/80 backdrop-blur dark:border-slate-800 dark:bg-slate-900/80">
        <div className="mx-auto flex w-[95%] max-w-[1840px] flex-wrap items-center justify-between gap-3 py-2">
          <div className="flex items-center gap-3">
            {onExit && (
              <button type="button" onClick={handleLeave} aria-label="Leave the interview for now" title={practice ? 'Leave for now. Your progress and time left are kept.' : 'Leave for now. Your progress is kept while the 30-minute interview timer continues running.'} className="rounded-xl border border-violet-100 p-2 transition hover:bg-violet-50 dark:border-slate-700 dark:hover:bg-slate-800">
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <div>
              <h1 className="text-lg font-extrabold leading-tight tracking-tight">AI Interview</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {practice ? 'Practice mode: sample questions, nothing is evaluated' : 'Mock interview with the AI interviewer'}
              </p>
            </div>
          </div>

          <div className="order-last w-full md:order-none md:w-72">
            <div className="flex justify-between text-xs font-semibold">
              <span>Question {state.index + 1} of {total}</span>
              <span className="text-slate-500 dark:text-slate-400">{doneCount} answered</span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-violet-100 dark:bg-slate-800" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPct} aria-label="Interview progress">
              <div className="h-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-all duration-500" style={{ width: `${progressPct}%` }} />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 ${lowTime ? 'border-rose-300 bg-rose-50 text-rose-600 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300' : 'border-violet-200 bg-violet-50 text-violet-700 dark:border-slate-700 dark:bg-slate-800 dark:text-violet-200'}`}>
              <Clock className="h-5 w-5" />
              <span role="timer" aria-label="Time left" className="text-2xl font-extrabold tabular-nums">{formatClock(secondsLeft)}</span>
            </div>
            <button type="button" onClick={paused ? resumeInterview : pauseInterview} disabled={!paused && (busy || recorderActive)} title={recorderActive ? 'Send or discard your recording before pausing' : undefined} className={secondaryButtonClass}>
              {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              {paused ? 'Resume' : 'Pause'}
            </button>
            <button type="button" onClick={toggleTheme} aria-label={`Switch to ${isDark ? 'light' : 'dark'} theme`} className="rounded-xl border border-violet-100 p-2.5 transition hover:bg-violet-50 dark:border-slate-700 dark:hover:bg-slate-800">
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-[95%] max-w-[1840px] flex-1 flex-col gap-3 py-3 lg:min-h-[38rem]">
        {state.restored && (
          <p className="rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs text-cyan-900 dark:border-cyan-800 dark:bg-cyan-950/40 dark:text-cyan-200">
            Your progress was restored from this browser tab.
          </p>
        )}

        <div className="relative grid flex-1 gap-4 lg:min-h-0 lg:grid-cols-2">
          {/* Interviewer */}
          <section aria-label="AI interviewer" className={`${panelClass} bg-gradient-to-b from-violet-200 via-indigo-100 to-white dark:from-indigo-950 dark:via-slate-900 dark:to-slate-900`}>
            <div className="flex items-center justify-between gap-2 p-3">
              <span className="rounded-lg bg-white/80 px-3 py-1 text-sm font-bold text-slate-800 shadow-sm dark:bg-slate-800 dark:text-slate-100">Nova · AI interviewer</span>
              <span className="flex items-center gap-1.5 rounded-lg bg-white/80 px-3 py-1 text-xs font-semibold text-violet-700 shadow-sm dark:bg-slate-800 dark:text-violet-200" aria-live="polite">
                {mood === 'speaking' ? <Volume2 className="h-3.5 w-3.5" /> : mood === 'listening' ? <Activity className="h-3.5 w-3.5 animate-pulse" /> : mood === 'thinking' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                {paused ? 'Paused' : phaseInfo.label}
              </span>
            </div>

            {captionsOn ? (
              <div ref={transcriptRef} role="log" aria-label="Interview transcript" className="mx-3 min-h-[9rem] flex-1 basis-0 space-y-2 overflow-y-auto rounded-2xl bg-white/80 p-3 dark:bg-slate-950/60">
                {state.transcript.map((entry) => (
                  <p key={entry.id} className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${entry.role === 'candidate' ? 'ml-auto bg-violet-600 text-white' : 'bg-violet-50 dark:bg-slate-800'}`}>
                    <span className="block text-[10px] font-bold uppercase tracking-wide opacity-70">
                      {entry.role === 'candidate' ? 'You' : entry.kind === 'follow_up' ? 'Follow-up' : 'Nova'}
                    </span>
                    {entry.text}
                  </p>
                ))}
              </div>
            ) : (
              <div className="min-h-[9rem] flex-1 basis-0 px-4">
                <InterviewerAvatar mood={mood} />
              </div>
            )}

            <div className="m-3 rounded-2xl border border-violet-100 bg-white p-4 shadow-lg dark:border-slate-700 dark:bg-slate-800">
              <p className="text-xs font-bold uppercase tracking-wide text-violet-600 dark:text-violet-300">
                {isFollowUpPrompt ? `Follow-up ${state.followUpDepth} of ${MAX_FOLLOW_UPS}` : `Question ${state.index + 1}`}
              </p>
              <p className="mt-1 text-lg font-semibold leading-snug xl:text-xl">{state.prompt}</p>
              {!isSupported && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Voice unavailable. Read the question here to continue.</p>}
              {blockedPrompt && !paused && (
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button type="button" className={primaryButtonClass} onClick={() => playPrompt(blockedPrompt.text, blockedPrompt.flow)}>
                    Start interview
                  </button>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Your browser needs a click before it can speak.</span>
                </div>
              )}
            </div>
          </section>

          {/* Candidate */}
          <section aria-label="Your video" className={`${panelClass} bg-slate-900 ${isRecording ? 'ring-4 ring-rose-500' : ''}`}>
            <PermissionsPanel
              ref={cameraControlRef}
              preview
              initiallyEnabled={camera}
              videoRef={cameraVideoRef}
              onCameraStream={handleCameraStream}
              onCameraDisabled={handleCameraDisabled}
              onStatusChange={setCameraStatus}
            />
            <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-center justify-between gap-2 p-3 text-xs font-semibold text-white">
              <span className="rounded-lg bg-black/55 px-3 py-1 text-sm font-bold">You</span>
              <span className="flex gap-2">
                <span className="flex items-center gap-1.5 rounded-lg bg-black/55 px-3 py-1">
                  {cameraStatus.enabled ? <Video className="h-3.5 w-3.5 text-emerald-400" /> : <VideoOff className="h-3.5 w-3.5 text-slate-300" />}
                  {cameraStatus.enabled ? 'Camera live' : 'No video'}
                </span>
                <span data-testid="mic-state" className={`flex items-center gap-1.5 rounded-lg px-3 py-1 ${isRecording ? 'bg-rose-600' : hearing || justRecognized ? 'bg-emerald-600' : 'bg-black/55'}`} aria-live="polite">
                  {isRecording || micHealthy ? <Mic className={`h-3.5 w-3.5 ${isRecording || speech.status === 'listening' ? 'animate-pulse' : ''}`} /> : <MicOff className="h-3.5 w-3.5 text-rose-400" />}
                  {micLabel}
                </span>
              </span>
            </div>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 space-y-1 p-3 text-xs text-white">
              {!camera && cameraStatus.enabled && (
                <p className="w-fit rounded-lg bg-black/60 px-3 py-1">
                  {practice ? 'Preview only in practice mode.' : 'Camera was not opted in at setup, so it is preview only and is not scored.'}
                </p>
              )}
              {cameraActive && (
                <p className="w-fit rounded-lg bg-black/60 px-3 py-1">
                  {isAnswering
                    ? landmarkMetrics?.detectorFailed
                      ? 'Landmark tracking unavailable • Audio-only mode continues'
                      : landmarksReady
                        ? landmarkMetrics?.faceDetected
                          ? `Tracking active (numerical only) • Eye contact ${landmarkMetrics.eyeContactPct}%${
                              typeof landmarkMetrics.postureStability === 'number' ? ` • Posture ${landmarkMetrics.postureStability}%` : ''
                            }${
                              typeof landmarkMetrics.gestureFrequency === 'number' ? ` • Gestures ${landmarkMetrics.gestureFrequency}/min` : ''
                            }`
                          : 'Tracking active (numerical only) • Looking for face…'
                        : 'Preparing browser landmark tracking…'
                    : 'Tracking paused until your turn to answer'}
                  {landmarksError ? ` (${landmarksError})` : ''}
                </p>
              )}
            </div>
          </section>

          {paused && (
            <div className="absolute inset-0 z-10 grid place-items-center rounded-3xl bg-slate-900/70 backdrop-blur-sm">
              <div className="text-center text-white">
                <p className="text-2xl font-extrabold">Interview paused</p>
                <p className="mt-1 text-sm text-slate-300">
                  {practice
                    ? `The timer is stopped at ${formatClock(secondsLeft)}.`
                    : `Audio and inputs are paused; the server timer keeps running (${formatClock(secondsLeft)} left).`}
                </p>
                <button type="button" onClick={resumeInterview} className={`${primaryButtonClass} mx-auto mt-4`}>
                  <Play className="h-4 w-4" /> Resume interview
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Answer area */}
        <div className="rounded-2xl border border-violet-100 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {state.phase === 'listening' && (
            <div className="space-y-2">
              {state.answerError && (
                <div className={errorBannerClass} role="alert">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{state.answerError}</span>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <span className={`font-bold ${speechError ? 'text-rose-600 dark:text-rose-400' : micOn ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`} aria-live="polite">
                  {micLabel}
                </span>
                <span aria-hidden="true" className="h-2 w-28 overflow-hidden rounded-full bg-violet-100 dark:bg-slate-800">
                  <span ref={speech.levelRef} className="block h-full w-0 bg-emerald-500" />
                </span>
                <span className="min-w-0 flex-1 text-slate-500 dark:text-slate-400">
                  {!speech.isSupported
                    ? `Live speech recognition is not available in this browser. Type your answer${practice ? '.' : ' or use Record answer.'}`
                    : !micOn
                      ? 'Press Mic Off below to answer by voice. Your browser’s speech service converts it to text.'
                      : speech.silent && speech.status === 'listening'
                        ? speech.soundHeard ? 'Sound is coming in but no words were recognized. Speak clearly, or check the language.' : 'No speech detected. Check that the right microphone is selected and speak closer to it.'
                        : 'Your words appear in the box below. Press Submit answer when you are done.'}
                </span>
                <label className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                  Language
                  <select value={speechLang} onChange={(e) => changeLanguage(e.target.value)} className="rounded-lg border border-violet-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800">
                    {!SPEECH_LANGS.some(([code]) => code === speechLang) && <option value={speechLang}>{speechLang}</option>}
                    {SPEECH_LANGS.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
                  </select>
                </label>
              </div>
              {micOn && speech.error && (
                <div className={errorBannerClass} role="alert">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="flex-1">{speech.error.message}</span>
                  {speech.status === 'error' && <button type="button" onClick={speech.retry} className="font-bold underline">Try again</button>}
                </div>
              )}
              <form onSubmit={handleTypedSubmit} className="flex flex-col gap-2 md:flex-row md:items-stretch">
                <label htmlFor="interview-typed-answer" className="sr-only">Or type your answer</label>
                <textarea
                  id="interview-typed-answer"
                  value={typedAnswer}
                  onChange={(e) => setDraft(currentId, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handleTypedSubmit(e);
                  }}
                  rows={2}
                  disabled={paused || isRecording || Boolean(recorderBusy)}
                  placeholder={isFollowUpPrompt ? 'Answer the follow-up question… (Ctrl + Enter to submit)' : 'Type your answer here… (Ctrl + Enter to submit)'}
                  className="min-w-0 flex-1 resize-y rounded-xl border border-violet-200 bg-white px-3 py-2 text-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
                />
                <div className="flex flex-wrap items-center gap-2">
                  {!practice && (!isRecording && !hasRecording ? (
                    <button type="button" onClick={handleStartRecording} disabled={paused || recorderBusy !== null} className={secondaryButtonClass}>
                      {recorderBusy === 'starting' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}
                      <span>Record answer</span>
                    </button>
                  ) : (
                    <button type="button" onClick={handleStopAndSubmit} disabled={recorderBusy !== null} className="flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-rose-500 disabled:opacity-60">
                      {recorderBusy === 'stopping' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Square className="h-4 w-4" />}
                      <span>{isRecording ? 'Finish answer' : 'Send recording'}</span>
                    </button>
                  ))}
                  {hasRecording && !isRecording && (
                    <button type="button" disabled={Boolean(recorderBusy)} className={secondaryButtonClass} onClick={discard}>Discard recording</button>
                  )}
                  <button type="submit" disabled={paused || !(typedAnswer.trim() || speech.interim.trim()) || isRecording || Boolean(recorderBusy)} className={primaryButtonClass}>
                    <Send className="h-4 w-4" />
                    <span>Submit answer</span>
                  </button>
                </div>
              </form>
              {speech.interim && (
                <p data-testid="interim" className="text-sm italic text-slate-500 dark:text-slate-400">Hearing: {speech.interim}</p>
              )}
              {shownRecordError && (
                <p className="flex items-start gap-1.5 text-xs text-rose-600 dark:text-rose-400" role="alert">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{shownRecordError}</span>
                </p>
              )}
            </div>
          )}

          {state.phase === 'reviewing' && (
            <div className="max-h-32 space-y-2 overflow-y-auto">
              <p className="flex items-center gap-1.5 text-sm font-bold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" /> Answer submitted
              </p>
              {(state.answers[currentId] || []).map((record, i) => (
                <div key={i} className="rounded-xl bg-violet-50 px-3 py-2 text-sm dark:bg-slate-800">
                  {record.kind === 'follow_up' && <p className="text-xs font-semibold text-violet-600 dark:text-violet-300">{record.prompt}</p>}
                  <p className="whitespace-pre-wrap break-words">{record.text}</p>
                </div>
              ))}
              {doneCount === total && (
                <button type="button" onClick={() => setConfirmEnd(true)} className={primaryButtonClass}>Finish interview</button>
              )}
            </div>
          )}

          {(state.phase === 'speaking' || state.phase === 'processing' || state.phase === 'follow_up_or_next') && (
            <p className="flex items-center gap-2 py-3 text-sm text-slate-500 dark:text-slate-400" role="status">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Volume2 className="h-4 w-4" />}
              {endPending ? 'Ending the interview once your answer is saved…' : busy ? 'Saving your answer…' : 'Listen to the interviewer. You can answer when they finish.'}
            </p>
          )}
        </div>

        {/* Control bar */}
        <div className="flex flex-wrap items-center justify-center gap-2 lg:justify-between">
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={toggleMic} disabled={recorderActive} aria-pressed={micOn} aria-label={micOn ? 'Turn microphone off' : 'Turn microphone on'} className={iconButtonClass}>
              {micOn ? <Mic className="h-5 w-5 text-violet-600 dark:text-violet-300" /> : <MicOff className="h-5 w-5 text-rose-500" />}
              {micOn ? 'Mic On' : 'Mic Off'}
            </button>
            <button type="button" onClick={() => (cameraStatus.enabled ? cameraControlRef.current?.disable() : cameraControlRef.current?.enable())} disabled={cameraStatus.loading} aria-pressed={cameraStatus.enabled} aria-label={cameraStatus.enabled ? 'Turn camera off' : 'Allow camera'} className={iconButtonClass}>
              {cameraStatus.enabled ? <Video className="h-5 w-5 text-violet-600 dark:text-violet-300" /> : <VideoOff className="h-5 w-5 text-rose-500" />}
              {cameraStatus.enabled ? 'Camera On' : 'Camera Off'}
            </button>
            <button type="button" onClick={() => setCaptionsOn((v) => !v)} aria-pressed={captionsOn} title="Show the conversation so far" className={iconButtonClass}>
              <MessageSquare className={`h-5 w-5 ${captionsOn ? 'text-violet-600 dark:text-violet-300' : 'text-slate-400'}`} />
              {captionsOn ? 'Captions On' : 'Captions Off'}
            </button>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => goToQuestion(state.index - 1)} disabled={navLocked || state.index === 0} className={secondaryButtonClass}>
              <ChevronLeft className="h-4 w-4" /> Previous Question
            </button>
            <button type="button" onClick={() => goToQuestion(state.index + 1)} disabled={navLocked || state.index >= total - 1} className={secondaryButtonClass}>
              Next Question <ChevronRight className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setConfirmEnd(true)} disabled={confirmEnd || endPending} className="flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2 text-sm font-bold text-white shadow-md shadow-rose-500/25 transition hover:bg-rose-500 disabled:opacity-60">
              <PhoneOff className="h-4 w-4" /> End Interview
            </button>
          </div>
        </div>
      </main>

      {confirmEnd && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900" role="alertdialog" aria-modal="true" aria-label="Confirm ending the interview">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-rose-500" />
              <div>
                <p className="text-lg font-bold">End the interview now?</p>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Questions you have not answered will not be scored. Your report is generated from the answers you have already submitted.
                </p>
                {unsentDrafts > 0 && (
                  <p className="mt-2 text-sm font-semibold text-rose-600 dark:text-rose-400">
                    {unsentDrafts} typed {unsentDrafts === 1 ? 'answer has' : 'answers have'} not been submitted and will be lost.
                  </p>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setConfirmEnd(false)} className={secondaryButtonClass} autoFocus>Keep going</button>
              <button type="button" onClick={handleConfirmEnd} className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-rose-500">End interview</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
