import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../services/api';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const navigate = useNavigate();

  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!token) return setError('Reset token is missing from the link.');
    if (pw.length < 8) return setError('Password must be at least 8 characters.');
    if (pw !== pw2) return setError('Passwords do not match.');

    setLoading(true);
    try {
      const data = await api.resetPassword(token, pw);
      setMsg(data.message);
      setTimeout(() => navigate('/login', { replace: true }), 1500);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto mt-16 p-6 bg-slate-800 rounded-xl text-slate-100">
      <h2 className="text-xl font-bold mb-4">Set a new password</h2>
      <form onSubmit={submit} className="space-y-4">
        <input
          type="password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          placeholder="New password"
          className="w-full p-2 rounded bg-slate-700"
        />
        <input
          type="password"
          value={pw2}
          onChange={(e) => setPw2(e.target.value)}
          placeholder="Confirm password"
          className="w-full p-2 rounded bg-slate-700"
        />
        <button disabled={loading || !!msg} className="w-full py-2 bg-indigo-600 rounded font-semibold disabled:opacity-60">
          {loading ? 'Saving…' : 'Reset password'}
        </button>
      </form>
      {msg && <p className="mt-3 text-green-400 text-sm">{msg} Redirecting to login…</p>}
      {error && (
        <p className="mt-3 text-red-400 text-sm">
          {error}{' '}
          <Link to="/forgot-password" className="underline">Request a new link</Link>
        </p>
      )}
    </div>
  );
}