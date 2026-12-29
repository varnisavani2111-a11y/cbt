import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  UploadCloud,
  BarChart3,
  FileJson,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Download,
  Search,
  Eye,
  Power,
  AlertTriangle,
  Users,
  Award,
  Target,
  Loader2,
  RefreshCw,
  Database,
} from 'lucide-react';
import { AttemptRecord, Profile, TestRecord } from '../types/cbt';
import { api } from '../lib/api';
import { validateTestJSON, ValidationResult } from '../lib/jsonValidator';
import { exportAttemptsToCSV, formatDuration } from '../lib/scoring';
import { MathText } from './MathText';
import { ResultDetailModal } from './ResultDetailModal';

interface AdminDashboardProps {
  profile: Profile;
  storagePersistent: boolean;
  onLogout: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  profile,
  storagePersistent,
  onLogout,
}) => {
  const [tab, setTab] = useState<'results' | 'upload' | 'tests'>('results');
  const [tests, setTests] = useState<TestRecord[]>([]);
  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const [examFilter, setExamFilter] = useState<'ALL' | 'JEE' | 'NEET'>('ALL');
  const [classFilter, setClassFilter] = useState<'ALL' | '11th' | '12th'>('ALL');
  const [testFilter, setTestFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [inspecting, setInspecting] = useState<{ attempt: AttemptRecord; test: TestRecord } | null>(null);

  const [fileName, setFileName] = useState<string>('');
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setGlobalError(null);
    try {
      const [testsRes, attemptsRes] = await Promise.all([api.getTests(), api.getAttempts()]);
      const testList = testsRes.tests || [];
      const profileMap = attemptsRes.profiles || {};

      const testMap: Record<string, TestRecord> = {};
      for (const t of testList) testMap[t.id] = t;

      const enriched: AttemptRecord[] = (attemptsRes.attempts || []).map((a) => ({
        ...a,
        test: testMap[a.test_id],
        student: profileMap[a.student_id],
      }));

      setTests(testList);
      setAttempts(enriched);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to load admin data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const filteredTestOptions = useMemo(() => {
    return tests.filter((t) => {
      if (examFilter !== 'ALL' && t.exam_type !== examFilter) return false;
      if (classFilter !== 'ALL' && t.target_class !== 'Both' && t.target_class !== classFilter) return false;
      return true;
    });
  }, [tests, examFilter, classFilter]);

  const filteredAttempts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return attempts
      .filter((a) => {
        if (examFilter !== 'ALL' && a.test?.exam_type !== examFilter) return false;
        if (classFilter !== 'ALL' && a.student?.student_class !== classFilter) return false;
        if (testFilter !== 'ALL' && a.test_id !== testFilter) return false;
        if (q) {
          const name = (a.student?.full_name || '').toLowerCase();
          const uname = (a.student?.username || '').toLowerCase();
          const testTitle = (a.test?.title || '').toLowerCase();
          if (!name.includes(q) && !uname.includes(q) && !testTitle.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const exA = a.student?.student_exam || a.test?.exam_type || 'ZZZ';
        const exB = b.student?.student_exam || b.test?.exam_type || 'ZZZ';
        if (examFilter === 'ALL' && exA !== exB) return exA.localeCompare(exB);
        const clsA = a.student?.student_class || '';
        const clsB = b.student?.student_class || '';
        if (classFilter === 'ALL' && clsA !== clsB) return clsA.localeCompare(clsB);
        return Number(b.total_score) - Number(a.total_score) || a.time_taken_seconds - b.time_taken_seconds;
      });
  }, [attempts, examFilter, classFilter, testFilter, searchQuery]);

  const analytics = useMemo(() => {
    const total = filteredAttempts.length;
    if (total === 0) {
      return { total: 0, avgScore: '0', highestScore: '0', avgAccuracy: '0', flagged: 0 };
    }
    const sumScore = filteredAttempts.reduce((acc, a) => acc + Number(a.total_score), 0);
    const highest = Math.max(...filteredAttempts.map((a) => Number(a.total_score)));
    const sumAcc = filteredAttempts.reduce((acc, a) => acc + Number(a.accuracy_percent), 0);
    const flagged = filteredAttempts.filter((a) => a.tab_switch_warnings > 0).length;

    return {
      total,
      avgScore: (sumScore / total).toFixed(1),
      highestScore: String(highest),
      avgAccuracy: (sumAcc / total).toFixed(1),
      flagged,
    };
  }, [filteredAttempts]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadSuccess(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.json')) {
      setFileName(file.name);
      setValidation({
        valid: false,
        errors: ['Only .json files are supported.'],
        subjectCounts: {},
      });
      return;
    }

    setFileName(file.name);
    const text = await file.text();
    setValidation(validateTestJSON(text));
  };

  const handlePublishTest = async () => {
    if (!validation?.valid || !validation.data) return;
    setUploading(true);
    setGlobalError(null);
    setUploadSuccess(null);

    try {
      const toPublish = validation.tests && validation.tests.length > 0 ? validation.tests : [validation.data];
      for (const payload of toPublish) {
        await api.publishTest(payload);
      }
      const summary = toPublish
        .map((p) => `"${p.title}" (${p.exam_type} • ${p.questions.length} Qs)`)
        .join(' & ');
      setUploadSuccess(`Published ${toPublish.length} test(s): ${summary} live for students!`);
      setValidation(null);
      setFileName('');
      await loadAdminData();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to publish test.');
    } finally {
      setUploading(false);
    }
  };

  const handleToggleLive = async (test: TestRecord) => {
    try {
      await api.toggleTestLive(test.id, !test.is_live);
      await loadAdminData();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to update test.');
    }
  };

  const handleDeleteTest = async (test: TestRecord) => {
    if (!window.confirm(`Delete "${test.title}" and ALL student attempts for this test?`)) return;
    try {
      await api.deleteTest(test.id);
      await loadAdminData();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to delete test.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-indigo-600">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-sm sm:text-base leading-tight">ApexCBT Single-Admin Portal</h1>
              <p className="text-xs text-slate-400">Signed in as @{profile.username}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAdminData()}
              className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white"
              title="Refresh Data"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-6">
        {!storagePersistent && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 text-xs sm:text-sm flex items-start gap-2.5">
            <Database className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong>Connect Vercel Storage (Upstash Redis) for Permanent Data:</strong> In Vercel, go to{' '}
              <strong>Storage → Create Database → Upstash Redis</strong> and connect it to both your Admin and Student
              Vercel projects so uploaded tests and student results sync permanently across all devices.
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          <button
            type="button"
            onClick={() => setTab('results')}
            className={`px-4 py-2 rounded-xl text-sm font-bold inline-flex items-center gap-2 ${
              tab === 'results'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            <BarChart3 className="w-4 h-4" /> Categorized Result Reports ({attempts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('upload')}
            className={`px-4 py-2 rounded-xl text-sm font-bold inline-flex items-center gap-2 ${
              tab === 'upload'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            <UploadCloud className="w-4 h-4" /> Upload Test (.json)
          </button>
          <button
            type="button"
            onClick={() => setTab('tests')}
            className={`px-4 py-2 rounded-xl text-sm font-bold inline-flex items-center gap-2 ${
              tab === 'tests'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            <FileJson className="w-4 h-4" /> Manage Tests ({tests.length})
          </button>
        </div>

        {globalError && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" /> {globalError}
          </div>
        )}

        {tab === 'results' && (
          <div className="space-y-5">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-xl bg-slate-100 p-1">
                    {(['ALL', 'JEE', 'NEET'] as const).map((ex) => (
                      <button
                        key={ex}
                        type="button"
                        onClick={() => {
                          setExamFilter(ex);
                          setTestFilter('ALL');
                        }}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                          examFilter === ex ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {ex === 'ALL' ? 'All Exams' : ex}
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex rounded-xl bg-slate-100 p-1">
                    {(['ALL', '11th', '12th'] as const).map((cls) => (
                      <button
                        key={cls}
                        type="button"
                        onClick={() => setClassFilter(cls)}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                          classFilter === cls ? 'bg-blue-700 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {cls === 'ALL' ? 'All Classes' : `Class ${cls}`}
                      </button>
                    ))}
                  </div>

                  <select
                    value={testFilter}
                    onChange={(e) => setTestFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white text-slate-700 max-w-xs"
                  >
                    <option value="ALL">All Tests ({filteredTestOptions.length})</option>
                    {filteredTestOptions.map((t) => (
                      <option key={t.id} value={t.id}>
                        [{t.exam_type} • {t.target_class}] {t.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <div className="relative flex-1 sm:w-64">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search student name or username..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={filteredAttempts.length === 0}
                    onClick={() =>
                      exportAttemptsToCSV(
                        filteredAttempts,
                        `ApexCBT_Results_${examFilter}_${classFilter}.csv`
                      )
                    }
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" /> Export CSV
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
              <div className="bg-white p-4 rounded-2xl border border-slate-200">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase">
                  <Users className="w-4 h-4 text-blue-600" /> Attempts
                </div>
                <div className="text-2xl font-extrabold text-slate-900 mt-1">{analytics.total}</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase">
                  <Award className="w-4 h-4 text-indigo-600" /> Avg Score
                </div>
                <div className="text-2xl font-extrabold text-slate-900 mt-1">{analytics.avgScore}</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase">
                  <Award className="w-4 h-4 text-emerald-600" /> Highest Score
                </div>
                <div className="text-2xl font-extrabold text-emerald-700 mt-1">{analytics.highestScore}</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase">
                  <Target className="w-4 h-4 text-blue-600" /> Avg Accuracy
                </div>
                <div className="text-2xl font-extrabold text-slate-900 mt-1">{analytics.avgAccuracy}%</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200 col-span-2 lg:col-span-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-red-600 uppercase">
                  <AlertTriangle className="w-4 h-4" /> Anti-Cheat Flags
                </div>
                <div className="text-2xl font-extrabold text-red-700 mt-1">{analytics.flagged}</div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              {loading ? (
                <div className="py-16 flex items-center justify-center text-slate-500 gap-2">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-600" /> Loading categorized reports...
                </div>
              ) : filteredAttempts.length === 0 ? (
                <div className="py-16 text-center text-slate-500 text-sm">
                  No student attempts match the selected category filters yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        <th className="py-3.5 px-4">Rank</th>
                        <th className="py-3.5 px-4">Student</th>
                        <th className="py-3.5 px-4">Category & Test</th>
                        <th className="py-3.5 px-4">Subject Breakdown</th>
                        <th className="py-3.5 px-4 text-right">Score</th>
                        <th className="py-3.5 px-4 text-right">Accuracy</th>
                        <th className="py-3.5 px-4 text-center">Warnings</th>
                        <th className="py-3.5 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredAttempts.map((a, index) => (
                        <tr key={a.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3.5 px-4 font-extrabold text-slate-700">#{index + 1}</td>
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-900">{a.student?.full_name || 'Student'}</div>
                            <div className="text-xs text-slate-500">@{a.student?.username}</div>
                            <div className="flex items-center gap-1 mt-1">
                              <span className="inline-block px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[11px] font-bold">
                                Class {a.student?.student_class || '-'}
                              </span>
                              {(a.student?.student_exam || a.test?.exam_type) && (
                                <span
                                  className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                                    (a.student?.student_exam || a.test?.exam_type) === 'JEE'
                                      ? 'bg-indigo-100 text-indigo-800'
                                      : 'bg-emerald-100 text-emerald-800'
                                  }`}
                                >
                                  {a.student?.student_exam || a.test?.exam_type}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold uppercase mr-1.5 ${
                                a.test?.exam_type === 'JEE'
                                  ? 'bg-indigo-100 text-indigo-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {a.test?.exam_type}
                            </span>
                            <div className="font-semibold text-slate-800 mt-0.5">{a.test?.title}</div>
                            <div className="text-[11px] text-slate-400">
                              {new Date(a.submitted_at).toLocaleString()} • {formatDuration(a.time_taken_seconds)}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex flex-wrap gap-1.5">
                              {Object.entries(a.subject_scores || {}).map(([subj, stats]) => (
                                <span
                                  key={subj}
                                  className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-medium"
                                >
                                  {subj.slice(0, 4)}: <strong>{stats.score}</strong>
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right font-extrabold text-slate-900 whitespace-nowrap">
                            {a.total_score}{' '}
                            <span className="text-xs font-normal text-slate-400">/ {a.max_marks}</span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-semibold text-emerald-700">
                            {a.accuracy_percent}%
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            {a.tab_switch_warnings > 0 ? (
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                                  a.auto_submitted_reason === 'anti_cheat_3_warnings'
                                    ? 'bg-red-100 text-red-700'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                <AlertTriangle className="w-3.5 h-3.5" />
                                {a.tab_switch_warnings}/3
                                {a.auto_submitted_reason === 'anti_cheat_3_warnings' ? ' Auto' : ''}
                              </span>
                            ) : (
                              <span className="text-xs font-semibold text-emerald-600">Clean (0)</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            {a.test && (
                              <button
                                type="button"
                                onClick={() => setInspecting({ attempt: a, test: a.test! })}
                                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1"
                              >
                                <Eye className="w-3.5 h-3.5" /> Sheet
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'upload' && (
          <div className="max-w-3xl mx-auto space-y-5">
            {uploadSuccess && (
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Test Published Successfully!</div>
                  <p className="mt-0.5">{uploadSuccess}</p>
                </div>
              </div>
            )}

            <div className="bg-white rounded-2xl border-2 border-dashed border-slate-300 p-8 text-center hover:border-blue-500 transition-colors">
              <UploadCloud className="w-12 h-12 text-blue-600 mx-auto mb-3" />
              <h2 className="text-lg font-bold text-slate-900">Upload Single Test `.json` File</h2>
              <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
                Select the `.json` file generated using the Teacher Prompt. Every question, option, LaTeX formula, and
                answer key is strictly validated before publishing.
              </p>

              <label className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-sm cursor-pointer shadow-sm">
                <FileJson className="w-4 h-4" />
                <span>{fileName ? `Selected: ${fileName}` : 'Choose .json File'}</span>
                <input type="file" accept=".json,application/json" onChange={handleFileChange} className="hidden" />
              </label>
            </div>

            {validation && !validation.valid && (
              <div className="bg-red-50 rounded-2xl border border-red-200 p-5 space-y-2">
                <div className="flex items-center gap-2 font-bold text-red-800 text-sm">
                  <AlertCircle className="w-5 h-5" /> Validation Failed ({validation.errors.length} error(s))
                </div>
                <ul className="list-disc pl-5 text-xs text-red-700 space-y-1">
                  {validation.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {validation && validation.valid && validation.data && (
              <div className="bg-white rounded-2xl border border-emerald-300 shadow-sm p-6 space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-emerald-700 font-bold text-sm">
                    <CheckCircle2 className="w-5 h-5" /> JSON Validated — Zero Errors Found!
                  </div>
                  <span className="px-2.5 py-0.5 rounded bg-blue-100 text-blue-800 text-xs font-bold">
                    {validation.data.exam_type} • Class {validation.data.target_class}
                  </span>
                </div>

                <div>
                  <h3 className="text-lg font-extrabold text-slate-900">{validation.data.title}</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Duration: {validation.data.duration_minutes} mins • Questions: {validation.data.questions.length} •
                    Max Marks: {validation.data.questions.length * validation.data.marking_scheme.correct} (Scheme: +
                    {validation.data.marking_scheme.correct} / {validation.data.marking_scheme.incorrect})
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {Object.entries(validation.subjectCounts).map(([subj, count]) => (
                    <span key={subj} className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold">
                      {subj}: {count} Questions
                    </span>
                  ))}
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Question #1 Rendering Preview ({validation.data.questions[0].subject})
                  </div>
                  <div className="text-sm text-slate-900 font-medium">
                    <MathText text={validation.data.questions[0].question} />
                  </div>
                  {validation.data.questions[0].type === "numerical" || !validation.data.questions[0].options ? (<div className="p-2.5 rounded-lg border bg-emerald-50 border-emerald-300 text-emerald-900 text-xs font-bold">Numerical Answer: {validation.data.questions[0].correct_answer}</div>) : (<div className="grid grid-cols-2 gap-2 text-xs pt-1">
                    {(['A', 'B', 'C', 'D'] as const).map((k) => (
                      <div
                        key={k}
                        className={`p-2 rounded-lg border ${
                          validation.data!.questions[0].correct_option === k
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-bold'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        {k}. <MathText text={validation.data!.questions[0].options?.[k] ?? ''} />
                      </div>
                    ))}
                  </div>)}
                </div>

                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => void handlePublishTest()}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
                >
                  {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
                  Publish {validation.tests && validation.tests.length > 1 ? `All ${validation.tests.length} Tests` : 'Live Test'} to Students
                </button>
              </div>
            )}
          </div>
        )}

        {tab === 'tests' && (
          <div className="space-y-3">
            {tests.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500 text-sm">
                No tests uploaded yet. Go to "Upload Test (.json)" to publish your first exam.
              </div>
            ) : (
              tests.map((t) => {
                const count = attempts.filter((a) => a.test_id === t.id).length;
                return (
                  <div
                    key={t.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                            t.exam_type === 'JEE'
                              ? 'bg-indigo-100 text-indigo-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {t.exam_type}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-semibold">
                          Class {t.target_class}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            t.is_live ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {t.is_live ? '● Live' : 'Closed'}
                        </span>
                      </div>
                      <h3 className="font-bold text-slate-900 mt-1">{t.title}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {t.total_questions} Qs • {t.duration_minutes} min • Max {t.max_marks} marks •{' '}
                        <strong>{count} student attempt(s)</strong>
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleLive(t)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border ${
                          t.is_live
                            ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                            : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" /> {t.is_live ? 'Close Test' : 'Make Live'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteTest(t)}
                        className="px-3.5 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </main>

      {inspecting && (
        <ResultDetailModal
          attempt={inspecting.attempt}
          test={inspecting.test}
          studentName={inspecting.attempt.student?.full_name}
          studentClass={inspecting.attempt.student?.student_class}
          onClose={() => setInspecting(null)}
        />
      )}
    </div>
  );
};
