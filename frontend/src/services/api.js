const API_BASE_URL = import.meta.env?.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api/v1';

// ← NEW: adds "Authorization: Bearer <token>" when the user is logged in
const authHeaders = (extra = {}) => {
  const token = localStorage.getItem('prep_pilot_token');
  return token ? { ...extra, Authorization: `Bearer ${token}` } : extra;
};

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

  async forgotPassword(email) {
    const res = await fetch(`${API_BASE_URL}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Request failed');
    return res.json();
  },

  async resetPassword(token, newPassword) {
    const res = await fetch(`${API_BASE_URL}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, new_password: newPassword })
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Reset failed');
    return res.json();
  },

  async setupProfile(formData) {
    const res = await fetch(`${API_BASE_URL}/profile/setup`, {
      method: 'POST',
      headers: authHeaders(),                                   // ← CHANGED
      body: formData
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Profile setup failed');
    return res.json();
  },

  async analyzeResume(sessionId = 1) {
    const res = await fetch(`${API_BASE_URL}/resume/analyze/${sessionId}`, {
      method: 'POST',
      headers: authHeaders()                                    // ← CHANGED
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Resume analysis failed');
    return res.json();
  },

  async submitAptitude(sessionId = 1, scores) {
    const res = await fetch(`${API_BASE_URL}/aptitude/submit/${sessionId}`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),   // ← CHANGED
      body: JSON.stringify(scores)
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Aptitude submission failed');
    return res.json();
  },

  async submitInterview(sessionId = 1, interviewData) {
    const res = await fetch(`${API_BASE_URL}/interview/submit/${sessionId}`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),   // ← CHANGED
      body: JSON.stringify(interviewData)
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Interview submission failed');
    return res.json();
  },

  async getDashboard(sessionId = 1) {
    const res = await fetch(`${API_BASE_URL}/dashboard/${sessionId}`, {
      headers: authHeaders()                                    // ← CHANGED
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Dashboard fetch failed');
    return res.json();
  }
};