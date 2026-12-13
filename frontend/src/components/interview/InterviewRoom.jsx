import React, { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import PermissionsPanel from './PermissionsPanel';
import { api } from '../../services/api';
import { useTheme } from '../../context/ThemeContext';
import { useSpeechSynthesis, useAudioRecorder } from '../../hooks/interview';
import { useLandmarks } from '../../hooks/useLandmarks';
import {
  Mic,
  Square,
  Send,
  Volume2,
  Loader2,
  Flag,
  RefreshCw,
  Bot,
  User,
  CornerDownRight,
  Keyboard,
  LogOut,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Repeat
} from 'lucide-react';

const MAX_FOLLOW_UPS = 2;        // per main question; the backend does not enforce a limit
const DECISION_PAUSE_MS = 600;   // how long the follow_up_or_next step stays visible
const STORAGE_PREFIX = 'prep_pilot_interview_room_';
const STORAGE_VERSION = 1;

// ---------------------------------------------------------------------------
// sessionStorage progress (this browser tab only; the backend cannot report progress)
// ---------------------------------------------------------------------------
const storageKey = (interviewId) => `${STORAGE_PREFIX}${interviewId}`;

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
// Loading and fatal load errors are tracked separately in `status`.
// ---------------------------------------------------------------------------
const initialState = {
  status: 'loading',        // loading | error | ready
  loadError: '',
  questions: [],
  phase: 'speaking',        // speaking | listening | processing | follow_up_or_next | finished
  index: 0,                 // current main question
  followUpDepth: 0,         // follow-ups asked for the current main question
  prompt: '',               // what the interviewer is currently asking
  promptKind: 'question',   // question | follow_up
  probeType: null,
  transcript: [],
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
      return { ...state, status: 'error', loadError: action.message };
    case 'LOADED':
      return { ...state, status: 'ready', questions: action.questions, ...(action.restore || {}), restored: Boolean(action.restore) };
    case 'ASK':
      return {
        ...state,
        phase: 'speaking',
        index: action.index,
        followUpDepth: action.depth,
        prompt: action.prompt,
        promptKind: action.promptKind,
        probeType: action.probeType ?? null,
        transcript: action.entries.length ? [...state.transcript, ...action.entries] : state.transcript,
        answerError: ''
      };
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
  speaking: { label: 'Interviewer is speaking…', icon: Volume2, tone: 'purple' },
  listening: { label: 'Your turn: record or type your answer', icon: Mic, tone: 'emerald' },
  processing: { label: 'Evaluating your answer…', icon: Loader2, tone: 'cyan', spin: true },
  follow_up_or_next: { label: 'Preparing the next prompt…', icon: Loader2, tone: 'cyan', spin: true },
  finished: { label: 'Interview complete', icon: CheckCircle2, tone: 'emerald' }
};

const TONE_CLASSES = {
  purple: 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/30',
  emerald: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  cyan: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/30'
};

export default function InterviewRoom({ sessionId, interviewId, camera, onFinished, onExit }) {
  const { isDark } = useTheme();
  const [blockedPrompt, setBlockedPrompt] = useState(null);
  const { speak, cancel, isSupported } = useSpeechSynthesis();
  const {
    start: startRecording,
    stop: stopRecording,
    isRecording, hasRecording, discard,
    error: recorderError
  } = useAudioRecorder();

  const [state, dispatch] = useReducer(reducer, initialState);
  const [typedAnswer, setTypedAnswer] = useState('');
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
  const startingRecordingRef = useRef(false); // a start() call (e.g. permission prompt) is pending
  const stoppingRecordingRef = useRef(false); // a stop() call is pending
  const pauseTimerRef = useRef(null);
  const nextIdRef = useRef(1);
  const transcriptRef = useRef(null);
  const cameraVideoRef = useRef(null);
  const [cameraActive, setCameraActive] = useState(false);
  const cameraActiveRef = useRef(false);
  const latestVisualSampleRef = useRef(null);
  // Snapshot frozen at the first submit of an answer and reused by retries: { payload } or null.
  const heldVisualRef = useRef(null);

  const {
    landmarks,
    metrics: landmarkMetrics,
    isReady: landmarksReady,
    error: landmarksError,
    startDetection,
    stopDetection,
  } = useLandmarks(cameraVideoRef);

  const isAnswering =
    state.status === 'ready' &&
    state.phase === 'listening' &&
    !endPending &&
    state.finishStatus === 'idle';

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
    if (!cameraActive || !isAnswering) {
      latestVisualSampleRef.current = null;
    }
  }, [cameraActive, isAnswering]);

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
    return askPrompt({
      index,
      depth: 0,
      prompt: question.question_text,
      promptKind: 'question',
      probeType: null,
      entries: [makeEntry('interviewer', 'question', question.question_text, index, { questionType: question.type })],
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
    dispatch({ type: 'FINISH_START' });
    try {
      const result = await api.finishAIInterview(interviewId);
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
    const nextIndex = index + 1;
    if (nextIndex >= questions.length) {
      finishInterview();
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
      endRequestedRef.current
    ) return;

    const question = snapshot.questions[snapshot.index];
    if (!heldVisualRef.current) {
      heldVisualRef.current = { payload: latestVisualSampleRef.current?.payload ?? null };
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
        const result = await api.transcribeInterviewAudio(sessionId, interviewId, blob);
        if (!mountedRef.current) return;
        text = result.transcript?.trim();
        if (!text) throw new Error('No speech detected. Record again or type your answer.');
      }
      const answerPayload = {
        questionId: question.id,
        answerText: text,
        audioBlob: blob
      };
      if (held.payload && cameraActiveRef.current) {
        answerPayload.landmarks = held.payload;
      }
      response = await api.submitInterviewAnswer(interviewId, answerPayload);
    } catch (err) {
      submittingRef.current = false;
      if (!mountedRef.current) return;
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
    setTypedAnswer('');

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

  // Load questions, then restore this tab's progress or start from the first question.
  useEffect(() => {
    let active = true;
    dispatch({ type: 'LOAD_START' });
    api.getAIInterviewQuestions(sessionId, interviewId)
      .then((data) => {
        if (!active || !mountedRef.current) return;
        const questions = Array.isArray(data)
          ? [...data].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
          : [];
        if (questions.length === 0) {
          dispatch({ type: 'LOAD_FAILED', message: 'This interview has no questions. Please start a new interview.' });
          return;
        }

        const saved = readProgress(interviewId);
        if (isValidProgress(saved, interviewId, questions)) {
          nextIdRef.current = saved.transcript.reduce((max, e) => Math.max(max, Number(e.id) || 0), 0) + 1;
          const restore = {
            index: saved.index,
            followUpDepth: saved.followUpDepth,
            prompt: saved.prompt,
            promptKind: saved.promptKind,
            probeType: saved.probeType ?? null,
            transcript: saved.transcript
          };
          dispatch({ type: 'LOADED', questions, restore });
          // Ask the current prompt again without adding a duplicate bubble.
          askPrompt({ ...restore, depth: saved.followUpDepth, entries: [], spokenText: saved.prompt });
          return;
        }

        if (saved) clearProgress(interviewId);
        nextIdRef.current = 1;
        dispatch({ type: 'LOADED', questions });
        askMainQuestion(questions, 0);
      })
      .catch((err) => {
        if (!active || !mountedRef.current) return;
        dispatch({ type: 'LOAD_FAILED', message: describeApiError(err, 'Could not load the interview questions.') });
      });
    return () => { active = false; };
    // askPrompt/askMainQuestion only use refs, dispatch and stable hook functions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, interviewId, reloadKey]);

  // Save progress at stable points (a prompt is being asked or awaiting an answer).
  useEffect(() => {
    if (state.status !== 'ready' || endRequestedRef.current) return;
    if (state.phase !== 'speaking' && state.phase !== 'listening') return;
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
      savedAt: Date.now()
    });
  }, [interviewId, state.status, state.phase, state.questions, state.index, state.followUpDepth, state.prompt, state.promptKind, state.probeType, state.transcript]);

  // Keep the newest message in view.
  useEffect(() => {
    const el = transcriptRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [state.transcript.length, state.phase]);

  // ---------------------------------------------------------------------------
  // Handlers
  // ---------------------------------------------------------------------------
  // True while the candidate may still give an answer for the current prompt.
  const canAnswerNow = () =>
    mountedRef.current &&
    stateRef.current.phase === 'listening' &&
    !endRequestedRef.current &&
    !finishingRef.current &&
    !submittingRef.current;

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
    const text = typedAnswer.trim();
    if (!text || isRecording || startingRecordingRef.current || stoppingRecordingRef.current) return;
    submitAnswer({ text });
  };

  const handleConfirmEnd = () => {
    setConfirmEnd(false);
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

  // ---------------------------------------------------------------------------
  // Styling helpers (same conventions as InterviewSetup / AptitudeQuiz)
  // ---------------------------------------------------------------------------
  const cardClass = `max-w-4xl mx-auto rounded-2xl border shadow-xl p-5 sm:p-8 space-y-5 transition-colors duration-200 ${
    isDark ? 'bg-[#0d111d] border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
  }`;
  const secondaryButtonClass = `px-4 py-2 text-xs font-semibold rounded-xl border transition disabled:opacity-60 disabled:cursor-not-allowed ${
    isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-300 text-slate-700 hover:bg-slate-100'
  }`;
  const primaryButtonClass =
    'px-5 py-2 bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-400 hover:to-indigo-500 text-white text-xs font-bold rounded-xl transition shadow-md shadow-purple-500/20 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed';
  const errorBannerClass =
    'p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-xl text-xs flex items-start gap-2';

  const total = state.questions.length;
  const ended = state.phase === 'finished';

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4 border-slate-200 dark:border-slate-700/50">
      <div className="flex items-center space-x-3.5">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-500 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-purple-500/20">
          <Mic className="w-5 h-5 text-white" />
        </div>
        <div>
          <h2 className="text-xl font-extrabold tracking-tight">AI Interview</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Mock interview with the AI interviewer
          </p>
        </div>
      </div>
      {state.status === 'ready' && !ended && (
        <button
          type="button"
          onClick={() => setConfirmEnd(true)}
          disabled={confirmEnd || endPending}
          className="px-4 py-2 text-xs font-semibold rounded-xl border transition border-rose-300 text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/40 flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <Flag className="w-3.5 h-3.5" />
          <span>End Early</span>
        </button>
      )}
    </div>
  );

  // ---------------------------------------------------------------------------
  // Loading / fatal error
  // ---------------------------------------------------------------------------
  if (state.status === 'loading') {
    return (
      <div className={cardClass}>
        {header}
        <div className="flex flex-col items-center justify-center py-12 gap-3" role="status">
          <div className="animate-spin w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full" />
          <p className="text-xs text-slate-500 dark:text-slate-400">Loading interview questions…</p>
        </div>
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <div className={cardClass}>
        {header}
        <div className={errorBannerClass} role="alert">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{state.loadError}</span>
        </div>
        <div className="flex justify-end gap-3">
          <button type="button" onClick={handleExit} className={secondaryButtonClass}>
            Back to dashboard
          </button>
          <button type="button" onClick={() => setReloadKey((k) => k + 1)} className={primaryButtonClass}>
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Interview
  // ---------------------------------------------------------------------------
  const completed = ended && state.finishStatus === 'done' ? total : state.index;
  const progressPct = total > 0 ? Math.round((completed / total) * 100) : 0;
  const phaseInfo = PHASE_INFO[state.phase];
  const PhaseIcon = phaseInfo.icon;
  const isFollowUpPrompt = state.promptKind === 'follow_up';
  const shownRecordError = recorderError || recordError;

  const renderEntry = (entry) => {
    if (entry.kind === 'ack') {
      return (
        <p key={entry.id} className="text-xs italic text-slate-500 dark:text-slate-400 pl-10">
          {entry.text}
        </p>
      );
    }

    if (entry.role === 'interviewer') {
      const followUp = entry.kind === 'follow_up' || (entry.kind === 'repeat' && entry.isFollowUp);
      const label = followUp
        ? `Follow-up${entry.probeType ? ` · ${entry.probeType.replace(/_/g, ' ')}` : ''}`
        : `Question ${entry.qIndex + 1} of ${total}`;
      return (
        <div key={entry.id} className={`flex items-start gap-2.5 ${followUp ? 'pl-6 sm:pl-10' : ''}`}>
          <div className={`w-7 h-7 shrink-0 rounded-lg flex items-center justify-center ${
            followUp ? 'bg-purple-500/15 text-purple-500' : 'bg-gradient-to-tr from-purple-500 to-indigo-600 text-white'
          }`}>
            {followUp ? <CornerDownRight className="w-3.5 h-3.5" /> : <Bot className="w-4 h-4" />}
          </div>
          <div className={`max-w-[85%] min-w-0 rounded-2xl rounded-tl-sm border px-3.5 py-2.5 space-y-1 ${
            followUp
              ? isDark ? 'bg-slate-900/60 border-purple-800/50 border-l-2 border-l-purple-500' : 'bg-purple-50/60 border-purple-200 border-l-2 border-l-purple-500'
              : isDark ? 'bg-slate-900 border-slate-700' : 'bg-slate-50 border-slate-200'
          }`}>
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-purple-600 dark:text-purple-300">
              <span>{label}</span>
              {entry.kind === 'question' && entry.questionType && (
                <span className="px-1.5 py-0.5 rounded bg-slate-500/10 text-slate-500 dark:text-slate-400 normal-case tracking-normal font-semibold">
                  {entry.questionType}
                </span>
              )}
              {entry.kind === 'repeat' && (
                <span className="px-1.5 py-0.5 rounded bg-slate-500/10 text-slate-500 dark:text-slate-400 normal-case tracking-normal font-semibold flex items-center gap-1">
                  <Repeat className="w-3 h-3" /> Repeated
                </span>
              )}
            </div>
            <p className="text-sm leading-relaxed break-words">{entry.text}</p>
          </div>
        </div>
      );
    }

    const followUpAnswer = entry.kind === 'follow_up_answer';
    return (
      <div key={entry.id} className={`flex items-start justify-end gap-2.5 ${followUpAnswer ? 'pr-6 sm:pr-10' : ''}`}>
        <div className={`max-w-[85%] min-w-0 rounded-2xl rounded-tr-sm px-3.5 py-2.5 space-y-1 ${
          followUpAnswer
            ? isDark ? 'bg-indigo-950/60 border border-indigo-800/60 text-indigo-100' : 'bg-indigo-50 border border-indigo-200 text-indigo-900'
            : 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white'
        }`}>
          <div className={`text-[10px] font-bold uppercase tracking-wide ${followUpAnswer ? 'text-indigo-500 dark:text-indigo-300' : 'text-indigo-100'}`}>
            {followUpAnswer ? 'Your follow-up answer' : 'Your answer'}
          </div>
          <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{entry.text}</p>
        </div>
        <div className="w-7 h-7 shrink-0 rounded-lg flex items-center justify-center bg-indigo-500/15 text-indigo-500">
          <User className="w-4 h-4" />
        </div>
      </div>
    );
  };

  return (
    <div className={cardClass}>
      {header}

      {/* Progress */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-600 dark:text-slate-300">
            Question {Math.min(state.index + 1, total)} of {total}
          </span>
          <div className="flex items-center gap-2">
            {isFollowUpPrompt && !ended && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono border bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/30">
                Follow-up {state.followUpDepth} of {MAX_FOLLOW_UPS}
              </span>
            )}
            <span className="text-slate-500 dark:text-slate-400 font-mono">{progressPct}%</span>
          </div>
        </div>
        <div
          className={`h-2 rounded-full overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressPct}
          aria-label="Interview progress"
        >
          <div
            className="h-full bg-gradient-to-r from-purple-500 to-indigo-600 transition-all duration-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Status */}
      <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold ${TONE_CLASSES[phaseInfo.tone]}`} aria-live="polite">
        <PhaseIcon className={`w-4 h-4 shrink-0 ${phaseInfo.spin ? 'animate-spin' : ''}`} />
        <span>{blockedPrompt && !ended ? 'Click Start interview to enable voice.' : phaseInfo.label}</span>
      </div>

      {state.restored && !ended && (
        <div className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
          isDark ? 'bg-cyan-950/30 border-cyan-800/60 text-cyan-200' : 'bg-cyan-50 border-cyan-200 text-cyan-900'
        }`}>
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Your transcript was restored from this browser tab. The current question is being asked again.
          </span>
        </div>
      )}

      {!ended && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl bg-gradient-to-br from-slate-950 to-indigo-900 text-white p-5">
            <Bot aria-hidden="true" className="w-24 h-24 text-cyan-300" />
            <span className="font-semibold">AI interviewer</span>
          </div>
          <div className="space-y-1.5">
            <PermissionsPanel
              preview
              initiallyEnabled={camera}
              videoRef={cameraVideoRef}
              onCameraStream={handleCameraStream}
              onCameraDisabled={handleCameraDisabled}
            />
            {!camera && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 px-1">
                Camera was not opted in at setup, so it is preview only and is not scored.
              </p>
            )}
            {cameraActive && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 px-1">
                {isAnswering
                  ? landmarkMetrics?.detectorFailed
                    ? 'Landmark tracking unavailable • Audio-only mode continues'
                    : landmarksReady
                      ? landmarkMetrics?.faceDetected
                        ? `Tracking active (numerical only) • Eye contact ${landmarkMetrics.eyeContactPct}%${
                            typeof landmarkMetrics.postureStability === 'number'
                              ? ` • Posture ${landmarkMetrics.postureStability}%`
                              : ''
                          }${
                            typeof landmarkMetrics.gestureFrequency === 'number'
                              ? ` • Gestures ${landmarkMetrics.gestureFrequency}/min`
                              : ''
                          }`
                        : 'Tracking active (numerical only) • Looking for face…'
                      : 'Preparing browser landmark tracking…'
                  : 'Tracking paused until your turn to answer'}
                {landmarksError ? ` (${landmarksError})` : ''}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Transcript */}
      <div
        ref={transcriptRef}
        role="log"
        aria-label="Interview transcript"
        className={`max-h-40 overflow-y-auto rounded-xl border p-3 sm:p-4 space-y-3 ${
          isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50/60 border-slate-200'
        }`}
      >
        {state.transcript.map(renderEntry)}
        {state.phase === 'processing' && (
          <div className="flex justify-end">
            <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Sending your answer…
            </span>
          </div>
        )}
      </div>

      {!ended && blockedPrompt && (
        <button type="button" className={primaryButtonClass}
          onClick={() => playPrompt(blockedPrompt.text, blockedPrompt.flow)}>
          Start interview
        </button>
      )}
      {!ended && !isSupported && <p>Voice unavailable. Follow the captions to continue.</p>}

      {/* End Early confirmation */}
      {confirmEnd && !ended && (
        <div className={`p-4 rounded-xl border space-y-3 ${
          isDark ? 'bg-rose-950/30 border-rose-800/60' : 'bg-rose-50 border-rose-200'
        }`} role="alertdialog" aria-label="Confirm ending the interview">
          <div className="flex items-start gap-2.5 text-xs">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
            <div className="space-y-1">
              <p className="font-bold text-rose-700 dark:text-rose-300">End the interview now?</p>
              <p className="text-slate-600 dark:text-slate-400">
                Questions you have not answered will not be scored. Your report is generated from the answers you have already given.
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setConfirmEnd(false)} className={secondaryButtonClass}>
              Keep going
            </button>
            <button
              type="button"
              onClick={handleConfirmEnd}
              className="px-4 py-2 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-500 text-white transition"
            >
              End interview
            </button>
          </div>
        </div>
      )}

      {/* Phase-specific panel */}
      {state.phase === 'listening' && (
        <div className={`p-4 rounded-xl border space-y-4 ${isDark ? 'bg-slate-900/40 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
          {state.answerError && (
            <div className={errorBannerClass} role="alert">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{state.answerError}</span>
            </div>
          )}

          {/* Audio */}
          <div className="flex flex-wrap items-center gap-3">
            {!isRecording && !hasRecording ? (
              <button
                type="button"
                onClick={handleStartRecording}
                disabled={recorderBusy !== null}
                className={`${secondaryButtonClass} flex items-center gap-2`}
              >
                {recorderBusy === 'starting'
                  ? <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-500" />
                  : <Mic className="w-3.5 h-3.5 text-purple-500" />}
                <span>Record answer</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopAndSubmit}
                disabled={recorderBusy !== null}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-500 text-white transition flex items-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {recorderBusy === 'stopping'
                  ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  : <Square className="w-3.5 h-3.5" />}
                <span>{isRecording ? 'Finish answer' : 'Send recording'}</span>
              </button>
            )}
            {hasRecording && !isRecording && (
              <button type="button" disabled={Boolean(recorderBusy)} className={secondaryButtonClass} onClick={discard}>
                Discard recording
              </button>
            )}
            {recorderBusy === 'starting' && (
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400" aria-live="polite">
                Starting microphone…
              </span>
            )}
            {recorderBusy === 'stopping' && (
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400" aria-live="polite">
                Preparing your recording…
              </span>
            )}
            {isRecording && recorderBusy === null && (
              <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1.5" aria-live="polite">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                Recording…
              </span>
            )}
          </div>
          {shownRecordError && (
            <p className="text-xs text-rose-600 dark:text-rose-400 flex items-start gap-1.5" role="alert">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{shownRecordError}</span>
            </p>
          )}

          {/* Typed answer */}
          <form onSubmit={handleTypedSubmit} className="space-y-2">
            <label htmlFor="interview-typed-answer" className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <Keyboard className="w-3.5 h-3.5" />
              <span>Or type your answer</span>
            </label>
            <textarea
              id="interview-typed-answer"
              value={typedAnswer}
              onChange={(e) => setTypedAnswer(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handleTypedSubmit(e);
              }}
              rows={3}
              disabled={isRecording || Boolean(recorderBusy)}
              placeholder={isFollowUpPrompt ? 'Answer the follow-up question…' : 'Type your answer here…'}
              className={`w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-purple-500 resize-y disabled:opacity-60 ${
                isDark ? 'bg-slate-900 border-slate-700 text-slate-200 placeholder-slate-500' : 'bg-white border-slate-300 text-slate-800 placeholder-slate-400'
              }`}
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500">Ctrl + Enter to submit</span>
              <button type="submit" disabled={!typedAnswer.trim() || isRecording || Boolean(recorderBusy)} className={primaryButtonClass}>
                <Send className="w-3.5 h-3.5" />
                <span>Submit answer</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {state.phase === 'speaking' && !blockedPrompt && (
        <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <Volume2 className="w-3.5 h-3.5" /> Listen to the interviewer. You can answer when they finish.
        </p>
      )}

      {(state.phase === 'processing' || state.phase === 'follow_up_or_next') && (
        <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5" role="status">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          {endPending ? 'Ending the interview once your answer is saved…' : 'Please wait…'}
        </p>
      )}

      {ended && (
        <div className={`p-5 rounded-xl border space-y-4 ${isDark ? 'bg-slate-900/40 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
          {state.finishStatus === 'pending' && (
            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400" role="status">
              <div className="animate-spin w-5 h-5 border-2 border-purple-500 border-t-transparent rounded-full" />
              <span>Finishing your interview and generating your report…</span>
            </div>
          )}

          {state.finishStatus === 'error' && (
            <>
              <div className={errorBannerClass} role="alert">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{state.finishError}</span>
              </div>
              <div className="flex flex-wrap justify-end gap-3">
                <button type="button" onClick={handleExit} className={`${secondaryButtonClass} flex items-center gap-2`}>
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Leave without finishing</span>
                </button>
                <button type="button" onClick={finishInterview} className={primaryButtonClass}>
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry finishing</span>
                </button>
              </div>
            </>
          )}

          {state.finishStatus === 'done' && state.finishResult && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-purple-500 to-indigo-600 text-white flex flex-col items-center justify-center shadow-md shadow-purple-500/20">
                  <span className="text-xl font-extrabold leading-none">
                    {typeof state.finishResult.overall_score === 'number' ? state.finishResult.overall_score.toFixed(1) : '–'}
                  </span>
                  <span className="text-[10px] font-semibold opacity-80">/ 10</span>
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Interview complete
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{state.finishResult.message}</p>
                </div>
              </div>
              <button type="button" onClick={handleDone} className={primaryButtonClass}>
                <span>Back to dashboard</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
