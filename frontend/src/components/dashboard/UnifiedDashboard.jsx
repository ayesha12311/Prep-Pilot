import React from 'react';
import { useDashboard, useResult } from '../../hooks/useDashboard';
import { Link, useOutletContext } from 'react-router-dom';
import { Award, BrainCircuit, FileText, Mic } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import InterviewOverview from './InterviewOverview';

const button =
  'inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-[#2F6FE0] to-[#4F46E5] hover:from-[#3B7BF0] hover:to-[#6366F1] px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-indigo-500/20 transition';
const secondary =
  'inline-flex items-center justify-center rounded-xl border border-indigo-400/50 px-4 py-2 text-sm font-semibold hover:bg-indigo-400/10 transition';
const percent = value => Number.isFinite(value) ? `${value}%` : null;
const outOfTen = value => Number.isFinite(value) ? `${value} / 10` : null;

async function loadInterview(sessionId) {
  try {
    return await api.getInterviewReport(sessionId);
  } catch (error) {
    if (error.status === 404 && error.code === 'REPORT_NOT_FOUND') return null;
    throw error;
  }
}

function Failure({ label, retry }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl bg-red-400/10 p-4">
      Could not load {label}.
      <button className={secondary} onClick={retry}>Retry</button>
    </div>
  );
}

function Details({ label, items }) {
  if (!items?.length) return null;
  return (
    <div className="space-y-2">
      <h3 className="font-semibold">{label}</h3>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        {items.map((item, index) => <li key={index}>{item}</li>)}
      </ul>
    </div>
  );
}

export default function UnifiedDashboard({
  sessionId, onResetProfile, onOpenAptitudeBank, onOpenAptitudeQuiz, onOpenInterview,
}) {
  const { isDark } = useTheme();
  const { user } = useAuth();
  const shared = useOutletContext()?.dashboard;
  const local = useDashboard(shared ? null : sessionId);
  const dashboard = shared ?? local;
  const interview = useResult(sessionId, loadInterview);
  const data = dashboard.data;
  const resume = data?.resume_report;
  const aptitude = data?.aptitude_report;
  const report = interview.data;
  const pending = ['pending', 'in_progress', 'processing'].includes(report?.status);
  const interviewLabel = interview.placeholder ?? (
    !report ? 'No interview yet' : pending ? 'Pending' : outOfTen(report.overall_score) ?? 'Not scored'
  );
  const metrics = [
    ['ATS Match Score', dashboard.placeholder ?? percent(resume?.ats_score) ?? 'No analysis yet', FileText, 'text-cyan-500'],
    ['Aptitude Score', dashboard.placeholder ?? percent(aptitude?.total_score) ?? 'No test yet', BrainCircuit, 'text-indigo-500'],
    ['Mock Interview', interviewLabel, Mic, 'text-purple-500'],
    ['Overall Readiness', dashboard.readiness, Award, 'text-emerald-500'],
  ];
  const panel = `rounded-2xl border p-5 shadow-xs space-y-4 transition ${isDark
    ? 'bg-[#111625]/90 border-slate-800/90 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900'}`;
  const heading = 'text-lg font-bold';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <header className={`${panel} bg-gradient-to-br from-indigo-500/10 to-cyan-500/5`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Welcome back{user?.full_name && `, ${user.full_name}`}</h1>
            {user?.email && <p className="text-sm opacity-75">{user.email}</p>}
          </div>
          <button className={secondary} onClick={onResetProfile}>Edit Profile &amp; JD</button>
        </div>
        {data && <p>Target role: {data.target_role || 'Not configured'}</p>}
        {data?.job_description && data.job_description !== 'Not Configured' && (
          <details>
            <summary className="cursor-pointer font-semibold">Job description</summary>
            <p className="mt-3 whitespace-pre-wrap break-words text-sm">{data.job_description}</p>
          </details>
        )}
      </header>

      {dashboard.failed && <Failure label="dashboard results" retry={dashboard.retry} />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map(([label, value, Icon, color]) => (
          <div className={panel} key={label}>
            <div className="flex items-center gap-2 text-sm font-medium">
              <Icon className={color} size={20} />{label}
            </div>
            <p className="text-xl font-bold tabular-nums">{value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className={heading}>Resume Analysis</h2>
            <Link className={button} to="/resume">Open Resume Studio</Link>
          </div>
          {dashboard.placeholder ?? (!resume ? 'No resume analysis yet' : (
            <>
              <Details label="Resume skills" items={resume.parsed_skills} />
              <Details label="Matched JD keywords" items={resume.keyword_matches?.matched} />
              <Details label="Skill gaps" items={resume.skill_gaps?.missing} />
              <Details label="Suggestions" items={resume.suggestions} />
            </>
          ))}
        </section>

        <section className={panel}>
          <h2 className={heading}>Aptitude Test</h2>
          <div className="flex flex-wrap gap-2">
            <button className={button} onClick={onOpenAptitudeQuiz}>
              {aptitude ? 'Retake Aptitude Quiz' : 'Take Aptitude Quiz'}
            </button>
            <button className={secondary} onClick={onOpenAptitudeBank}>Browse Question Bank</button>
          </div>
          {dashboard.placeholder ?? (!aptitude ? 'No aptitude test yet' : (
            <>
              {Object.entries(aptitude.section_scores ?? {}).map(([name, value]) => (
                <div key={name} className="flex justify-between gap-2 text-sm capitalize">
                  <span>{name}</span><strong>{percent(value) ?? 'Not scored'}</strong>
                </div>
              ))}
              <Details label="Strengths" items={aptitude.strengths} />
              <Details label="Areas to improve" items={aptitude.weaknesses} />
            </>
          ))}
        </section>
      </div>

      <section className={panel} aria-label="Interview results">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className={heading}>Interview results</h2>
          <div className="flex flex-wrap gap-2">
            {report?.interview_id > 0 && !pending && (
              <Link className={secondary} to={`/interview/report/${report.interview_id}`} state={{ from: '/dashboard' }}>View Report</Link>
            )}
            <button className={button} onClick={onOpenInterview}>Start Interview</button>
          </div>
        </div>
        {interview.failed ? <Failure label="the interview report" retry={interview.retry} /> : (
          <p className="font-semibold">{interviewLabel}</p>
        )}
        {report && !pending && (
          <>
            <div className="flex flex-wrap gap-6">
              {Number.isFinite(report.speech_score) && <p>Speech: {outOfTen(report.speech_score)}</p>}
              {Number.isFinite(report.visual_score) && <p>Visual: {outOfTen(report.visual_score)}</p>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Details label="Strengths" items={report.strengths} />
              <Details label="Areas to improve" items={report.weaknesses} />
            </div>
            {report.advice && <p className="whitespace-pre-wrap">{report.advice}</p>}
          </>
        )}
      </section>

      <InterviewOverview sessionId={sessionId} />
    </div>
  );
}
