import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useTheme } from '../../context/ThemeContext';
import {
  User,
  GraduationCap,
  Briefcase,
  Code2,
  FileText,
  CheckCircle2,
  AlertCircle,
  Save,
  X,
  Plus,
  Sparkles,
  UploadCloud
} from 'lucide-react';

const SUGGESTED_SKILLS = [
  'Python', 'Java', 'React', 'Node.js', 'SQL',
  'Data Structures & Algorithms', 'System Design', 'Docker',
  'FastAPI', 'AWS', 'TypeScript', 'Machine Learning', 'Git'
];

const TARGET_ROLE_OPTIONS = [
  'Software Engineer',
  'Full Stack Developer',
  'Backend Engineer',
  'Frontend Engineer',
  'Data Scientist / AI Engineer',
  'Cloud & DevOps Engineer',
  'Product Analyst'
];

const SAMPLE_PROFILE = {
  fullName: 'Alex Morgan',
  email: 'alex.morgan@university.edu',
  phone: '+1 (555) 234-5678',
  location: 'San Francisco, CA / Campus Resident',
  degree: 'B.Tech in Computer Science & Engineering',
  institution: 'State Institute of Technology',
  gradYear: '2026',
  gpa: '3.8 / 4.0 (8.9 CGPA)',
  targetRole: 'Software Engineer',
  companyPreference: 'Tier-1 Product & High-Growth Startups',
  preferredLocation: 'San Francisco, Seattle, or Remote',
  experienceLevel: 'Fresher / 2026 Batch',
  skills: ['Python', 'SQL', 'FastAPI', 'React', 'Data Structures & Algorithms', 'System Design'],
  jobDescription: 'We are seeking a Software Engineer skilled in Python, SQL, REST APIs, System Design, React, and Data Structures. The ideal candidate will design scalable microservices, collaborate across engineering teams, and deliver robust test-driven code.',
  resumeText: 'Passionate computer science student with hands-on experience building full-stack web applications, RESTful microservices with FastAPI, and relational database modeling with PostgreSQL. Familiar with algorithms and scalable architectures.',
  resumeFileName: 'Alex_Morgan_Resume_2026.pdf'
};

const EMPTY_PROFILE = Object.fromEntries(
  Object.keys(SAMPLE_PROFILE).map(field => [field, field === 'skills' ? [] : ''])
);

const PROFILE_KEY = 'preppilot_candidate_profile';

function readLocalProfile(storageKey, user) {
  const account = { ...EMPTY_PROFILE, fullName: user.full_name || '', email: user.email || '' };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved) return { ...account, ...saved };

    // The old key was shared by all logins. Only accept a matching, non-template profile.
    const legacy = JSON.parse(localStorage.getItem(PROFILE_KEY));
    if (account.email && legacy?.email?.toLowerCase() === account.email.toLowerCase()
        && legacy.email.toLowerCase() !== SAMPLE_PROFILE.email) {
      const hasSample = legacy.fullName === SAMPLE_PROFILE.fullName
        || legacy.jobDescription === SAMPLE_PROFILE.jobDescription;
      for (const field of Object.keys(account)) {
        const value = legacy[field];
        if (hasSample && JSON.stringify(value) === JSON.stringify(SAMPLE_PROFILE[field])) continue;
        if (field === 'skills' ? Array.isArray(value) : typeof value === 'string') {
          account[field] = value;
        }
      }
    }
  } catch (error) {
    console.warn('Could not read saved profile', error);
  }
  return account;
}

export default function ProfileSetup({ user, sessionId, onProfileComplete }) {
  const storageKey = PROFILE_KEY + ':' + user.id;
  const [initial, setInitial] = useState(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let active = true;
    const local = readLocalProfile(storageKey, user);
    async function load() {
      try {
        const remote = await api.getProfile(sessionId);
        if (!active) return;
        const template = remote.job_description === SAMPLE_PROFILE.jobDescription;
        setInitial({
          ...local,
          targetRole: template && remote.target_role === SAMPLE_PROFILE.targetRole
            ? local.targetRole : remote.target_role,
          jobDescription: template ? local.jobDescription : remote.job_description,
          resumeFileName: remote.resume_filename || '',
          resumeText: remote.resume_text || ''
        });
      } catch (error) {
        if (!active) return;
        setLoadError(error.status !== 404);
        setInitial(local);
      }
    }
    load();
    return () => { active = false; };
  }, [sessionId, storageKey, user]);

  if (!initial) return <p role="status" className="p-4">Loading profile...</p>;
  return (
    <>
      {loadError && <p role="alert" className="p-4">Could not load the server profile. Showing locally available details.</p>}
      <ProfileForm initial={initial} storageKey={storageKey} onProfileComplete={onProfileComplete} />
    </>
  );
}

function ProfileForm({ initial, storageKey, onProfileComplete }) {
  const { isDark } = useTheme();
  const [savedProfile, setSavedProfile] = useState(initial);
  const [profile, setProfile] = useState(initial);

  const [newSkillInput, setNewSkillInput] = useState('');
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [statusMessage, setStatusMessage] = useState(null);

  // Field change handler
  const handleChange = (field, value) => {
    setProfile(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: null }));
    }
  };

  // Add skill
  const handleAddSkill = (skillToAdd) => {
    const trimmed = (skillToAdd || newSkillInput).trim();
    if (!trimmed) return;
    if (profile.skills.some(s => s.toLowerCase() === trimmed.toLowerCase())) {
      setNewSkillInput('');
      return;
    }
    setProfile(prev => ({
      ...prev,
      skills: [...prev.skills, trimmed]
    }));
    setNewSkillInput('');
    if (errors.skills) {
      setErrors(prev => ({ ...prev, skills: null }));
    }
  };

  // Remove skill
  const handleRemoveSkill = (skillToRemove) => {
    setProfile(prev => ({
      ...prev,
      skills: prev.skills.filter(s => s !== skillToRemove)
    }));
  };

  // File change handler
  const handleFileChange = (e) => {
    const uploadedFile = e.target.files?.[0];
    if (uploadedFile) {
      setFile(uploadedFile);
      e.target.value = '';
      setProfile(prev => ({ ...prev, resumeFileName: uploadedFile.name }));
    }
  };

  const resetDraft = (values) => {
    setProfile(values);
    setNewSkillInput('');
    setFile(null);
    setErrors({});
    setStatusMessage(null);
  };

  const handleCancel = () => resetDraft(savedProfile);

  const handleLoadSampleData = () => {
    resetDraft(SAMPLE_PROFILE);
    setStatusMessage({ type: 'success', text: 'Sample profile loaded! You can modify fields and click Save Profile.' });
  };

  // Frontend validation
  const validateForm = () => {
    const newErrors = {};

    if (!profile.fullName.trim()) {
      newErrors.fullName = 'Full Name is required.';
    }

    if (!profile.email.trim()) {
      newErrors.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email)) {
      newErrors.email = 'Please enter a valid email address.';
    }

    if (!profile.phone.trim()) {
      newErrors.phone = 'Phone number is required.';
    }

    if (!profile.degree.trim()) {
      newErrors.degree = 'Degree & Major is required.';
    }

    if (!profile.targetRole.trim()) {
      newErrors.targetRole = 'Target Job Role is required.';
    }

    if (!profile.jobDescription.trim()) {
      newErrors.jobDescription = 'Target Job Description (JD) is required.';
    } else if (profile.jobDescription.trim().length < 25) {
      newErrors.jobDescription = 'Job description should be at least 25 characters to enable accurate ATS matching.';
    }

    if (!profile.skills || profile.skills.length === 0) {
      newErrors.skills = 'Please add at least 1 technical skill.';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Form submit handler
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) {
      setStatusMessage({
        type: 'error',
        text: 'Please correct the highlighted errors before saving your profile.'
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    try {
      setLoading(true);
      setStatusMessage(null);

      // Build FormData for backend profile setup endpoint
      const formData = new FormData();
      formData.append('target_role', profile.targetRole);
      formData.append('job_description', profile.jobDescription);

      if (file) {
        formData.append('file', file);
      }

      const result = await api.setupProfile(formData);
      const saved = { ...profile, resumeFileName: result.resume_filename || '', resumeText: '' };
      setSavedProfile(saved);
      localStorage.setItem(storageKey, JSON.stringify(saved));

      setStatusMessage({
        type: 'success',
        text: 'Candidate Profile & Job Description saved successfully! Opening Dashboard...'
      });

      setTimeout(() => {
        if (onProfileComplete) {
          onProfileComplete();
        }
      }, 700);
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err.message || 'Failed to save candidate profile.'
      });
      setLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 pt-4 pb-6 space-y-4 animate-fadeIn">
      {/* Page Header */}
      <header className="relative flex flex-col gap-5 overflow-hidden rounded-2xl border border-indigo-100 bg-gradient-to-r from-cyan-50 via-indigo-50 to-purple-50 p-4 shadow-sm dark:border-indigo-500/20 dark:from-cyan-950/40 dark:via-indigo-950/50 dark:to-purple-950/40 sm:p-6 xl:flex-row xl:items-center xl:justify-between">
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-cyan-500 via-indigo-600 to-purple-600" />
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-cyan-500 via-indigo-600 to-purple-600 text-white shadow-sm">
              <User aria-hidden="true" className="h-5 w-5" />
            </span>
            <span className="min-w-0">Candidate Profile & Placement Target</span>
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-300 sm:ml-[52px]">
            Configure your candidate background, skills, target role, and job description. These shared inputs power ATS analysis, personalized aptitude questions, and the AI mock interview.
          </p>
        </div>

        <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={handleLoadSampleData}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-700 via-indigo-600 to-purple-700 px-3.5 py-2 font-semibold text-white shadow-sm transition hover:shadow-md"
          >
            <Sparkles className="h-4 w-4" />
            Load Sample Profile
          </button>
          <button
            type="button"
            onClick={handleCancel}
            disabled={loading}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800/70 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            Cancel
          </button>
        </div>
      </header>

      {/* Alert Status Notification */}
      {statusMessage && (
        <div
          className={`p-4 rounded-xl text-sm flex items-start gap-3 border transition-all duration-200 ${
            statusMessage.type === 'success'
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
              : 'bg-rose-950/40 border-rose-500/40 text-rose-300'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
          )}
          <div className="flex-1">
            <span className="font-semibold">{statusMessage.type === 'success' ? 'Success: ' : 'Error: '}</span>
            {statusMessage.text}
          </div>
          <button
            onClick={() => setStatusMessage(null)}
            className="text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        
        {/* SECTION 1: Personal Information */}
        <div
          className={`rounded-2xl p-4 sm:p-5 shadow-xl relative overflow-hidden border transition ${
            isDark ? 'bg-[#111625]/90 border-slate-800/90' : 'bg-white border-slate-200 shadow-xs'
          }`}
        >
          <div className="absolute top-0 left-0 w-1.5 h-full bg-cyan-500"></div>
          <div className="flex items-center gap-2 mb-4">
            <div className={`p-2 rounded-lg border ${
              isDark ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20' : 'bg-cyan-50 text-cyan-700 border-cyan-200'
            }`}>
              <User className="w-5 h-5" />
            </div>
            <div>
              <h2 className={`text-lg font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                1. Personal Information
              </h2>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Basic contact details for recruiter matching & placement verification
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 ${
                isDark ? 'text-slate-300' : 'text-slate-700'
              }`}>
                Candidate Full Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={profile.fullName}
                onChange={(e) => handleChange('fullName', e.target.value)}
                placeholder="Full name"
                className={`w-full rounded-xl px-4 py-2 text-sm transition focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 ${
                  errors.fullName ? 'border-rose-500' : isDark ? 'border-slate-800' : 'border-slate-300'
                } ${
                  isDark
                    ? 'bg-[#0a0d14] text-slate-100 placeholder-slate-600'
                    : 'bg-slate-50 text-slate-900 placeholder-slate-400 focus:bg-white'
                } border`}
              />
              {errors.fullName && <p className="text-rose-500 text-xs mt-1.5">{errors.fullName}</p>}
            </div>

            <div>
              <label className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 ${
                isDark ? 'text-slate-300' : 'text-slate-700'
              }`}>
                Email Address <span className="text-rose-500">*</span>
              </label>
              <input
                type="email"
                value={profile.email}
                onChange={(e) => handleChange('email', e.target.value)}
                placeholder="Email address"
                className={`w-full rounded-xl px-4 py-2 text-sm transition focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 ${
                  errors.email ? 'border-rose-500' : isDark ? 'border-slate-800' : 'border-slate-300'
                } ${
                  isDark
                    ? 'bg-[#0a0d14] text-slate-100 placeholder-slate-600'
                    : 'bg-slate-50 text-slate-900 placeholder-slate-400 focus:bg-white'
                } border`}
              />
              {errors.email && <p className="text-rose-500 text-xs mt-1.5">{errors.email}</p>}
            </div>

            <div>
              <label className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 ${
                isDark ? 'text-slate-300' : 'text-slate-700'
              }`}>
                Phone Number <span className="text-rose-500">*</span>
              </label>
              <input
                type="tel"
                value={profile.phone}
                onChange={(e) => handleChange('phone', e.target.value)}
                placeholder="+1 (555) 000-0000"
                className={`w-full rounded-xl px-4 py-2 text-sm transition focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 ${
                  errors.phone ? 'border-rose-500' : isDark ? 'border-slate-800' : 'border-slate-300'
                } ${
                  isDark
                    ? 'bg-[#0a0d14] text-slate-100 placeholder-slate-600'
                    : 'bg-slate-50 text-slate-900 placeholder-slate-400 focus:bg-white'
                } border`}
              />
              {errors.phone && <p className="text-rose-500 text-xs mt-1.5">{errors.phone}</p>}
            </div>

            <div>
              <label className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 ${
                isDark ? 'text-slate-300' : 'text-slate-700'
              }`}>
                Current Location / Campus
              </label>
              <input
                type="text"
                value={profile.location}
                onChange={(e) => handleChange('location', e.target.value)}
                placeholder="e.g. San Francisco, CA"
                className={`w-full rounded-xl px-4 py-2 text-sm transition border focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 ${
                  isDark
                    ? 'bg-[#0a0d14] border-slate-800 text-slate-100 placeholder-slate-600'
                    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:bg-white'
                }`}
              />
            </div>
          </div>
        </div>

        {/* SECTION 2: Academic & Education */}
        <div
          className={`rounded-2xl p-4 sm:p-5 shadow-xl relative overflow-hidden border transition ${
            isDark ? 'bg-[#111625]/90 border-slate-800/90' : 'bg-white border-slate-200 shadow-xs'
          }`}
        >
          <div className="absolute top-0 left-0 w-1.5 h-full bg-indigo-500"></div>
          <div className="flex items-center gap-2 mb-4">
            <div className={`p-2 rounded-lg border ${
              isDark ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20' : 'bg-indigo-50 text-indigo-700 border-indigo-200'
            }`}>
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <h2 className={`text-lg font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                2. Academic & Education
              </h2>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Institutional background used for campus recruitment qualification
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 ${
                isDark ? 'text-slate-300' : 'text-slate-700'
              }`}>
                Degree & Major <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={profile.degree}
                onChange={(e) => handleChange('degree', e.target.value)}
                placeholder="e.g. B.Tech in Computer Science & Engineering"
                className={`w-full rounded-xl px-4 py-2 text-sm transition focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 ${
                  errors.degree ? 'border-rose-500' : isDark ? 'border-slate-800' : 'border-slate-300'
                } ${
                  isDark
                    ? 'bg-[#0a0d14] text-slate-100 placeholder-slate-600'
                    : 'bg-slate-50 text-slate-900 placeholder-slate-400 focus:bg-white'
                } border`}
              />
              {errors.degree && <p className="text-rose-500 text-xs mt-1.5">{errors.degree}</p>}
            </div>

            <div>
              <label className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 ${
                isDark ? 'text-slate-300' : 'text-slate-700'
              }`}>
                University / College Name
              </label>
              <input
                type="text"
                value={profile.institution}
                onChange={(e) => handleChange('institution', e.target.value)}
                placeholder="e.g. State Institute of Technology"
                className={`w-full rounded-xl px-4 py-2 text-sm transition border focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 ${
                  isDark
                    ? 'bg-[#0a0d14] border-slate-800 text-slate-100 placeholder-slate-600'
                    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:bg-white'
                }`}
              />
            </div>

            <div>
              <label className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 ${
                isDark ? 'text-slate-300' : 'text-slate-700'
              }`}>
                Graduation Year
              </label>
              <input
                type="text"
                value={profile.gradYear}
                onChange={(e) => handleChange('gradYear', e.target.value)}
                placeholder="2026"
                className={`w-full rounded-xl px-4 py-2 text-sm transition border focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 ${
                  isDark
                    ? 'bg-[#0a0d14] border-slate-800 text-slate-100 placeholder-slate-600'
                    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:bg-white'
                }`}
              />
            </div>

            <div>
              <label className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 ${
                isDark ? 'text-slate-300' : 'text-slate-700'
              }`}>
                CGPA / Academic Score
              </label>
              <input
                type="text"
                value={profile.gpa}
                onChange={(e) => handleChange('gpa', e.target.value)}
                placeholder="e.g. 8.9 / 10 or 3.8 / 4.0"
                className={`w-full rounded-xl px-4 py-2 text-sm transition border focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 ${
                  isDark
                    ? 'bg-[#0a0d14] border-slate-800 text-slate-100 placeholder-slate-600'
                    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:bg-white'
                }`}
              />
            </div>
          </div>
        </div>

        {/* SECTION 3: Target Role & Placement Preferences */}
        <div
          className={`rounded-2xl p-4 sm:p-5 shadow-xl relative overflow-hidden border transition ${
            isDark ? 'bg-[#111625]/90 border-slate-800/90' : 'bg-white border-slate-200 shadow-xs'
          }`}
        >
          <div className="absolute top-0 left-0 w-1.5 h-full bg-purple-500"></div>
          <div className="flex items-center gap-2 mb-4">
            <div className={`p-2 rounded-lg border ${
              isDark ? 'bg-purple-500/10 text-purple-400 border-purple-500/20' : 'bg-purple-50 text-purple-700 border-purple-200'
            }`}>
              <Briefcase className="w-5 h-5" />
            </div>
            <div>
              <h2 className={`text-lg font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                3. Target Role & Career Preferences
              </h2>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Determines the benchmark standards for aptitude difficulty and mock interview topics
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 ${
                isDark ? 'text-slate-300' : 'text-slate-700'
              }`}>
                Target Role <span className="text-rose-500">*</span>
              </label>
              <select
                value={profile.targetRole}
                onChange={(e) => handleChange('targetRole', e.target.value)}
                className={`w-full rounded-xl px-4 py-2 text-sm transition focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 ${
                  errors.targetRole ? 'border-rose-500' : isDark ? 'border-slate-800' : 'border-slate-300'
                } ${
                  isDark
                    ? 'bg-[#0a0d14] text-slate-100'
                    : 'bg-slate-50 text-slate-900 focus:bg-white'
                } border`}
              >
                <option value="">Select a target role</option>
                {TARGET_ROLE_OPTIONS.map(role => (
                  <option key={role} value={role} className={isDark ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'}>
                    {role}
                  </option>
                ))}
              </select>
              {errors.targetRole && <p className="text-rose-500 text-xs mt-1.5">{errors.targetRole}</p>}
            </div>

            <div>
              <label className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 ${
                isDark ? 'text-slate-300' : 'text-slate-700'
              }`}>
                Experience Bracket
              </label>
              <input
                type="text"
                value={profile.experienceLevel}
                onChange={(e) => handleChange('experienceLevel', e.target.value)}
                placeholder="e.g. Fresher (0-1 Years)"
                className={`w-full rounded-xl px-4 py-2 text-sm transition border focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 ${
                  isDark
                    ? 'bg-[#0a0d14] border-slate-800 text-slate-100 placeholder-slate-600'
                    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:bg-white'
                }`}
              />
            </div>

            <div>
              <label className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 ${
                isDark ? 'text-slate-300' : 'text-slate-700'
              }`}>
                Target Company Types
              </label>
              <input
                type="text"
                value={profile.companyPreference}
                onChange={(e) => handleChange('companyPreference', e.target.value)}
                placeholder="e.g. Tier-1 Tech, FinTech, Global Consulting"
                className={`w-full rounded-xl px-4 py-2 text-sm transition border focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 ${
                  isDark
                    ? 'bg-[#0a0d14] border-slate-800 text-slate-100 placeholder-slate-600'
                    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:bg-white'
                }`}
              />
            </div>

            <div>
              <label className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 ${
                isDark ? 'text-slate-300' : 'text-slate-700'
              }`}>
                Preferred Work Mode & Locations
              </label>
              <input
                type="text"
                value={profile.preferredLocation}
                onChange={(e) => handleChange('preferredLocation', e.target.value)}
                placeholder="e.g. Hybrid (Bengaluru, Hyderabad, Remote)"
                className={`w-full rounded-xl px-4 py-2 text-sm transition border focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 ${
                  isDark
                    ? 'bg-[#0a0d14] border-slate-800 text-slate-100 placeholder-slate-600'
                    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:bg-white'
                }`}
              />
            </div>
          </div>
        </div>

        {/* SECTION 4: Technical Skills Management */}
        <div
          className={`rounded-2xl p-4 sm:p-5 shadow-xl relative overflow-hidden border transition ${
            isDark ? 'bg-[#111625]/90 border-slate-800/90' : 'bg-white border-slate-200 shadow-xs'
          }`}
        >
          <div className="absolute top-0 left-0 w-1.5 h-full bg-emerald-500"></div>
          <div className="flex items-center gap-2 mb-4">
            <div className={`p-2 rounded-lg border ${
              isDark ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
            }`}>
              <Code2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className={`text-lg font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                4. Technical Skills & Competencies
              </h2>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Add programming languages, frameworks, databases, and domain specializations
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {/* Interactive tag input */}
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <input
                  type="text"
                  value={newSkillInput}
                  onChange={(e) => setNewSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddSkill();
                    }
                  }}
                  placeholder="Type a skill (e.g. Next.js, Redis, Docker) and press Enter or Add..."
                  className={`w-full rounded-xl px-4 py-2 text-sm transition border focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 ${
                    isDark
                      ? 'bg-[#0a0d14] border-slate-800 text-slate-100 placeholder-slate-600'
                      : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:bg-white'
                  }`}
                />
              </div>
              <button
                type="button"
                onClick={() => handleAddSkill()}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl transition flex items-center gap-1.5 shadow"
              >
                <Plus className="w-4 h-4" />
                Add Skill
              </button>
            </div>

            {errors.skills && <p className="text-rose-500 text-xs">{errors.skills}</p>}

            {/* Current Active Skills Chips */}
            <div
              className={`p-4 rounded-xl min-h-[56px] flex flex-wrap gap-2 items-center border ${
                isDark ? 'bg-[#0a0d14]/70 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              {profile.skills.length === 0 ? (
                <span className={`text-xs italic ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                  No skills added yet. Use the input above or suggestions below.
                </span>
              ) : (
                profile.skills.map(skill => (
                  <span
                    key={skill}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium border transition ${
                      isDark
                        ? 'bg-indigo-950/60 text-indigo-300 border-indigo-500/40 hover:border-indigo-400'
                        : 'bg-indigo-50 text-indigo-700 border-indigo-200 font-semibold hover:border-indigo-300'
                    }`}
                  >
                    <span>{skill}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveSkill(skill)}
                      className="hover:text-rose-500 p-0.5 rounded focus:outline-none"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))
              )}
            </div>

            {/* Suggested Quick Add Chips */}
            <div>
              <span className={`text-[11px] uppercase tracking-wider font-semibold block mb-2 ${
                isDark ? 'text-slate-500' : 'text-slate-500'
              }`}>
                Popular Placement Skills (Click to add):
              </span>
              <div className="flex flex-wrap gap-1.5">
                {SUGGESTED_SKILLS.filter(s => !profile.skills.includes(s)).slice(0, 10).map(s => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => handleAddSkill(s)}
                    className={`px-2.5 py-1 text-xs rounded-lg transition duration-150 flex items-center gap-1 border ${
                      isDark
                        ? 'bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-cyan-300 border-slate-800'
                        : 'bg-white hover:bg-slate-100 text-slate-600 hover:text-cyan-700 border-slate-200 shadow-2xs'
                    }`}
                  >
                    <Plus className={`w-3 h-3 ${isDark ? 'text-slate-500' : 'text-slate-400'}`} />
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 5: Shared Resume & Target Job Description */}
        <div
          className={`rounded-2xl p-4 sm:p-5 shadow-xl relative overflow-hidden border transition ${
            isDark ? 'bg-[#111625]/90 border-slate-800/90' : 'bg-white border-slate-200 shadow-xs'
          }`}
        >
          <div className="absolute top-0 left-0 w-1.5 h-full bg-cyan-500"></div>
          <div className="flex items-center gap-2 mb-4">
            <div className={`p-2 rounded-lg border ${
              isDark ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20' : 'bg-cyan-50 text-cyan-700 border-cyan-200'
            }`}>
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className={`text-lg font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                5. Shared Resume & Job Description (JD)
              </h2>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                The single source of truth for the platform. ATS scoring and AI interview questions are directly anchored to this JD.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {/* Resume Upload Box */}
            <div>
              <label className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 ${
                isDark ? 'text-slate-300' : 'text-slate-700'
              }`}>
                Upload Candidate Resume (PDF / DOCX)
              </label>
              <div
                className={`border-2 border-dashed rounded-2xl p-4 sm:p-5 transition text-center group cursor-pointer relative ${
                  isDark
                    ? 'border-slate-700/80 hover:border-cyan-500/60 bg-[#0a0d14]/60'
                    : 'border-slate-300 hover:border-cyan-500/70 bg-slate-50/80 hover:bg-slate-100/60'
                }`}
              >
                <input
                  type="file"
                  accept=".pdf,.docx,.doc"
                  onChange={handleFileChange}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full z-10"
                />
                <div className="flex flex-col items-center justify-center space-y-2">
                  <div className={`p-3 rounded-full border group-hover:scale-110 transition duration-200 ${
                    isDark ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20' : 'bg-cyan-50 text-cyan-600 border-cyan-200'
                  }`}>
                    <UploadCloud className="w-6 h-6" />
                  </div>
                  <div className={`text-sm font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                    {profile.resumeFileName ? (
                      <span className="text-cyan-500 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 inline" />
                        Selected: {profile.resumeFileName}
                      </span>
                    ) : (
                      <span>Click or drag and drop your resume file here</span>
                    )}
                  </div>
                  <p className={`text-xs ${isDark ? 'text-slate-500' : 'text-slate-500'}`}>
                    Supported formats: PDF, DOCX (Max 10MB)
                  </p>
                </div>
              </div>
            </div>

            {/* Pasted Target Job Description */}
            <div>
              <div className="flex justify-between items-center mb-2">
                <label className={`block text-xs font-semibold uppercase tracking-wider ${
                  isDark ? 'text-slate-300' : 'text-slate-700'
                }`}>
                  Pasted Target Job Description (JD) <span className="text-rose-500">*</span>
                </label>
                <span className={`text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                  {profile.jobDescription.length} chars
                </span>
              </div>
              <textarea
                rows={6}
                value={profile.jobDescription}
                onChange={(e) => handleChange('jobDescription', e.target.value)}
                placeholder="Paste the full job specification, roles & responsibilities, and required qualifications here..."
                className={`w-full rounded-xl px-4 py-2 text-sm transition leading-relaxed scroll-mb-28 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 ${
                  errors.jobDescription ? 'border-rose-500' : isDark ? 'border-slate-800' : 'border-slate-300'
                } ${
                  isDark
                    ? 'bg-[#0a0d14] text-slate-100 placeholder-slate-600'
                    : 'bg-slate-50 text-slate-900 placeholder-slate-400 focus:bg-white'
                } border`}
              />
              {errors.jobDescription && (
                <p className="text-rose-500 text-xs mt-1.5">{errors.jobDescription}</p>
              )}
            </div>
          </div>
        </div>

        {/* Form Actions Footer */}
        <div
          className={`sticky bottom-2 z-20 backdrop-blur px-3 py-2 sm:px-4 rounded-2xl shadow-2xl flex flex-col sm:flex-row items-center justify-between gap-2 border transition ${
            isDark ? 'bg-[#111625]/95 border-slate-700/80' : 'bg-white/95 border-slate-200'
          }`}
        >
          <div className={`hidden lg:flex items-center gap-2 text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            <Sparkles className="w-4 h-4 text-cyan-500" />
            <span>Changes will immediately synchronize with the Candidate Dashboard.</span>
          </div>

          <div className="flex items-center gap-2 w-full justify-end lg:w-auto shrink-0">
            <button
              type="button"
              onClick={handleCancel}
              disabled={loading}
              className={`px-3 sm:px-5 py-2 text-sm font-semibold rounded-xl transition border ${
                isDark
                  ? 'text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border-slate-700'
                  : 'text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border-slate-300 shadow-2xs'
              }`}
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={loading}
              className="flex-1 sm:flex-none px-2 sm:px-5 py-2 bg-gradient-to-r from-cyan-500 via-indigo-600 to-purple-600 hover:from-cyan-400 hover:via-indigo-500 hover:to-purple-500 text-white text-sm font-bold rounded-xl shadow-lg shadow-cyan-500/20 transition duration-200 flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {loading ? 'Saving Profile...' : 'Save Profile & Update Dashboard →'}
            </button>
          </div>
        </div>

      </form>
    </div>
  );
}
