import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  History,
  LogOut,
  PlayCircle,
  CheckCircle2,
  Clock,
  Award,
  AlertTriangle,
  Eye,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { AttemptRecord, Profile, TestRecord } from '../types/cbt';
import { api } from '../lib/api';
import { formatDuration } from '../lib/scoring';
import { ResultDetailModal } from './ResultDetailModal';

interface StudentDashboardProps {
  profile: Profile;
  onStartTest: (test: TestRecord) => void;
  onLogout: () => void;
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  profile,
  onStartTest,
  onLogout,
}) => {
  const [tab, setTab] = useState<'live' | 'results'>('live');
  const [tests, setTests] = useState<TestRecord[]>([]);
  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewingResult, setViewingResult] = useState<{ attempt: AttemptRecord; test: TestRecord } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [testsRes, attemptsRes] = await Promise.all([api.getTests(), api.getAttempts()]);
      setTests(testsRes.tests || []);
      setAttempts(attemptsRes.attempts || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tests and results.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const attemptsByTestId = useMemo(() => {
    const map: Record<string, AttemptRecord> = {};
    for (const a of attempts) map[a.test_id] = a;
    return map;
  }, [attempts]);

  const testsById = useMemo(() => {
    const map: Record<string, TestRecord> = {};
    for (const t of tests) map[t.id] = t;
    return map;
  }, [tests]);

  const liveTests = useMemo(
    () =>
      tests.filter(
        (t) =>
          t.is_live &&
          (t.target_class === 'Both' || t.target_class === profile.student_class) &&
          (!profile.student_exam || profile.student_exam === 'Admin' || t.exam_type === profile.student_exam)
      ),
    [tests, profile.student_class, profile.student_exam]
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-700 text-white flex items-center justify-center font-extrabold text-sm">
              CBT
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2"><h1 className="font-bold text-slate-900 text-sm sm:text-base leading-tight">ApexCBT Student Portal</h1><span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-bold tracking-wide">Designed by Varni Savani</span></div>
              <p className="text-xs text-slate-500">
                {profile.full_name} (@{profile.username}) •{' '}
                <span className="font-semibold text-blue-700">Class {profile.student_class}</span>
                {profile.student_exam && profile.student_exam !== 'Admin' && (
                  <>
                    {' '}&bull;{' '}
                    <span className={`font-bold ${profile.student_exam === 'JEE' ? 'text-indigo-700' : 'text-emerald-700'}`}>
                      {profile.student_exam}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadData()}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="px-3.5 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-7 space-y-6">
        <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
          <button
            type="button"
            onClick={() => setTab('live')}
            className={`px-4 py-2 rounded-xl text-sm font-bold inline-flex items-center gap-2 transition-colors ${
              tab === 'live'
                ? 'bg-blue-700 text-white shadow-sm'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Live Available Tests ({liveTests.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('results')}
            className={`px-4 py-2 rounded-xl text-sm font-bold inline-flex items-center gap-2 transition-colors ${
              tab === 'results'
                ? 'bg-blue-700 text-white shadow-sm'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            <History className="w-4 h-4" />
            Past Test Results ({attempts.length})
          </button>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>
        )}

        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center text-slate-500 gap-2">
            <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
            <span className="text-sm font-medium">Loading your tests & results...</span>
          </div>
        ) : tab === 'live' ? (
          liveTests.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
              <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h2 className="text-base font-bold text-slate-800">No Live Tests Available Yet</h2>
              <p className="text-sm text-slate-500 mt-1">
                When your teacher uploads a new Class {profile.student_class} JEE/NEET test, it will appear here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {liveTests.map((t) => {
                const existingAttempt = attemptsByTestId[t.id];
                const subjects = Array.from(new Set(t.questions.map((q) => q.subject)));

                return (
                  <div
                    key={t.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-md text-xs font-extrabold uppercase ${
                              t.exam_type === 'JEE'
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {t.exam_type}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-xs font-semibold">
                            Class {t.target_class}
                          </span>
                        </div>
                        {existingAttempt ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Attempted
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200">
                            ● Live Now
                          </span>
                        )}
                      </div>

                      <h3 className="text-base font-bold text-slate-900">{t.title}</h3>
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {subjects.map((s) => (
                          <span key={s} className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                            {s}
                          </span>
                        ))}
                      </div>

                      <div className="grid grid-cols-3 gap-2 mt-4 text-xs text-slate-600">
                        <div className="p-2 rounded-lg bg-slate-50">
                          <div className="text-slate-400">Questions</div>
                          <div className="font-bold text-slate-800">{t.total_questions}</div>
                        </div>
                        <div className="p-2 rounded-lg bg-slate-50">
                          <div className="text-slate-400">Duration</div>
                          <div className="font-bold text-slate-800">{t.duration_minutes} min</div>
                        </div>
                        <div className="p-2 rounded-lg bg-slate-50">
                          <div className="text-slate-400">Max Marks</div>
                          <div className="font-bold text-slate-800">{t.max_marks}</div>
                        </div>
                      </div>
                    </div>

                    {existingAttempt ? (
                      <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                        <div className="text-xs text-slate-600">
                          Your Score:{' '}
                          <span className="font-extrabold text-slate-900">
                            {existingAttempt.total_score} / {existingAttempt.max_marks}
                          </span>{' '}
                          (1-attempt limit used)
                        </div>
                        <button
                          type="button"
                          onClick={() => setViewingResult({ attempt: existingAttempt, test: t })}
                          className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <Eye className="w-3.5 h-3.5" /> View Result
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onStartTest(t)}
                        className="w-full py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-sm"
                      >
                        <PlayCircle className="w-4 h-4" /> Start CBT Test (1 Attempt Only)
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : attempts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
            <History className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h2 className="text-base font-bold text-slate-800">No Past Results Yet</h2>
            <p className="text-sm text-slate-500 mt-1">
              Complete a live test to view your scorecard, subject breakdown, and full solutions here.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {attempts.map((a) => {
              const test = testsById[a.test_id];
              return (
                <div
                  key={a.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {test && (
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                            test.exam_type === 'JEE'
                              ? 'bg-indigo-100 text-indigo-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {test.exam_type}
                        </span>
                      )}
                      <span className="text-xs text-slate-500">
                        Submitted {new Date(a.submitted_at).toLocaleString()}
                      </span>
                      {a.tab_switch_warnings > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-50 text-red-700 text-[11px] font-bold">
                          <AlertTriangle className="w-3 h-3" /> {a.tab_switch_warnings} Warning(s)
                        </span>
                      )}
                    </div>
                    <h3 className="font-bold text-slate-900">{test?.title || 'Completed Test'}</h3>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 pt-1">
                      <span className="inline-flex items-center gap-1 font-bold text-blue-700">
                        <Award className="w-3.5 h-3.5" /> Score: {a.total_score} / {a.max_marks}
                      </span>
                      <span>Accuracy: {a.accuracy_percent}%</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" /> {formatDuration(a.time_taken_seconds)}
                      </span>
                      <span className="text-emerald-700">✓ {a.correct_count}</span>
                      <span className="text-red-600">✗ {a.incorrect_count}</span>
                    </div>
                  </div>

                  {test && (
                    <button
                      type="button"
                      onClick={() => setViewingResult({ attempt: a, test })}
                      className="px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Eye className="w-4 h-4" /> Detailed Report & Solutions
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>

      {viewingResult && (
        <ResultDetailModal
          attempt={viewingResult.attempt}
          test={viewingResult.test}
          studentName={profile.full_name}
          studentClass={profile.student_class}
          onClose={() => setViewingResult(null)}
        />
      )}
    </div>
  );
};
