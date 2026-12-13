import React, { useEffect, useRef, useState } from 'react';
import { Compass, BarChart3, Check, Gauge, Layers, ListChecks, CheckCircle2, FileText, Sparkles, X } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import { api } from '../../services/api';
import './resume.css';
import ResumeUpload from './ResumeUpload';

function Hero() {
  return (
      <div className="resume-hero relative overflow-hidden min-h-[195px] lg:h-[195px] bg-gradient-to-r from-blue-50/70 via-indigo-50/40 to-purple-50/60 border border-theme-subtle rounded-[16px] p-6 sm:px-7 sm:py-6 shadow-2xs flex items-center">
        {/* Soft radial background glow */}
        <div className="absolute -top-12 -right-12 w-64 h-64 bg-[color:rgb(var(--hero-blue))]/[0.08] rounded-full dark:hidden blur-3xl pointer-events-none" />
        <div className="absolute -bottom-10 left-1/3 w-48 h-48 bg-[color:rgb(var(--hero-purple))]/[0.08] rounded-full dark:hidden blur-2xl pointer-events-none" />

        <div className="relative w-full flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Hero Left Content */}
          <div className="max-w-xl space-y-2.5">
            <div className="hero-badge inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full bg-[color:rgb(var(--hero-blue))]/10 border border-[color:rgb(var(--hero-blue))]/25 text-[color:rgb(var(--hero-blue))] text-[11px] font-semibold">
              <FileText className="w-3.5 h-3.5" />
              <span>Resume Analysis</span>
            </div>

            <h1 className="text-2xl sm:text-[26px] lg:text-[28px] font-extrabold tracking-tight text-theme-primary leading-tight">
              Make Your Resume{' '}
              <span className="bg-gradient-to-r from-[color:rgb(var(--hero-blue))] to-[color:rgb(var(--hero-purple))] bg-clip-text text-transparent">
                Stand Out
              </span>
            </h1>

            <p className="text-xs sm:text-[13px] text-theme-secondary leading-relaxed max-w-lg">
              Get intelligent insights, match your resume with the job description, and receive personalized suggestions to boost your chances.
            </p>
          </div>

          {/* Hero Right Visual Composition: Floating UI Illustration */}
          <div className="hidden sm:flex items-center justify-center lg:justify-end gap-3 select-none flex-shrink-0">
            {/* 1. Resume Document Card */}
            <div className="w-[92px] h-[122px] bg-theme-surface border border-theme-subtle rounded-xl p-2.5 shadow-sm -rotate-6 hover:rotate-0 transition-transform duration-300 flex flex-col justify-between flex-shrink-0">
              <div className="space-y-1.5">
                <div className="flex items-center space-x-1.5">
                  <div className="w-4 h-4 rounded bg-[color:rgb(var(--hero-blue))]/15 flex items-center justify-center">
                    <span className="text-[7px] font-extrabold text-[color:rgb(var(--hero-blue))]">CV</span>
                  </div>
                  <span className="text-[9px] font-bold text-theme-primary">Your Resume</span>
                </div>
                <div className="space-y-1 pt-1">
                  <div className="w-full h-1 bg-theme-elevated rounded-full" />
                  <div className="w-4/5 h-1 bg-theme-elevated rounded-full" />
                  <div className="w-3/5 h-1 bg-theme-elevated rounded-full" />
                </div>
              </div>
              <div className="space-y-1 pt-1.5 border-t border-theme-subtle">
                <div className="w-full h-1 bg-theme-elevated rounded-full" />
                <div className="w-3/4 h-1 bg-theme-elevated rounded-full" />
              </div>
            </div>

            {/* Connecting Arrow */}
            <div className="flex flex-col items-center">
              <span className="hero-arrow text-xs font-bold text-[color:rgb(var(--hero-blue))]/60 select-none">→</span>
            </div>

            {/* 2. AI Analysis Central Hub */}
            <div className="relative flex flex-col items-center justify-center flex-shrink-0">
              <div className="w-14 h-14 rounded-full bg-gradient-to-tr from-[color:rgb(var(--hero-blue))] to-[color:rgb(var(--hero-purple))] text-white p-[2px] shadow-sm flex items-center justify-center flex-shrink-0">
                <div className="w-full h-full rounded-full bg-theme-surface flex flex-col items-center justify-center">
                  <Sparkles className="w-4 h-4 text-[color:rgb(var(--hero-purple))]" />
                  <span className="text-[8px] font-bold text-theme-primary leading-none mt-0.5">AI</span>
                  <span className="text-[7px] text-theme-muted leading-none mt-0.5">Analysis</span>
                </div>
              </div>
            </div>

            {/* Connecting Arrow */}
            <div className="flex flex-col items-center">
              <span className="hero-arrow text-xs font-bold text-[color:rgb(var(--hero-purple))]/60 select-none">→</span>
            </div>

            {/* 3. Output Checklist Card */}
            <div className="relative flex-shrink-0">
              <div className="w-[124px] bg-theme-surface border border-theme-subtle rounded-xl p-2.5 shadow-sm space-y-1.5 rotate-3 hover:rotate-0 transition-transform duration-300">
                <div className="flex items-center space-x-1.5 text-[10px] font-semibold text-emerald-500">
                  <CheckCircle2 className="w-3 h-3 flex-shrink-0" />
                  <span className="text-theme-primary">ATS Score</span>
                </div>
                <div className="flex items-center space-x-1.5 text-[10px] font-semibold text-[color:rgb(var(--hero-blue))]">
                  <CheckCircle2 className="w-3 h-3 flex-shrink-0" />
                  <span className="text-theme-primary">Skill Match</span>
                </div>
                <div className="flex items-center space-x-1.5 text-[10px] font-semibold text-[color:rgb(var(--hero-purple))]">
                  <CheckCircle2 className="w-3 h-3 flex-shrink-0" />
                  <span className="text-theme-primary">Suggestions</span>
                </div>
              </div>

              {/* Playful callout badge */}
              <div className="absolute -top-3.5 -right-2">
                <span className="text-[9px] font-bold text-[color:rgb(var(--hero-purple))] dark:text-[color:rgb(var(--hero-purple))] whitespace-nowrap bg-theme-surface px-2 py-0.5 rounded-md border border-[color:rgb(var(--hero-purple))]/30 shadow-2xs">
                  Better Opportunities Ahead ↗
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
  );
}

const parts = [
  ['skill_match', 'Skill match', 60],
  ['text_similarity', 'Text relevance', 20],
  ['resume_structure', 'Structure', 12],
  ['completeness', 'Completeness', 8],
];

function Score({ report, run }) {
  const score = report.ats_score;
  const [tone, verdict, summary] = score >= 75
    ? ['good', 'Strong', 'Your resume aligns closely with this role.']
    : score >= 50
      ? ['fair', 'Fair', 'Your resume covers some of the role’s requirements.']
      : ['poor', 'Needs improvement', 'Your resume shows limited alignment with this role.'];
  return (
    <section className="panel score">
      <h2><Gauge size={19} />Resume score</h2>
      <button onClick={run}>Re-analyse</button>
      <div className="score-summary">
        <div className={'score-ring ' + tone}>
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="54" />
            {score > 0 && <circle cx="60" cy="60" r="54" pathLength="100" strokeDasharray={score + ' 100'} />}
          </svg>
          <strong>{score}</strong><span>/ 100</span>
        </div>
        <div>
          <h3 className={tone}>{verdict}</h3>
          <p>{summary}</p>
        </div>
      </div>
      <h2><BarChart3 size={19} />Score breakdown</h2>
      <div className="breakdown">
        {parts.map(([key, label, max]) => {
          const points = report.score_breakdown?.[key] ?? 0;
          return <div className={'part ' + key} key={key}>
            <span>{label}</span>
            <div className="track"><div style={{ width: (100 * points / max) + '%' }} /></div>
            <span><b>{points}</b> / {max}</span>
          </div>;
        })}
      </div>
    </section>
  );
}

function Skills({ gaps }) {
  const matched = gaps.matched_skills ?? gaps.matched ?? [];
  const missing = gaps.missing_skills ?? gaps.missing ?? [];
  const total = matched.length + missing.length;
  const priorities = new Map(gaps.missing_details?.map(item => [item.skill, item.priority]));
  return <section className="panel">
    <h2><Layers size={19} />Skills</h2>
    {total === 0 ? <p>No skills recognised in the job description.</p> : <>
      <p>{matched.length} of {total} matched · {Number((100 * matched.length / total).toFixed(1))}% coverage</p>
      {['Matched', 'Missing'].map((label, i) => {
        const skills = i ? missing : matched;
        return <div className="group" key={label}>
          <h3 className={i ? 'poor' : 'good'}>{label} ({skills.length})</h3>
          <ul className={'chips ' + (i ? 'missing' : 'matched')}>{skills.map(skill => <li key={skill}>
            {i ? <X size={14} /> : <Check size={14} />}
            {skill}{priorities.get(skill) && <span> · {priorities.get(skill).toLowerCase()} priority</span>}
          </li>)}</ul>
        </div>;
      })}
    </>}
  </section>;
}

function Coverage({ categories }) {
  if (!Object.keys(categories).length) return null;
  return <section className="panel coverage">
    <h2>Coverage by category</h2>
    <div className="coverage-grid">
      {Object.entries(categories).sort(([a], [b]) => a.localeCompare(b)).map(([name, data]) =>
        <div className="category" key={name}>
          <span>{name}</span>
          <div className="track"><div style={{ width: data.coverage_percentage + '%' }} /></div>
          <span>{data.coverage_percentage}%</span>
        </div>)}
    </div>
  </section>;
}

function Improvements({ report }) {
  const actions = report.analysis_metadata?.actions ?? [...new Set(report.suggestions)].map(advice => ({ advice }));
  return <section className="panel improvements">
    <h2><ListChecks size={19} />What to improve</h2>
    {actions.length ? <ol>{actions.slice(0, 3).map(({ title, advice, part }, index) =>
      <li key={advice}>
        <span className="step">{index + 1}</span>
        <div>
          <div className="action-heading"><h3>{title}</h3>{part && <span>{part}</span>}</div>
          <p>{advice}</p>
        </div>
      </li>
    )}</ol> : <p>No specific improvements identified.</p>}
  </section>;
}

function Recommendation({ reading }) {
  return <section className="panel reading">
    <h2><Compass size={19} />Recommendation</h2>
    <dl>
      {[['Strongest evidence', reading.strength], ['Biggest gap', reading.gap], ['First step', reading.first]]
        .map(([label, text]) => <div key={label}><dt>{label}</dt><dd>{text}</dd></div>)}
    </dl>
  </section>;
}

function Fields({ rows }) {
  return <dl className="resume-fields">
    {rows.filter(([, value]) => value != null && value !== '').map(([label, value]) =>
      <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
  </dl>;
}

function ProfileDetails({ report }) {
  const meta = report.analysis_metadata ?? {};
  const contact = meta.contact_info ?? {};
  const time = meta.analyzed_at || report.analyzed_at;
  const rows = [
    ['Email', contact.email],
    ['Phone', contact.phone],
    ['Links', contact.links?.length ? contact.links.map(link =>
      <a key={link} href={/^https?:\/\//i.test(link) ? link : 'https://' + link}
        target="_blank" rel="noopener noreferrer">{link}</a>) : null],
    ['Summary', meta.summary],
    ['Target role', meta.target_role],
    ['Resume', meta.resume_filename],
    ['File format', meta.resume_format?.toUpperCase()],
    ['Analysed', time && new Date(/(Z|[+-]\d\d:\d\d)$/.test(time) ? time : time + 'Z').toLocaleString()],
  ];
  return <Fields rows={rows} />;
}

function RoleDetails({ report }) {
  const meta = report.analysis_metadata ?? {};
  const gaps = report.skill_gaps ?? {};
  const keywords = report.keyword_matches ?? {};
  const matched = gaps.matched_skills ?? gaps.matched ?? [];
  const missing = gaps.missing_skills ?? gaps.missing ?? [];
  const weak = report.underrepresented_skills ?? gaps.underrepresented ?? [];
  const rows = [
    ['Qualifications in the posting', meta.qualification_requirements?.join(', ')],
    ['Minimum experience', meta.min_years_experience != null
      ? meta.min_years_experience + (meta.min_years_experience === 1 ? ' year' : ' years') : null],
    ['Explicitly required', meta.required_skills?.join(', ')],
    ['Preferred skills found', gaps.preferred_matched?.join(', ')],
    ['Preferred skills missing', gaps.preferred_missing?.join(', ')],
    ['Mentioned in passing (' + weak.length + ')', weak.join(', ')],
    ...((gaps.needs_improvement ?? []).map(item => [
      item.skill + (item.priority ? ' (' + item.priority.toLowerCase() + ' priority)' : ''), item.reason,
    ])),
    ['Exact words found', keywords.matched?.join(', ')],
    ['Exact words missing', keywords.missing?.join(', ')],
    ...parts.map(([key, label]) => {
      const raw = report.score_breakdown?.['_raw_' + key];
      return [label + ' before weighting', raw == null ? null : Number(raw.toFixed(2)) + '%'];
    }),
  ];
  const categories = Object.entries(gaps.category_breakdown ?? {}).sort(([a], [b]) => a.localeCompare(b));
  return <>
    {categories.length > 0 && <div className="role-categories">
      <h3>Coverage by category</h3>
      {categories.map(([name, data]) => {
        const skills = data.skills ?? [];
        const found = skills.filter(skill => matched.includes(skill));
        const absent = skills.filter(skill => missing.includes(skill));
        return <div className="role-category" key={name}>
          <div className="category"><strong>{name}</strong>
            <div className="track"><div style={{ width: data.coverage_percentage + '%' }} /></div>
            <span>{data.coverage_percentage}%</span>
          </div>
          <p>{data.matched ?? found.length} matched{found.length ? ' (' + found.join(', ') + ')' : ''}
            {' · '}{data.missing ?? absent.length} missing{absent.length ? ' (' + absent.join(', ') + ')' : ''}</p>
        </div>;
      })}
    </div>}
    <Fields rows={rows} />
    {(keywords.matched?.length || keywords.missing?.length) ?
      <p>Exact words are compared literally. Skill matching also recognises aliases and related database tools.</p> : null}
  </>;
}

function Checks({ report }) {
  const issues = report.resume_issues ?? [];
  const checks = report.analysis_metadata?.quality_checks ?? [];
  const failures = checks.filter(check => !check.passed).length;
  return <>
    <p>{checks.length - failures} of {checks.length} checks passed. {issues.length} reported {issues.length === 1 ? 'issue' : 'issues'}.</p>
    {!issues.length && !failures && <p>No ATS structure or formatting issues detected.</p>}
    <ul className="check-list">
      {checks.map(({ label, passed, message, severity, section, type }) =>
        <li className="row" key={label}>
          <div><h3>{label}</h3>
            {message && <p>{message}</p>}
            {(severity || section || type) && <small>
              {[severity, type?.replaceAll('_', ' '), section && 'Section: ' + section.replaceAll('_', ' ')].filter(Boolean).join(' · ')}
            </small>}
          </div>
          <span className={passed ? 'good' : 'poor'}>
            {passed ? <Check size={16} /> : <X size={16} />}{passed ? 'Pass' : 'Fail'}
          </span>
        </li>)}
    </ul>
  </>;
}

function Entry({ item }) {
  const [expanded, setExpanded] = useState(false);
  const bullets = item.bullets ?? (item.description ? [item.description] : []);
  return <article className="resume-entry">
    <div className="row"><h3>{item.role || item.title}</h3>{item.duration && <span>{item.duration}</span>}</div>
    {item.company && <p>{item.company}</p>}
    {item.context && <p>{item.context}</p>}
    <ul>{(expanded ? bullets : bullets.slice(0, 2)).map((line, i) => <li key={i}>{line}</li>)}</ul>
    {bullets.length > 2 && <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {expanded ? 'Show less' : 'Show more'}
    </button>}
    {item.technologies && <p><b>Technologies</b> {item.technologies}</p>}
  </article>;
}

const extraLabels = {
  personal_info: 'Personal details', achievements: 'Achievements', publications: 'Publications',
  languages: 'Languages', interests: 'Activities and interests', references: 'References',
};

function TabContent({ report, tab }) {
  const metadata = report.analysis_metadata ?? {};
  const groups = metadata.skill_groups ?? { Other: report.parsed_skills ?? [] };
  if (tab === 'Skills') {
    return report.parsed_skills?.length ? <>
      <h3 className="skill-count">Extracted skills ({report.parsed_skills.length})</h3>
      <div className="skill-groups">
      {Object.entries(groups).map(([name, skills]) => <div key={name}>
        <h3>{name}</h3>
        <ul className="chips">{skills.map(skill => <li key={skill}>{skill}</li>)}</ul>
      </div>)}
      </div>
    </> : <p>No skills found in this resume.</p>;
  }
  if (tab === 'Checks') return <Checks report={report} />;
  if (tab === 'Profile') return <ProfileDetails report={report} />;
  if (tab === 'Role match') return <RoleDetails report={report} />;
  if (tab === 'Other sections') {
    return <Fields rows={Object.entries(metadata.additional_sections).map(([key, text]) => [extraLabels[key] ?? key, text])} />;
  }
  if (tab === 'Education') {
    return report.parsed_education?.length ? report.parsed_education.map((item, index) =>
      <div className="row qualification" key={index}>
        <div><h3>{item.degree || item.raw_line}</h3>
          {item.field && !item.degree?.toLowerCase().includes(item.field.toLowerCase()) && <p>Field of study: {item.field}</p>}
          {item.institution && <p>{item.institution}</p>}
          {item.degree && item.raw_line && item.raw_line !== item.degree && <details>
            <summary>Original text</summary><p>{item.raw_line}</p>
          </details>}
        </div>
        <div>{item.score && <strong>{item.score}</strong>}{item.year && <p>{item.year}</p>}</div>
      </div>) : <p>No education entries found.</p>;
  }
  if (tab === 'Certifications') {
    return report.certifications?.length ? <ul className="credentials">
      {report.certifications.map(cert => <li key={cert}>{cert}</li>)}
    </ul> : <p>No certifications found.</p>;
  }
  const items = tab === 'Experience' ? report.parsed_experience : report.projects;
  return items?.length ? items.map((item, i) => <Entry key={i} item={item} />)
    : <p>No {tab.toLowerCase()} entries found.</p>;
}

function Details({ report }) {
  const tabs = ['Skills', 'Profile', 'Experience', 'Projects', 'Education', 'Certifications', 'Checks', 'Role match'];
  if (Object.keys(report.analysis_metadata?.additional_sections ?? {}).length) tabs.push('Other sections');
  const [selected, setSelected] = useState(0);
  function navigate(event) {
    const next = {
      ArrowRight: (selected + 1) % tabs.length,
      ArrowLeft: (selected + tabs.length - 1) % tabs.length,
      Home: 0, End: tabs.length - 1,
    }[event.key];
    if (next == null) return;
    event.preventDefault();
    setSelected(next);
    event.currentTarget.children[next].focus();
  }
  return <section className="panel resume-details">
    <h2><FileText size={19} />Resume details</h2>
    <div role="tablist" aria-label="Resume details" onKeyDown={navigate}>
      {tabs.map((tab, i) => <button key={tab} role="tab" id={'resume-tab-' + i}
        aria-selected={selected === i} tabIndex={selected === i ? 0 : -1}
        aria-controls="resume-tab-content" onClick={() => setSelected(i)}>{tab}</button>)}
    </div>
    <div id="resume-tab-content" role="tabpanel" aria-labelledby={'resume-tab-' + selected} tabIndex={0}>
      <TabContent key={selected} report={report} tab={tabs[selected]} />
    </div>
  </section>;
}

export default function ResumeStudioPage({ sessionId, onGoToSetup }) {
  const { dashboard } = useOutletContext();
  const [state, setState] = useState('checking');
  const [report, setReport] = useState(null);
  const [status, setStatus] = useState(null);
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);
  const dialog = useRef(null);
  const trigger = useRef(null);

  useEffect(() => {
    if (sessionId == null) return;
    let active = true;
    setState('checking');
    setError('');
    setFile(null);
    setReport(null);
    setStatus(null);
    async function load() {
      try {
        const info = await api.getResumeStatus(sessionId);
        if (!active) return;
        setStatus(info);
        const result = await api.getResumeReport(sessionId);
        if (active) setReport(result);
      } catch (err) {
        if (active && err.status !== 404) {
          setError(err.message);
          setState('failed');
          return;
        }
      }
      if (active) setState('ready');
    }
    load();
    return () => { active = false; };
  }, [sessionId, attempt]);

  async function run() {
    setState('analysing');
    setError('');
    try {
      const result = await api.analyzeResume(sessionId, file);
      setReport(result);
      setStatus({ ...status, has_resume: true, resume_filename: file?.name || status?.resume_filename });
      setFile(null);
      dashboard.retry();
    } catch (err) {
      setReport(null);
      setError(err.message || 'Analysis failed. Please try again.');
    }
    setState('ready');
  }

  function cycleFocus(event) {
    if (event.key !== 'Tab') return;
    const [close, description] = event.currentTarget.querySelectorAll('button, [tabindex="0"]');
    event.preventDefault();
    (document.activeElement === close ? description : close).focus();
  }

  const data = dashboard.data;

  if (state === 'checking') {
    return <p role="status" className="py-16 text-center text-theme-secondary">Checking your resume...</p>;
  }
  if (state === 'failed') {
    return <div className="max-w-2xl mx-auto py-16 px-4 text-center">
      <p role="alert" className="text-rose-500">{error}</p>
      <button className="mt-4 text-theme-primary underline" onClick={() => retry(attempt + 1)}>Retry</button>
    </div>;
  }

  const jd = status?.has_jd === false ? '' : data?.job_description;
  const jobModal = <dialog ref={dialog} onKeyDown={cycleFocus} aria-labelledby="jd-title" onClose={() => trigger.current?.focus()}
      onClick={e => { if (e.target === dialog.current) dialog.current.close(); }}>
      <div className="panel">
        <div className="row"><h2 id="jd-title">Job description</h2>
          <button aria-label="Close" onClick={() => dialog.current.close()}><X size={18} /></button>
        </div>
        <p tabIndex={0}>{jd}</p>
      </div>
    </dialog>;

  if (!report) {
    const jobLink = status?.has_jd === false && onGoToSetup
      ? <button onClick={onGoToSetup}>Add a job description in profile setup</button>
      : dashboard.failed
        ? <button onClick={dashboard.retry}>Retry job description</button>
        : <button ref={trigger} disabled={!jd} onClick={() => dialog.current.showModal()}>View job description</button>;
    return <div className="resume-page resume-upload">
      <ResumeUpload role={status?.target_role || data?.target_role || 'Not set'} jobLink={jobLink}
        file={file} setFile={setFile} error={error} setError={setError}
        busy={state === 'analysing'} run={run} />
      {jobModal}
    </div>;
  }

  if (state === 'analysing') {
    return (
      <div role="status" className="max-w-2xl mx-auto py-24 px-4 text-center space-y-4">
        <div className="animate-spin w-10 h-10 border-3 border-[#2F6FE0] border-t-transparent rounded-full mx-auto" />
        <div>
          <h3 className="text-lg font-bold text-theme-primary">Analyzing candidate resume…</h3>
          <p className="text-theme-secondary text-xs sm:text-sm mt-1">
            Cleaning text, detecting sections, matching skills against JD, and calculating weighted ATS compatibility score.
          </p>
        </div>
      </div>
    );
  }

  const company = data?.company_name || report?.analysis_metadata?.company_name;
  return <div className="resume-page">
    <Hero />
    <div className="panel bar">
      <div><strong>{status?.target_role || data?.target_role || 'Target role'}</strong>
        {company && <span> · {company}</span>}
      </div>
      {dashboard.failed ? <button onClick={dashboard.retry}>Retry job description</button> :
        <button ref={trigger} disabled={!jd} onClick={() => dialog.current.showModal()}>View job description</button>}
      <button className="primary" onClick={() => setReport(null)}>Upload new resume</button>
    </div>
    <Score report={report} run={run} />
    {report.analysis_metadata?.recommendation && <Recommendation reading={report.analysis_metadata.recommendation} />}
    <div className="columns">
      <Skills gaps={report.skill_gaps ?? {}} />
      <Improvements report={report} />
    </div>
    <Coverage categories={report.skill_gaps?.category_breakdown ?? {}} />
    <Details report={report} />
    {jobModal}
  </div>;
}
