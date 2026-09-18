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
    <div className="max-w-3xl mx-auto px-4 py-12">
      <div className="bg-slate-800 border border-slate-700 rounded-2xl p-8 shadow-2xl space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-white">Candidate Profile & Shared JD Setup</h2>
          <p className="text-slate-400 text-sm mt-1">
            Upload your resume and paste your target Job Description once. This shared input drives all 3 prep modules.
          </p>
        </div>

        {error && <div className="p-4 bg-red-950/50 border border-red-800 text-red-300 rounded-xl text-sm">{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label className="block text-sm font-semibold text-slate-300 mb-2">Target Job Role</label>
            <input
              type="text"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-slate-100 focus:outline-none focus:border-indigo-500"
              placeholder="e.g. Full Stack Engineer, Data Scientist"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-300 mb-2">Pasted Job Description (JD)</label>
            <textarea
              rows={5}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-slate-100 focus:outline-none focus:border-indigo-500 text-sm"
              placeholder="Paste complete Job Description text here..."
              required
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-300 mb-2">Upload Resume (PDF / DOCX)</label>
            <input
              type="file"
              accept=".pdf,.docx,.doc"
              onChange={(e) => setFile(e.target.files[0])}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-slate-300 text-sm file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-600 file:text-white hover:file:bg-indigo-500 cursor-pointer"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white font-bold rounded-xl shadow-lg transition duration-200"
          >
            {loading ? 'Saving Candidate Profile...' : 'Save Profile & Open Placement Dashboard →'}
          </button>
        </form>
      </div>
    </div>
  );
}
