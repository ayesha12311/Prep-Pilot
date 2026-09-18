import React, { useState } from 'react';
import { api } from '../../services/api';

export default function ProfileSetup({ onProfileComplete }) {
  const [targetRole, setTargetRole] = useState('Software Engineer');
  const [jobDescription, setJobDescription] = useState('We are hiring a Software Engineer skilled in Python, SQL, REST APIs, System Design, React, and Data Structures.');
  const [resumeText, setResumeText] = useState('Experience in Python backend development, SQL databases, and building RESTful APIs using FastAPI.');
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!targetRole.trim() || !jobDescription.trim()) {
      setError('Target Role and Job Description are required.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      const formData = new FormData();
      formData.append('target_role', targetRole);
      formData.append('job_description', jobDescription);
      formData.append('session_id', '1');

      if (file) {
        formData.append('file', file);
      }

      await api.setupProfile(formData);
      onProfileComplete();
    } catch (err) {
      setError(err.message || 'Failed to save profile.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-2 sm:px-4 py-6 sm:py-8">
      <div className="bg-theme-surface border border-theme-subtle rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-theme-primary">Candidate Profile & Shared JD Setup</h2>
          <p className="text-theme-secondary text-sm mt-1">
            Upload your resume and paste your target Job Description once. This shared input drives all 3 prep modules.
          </p>
        </div>

        {error && <div className="p-4 bg-rose-500/10 border border-rose-500/30 text-rose-500 dark:text-rose-400 rounded-xl text-sm">{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label className="block text-sm font-semibold text-theme-primary mb-2">Target Job Role</label>
            <input
              type="text"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              className="w-full bg-theme-inner border border-theme-subtle rounded-xl px-4 py-3 text-theme-primary placeholder:text-theme-muted focus:outline-none focus:border-indigo-500 transition"
              placeholder="e.g. Full Stack Engineer, Data Scientist"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-theme-primary mb-2">Pasted Job Description (JD)</label>
            <textarea
              rows={5}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              className="w-full bg-theme-inner border border-theme-subtle rounded-xl px-4 py-3 text-theme-primary placeholder:text-theme-muted focus:outline-none focus:border-indigo-500 text-sm transition"
              placeholder="Paste complete Job Description text here..."
              required
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-theme-primary mb-2">Upload Resume (PDF / DOCX)</label>
            <input
              type="file"
              accept=".pdf,.docx,.doc"
              onChange={(e) => setFile(e.target.files[0])}
              className="w-full bg-theme-inner border border-theme-subtle rounded-xl px-4 py-2.5 text-theme-secondary text-sm file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-600 file:text-white hover:file:bg-indigo-500 cursor-pointer"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white font-semibold rounded-xl shadow-sm transition duration-150 disabled:opacity-50"
          >
            {loading ? 'Saving Candidate Profile...' : 'Save Information'}
          </button>
        </form>
      </div>
    </div>
  );
}
