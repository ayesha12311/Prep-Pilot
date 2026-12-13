import React, { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { reportBackPath } from '../../constants/routes';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { ArrowLeft, Download } from 'lucide-react';
import { assessment, title, disclaimer } from './assessment';

const pending = report => ['pending', 'in_progress', 'processing'].includes(report?.status);
const heading = 'mb-3 text-lg font-bold text-blue-800 dark:text-blue-300';
const rule = 'border-slate-200 dark:border-slate-700';

function Table({ data, label }) {
  if (!data.length) return null;
  return (
    <table aria-label={label} className={`w-full table-fixed border-y text-left text-sm ${rule}`}>
      <tbody>
        {data.map(([name, value]) => (
          <tr key={name} className={`border-b align-top ${rule}`}>
            <th scope="row" className="w-2/5 bg-slate-50 px-3 py-2 font-medium dark:bg-slate-800">{name}</th>
            <td className="whitespace-pre-wrap px-3 py-2 tabular-nums">{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Results({ data }) {
  return (
    <>
      {data.header.length > 0 && <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
        {data.header.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</dt>
            <dd className="mt-1 font-medium">{value}</dd>
          </div>
        ))}
      </dl>}
      <section>
        <h2 className={heading}>Score summary</h2>
        <Table data={data.summary} label="Score summary" />
        {data.empty && <p className="mt-3">{data.empty}</p>}
      </section>
      {!data.empty && <>
        {data.sections.map(([label, items]) => (
          <section key={label}>
            <h2 className={heading}>{label}</h2>
            <ul className="list-disc space-y-1 pl-5 marker:text-blue-700 dark:marker:text-blue-300">
              {items.map((item, i) => <li className="whitespace-pre-wrap" key={i}>{item}</li>)}
            </ul>
          </section>
        ))}
        <section>
          <h2 className={heading}>Question-by-question review</h2>
          {data.review.map(({ heading: question, entries }, i) => (
            <article key={i} className={`space-y-4 border-t py-5 ${rule}`}>
              <h3 className="text-base font-semibold">{question}</h3>
              {entries.map(({ label, probe, text, feedback }, j) => (
                <div key={j} className={label ? 'border-l-2 border-blue-700 pl-4 dark:border-blue-300' : ''}>
                  {label && <h4 className="font-semibold">{label}{probe && ` · ${probe}`}</h4>}
                  <p className="my-2 whitespace-pre-wrap">{text}</p>
                  <Table label={`${question} ${label ?? ''} feedback`} data={feedback} />
                </div>
              ))}
            </article>
          ))}
        </section>
        {data.metrics.map(([label, rows]) => (
          <section key={label}>
            <h2 className={heading}>{label}</h2>
            <Table data={rows} label={label} />
          </section>
        ))}
      </>}
      <footer className={`border-t pt-4 text-sm text-slate-600 dark:text-slate-400 ${rule}`}>{disclaimer}</footer>
    </>
  );
}

export default function InterviewReport() {
  const { sessionId } = useAuth();
  const { interviewId } = useParams();
  const backPath = reportBackPath(useLocation());
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState({});
  const key = `${sessionId}:${interviewId}:${retry}`;
  const { report, error } = state.key === key ? state : {};

  useEffect(() => {
    if (sessionId == null) return;
    let active = true;
    let timer;
    async function load() {
      try {
        const data = await api.getInterviewReport(sessionId, interviewId);
        if (!active) return;
        setState({ key, report: data });
        if (pending(data)) timer = setTimeout(load, 5000);
      } catch (err) {
        if (active) setState({ key, error: err.message || 'Report unavailable.' });
      }
    }
    load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [sessionId, interviewId, key]);

  const [saving, setSaving] = useState(false);
  const [downloadError, setDownloadError] = useState(false);
  const data = report && !pending(report) ? assessment(report) : null;

  async function download() {
    setSaving(true);
    setDownloadError(false);
    try {
      const { downloadAssessment } = await import('./assessmentPdf');
      await downloadAssessment(data, report.id);
    } catch {
      setDownloadError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto max-w-4xl break-words px-3 py-6 text-sm leading-relaxed text-slate-900 dark:text-slate-100">
      <nav className="mb-4 flex items-center justify-between gap-2" aria-label="Report actions">
        <Link to={backPath} className={`flex items-center gap-2 rounded border bg-white px-4 py-2 font-semibold dark:bg-slate-900 ${rule}`}>
          <ArrowLeft size={16} aria-hidden="true" /> Back
        </Link>
        {data && <button type="button" disabled={saving} onClick={download}
          className="flex items-center gap-2 rounded bg-blue-800 px-4 py-2 font-semibold text-white hover:bg-blue-900 disabled:opacity-60">
          <Download size={16} aria-hidden="true" />{saving ? 'Preparing PDF...' : 'Download PDF'}
        </button>}
      </nav>
      {downloadError && <p role="alert">Could not create the PDF. Please try again.</p>}
      <div className={`space-y-7 border bg-white p-5 dark:bg-slate-900 sm:p-12 ${rule}`}>
        <h1 className="border-b-2 border-blue-800 pb-4 text-2xl font-bold tracking-tight dark:border-blue-300 sm:text-3xl">{title}</h1>
        {error ? (
          <div role="alert">
            <p>{error}</p>
            <button className="font-semibold underline" onClick={() => setRetry(n => n + 1)}>Try again</button>
          </div>
        ) : !report ? <p role="status">Loading your report...</p>
          : pending(report) ? <p role="status">Report pending. This page will refresh automatically.</p>
          : <Results data={data} />}
      </div>
    </main>
  );
}
