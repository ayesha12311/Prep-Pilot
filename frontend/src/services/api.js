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

  async analyzeResume(sessionId) {
    if (!sessionId) throw new Error("A valid sessionId is required.");
    const res = await fetch(`${API_BASE_URL}/resume/analyze/${sessionId}`, {
      method: 'POST'
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Resume analysis failed');
    return res.json();
  },

  async submitAptitude(sessionId, scores) {
    if (!sessionId) throw new Error("A valid sessionId is required.");
    const res = await fetch(`${API_BASE_URL}/aptitude/submit/${sessionId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(scores)
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Aptitude submission failed');
    return res.json();
  },

  async submitInterview(sessionId, interviewData) {
    if (!sessionId) throw new Error("A valid sessionId is required.");
    const res = await fetch(`${API_BASE_URL}/interview/submit/${sessionId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(interviewData)
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Interview submission failed');
    return res.json();
  },

  async getDashboard(sessionId) {
    if (!sessionId) throw new Error("A valid sessionId is required.");
    const res = await fetch(`${API_BASE_URL}/dashboard/${sessionId}`);
    if (!res.ok) throw new Error((await res.json()).detail || 'Dashboard fetch failed');
    return res.json();
  },

  // ========================================================================
  // MODULE 3: AI BOT INTERVIEW (PERSON 5 ENDPOINTS)
  // ========================================================================

  async startAIInterview(sessionId, cameraOptIn = false) {
    if (!sessionId) throw new Error("A valid sessionId is required to start an interview.");
    const res = await fetch(`${API_BASE_URL}/interview/ai/start/${sessionId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ camera_opt_in: Boolean(cameraOptIn) })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || data.detail || 'Failed to start interview.');
    return data;
  },

  async getAIQuestions(interviewId) {
    if (!interviewId) throw new Error("A valid interviewId is required.");
    const res = await fetch(`${API_BASE_URL}/interview/ai/${interviewId}/questions`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || data.detail || 'Failed to fetch questions.');
    return data;
  },

  async finishAIInterview(interviewId) {
    if (!interviewId) throw new Error("A valid interviewId is required to conclude interview.");
    const res = await fetch(`${API_BASE_URL}/interview/ai/${interviewId}/finish`, {
      method: 'POST'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || data.detail || 'Failed to conclude interview.');
    return data;
  },

  async getInterviewReport(sessionId) {
    if (!sessionId) throw new Error("A valid sessionId is required to retrieve the interview report.");
    const res = await fetch(`${API_BASE_URL}/interview/report/${sessionId}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || data.detail || 'Failed to fetch interview report.');
    return data;
  }
};
