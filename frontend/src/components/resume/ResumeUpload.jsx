import React, { useRef, useState } from 'react';
import { AlignLeft, CheckSquare, ChevronRight, FileText, Layers, ListChecks, Upload } from 'lucide-react';
import './upload.css';

// Matches MAX_FILE_SIZE_BYTES in backend/app/services/resume_parser.py.
const maxBytes = 5 * 1024 * 1024;
const checks = [
  [ListChecks, 'Skill match', 60, 'How many skills from the job description appear in your resume.'],
  [AlignLeft, 'Text relevance', 20, 'How closely your wording matches the job description.'],
  [Layers, 'Structure', 12, 'Whether the parser finds your summary, skills, education, experience and projects.'],
  [CheckSquare, 'Completeness', 8, 'Whether you include an email, phone number, at least 100 characters and three or more sections.'],
];

function fileSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

export default function ResumeUpload({
  role, jobLink, file, setFile, error, setError, busy, run,
}) {
  const input = useRef(null);
  const [dragging, setDragging] = useState(false);

  function selectFile(next) {
    if (!next || busy) return;
    if (!/\.(pdf|docx)$/i.test(next.name) || next.size > maxBytes) {
      setFile(null);
      setError(next.size > maxBytes ? 'File too large. Choose a file of 5 MB or less.' : 'Choose a PDF or DOCX file.');
      return;
    }
    setError('');
    setFile(next);
  }

  function handleFileButton() {
    if (file) {
      setFile(null);
      setError('');
    } else {
      input.current.click();
    }
  }

  return <>
    <header className="upload-heading">
      <nav aria-label="Breadcrumb">Prep-Pilot <ChevronRight size={14} aria-hidden="true" />
        <span aria-current="page">Resume analysis</span>
      </nav>
      <h1>Resume analysis</h1>
      <p>See how well your resume matches the job you're applying for.</p>
      <div className="upload-role">
        <span>Target role: <strong>{role}</strong></span>
        {jobLink}
      </div>
    </header>
    <div className="upload-grid">
      <section className="panel upload-card" aria-label="Resume upload" aria-busy={busy}>
        <input hidden ref={input} type="file" accept=".pdf,.docx" disabled={busy}
          onChange={event => {
            selectFile(event.target.files?.[0]);
            event.target.value = '';
          }} />
        <div className="upload-drop" data-dragging={dragging} data-selected={!!file}
          onDragOver={event => {
            event.preventDefault();
            if (!busy) setDragging(true);
          }}
          onDragLeave={event => {
            if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
          }}
          onDrop={event => {
            event.preventDefault();
            setDragging(false);
            selectFile(event.dataTransfer.files[0]);
          }}>
          {file ? <FileText size={32} aria-hidden="true" /> : <Upload size={32} aria-hidden="true" />}
          <div aria-live="polite" className="upload-info">
            <h2 title={file?.name}>{dragging ? 'Drop your resume here' : file?.name || 'Upload your resume'}</h2>
            <p>{file && !dragging ? fileSize(file.size) : 'PDF or DOCX'}</p>
          </div>
          <button type="button" onClick={handleFileButton} disabled={busy}>
            {file ? 'Remove' : 'Browse file'}
          </button>
        </div>
        {error && <div className="poor" role="alert">{error}</div>}
        <button className="primary" type="button" onClick={run} disabled={!file || busy}>
          {busy ? <span role="status">Uploading and analysing…</span> : 'Analyse resume'}
        </button>
      </section>
      <section className="panel upload-checks">
        <h2>What gets checked</h2>
        <ul>{checks.map(([Icon, label, marks, description]) =>
          <li key={label}>
            <Icon size={19} aria-hidden="true" />
            <div>
              <h3>{label} <span>({marks} marks)</span></h3>
              <p>{description}</p>
            </div>
          </li>
        )}</ul>
      </section>
    </div>
  </>;
}
