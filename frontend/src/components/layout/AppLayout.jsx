import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const navCls = ({ isActive }) =>
  `text-sm font-semibold px-3 py-1.5 rounded-lg transition ${isActive ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`;

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => { logout(); navigate('/login', { replace: true }); };

  return (
    <div className="min-h-screen flex flex-col bg-slate-900 text-slate-100">
      <header className="border-b border-slate-800 sticky top-0 z-50 bg-slate-900/80 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <Link to="/dashboard" className="text-xl font-black text-indigo-400">Prep-Pilot</Link>
          <nav className="flex items-center gap-2">
            <NavLink to="/setup" className={navCls}>Profile & JD</NavLink>
            <NavLink to="/dashboard" className={navCls}>Dashboard</NavLink>
          </nav>
          <div className="flex items-center gap-3">
            <span className="text-sm text-slate-400 hidden sm:inline">{user?.full_name || user?.email}</span>
            <button onClick={handleLogout} className="text-sm px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800">
              Logout
            </button>
          </div>
        </div>
      </header>
      <main className="flex-1"><Outlet /></main>
    </div>
  );
}