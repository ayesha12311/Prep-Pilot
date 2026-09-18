const API_BASE_URL = import.meta.env?.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api/v1';

export const api = {
  async register(email, password, fullName) {
    const res = await fetch(`${API_BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, full_name: fullName })
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Registration failed');
    return res.json();
  },

  async login(email, password) {
    const res = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Login failed');
    return res.json();
  },

  async setupProfile(formData) {
    const res = await fetch(`${API_BASE_URL}/profile/setup`, {
      method: 'POST',
      body: formData
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Profile setup failed');
    return res.json();
  },

  /** Check whether profile has resume + JD before triggering analysis */
  async getResumeStatus(sessionId = 1) {
    const res = await fetch(`${API_BASE_URL}/resume/status/${sessionId}`);
    if (!res.ok) throw new Error((await res.json()).detail || 'Status check failed');
    return res.json();
  },

  /** Run the full resume analysis pipeline */
  async analyzeResume(sessionId = 1) {
    const res = await fetch(`${API_BASE_URL}/resume/analyze/${sessionId}`, {
      method: 'POST'
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Resume analysis failed');
    return res.json();
  },

  /** Retrieve a previously generated analysis report */
  async getResumeReport(sessionId = 1) {
    const res = await fetch(`${API_BASE_URL}/resume/report/${sessionId}`);
    if (!res.ok) throw new Error((await res.json()).detail || 'Report retrieval failed');
    return res.json();
  },

  async submitAptitude(sessionId = 1, scores) {
    const res = await fetch(`${API_BASE_URL}/aptitude/submit/${sessionId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(scores)
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Aptitude submission failed');
    return res.json();
  },

  async submitInterview(sessionId = 1, interviewData) {
    const res = await fetch(`${API_BASE_URL}/interview/submit/${sessionId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(interviewData)
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Interview submission failed');
    return res.json();
  },

  async getDashboard(sessionId = 1) {
    const res = await fetch(`${API_BASE_URL}/dashboard/${sessionId}`);
    if (!res.ok) throw new Error((await res.json()).detail || 'Dashboard fetch failed');
    return res.json();
  }
};
