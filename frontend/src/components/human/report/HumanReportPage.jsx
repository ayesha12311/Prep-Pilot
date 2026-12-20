import React, { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Briefcase,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Hash,
  Lightbulb,
  Target,
  ThumbsUp,
  TrendingUp,
  User,
  Video,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { getHumanInterviewReport } from '../../../services/human/reportApi';
import { Button, Card, PageHeader, StatusBadge, buttonClass } from '../ui/HumanUI';
import { formatPurpose, localTime } from './reportFormat';

const DEFAULT_POLL_INTERVAL_MS = 5000;

const validRating = (value) => Number.isFinite(value) && value >= 0 && value <= 10;
const scoreText = (value) => (validRating(value) ? `${value} / 10` : null);
const nonEmptyRows = (entries) => entries.filter(([, value]) => value != null && String(value).trim() !== '');

function formatNextRound(value) {
  if (!value) return null;
  const normalized = String(value).toLowerCase();
  if (normalized === 'yes') return { label: 'Yes', tone: 'success' };
  if (normalized === 'no') return { label: 'No', tone: 'danger' };
  if (normalized === 'maybe') return { label: 'Maybe', tone: 'warning' };
  return { label: String(value), tone: 'neutral' };
}

function formatDuration(seconds) {
  if (!Number.isInteger(seconds) || seconds < 0) return null;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return [hours && `${hours} h`, minutes && `${minutes} min`, `${seconds % 60} s`].filter(Boolean).join(' ');
}

const ROW_ICONS = {
  Candidate: User,
  'Target role': Briefcase,
  Mode: Video,
  Purpose: Target,
  'Interview started': Calendar,
  'Report completed': Calendar,
  'Scheduled start': Calendar,
  'Completed at': CheckCircle2,
  'Interview status': ClipboardCheck,
  Duration: Clock,
  'Report ID': Hash,
};

/** Candidate / interview facts as icon tiles. Only rows that have a value are shown. */
function InfoGrid({ rows, label }) {
  if (!rows.length) return null;
  return (
    <Card as="section" aria-label={label}>
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map(([name, value]) => {
          const Icon = ROW_ICONS[name] || ClipboardCheck;
          return (
            <div key={name} className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300"
              >
                <Icon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{name}</dt>
                <dd className={`mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100 ${name === 'Interview status' ? 'capitalize' : ''}`}>{value}</dd>
              </div>
            </div>
          );
        })}
      </dl>
    </Card>
  );
}

function ScoreCard({ label, text, value, featured = false }) {
  return (
    <div
      className={`flex h-full flex-col justify-between gap-3 rounded-2xl border p-4 shadow-sm ${
        featured
          ? 'border-violet-200 bg-violet-50 dark:border-violet-500/30 dark:bg-violet-500/10'
          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111625]'
      }`}
    >
      <p className="text-sm font-medium text-slate-600 dark:text-slate-400">{label}</p>
      <p className={`font-extrabold tabular-nums text-slate-900 dark:text-slate-100 ${featured ? 'text-3xl' : 'text-2xl'}`}>
        {text}
      </p>
      {validRating(value) && (
        <div
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={10}
          aria-valuenow={value}
          className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
        >
          <div className="h-full rounded-full bg-violet-600" style={{ width: `${(value / 10) * 100}%` }} />
        </div>
      )}
    </div>
  );
}

const SECTION_TONES = {
  success: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
  warning: 'bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
  violet: 'bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300',
};

function EvaluationSection({ title, icon: Icon, tone, className = '', children }) {
  return (
    <Card as="section" className={className}>
      <h2 className="flex items-center gap-3 text-base font-bold text-slate-900 dark:text-slate-100">
        <span aria-hidden="true" className={`flex h-8 w-8 items-center justify-center rounded-lg ${SECTION_TONES[tone]}`}>
          <Icon className="h-4 w-4" />
        </span>
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </Card>
  );
}

function BulletList({ items, icon: Icon, iconClass }) {
  return (
    <ul className="space-y-2.5">
      {items.map((item, i) => (
        <li className="flex items-start gap-2.5" key={i}>
          <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconClass}`} aria-hidden="true" />
          <span className="whitespace-pre-wrap">{item}</span>
        </li>
      ))}
    </ul>
  );
}

function CompletedReport({ report }) {
  const feedbackJson = report.human_feedback_json || {};
  const purposeLabel = formatPurpose(report.purpose ?? feedbackJson.purpose);
  const contentRating = report.content_rating ?? feedbackJson.content_rating;
  const commRating = report.communication_rating ?? feedbackJson.communication_rating;
  const nextRound = formatNextRound(report.next_round ?? feedbackJson.next_round);

  const headerRows = nonEmptyRows([
    ['Candidate', report.candidate_name],
    ['Target role', report.target_role],
    ['Mode', 'Human interview'],
    ['Purpose', purposeLabel],
    [report.started_at ? 'Interview started' : 'Report completed', localTime(report.started_at ?? report.completed_at)],
    ['Duration', formatDuration(report.duration_seconds)],
    ['Report ID', report.id > 0 ? report.id : null],
  ]);

  const strengths = (report.strengths ?? []).filter((item) => item?.trim());
  const weaknesses = (report.weaknesses ?? []).filter((item) => item?.trim());
  const advice = report.advice?.trim() || null;
  const contentText = scoreText(contentRating);
  const commText = scoreText(commRating);

  return (
    <>
      <InfoGrid rows={headerRows} label="Interview details" />

      <section aria-label="Score summary" className="space-y-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Score summary</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <ScoreCard
            featured
            label="Overall score"
            text={scoreText(report.overall_score) ?? 'Not scored'}
            value={report.overall_score}
          />
          {contentText && <ScoreCard label="Content rating" text={contentText} value={contentRating} />}
          {commText && <ScoreCard label="Communication rating" text={commText} value={commRating} />}
          {nextRound && (
            <div className="flex h-full flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#111625]">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-400">Next-round recommendation</p>
              <div>
                <StatusBadge tone={nextRound.tone} className="!px-3 !py-1 !text-sm">{nextRound.label}</StatusBadge>
              </div>
            </div>
          )}
        </div>
      </section>

      {(strengths.length > 0 || weaknesses.length > 0) && (
        <div className="grid gap-4 md:grid-cols-2">
          {strengths.length > 0 && (
            <EvaluationSection title="Strengths" icon={ThumbsUp} tone="success">
              <BulletList items={strengths} icon={CheckCircle2} iconClass="text-emerald-500" />
            </EvaluationSection>
          )}
          {weaknesses.length > 0 && (
            <EvaluationSection title="Areas to improve" icon={TrendingUp} tone="warning">
              <BulletList items={weaknesses} icon={TrendingUp} iconClass="text-amber-500" />
            </EvaluationSection>
          )}
        </div>
      )}

      {advice && (
        <EvaluationSection title="Advice" icon={Lightbulb} tone="violet">
          <p className="whitespace-pre-wrap">{advice}</p>
        </EvaluationSection>
      )}

      <p className="border-t border-slate-200 pt-4 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
        Evaluated by your human interviewer on Prep-Pilot.
      </p>
    </>
  );
}

function PendingReport({ report }) {
  const hasInterview = report.human_interview_id != null;
  const purposeLabel = formatPurpose(report.purpose);

  const rows = hasInterview
    ? nonEmptyRows([
        ['Purpose', purposeLabel],
        ['Interview status', report.interview_status ? String(report.interview_status).replace(/_/g, ' ') : null],
        ['Scheduled start', localTime(report.scheduled_start)],
        ['Completed at', localTime(report.ended_at)],
      ])
    : [];

  return (
    <>
      <div
        role="status"
        className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900 shadow-sm dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
      >
        <Clock className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-semibold">
            {hasInterview ? 'Report pending' : 'No human interview feedback yet'}
          </p>
          <p className="text-sm">
            {report.message ||
              (hasInterview
                ? 'Interviewer feedback is pending. This page refreshes automatically.'
                : 'Book a human interview session to receive structured interviewer feedback here.')}
          </p>
        </div>
      </div>

      <InfoGrid rows={rows} label="Interview details" />

      {!hasInterview && (
        <div>
          <Link to="/interview/human/booking" className={buttonClass('primary', 'lg')}>
            <Calendar size={16} aria-hidden="true" /> Book Live Interview
          </Link>
        </div>
      )}
    </>
  );
}

export default function HumanReportPage({ pollIntervalMs = DEFAULT_POLL_INTERVAL_MS }) {
  const { sessionId } = useAuth();
  const { humanInterviewId } = useParams();
  const location = useLocation();
  const backPath = location.state?.from === '/dashboard' ? '/dashboard' : '/interview/human/booking';

  const [retry, setRetry] = useState(0);
  const [state, setState] = useState({});
  const key = `${sessionId}:${humanInterviewId ?? ''}:${retry}`;
  const { report, error } = state.key === key ? state : {};

  useEffect(() => {
    if (sessionId === null || sessionId === undefined || sessionId === '') return undefined;
    let active = true;
    let timer = null;

    async function load() {
      try {
        const data = await getHumanInterviewReport(sessionId, humanInterviewId);
        if (!active) return;
        setState({ key, report: data });
        if (data?.status === 'pending' && data?.human_interview_id != null) {
          timer = setTimeout(load, pollIntervalMs);
        }
      } catch (err) {
        if (!active) return;
        setState({ key, error: err?.message || 'Report unavailable.' });
      }
    }

    load();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [sessionId, humanInterviewId, key, pollIntervalMs]);

  let badge = null;
  if (report && !error) {
    badge = report.status === 'pending'
      ? (report.human_interview_id != null ? <StatusBadge tone="warning">Awaiting feedback</StatusBadge> : null)
      : <StatusBadge tone="success">Completed</StatusBadge>;
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 break-words px-4 py-8 text-sm leading-relaxed text-slate-900 dark:text-slate-100">
      <nav aria-label="Report actions">
        <Link to={backPath} className={buttonClass('secondary')}>
          <ArrowLeft size={16} aria-hidden="true" /> Back
        </Link>
      </nav>

      <PageHeader
        icon={ClipboardCheck}
        title="Prep-Pilot Human Interview Report"
        description="Structured feedback from your live interviewer."
        actions={badge}
      />

      {error ? (
        <div
          role="alert"
          className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-800 shadow-sm dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
        >
          <p>{error}</p>
          <Button variant="secondary" size="sm" onClick={() => setRetry((n) => n + 1)}>
            Try again
          </Button>
        </div>
      ) : !report ? (
        <Card aria-busy="true">
          <p role="status" className="text-slate-600 dark:text-slate-400">Loading your human interview report...</p>
          <div className="mt-4 space-y-3">
            {[0, 1].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/60" />
            ))}
          </div>
        </Card>
      ) : report.status === 'pending' ? (
        <PendingReport report={report} />
      ) : (
        <CompletedReport report={report} />
      )}
    </main>
  );
}
