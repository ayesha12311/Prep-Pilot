import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Clock,
  Loader2,
  Save,
  Send,
} from 'lucide-react';
import {
  getHumanFeedback,
  getPendingFeedback,
  saveHumanFeedbackDraft,
  submitHumanFeedback,
} from '../../../services/human/feedbackApi';

const DEFAULT_AUTOSAVE_DELAY_MS = 12000;
const RATING_SCALE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const NEXT_ROUND_OPTIONS = [
  {
    value: 'yes',
    label: 'Yes',
    activeClass: 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-400 dark:bg-emerald-950/50 dark:text-emerald-200',
  },
  {
    value: 'maybe',
    label: 'Maybe',
    activeClass: 'border-amber-600 bg-amber-50 text-amber-800 dark:border-amber-400 dark:bg-amber-950/50 dark:text-amber-200',
  },
  {
    value: 'no',
    label: 'No',
    activeClass: 'border-rose-600 bg-rose-50 text-rose-800 dark:border-rose-400 dark:bg-rose-950/50 dark:text-rose-200',
  },
];

const EMPTY_FORM = {
  overall_rating: null,
  content_rating: null,
  communication_rating: null,
  strengths: '',
  areas_to_improve: '',
  advice: '',
  next_round: '',
};

const cardClass =
  'rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#111625]';
const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-400 dark:disabled:bg-slate-800/60 dark:disabled:text-slate-400';

function formatLocalTime(value) {
  if (!value) return null;
  const date = new Date(/(Z|[+-]\d\d:\d\d)$/i.test(value) ? value : `${value}Z`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatSavedTime(date) {
  if (!date) return '';
  return date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatPurpose(purpose) {
  if (!purpose) return 'Interview';
  const lower = String(purpose).toLowerCase();
  if (lower === 'practice') return 'Practice';
  if (lower === 'actual') return 'Actual';
  return purpose;
}

function isOverdue(dueAt) {
  if (!dueAt) return false;
  const date = new Date(/(Z|[+-]\d\d:\d\d)$/i.test(dueAt) ? dueAt : `${dueAt}Z`);
  if (Number.isNaN(date.getTime())) return false;
  return date.getTime() <= Date.now();
}

function formFromFeedback(data) {
  return {
    overall_rating: Number.isInteger(data?.overall_rating) ? data.overall_rating : null,
    content_rating: Number.isInteger(data?.content_rating) ? data.content_rating : null,
    communication_rating: Number.isInteger(data?.communication_rating) ? data.communication_rating : null,
    strengths: data?.strengths ?? '',
    areas_to_improve: data?.areas_to_improve ?? '',
    advice: data?.advice ?? '',
    next_round: data?.next_round ?? '',
  };
}

function buildDraftPayload(form) {
  return {
    overall_rating: form.overall_rating ?? null,
    content_rating: form.content_rating ?? null,
    communication_rating: form.communication_rating ?? null,
    strengths: form.strengths !== '' ? form.strengths : null,
    areas_to_improve: form.areas_to_improve !== '' ? form.areas_to_improve : null,
    advice: form.advice !== '' ? form.advice : null,
    next_round: form.next_round !== '' ? form.next_round : null,
  };
}

function buildSubmitPayload(form) {
  return {
    overall_rating: form.overall_rating,
    content_rating: form.content_rating,
    communication_rating: form.communication_rating,
    strengths: form.strengths.trim(),
    areas_to_improve: form.areas_to_improve.trim(),
    advice: form.advice.trim(),
    next_round: form.next_round,
  };
}

function validateForSubmit(form) {
  const errors = {};
  for (const [key, label] of [
    ['overall_rating', 'Overall rating'],
    ['content_rating', 'Content rating'],
    ['communication_rating', 'Communication rating'],
  ]) {
    const val = form[key];
    if (!Number.isInteger(val) || val < 1 || val > 10) {
      errors[key] = `${label} must be an integer from 1 to 10.`;
    }
  }
  if (!form.strengths || !form.strengths.trim()) {
    errors.strengths = 'Strengths are required.';
  }
  if (!form.areas_to_improve || !form.areas_to_improve.trim()) {
    errors.areas_to_improve = 'Areas to improve are required.';
  }
  if (!form.advice || !form.advice.trim()) {
    errors.advice = 'Specific advice is required.';
  }
  if (!['yes', 'no', 'maybe'].includes(form.next_round)) {
    errors.next_round = 'Please select Yes, No, or Maybe.';
  }
  return errors;
}

function RatingPicker({ id, label, description, value, onChange, disabled, error }) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <label id={`${id}-label`} className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {label} <span className="text-rose-600 dark:text-rose-400">*</span>
        </label>
        <span className="text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
          {Number.isInteger(value) ? `${value} / 10` : 'Not selected'}
        </span>
      </div>
      {description && (
        <p className="text-xs text-slate-500 dark:text-slate-400">{description}</p>
      )}
      <div
        role="radiogroup"
        aria-labelledby={`${id}-label`}
        className="grid grid-cols-5 gap-2 sm:grid-cols-10"
      >
        {RATING_SCALE.map((score) => {
          const selected = value === score;
          return (
            <button
              key={score}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${label} ${score} out of 10`}
              disabled={disabled}
              onClick={() => onChange(score)}
              className={`rounded-lg border py-2 text-sm font-semibold tabular-nums transition focus:outline-none focus:ring-2 focus:ring-blue-600/30 disabled:cursor-not-allowed ${
                selected
                  ? 'border-blue-700 bg-blue-700 text-white shadow-sm dark:border-blue-400 dark:bg-blue-500 dark:text-slate-950'
                  : 'border-slate-300 bg-white text-slate-700 hover:border-blue-400 hover:bg-blue-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:bg-slate-800'
              }`}
            >
              {score}
            </button>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
    </div>
  );
}

function PendingFeedbackQueue() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await getPendingFeedback();
        if (!active) return;
        setItems(Array.isArray(data) ? data : []);
      } catch (err) {
        if (!active) return;
        setError(err?.message || 'Could not load pending feedback.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [retry]);

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 text-slate-900 dark:text-slate-100">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Interviewer Feedback</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Completed interviews awaiting your structured feedback.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800 dark:bg-blue-950/60 dark:text-blue-200">
          <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
          {loading ? 'Loading...' : `${items.length} pending`}
        </span>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-900 dark:border-rose-800/60 dark:bg-rose-950/30 dark:text-rose-200"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setRetry((n) => n + 1)}
            className="rounded-lg border border-rose-300 bg-white px-3.5 py-1.5 text-sm font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-700 dark:bg-slate-900 dark:text-rose-200"
          >
            Try again
          </button>
        </div>
      ) : loading ? (
        <div className={`${cardClass} flex items-center gap-3 p-8 text-sm text-slate-600 dark:text-slate-400`}>
          <Loader2 className="h-5 w-5 animate-spin text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <span>Loading pending feedback queue...</span>
        </div>
      ) : items.length === 0 ? (
        <div className={`${cardClass} p-10 text-center`}>
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <h2 className="mt-3 text-lg font-semibold">All caught up</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            There are no completed interviews waiting for feedback right now.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const overdue = isOverdue(item.feedback_due_at);
            const hasDraft = item.feedback_status === 'draft';
            return (
              <article
                key={item.human_interview_id}
                className={`${cardClass} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold">
                      Interview #{item.human_interview_id}
                    </h2>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {formatPurpose(item.purpose)}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        hasDraft
                          ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200'
                      }`}
                    >
                      {hasDraft ? 'Draft saved' : 'Not started'}
                    </span>
                    {overdue && (
                      <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
                        Overdue
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                    <span>Session #{item.session_id}</span>
                    {item.ended_at && <span>Completed: {formatLocalTime(item.ended_at)}</span>}
                    {item.feedback_due_at && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        Due: {formatLocalTime(item.feedback_due_at)}
                      </span>
                    )}
                  </div>
                </div>
                <Link
                  to={`/interview/human/feedback/${item.human_interview_id}`}
                  className="inline-flex shrink-0 items-center justify-center rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  {hasDraft ? 'Continue draft' : 'Write feedback'}
                </Link>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}

function FeedbackFormView({ humanInterviewId, autosaveDelayMs }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [status, setStatus] = useState('draft'); // 'draft' | 'submitted'
  const [submittedAt, setSubmittedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [retry, setRetry] = useState(0);

  const [saveState, setSaveState] = useState('idle'); // 'idle' | 'saving' | 'saved' | 'error'
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [saveError, setSaveError] = useState(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  const dirtyRef = useRef(false);
  const autosaveTimerRef = useRef(null);
  const submittedRef = useRef(false);
  const latestFormRef = useRef(EMPTY_FORM);
  const isMountedRef = useRef(true);

  useEffect(() => {
    latestFormRef.current = form;
  }, [form]);

  useEffect(() => {
    submittedRef.current = status === 'submitted';
  }, [status]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
    };
  }, []);

  const clearAutosaveTimer = useCallback(() => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    clearAutosaveTimer();
    dirtyRef.current = false;
    setLoading(true);
    setLoadError(null);
    setSaveState('idle');
    setSaveError(null);
    setLastSavedAt(null);
    setSubmitError(null);
    setFieldErrors({});

    async function load() {
      try {
        const data = await getHumanFeedback(humanInterviewId);
        if (!active) return;
        const nextForm = formFromFeedback(data);
        setForm(nextForm);
        latestFormRef.current = nextForm;
        setStatus(data?.status === 'submitted' ? 'submitted' : 'draft');
        submittedRef.current = data?.status === 'submitted';
        setSubmittedAt(data?.submitted_at ?? null);
        if (data?.status === 'draft' && data?.updated_at) {
          setSaveState('saved');
          setLastSavedAt(new Date(/(Z|[+-]\d\d:\d\d)$/i.test(data.updated_at) ? data.updated_at : `${data.updated_at}Z`));
        }
      } catch (err) {
        if (!active) return;
        if (err?.status === 404 && err?.code === 'FEEDBACK_NOT_FOUND') {
          setForm(EMPTY_FORM);
          latestFormRef.current = EMPTY_FORM;
          setStatus('draft');
          submittedRef.current = false;
          setSubmittedAt(null);
        } else {
          setLoadError(err?.message || 'Could not load feedback form.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [humanInterviewId, retry, clearAutosaveTimer]);

  const performDraftSave = useCallback(async () => {
    if (submittedRef.current || !isMountedRef.current) return;
    clearAutosaveTimer();
    setSaveState('saving');
    setSaveError(null);
    try {
      await saveHumanFeedbackDraft(humanInterviewId, buildDraftPayload(latestFormRef.current));
      if (!isMountedRef.current || submittedRef.current) return;
      dirtyRef.current = false;
      setSaveState('saved');
      setLastSavedAt(new Date());
    } catch (err) {
      if (!isMountedRef.current || submittedRef.current) return;
      setSaveState('error');
      setSaveError(err?.message || 'Could not autosave draft.');
    }
  }, [humanInterviewId, clearAutosaveTimer]);

  const scheduleAutosave = useCallback(() => {
    if (submittedRef.current) return;
    clearAutosaveTimer();
    autosaveTimerRef.current = setTimeout(() => {
      if (dirtyRef.current && !submittedRef.current) {
        performDraftSave();
      }
    }, autosaveDelayMs);
  }, [autosaveDelayMs, clearAutosaveTimer, performDraftSave]);

  const updateField = (field, value) => {
    if (status === 'submitted' || submitting) return;
    const nextForm = { ...latestFormRef.current, [field]: value };
    latestFormRef.current = nextForm;
    setForm(nextForm);
    dirtyRef.current = true;
    setSubmitError(null);
    setFieldErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
    scheduleAutosave();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (status === 'submitted' || submitting) return;

    const errors = validateForSubmit(latestFormRef.current);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setSubmitError('Please fix the highlighted fields before submitting.');
      return;
    }

    clearAutosaveTimer();
    setSubmitting(true);
    setSubmitError(null);

    try {
      const response = await submitHumanFeedback(
        humanInterviewId,
        buildSubmitPayload(latestFormRef.current),
      );
      if (!isMountedRef.current) return;
      dirtyRef.current = false;
      submittedRef.current = true;
      const finalized = formFromFeedback(response);
      setForm(finalized);
      latestFormRef.current = finalized;
      setStatus('submitted');
      setSubmittedAt(response?.submitted_at ?? new Date().toISOString());
      setSaveState('idle');
    } catch (err) {
      if (!isMountedRef.current) return;
      setSubmitError(err?.message || 'Could not submit feedback.');
    } finally {
      if (isMountedRef.current) setSubmitting(false);
    }
  };

  const isReadOnly = status === 'submitted' || submitting;

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 text-slate-900 dark:text-slate-100">
      <nav className="mb-4 flex items-center justify-between gap-2" aria-label="Feedback navigation">
        <Link
          to="/interview/human/feedback"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-800 dark:bg-[#111625] dark:hover:bg-slate-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to pending feedback
        </Link>

        {!loading && !loadError && status !== 'submitted' && (
          <div className="flex items-center gap-2 text-xs font-medium" aria-live="polite">
            {saveState === 'saving' && (
              <span className="inline-flex items-center gap-1.5 text-blue-700 dark:text-blue-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Saving...
              </span>
            )}
            {saveState === 'saved' && (
              <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Saved{lastSavedAt ? ` at ${formatSavedTime(lastSavedAt)}` : ''}
              </span>
            )}
            {saveState === 'error' && (
              <span className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-300">
                <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                {saveError || 'Save failed'}
              </span>
            )}
          </div>
        )}
      </nav>

      <div className={`${cardClass} p-6 sm:p-8`}>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              Interview #{humanInterviewId} Feedback
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {status === 'submitted'
                ? 'This feedback has been submitted and is now read-only.'
                : 'Drafts autosave automatically shortly after you edit any field.'}
            </p>
          </div>
          {!loading && !loadError && (
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                status === 'submitted'
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                  : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200'
              }`}
            >
              {status === 'submitted' ? 'Submitted' : 'Draft'}
            </span>
          )}
        </div>

        {loading ? (
          <div className="flex items-center gap-3 py-10 text-sm text-slate-600 dark:text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <span>Loading feedback form...</span>
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="mt-6 flex flex-col items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-5 text-rose-900 dark:border-rose-800/60 dark:bg-rose-950/30 dark:text-rose-200"
          >
            <div className="flex items-center gap-2 font-semibold">
              <AlertCircle className="h-5 w-5" aria-hidden="true" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={() => setRetry((n) => n + 1)}
              className="rounded-lg border border-rose-300 bg-white px-3.5 py-1.5 text-sm font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-700 dark:bg-slate-900 dark:text-rose-200"
            >
              Try again
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-6">
            {status === 'submitted' && (
              <div
                role="status"
                className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-200"
              >
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Feedback submitted</p>
                  <p className="text-sm">
                    {submittedAt
                      ? `Submitted on ${formatLocalTime(submittedAt)}. Editing and resubmission are locked.`
                      : 'Editing and resubmission are locked.'}
                  </p>
                </div>
              </div>
            )}

            {submitError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-900 dark:border-rose-800/60 dark:bg-rose-950/30 dark:text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="space-y-5">
              <RatingPicker
                id="overall-rating"
                label="Overall rating"
                description="Holistic evaluation of the candidate's interview performance."
                value={form.overall_rating}
                onChange={(val) => updateField('overall_rating', val)}
                disabled={isReadOnly}
                error={fieldErrors.overall_rating}
              />

              <RatingPicker
                id="content-rating"
                label="Content rating"
                description="Technical depth, problem solving, and accuracy of answers."
                value={form.content_rating}
                onChange={(val) => updateField('content_rating', val)}
                disabled={isReadOnly}
                error={fieldErrors.content_rating}
              />

              <RatingPicker
                id="communication-rating"
                label="Communication rating"
                description="Clarity, structure, conciseness, and collaboration."
                value={form.communication_rating}
                onChange={(val) => updateField('communication_rating', val)}
                disabled={isReadOnly}
                error={fieldErrors.communication_rating}
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="strengths" className="block text-sm font-semibold">
                Strengths <span className="text-rose-600 dark:text-rose-400">*</span>
              </label>
              <textarea
                id="strengths"
                rows={4}
                value={form.strengths}
                onChange={(e) => updateField('strengths', e.target.value)}
                disabled={isReadOnly}
                readOnly={status === 'submitted'}
                placeholder="List the candidate's key strengths (one per line works well in the report)..."
                className={inputClass}
              />
              {fieldErrors.strengths && (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {fieldErrors.strengths}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label htmlFor="areas-to-improve" className="block text-sm font-semibold">
                Areas to improve <span className="text-rose-600 dark:text-rose-400">*</span>
              </label>
              <textarea
                id="areas-to-improve"
                rows={4}
                value={form.areas_to_improve}
                onChange={(e) => updateField('areas_to_improve', e.target.value)}
                disabled={isReadOnly}
                readOnly={status === 'submitted'}
                placeholder="Identify specific gaps or opportunities for improvement..."
                className={inputClass}
              />
              {fieldErrors.areas_to_improve && (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {fieldErrors.areas_to_improve}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label htmlFor="advice" className="block text-sm font-semibold">
                Specific advice <span className="text-rose-600 dark:text-rose-400">*</span>
              </label>
              <textarea
                id="advice"
                rows={4}
                value={form.advice}
                onChange={(e) => updateField('advice', e.target.value)}
                disabled={isReadOnly}
                readOnly={status === 'submitted'}
                placeholder="Share actionable next steps or study advice for the candidate..."
                className={inputClass}
              />
              {fieldErrors.advice && (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {fieldErrors.advice}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <span id="next-round-label" className="block text-sm font-semibold">
                Next-round recommendation <span className="text-rose-600 dark:text-rose-400">*</span>
              </span>
              <div role="radiogroup" aria-labelledby="next-round-label" className="grid grid-cols-3 gap-3">
                {NEXT_ROUND_OPTIONS.map((option) => {
                  const selected = form.next_round === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={isReadOnly}
                      onClick={() => updateField('next_round', option.value)}
                      className={`rounded-xl border px-4 py-2.5 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-blue-600/30 disabled:cursor-not-allowed ${
                        selected
                          ? option.activeClass
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
              {fieldErrors.next_round && (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {fieldErrors.next_round}
                </p>
              )}
            </div>

            {status !== 'submitted' && (
              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-5 dark:border-slate-800">
                <button
                  type="button"
                  disabled={submitting || saveState === 'saving'}
                  onClick={performDraftSave}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  Save draft
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="h-4 w-4" aria-hidden="true" />
                  )}
                  {submitting ? 'Submitting...' : 'Submit feedback'}
                </button>
              </div>
            )}
          </form>
        )}
      </div>
    </main>
  );
}

export default function InterviewerFeedbackPage({ autosaveDelayMs = DEFAULT_AUTOSAVE_DELAY_MS }) {
  const { humanInterviewId } = useParams();
  if (humanInterviewId) {
    return (
      <FeedbackFormView
        humanInterviewId={humanInterviewId}
        autosaveDelayMs={autosaveDelayMs}
      />
    );
  }
  return <PendingFeedbackQueue />;
}
