import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setMsg('');
    setLoading(true);
    try {
      const data = await api.forgotPassword(email);
      setMsg(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto mt-16 p-6 bg-slate-800 rounded-xl text-slate-100">
      <h2 className="text-xl font-bold mb-4">Forgot password</h2>
      <form onSubmit={submit} className="space-y-4">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Your email"
          className="w-full p-2 rounded bg-slate-700"
        />
        <button disabled={loading} className="w-full py-2 bg-indigo-600 rounded font-semibold disabled:opacity-60">
          {loading ? 'Sending…' : 'Send reset link'}
        </button>
      </form>
      {msg && <p className="mt-3 text-green-400 text-sm">{msg}</p>}
      {error && <p className="mt-3 text-red-400 text-sm">{error}</p>}
      <Link to="/login" className="inline-block mt-4 text-sm text-slate-400 hover:text-white">
        ← Back to login
      </Link>
    </div>
  );
}