import React, { useMemo, useState } from 'react';
import {
  X,
  CheckCircle2,
  XCircle,
  MinusCircle,
  AlertTriangle,
  Clock,
  Award,
  Target,
} from 'lucide-react';
import { AttemptRecord, OptionKey, TestRecord } from '../types/cbt';
import { formatDuration, isAnswerCorrect, isNumericalQuestion } from '../lib/scoring';
import { MathText } from './MathText';

interface ResultDetailModalProps {
  attempt: AttemptRecord;
  test: TestRecord;
  studentName?: string;
  studentClass?: string;
  onClose: () => void;
}

type FilterType = 'all' | 'correct' | 'incorrect' | 'unattempted';

export const ResultDetailModal: React.FC<ResultDetailModalProps> = ({
  attempt,
  test,
  studentName,
  studentClass,
  onClose,
}) => {
  const [filter, setFilter] = useState<FilterType>('all');
  const [selectedSubject, setSelectedSubject] = useState<string>('ALL');

  const subjects = useMemo(
    () => Array.from(new Set(test.questions.map((q) => q.subject))),
    [test.questions]
  );

  const filteredQuestions = useMemo(() => {
    return test.questions.filter((q) => {
      if (selectedSubject !== 'ALL' && q.subject !== selectedSubject) return false;
      const raw = attempt.answers?.[String(q.id)] ?? null;
      const chosen = raw !== null && String(raw).trim() !== '' ? String(raw).trim() : null;
      if (filter === 'correct') return isAnswerCorrect(q, chosen);
      if (filter === 'incorrect') return chosen !== null && !isAnswerCorrect(q, chosen);
      if (filter === 'unattempted') return chosen === null;
      return true;
    });
  }, [test.questions, attempt.answers, filter, selectedSubject]);

  const percentage =
    attempt.max_marks > 0
      ? Math.max(0, (Number(attempt.total_score) / Number(attempt.max_marks)) * 100).toFixed(1)
      : '0.0';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
      <div className="bg-white w-full max-w-5xl max-h-[92vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200">
        {/* Top Bar */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-blue-600 text-[11px] font-bold uppercase">
                {test.exam_type}
              </span>
              <span className="text-xs text-slate-300">Class {test.target_class}</span>
              {studentName && (
                <span className="text-xs text-slate-300">
                  • {studentName} {studentClass ? `(${studentClass})` : ''}
                </span>
              )}
            </div>
            <h2 className="text-lg font-bold mt-0.5">{test.title} — Detailed Scorecard</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto p-6 space-y-6">
          {/* Anti-Cheat Banner if triggered */}
          {attempt.tab_switch_warnings > 0 && (
            <div
              className={`p-3.5 rounded-xl border flex items-center gap-3 text-sm ${
                attempt.auto_submitted_reason === 'anti_cheat_3_warnings'
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <div>
                <span className="font-semibold">
                  Anti-Cheat Log: {attempt.tab_switch_warnings} tab-switch / window-leave warning(s) recorded.
                </span>{' '}
                {attempt.auto_submitted_reason === 'anti_cheat_3_warnings' &&
                  'Test was automatically submitted after reaching 3 warnings.'}
              </div>
            </div>
          )}

          {/* Top Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div className="p-4 rounded-xl bg-blue-50 border border-blue-100">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-700 uppercase">
                <Award className="w-4 h-4" /> Total Score
              </div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">
                {attempt.total_score} <span className="text-sm font-medium text-slate-500">/ {attempt.max_marks}</span>
              </div>
              <div className="text-xs text-blue-700 mt-0.5">{percentage}% of max marks</div>
            </div>

            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-100">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 uppercase">
                <Target className="w-4 h-4" /> Accuracy
              </div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">{attempt.accuracy_percent}%</div>
              <div className="text-xs text-emerald-700 mt-0.5">
                {attempt.correct_count} Correct • {attempt.incorrect_count} Wrong
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 uppercase">
                <Clock className="w-4 h-4" /> Time Taken
              </div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">
                {formatDuration(attempt.time_taken_seconds)}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">Out of {test.duration_minutes} min</div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs font-semibold text-slate-600 uppercase">Attempt Summary</div>
              <div className="flex items-center gap-3 mt-2 text-xs font-semibold">
                <span className="text-emerald-600">✓ {attempt.correct_count}</span>
                <span className="text-red-600">✗ {attempt.incorrect_count}</span>
                <span className="text-slate-500">− {attempt.unattempted_count}</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Scheme: +{test.marking_scheme.correct} / {test.marking_scheme.incorrect}
              </div>
            </div>
          </div>

          {/* Subject-wise Breakdown */}
          <div>
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-2.5">
              Subject-Wise Performance
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {Object.entries(attempt.subject_scores || {}).map(([subj, stats]) => (
                <div key={subj} className="p-4 rounded-xl border border-slate-200 bg-white">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{subj}</span>
                    <span className="text-sm font-bold text-blue-700">
                      {stats.score} / {stats.max_marks}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-3 text-xs text-slate-600">
                    <span className="text-emerald-600 font-medium">Correct: {stats.correct}</span>
                    <span className="text-red-600 font-medium">Wrong: {stats.incorrect}</span>
                    <span className="text-slate-500">Skip: {stats.unattempted}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Question-by-Question Review */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                Answer Key & Solutions ({filteredQuestions.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedSubject}
                  onChange={(e) => setSelectedSubject(e.target.value)}
                  className="text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="ALL">All Subjects</option>
                  {subjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                {(['all', 'correct', 'incorrect', 'unattempted'] as FilterType[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFilter(f)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                      filter === f
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              {filteredQuestions.map((q) => {
                const raw = attempt.answers?.[String(q.id)] ?? null;
                const chosen = raw !== null && String(raw).trim() !== '' ? String(raw).trim() : null;
                const isCorrect = isAnswerCorrect(q, chosen);
                const isUnattempted = chosen === null;

                return (
                  <div key={q.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/60">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-800">
                          Q{q.id}
                        </span>
                        <span className="text-xs font-semibold text-blue-700">{q.subject}</span>
                      </div>
                      {isUnattempted ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                          <MinusCircle className="w-4 h-4" /> Unattempted (0)
                        </span>
                      ) : isCorrect ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-4 h-4" /> Correct (+{test.marking_scheme.correct})
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600">
                          <XCircle className="w-4 h-4" /> Incorrect ({test.marking_scheme.incorrect})
                        </span>
                      )}
                    </div>

                    <div className="text-sm text-slate-900 font-medium mb-3">
                      <MathText text={q.question} />
                    </div>

                    {q.image_url && (
                      <img
                        src={q.image_url}
                        alt={`Question ${q.id}`}
                        className="max-h-56 rounded-lg border border-slate-200 mb-3"
                      />
                    )}

                    {isNumericalQuestion(q) ? (<div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm"><div className={`px-3 py-2 rounded-lg border ${isUnattempted ? "bg-white border-slate-200 text-slate-500" : isCorrect ? "bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold" : "bg-red-50 border-red-400 text-red-900 font-semibold"}`}><span className="font-bold">Your Answer: </span>{chosen ?? "Unattempted"}</div><div className="px-3 py-2 rounded-lg border bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold"><span className="font-bold">Correct Answer: </span>{q.correct_answer}{typeof q.tolerance === "number" && q.tolerance > 0 ? ` (±${q.tolerance})` : ""}</div></div>) : (<div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(['A', 'B', 'C', 'D'] as OptionKey[]).map((key) => {
                        const isRightOpt = key === q.correct_option;
                        const isUserOpt = key === chosen;

                        let style = 'bg-white border-slate-200 text-slate-700';
                        if (isRightOpt) {
                          style = 'bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold';
                        } else if (isUserOpt && !isRightOpt) {
                          style = 'bg-red-50 border-red-400 text-red-900 font-semibold';
                        }

                        return (
                          <div key={key} className={`px-3 py-2 rounded-lg border text-sm flex items-start gap-2 ${style}`}>
                            <span className="font-bold shrink-0">{key}.</span>
                            <div className="space-y-1.5 flex-1">{q.options?.[key] && <MathText text={q.options[key]} />}{q.option_images?.[key] && <img src={q.option_images[key]} alt={Option } className="max-h-32 rounded border border-slate-200 bg-white p-0.5" />}</div>
                          </div>
                        );
                      })}
                    </div>)}

                    {q.explanation && (
                      <div className="mt-3 p-3 rounded-lg bg-blue-50/70 border border-blue-100 text-xs text-slate-800">
                        <span className="font-bold text-blue-800">Solution: </span>
                        <MathText text={q.explanation} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
