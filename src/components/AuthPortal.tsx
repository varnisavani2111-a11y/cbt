import React, { useState } from 'react';
import {
  ShieldCheck,
  GraduationCap,
  AtSign,
  Lock,
  User,
  AlertCircle,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import { Profile } from '../types/cbt';
import { api, PORTAL_MODE, setAuthToken } from '../lib/api';

interface AuthPortalProps {
  onAuthenticated: (user: Profile, storagePersistent: boolean) => void;
}

export const AuthPortal: React.FC<AuthPortalProps> = ({ onAuthenticated }) => {
  const isAdminPortal = PORTAL_MODE === 'admin';

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [studentClass, setStudentClass] = useState<'11th' | '12th'>('11th');
  const [studentExam, setStudentExam] = useState<'JEE' | 'NEET'>('JEE');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const cleanUser = username.trim().toLowerCase();

      if (isAdminPortal) {
        const res = await api.loginAdmin({ username: cleanUser, password });
        setAuthToken(res.token);
        onAuthenticated(res.user, res.storage_persistent);
        return;
      }

      if (mode === 'register') {
        const res = await api.registerStudent({
          full_name: fullName.trim(),
          student_class: studentClass,
          student_exam: studentExam,
          username: cleanUser,
          password,
        });
        setAuthToken(res.token);
        onAuthenticated(res.user, res.storage_persistent);
      } else {
        const res = await api.loginStudent({ username: cleanUser, password });
        setAuthToken(res.token);
        onAuthenticated(res.user, res.storage_persistent);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 px-4 py-10">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div
          className={`px-7 py-6 text-white ${
            isAdminPortal
              ? 'bg-gradient-to-r from-slate-900 to-indigo-900'
              : 'bg-gradient-to-r from-blue-700 to-indigo-700'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-white/15 backdrop-blur">
              {isAdminPortal ? <ShieldCheck className="w-7 h-7" /> : <GraduationCap className="w-7 h-7" />}
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">
                {isAdminPortal ? 'ApexCBT Admin Portal' : 'ApexCBT Student Portal'}
              </h1>
              <div className="mt-1.5 inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/20 border border-white/30 text-[11px] font-bold tracking-wide text-white">Designed by Varni Savani</div>
              <p className="text-xs text-blue-100 mt-1">
                {isAdminPortal
                  ? 'Single-Admin Test Upload & Result Analytics'
                  : 'JEE Main & NEET UG Computer-Based Testing'}
              </p>
            </div>
          </div>
        </div>

        {/* Mode Switcher (Student Portal Only) */}
        {!isAdminPortal && (
          <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`py-3 text-sm font-semibold transition-colors ${
                mode === 'login'
                  ? 'bg-white text-blue-700 border-b-2 border-blue-600'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Student Login
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`py-3 text-sm font-semibold transition-colors ${
                mode === 'register'
                  ? 'bg-white text-blue-700 border-b-2 border-blue-600'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              New Registration
            </button>
          </div>
        )}

        <div className="p-7">
          {error && (
            <div className="mb-4 flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {!isAdminPortal && mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Aarav Patel"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                    Class
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    {(['11th', '12th'] as const).map((cls) => (
                      <button
                        key={cls}
                        type="button"
                        onClick={() => setStudentClass(cls)}
                        className={`py-2.5 px-4 rounded-xl border text-sm font-semibold transition-all ${
                          studentClass === cls
                            ? 'border-blue-600 bg-blue-50 text-blue-700 ring-2 ring-blue-200'
                            : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        Class {cls}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                    Exam Stream
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    {(['JEE', 'NEET'] as const).map((ex) => (
                      <button
                        key={ex}
                        type="button"
                        onClick={() => setStudentExam(ex)}
                        className={`py-2.5 px-4 rounded-xl border text-sm font-semibold transition-all ${
                          studentExam === ex
                            ? ex === 'JEE'
                              ? 'border-indigo-600 bg-indigo-50 text-indigo-700 ring-2 ring-indigo-200'
                              : 'border-emerald-600 bg-emerald-50 text-emerald-700 ring-2 ring-emerald-200'
                            : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {ex}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                {isAdminPortal ? 'Admin Username' : 'Username'}
              </label>
              <div className="relative">
                <AtSign className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={isAdminPortal ? 'admin' : 'e.g. aarav_11'}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className={`w-full py-3 px-4 rounded-xl text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 ${
                isAdminPortal
                  ? 'bg-slate-900 hover:bg-slate-800'
                  : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>
                    {isAdminPortal
                      ? 'Sign In to Admin Portal'
                      : mode === 'register'
                      ? 'Create Student Account'
                      : 'Sign In'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
