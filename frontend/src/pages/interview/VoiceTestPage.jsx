import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { useAudioRecorder } from '../../hooks/useAudioRecorder';
import { useSpeech } from '../../hooks/useSpeech';
import { useLandmarks } from '../../hooks/useLandmarks';
import PermissionsPanel from '../../components/interview/PermissionsPanel';

const MIN_CLIENT_DURATION_MS = 250;

export default function VoiceTestPage() {
  const { sessionId, loading: authLoading } = useAuth();
  const recorder = useAudioRecorder();
  const speech = useSpeech();
  const videoRef = useRef(null);
  const [cameraStream, setCameraStream] = useState(null);
  const [interviewId, setInterviewId] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [transcriptionMeta, setTranscriptionMeta] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [landmarkData, setLandmarkData] = useState([]);

  const {
    landmarks,
    metrics: landmarkMetrics,
    isReady,
    error: landmarkError,
    startDetection,
    stopDetection,
  } = useLandmarks(videoRef);

  const speechStopRef = useRef(speech.stop);
  const stopDetectionRef = useRef(stopDetection);
  useEffect(() => {
    speechStopRef.current = speech.stop;
    stopDetectionRef.current = stopDetection;
  }, [speech.stop, stopDetection]);

  const currentQuestion = questions[currentQuestionIndex];

  useEffect(() => {
    if (!cameraStream || !videoRef.current) return;

    const video = videoRef.current;
    video.srcObject = cameraStream;

    video.play()
      .then(() => startDetection())
      .catch(() =>
        setMessage('Camera preview could not start. Audio-only mode is still available.')
      );

    return () => {
      stopDetection();
      video.srcObject = null;
    };
  }, [cameraStream, startDetection, stopDetection]);

  useEffect(() => {
    setLandmarkData(Array.isArray(landmarks) ? landmarks : []);
  }, [landmarks]);

  useEffect(() => {
    return () => {
      speechStopRef.current?.();
      stopDetectionRef.current?.();
    };
  }, []);

  const handleStartInterview = async () => {
    if (!sessionId) {
      setMessage('Please log in again. Your session is not available.');
      return;
    }

    setBusy(true);
    setMessage('');
    setTranscript('');
    setTranscriptionMeta(null);

    try {
      const started = await api.startAIInterview(sessionId, Boolean(cameraStream));
      const id = started.interview_id;
      setInterviewId(id);

      const loadedQuestions = await api.getAIInterviewQuestions(sessionId, id);
      const questionList = Array.isArray(loadedQuestions) ? loadedQuestions : [];

      setQuestions(questionList);
      setCurrentQuestionIndex(0);

      if (questionList.length > 0) {
        speech.speak(questionList[0].question_text);
        setMessage('Interview started. Listen to the question and record your answer.');
      } else {
        setMessage('Interview started, but no questions were returned.');
      }
    } catch (error) {
      setMessage(error.message || 'Could not start the interview.');
    } finally {
      setBusy(false);
    }
  };

  const handleStartRecording = async () => {
    speech.stop();
    setMessage('');
    setTranscript('');
    setTranscriptionMeta(null);
    const started = await recorder.startRecording();
    if (!started) {
      setMessage(
        recorder.error?.message ||
          'Microphone permission was not granted or recording could not start.'
      );
    }
  };

  const handleStopAndTranscribe = async () => {
    if (!interviewId || !sessionId) {
      setMessage('Start an interview before uploading an answer.');
      return;
    }

    setBusy(true);
    setMessage('');

    try {
      const startedDurationCheck = recorder.durationMs;
      const blob = await recorder.stopRecording();
      if (!blob || blob.size === 0) {
        throw new Error('No audio recording was captured. Please record again.');
      }
      if (startedDurationCheck > 0 && startedDurationCheck < MIN_CLIENT_DURATION_MS) {
        setMessage('Recording was very short (< 0.25s). Uploading anyway to verify edge-case handling...');
      }

      const result = await api.transcribeInterviewAudio(sessionId, interviewId, blob);
      setTranscript(result.transcript || '');
      setTranscriptionMeta({
        durationSec: result.duration_sec,
        language: result.language,
      });
      setMessage(
        result.transcript
          ? 'Audio transcribed successfully.'
          : recorder.peakLevel < 0.003
            ? 'No microphone signal detected (peak near zero). Check that your microphone is unmuted and selected in Windows/browser settings.'
            : 'No speech detected (silence or very short audio). Try speaking a little louder and longer.'
      );
    } catch (error) {
      setMessage(error.message || 'Audio transcription failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleNextQuestion = () => {
    const nextIndex = currentQuestionIndex + 1;
    if (nextIndex >= questions.length) {
      setMessage('You have reached the last question.');
      return;
    }

    setCurrentQuestionIndex(nextIndex);
    setTranscript('');
    setTranscriptionMeta(null);
    speech.speak(questions[nextIndex].question_text);
    setMessage('Next question is ready.');
  };

  const handleResetTest = () => {
    speech.stop();
    recorder.resetRecording();
    setInterviewId(null);
    setQuestions([]);
    setCurrentQuestionIndex(0);
    setTranscript('');
    setTranscriptionMeta(null);
    setMessage('Voice test reset. You can start a fresh interview test.');
  };

  const handleCameraStream = (stream) => {
    setCameraStream(stream);
    setMessage('Camera enabled. Audio recording remains separate.');
  };

  const handleCameraDisabled = () => {
    setCameraStream(null);
    setLandmarkData([]);
    stopDetection();
  };

  if (authLoading) {
    return <main className="p-6 text-theme-primary">Loading your session...</main>;
  }

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6 text-theme-primary">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-theme-primary">AI Interview - Voice Test</h1>
          <p className="mt-1 text-sm text-theme-secondary">
            Standalone Person 3 test page: camera opt-in, interview questions, Web Speech output, mic recording, STT transcription, and browser-only landmarks.
          </p>
        </div>
        {interviewId && (
          <button
            type="button"
            onClick={handleResetTest}
            disabled={busy}
            className="rounded-lg border border-theme-subtle bg-theme-surface px-3 py-1.5 text-xs font-semibold text-theme-secondary hover:text-theme-primary transition disabled:opacity-50"
          >
            Reset test
          </button>
        )}
      </header>

      <section className="space-y-3 rounded-xl border border-theme-subtle bg-theme-surface p-4">
        <h2 className="text-lg font-semibold text-theme-primary">1. Camera permission (optional)</h2>
        <PermissionsPanel
          onCameraStream={handleCameraStream}
          onCameraDisabled={handleCameraDisabled}
        />

        {cameraStream && (
          <div className="space-y-3 pt-2">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              style={{ transform: 'scaleX(-1)' }}
              className="w-full max-w-sm rounded-lg bg-black border border-theme-subtle"
            />
            <p className="text-xs text-theme-secondary">
              {isReady
                ? 'Landmark detection is ready.'
                : 'Preparing landmark detection (first load downloads ~18 MB model/WASM)...'}
            </p>
            {landmarkError && (
              <p className="text-xs text-rose-400">{landmarkError}</p>
            )}
            <div className="rounded-lg border border-theme-subtle bg-theme-inner p-3 space-y-2">
              <p className="text-xs font-semibold text-theme-primary">
                Numerical landmark stream (browser-only, no video sent)
              </p>
              {landmarkMetrics && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <div className="rounded bg-theme-surface p-2 border border-theme-subtle">
                    <span className="text-theme-muted block">Face</span>
                    <span className="font-mono font-semibold text-theme-primary">
                      {landmarkMetrics.faceDetected ? 'Detected' : 'None'}
                    </span>
                  </div>
                  <div className="rounded bg-theme-surface p-2 border border-theme-subtle">
                    <span className="text-theme-muted block">Points</span>
                    <span className="font-mono font-semibold text-theme-primary">
                      {typeof landmarkMetrics.landmarkCount === 'number' &&
                      Number.isFinite(landmarkMetrics.landmarkCount)
                        ? landmarkMetrics.landmarkCount
                        : 'N/A'}
                    </span>
                  </div>
                  <div className="rounded bg-theme-surface p-2 border border-theme-subtle">
                    <span className="text-theme-muted block">Eye contact</span>
                    <span className="font-mono font-semibold text-theme-primary">
                      {typeof landmarkMetrics.eyeContactPct === 'number' &&
                      Number.isFinite(landmarkMetrics.eyeContactPct)
                        ? `${landmarkMetrics.eyeContactPct}%`
                        : 'N/A'}
                    </span>
                  </div>
                  <div className="rounded bg-theme-surface p-2 border border-theme-subtle">
                    <span className="text-theme-muted block">Head stability</span>
                    <span className="font-mono font-semibold text-theme-primary">
                      {typeof landmarkMetrics.headStability === 'number' &&
                      Number.isFinite(landmarkMetrics.headStability)
                        ? `${landmarkMetrics.headStability}%`
                        : 'N/A'}
                    </span>
                  </div>
                  <div className="rounded bg-theme-surface p-2 border border-theme-subtle">
                    <span className="text-theme-muted block">Posture</span>
                    <span className="font-mono font-semibold text-theme-primary">
                      {typeof landmarkMetrics.postureStability === 'number'
                        ? `${landmarkMetrics.postureStability}%`
                        : 'N/A'}
                    </span>
                  </div>
                  <div className="rounded bg-theme-surface p-2 border border-theme-subtle">
                    <span className="text-theme-muted block">Gestures</span>
                    <span className="font-mono font-semibold text-theme-primary">
                      {typeof landmarkMetrics.gestureFrequency === 'number'
                        ? `${landmarkMetrics.gestureFrequency}/min`
                        : 'N/A'}
                    </span>
                  </div>
                </div>
              )}
              <pre className="max-h-40 overflow-auto whitespace-pre-wrap text-xs text-theme-secondary font-mono">
                {landmarkData.length
                  ? JSON.stringify(landmarkData.slice(0, 5), null, 2)
                  : 'No landmark numbers available yet.'}
              </pre>
            </div>
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-xl border border-theme-subtle bg-theme-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-theme-primary">2. Start interview</h2>
          <span className="text-xs font-mono text-theme-muted">
            session_id: {sessionId ?? 'none'} {interviewId ? `• interview_id: ${interviewId}` : ''}
          </span>
        </div>

        <button
          type="button"
          onClick={handleStartInterview}
          disabled={busy || !sessionId || Boolean(interviewId)}
          className="rounded-lg bg-blue-600 hover:bg-blue-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 transition"
        >
          {busy ? 'Please wait...' : interviewId ? 'Interview started' : 'Start AI Interview'}
        </button>

        {currentQuestion && (
          <div className="space-y-3 rounded-lg border border-theme-subtle bg-theme-inner p-4">
            <p className="text-xs text-theme-muted">
              Question {currentQuestionIndex + 1} of {questions.length} ({currentQuestion.type})
            </p>
            <p className="text-sm font-medium text-theme-primary">{currentQuestion.question_text}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => speech.speak(currentQuestion.question_text)}
                className="rounded-lg border border-theme-subtle bg-theme-surface px-3 py-1.5 text-xs font-semibold text-theme-primary hover:opacity-90 transition"
              >
                Read question
              </button>
              <button
                type="button"
                onClick={() => speech.replay()}
                disabled={!speech.lastText || speech.isMuted}
                className="rounded-lg border border-theme-subtle bg-theme-surface px-3 py-1.5 text-xs font-semibold text-theme-primary hover:opacity-90 transition disabled:opacity-50"
              >
                Replay
              </button>
              <button
                type="button"
                onClick={() => speech.stop()}
                disabled={!speech.isSpeaking}
                className="rounded-lg border border-theme-subtle bg-theme-surface px-3 py-1.5 text-xs font-semibold text-theme-primary hover:opacity-90 transition disabled:opacity-50"
              >
                Stop voice
              </button>
              <button
                type="button"
                onClick={speech.toggleMute}
                className="rounded-lg border border-theme-subtle bg-theme-surface px-3 py-1.5 text-xs font-semibold text-theme-primary hover:opacity-90 transition"
              >
                {speech.isMuted ? 'Unmute voice' : 'Mute voice'}
              </button>
              <button
                type="button"
                onClick={handleNextQuestion}
                disabled={currentQuestionIndex >= questions.length - 1}
                className="rounded-lg border border-theme-subtle bg-theme-surface px-3 py-1.5 text-xs font-semibold text-theme-primary hover:opacity-90 transition disabled:opacity-50"
              >
                Next question
              </button>
            </div>
            {speech.error && (
              <p className="text-xs text-rose-400">{speech.error}</p>
            )}
            {!speech.isSupported && (
              <p className="text-xs text-amber-400">
                Speech output is not supported in this browser. You can still read the question.
              </p>
            )}
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-xl border border-theme-subtle bg-theme-surface p-4">
        <h2 className="text-lg font-semibold text-theme-primary">3. Record and transcribe answer</h2>
        <p className="text-xs text-theme-secondary">
          Microphone permission is requested separately when you start recording.
        </p>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleStartRecording}
            disabled={!interviewId || recorder.isRecording || busy}
            className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 transition"
          >
            Start recording
          </button>
          <button
            type="button"
            onClick={handleStopAndTranscribe}
            disabled={!recorder.isRecording || busy}
            className="rounded-lg bg-rose-600 hover:bg-rose-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 transition"
          >
            {busy ? 'Processing...' : 'Stop and transcribe'}
          </button>
        </div>

        <p className="text-xs text-theme-secondary">
          Microphone status: <strong className="text-theme-primary">{recorder.status}</strong>
          {recorder.durationMs > 0 && (
            <span className="ml-2 font-mono text-theme-muted">
              ({(recorder.durationMs / 1000).toFixed(1)}s)
            </span>
          )}
          {recorder.audioBlob && (
            <span className="ml-2 font-mono text-theme-muted">
              • {(recorder.audioBlob.size / 1024).toFixed(1)} KB
            </span>
          )}
        </p>

        {recorder.isRecording && (
          <div className="space-y-1 max-w-md">
            <div className="flex justify-between text-[11px] text-theme-muted">
              <span>Live microphone level</span>
              <span className="font-mono">{Math.min(100, Math.round(recorder.audioLevel * 300))}%</span>
            </div>
            <div
              role="progressbar"
              aria-label="Live microphone level"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(100, Math.round(recorder.audioLevel * 300))}
              className="h-2 w-full overflow-hidden rounded-full bg-theme-inner border border-theme-subtle"
            >
              <div
                className="h-full bg-emerald-500 transition-all duration-75"
                style={{ width: `${Math.min(100, Math.round(recorder.audioLevel * 300))}%` }}
              />
            </div>
          </div>
        )}

        {recorder.audioUrl && (
          <audio controls src={recorder.audioUrl} className="w-full max-w-md" />
        )}

        {recorder.error && (
          <p role="alert" className="text-xs text-rose-400 font-medium">
            {recorder.error.message || String(recorder.error)}
          </p>
        )}

        {(transcript || transcriptionMeta) && (
          <div className="rounded-lg border border-theme-subtle bg-theme-inner p-3 space-y-1">
            <div className="flex items-center justify-between text-xs text-theme-muted">
              <span className="font-semibold text-theme-primary">Transcript</span>
              {transcriptionMeta && (
                <span className="font-mono">
                  {transcriptionMeta.durationSec}s • {transcriptionMeta.language}
                </span>
              )}
            </div>
            <p className="text-sm text-theme-primary">
              {transcript || '(empty transcript — silence or very short audio)'}
            </p>
          </div>
        )}
      </section>

      {message && (
        <p
          role="status"
          className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 p-3 text-xs font-medium text-cyan-300"
        >
          {message}
        </p>
      )}
    </main>
  );
}
