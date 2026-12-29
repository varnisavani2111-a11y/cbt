import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  ShieldAlert,
  Send,
  CheckCircle2,
  Bookmark,
  RotateCcw,
  Maximize2,
  Loader2,
} from 'lucide-react';
import { OptionKey, Profile, QuestionStatus, TestRecord } from '../types/cbt';
import { computeExamScore, formatDuration, isNumericalQuestion } from '../lib/scoring';
import { api } from '../lib/api';
import { MathText } from './MathText';

interface CBTExamInterfaceProps {
  test: TestRecord;
  profile: Profile;
  onSubmitted: () => void;
  onCancel: () => void;
}

const MAX_WARNINGS = 3;

export const CBTExamInterface: React.FC<CBTExamInterfaceProps> = ({
  test,
  profile,
  onSubmitted,
  onCancel,
}) => {
  const [started, setStarted] = useState(false);
  const [agreed, setAgreed] = useState(false);

  const subjects = useMemo(
    () => Array.from(new Set(test.questions.map((q) => q.subject))),
    [test.questions]
  );
  const [activeSubject, setActiveSubject] = useState<string>(subjects[0] || '');
  const [currentIndex, setCurrentIndex] = useState<number>(0);

  const [answers, setAnswers] = useState<Record<string, string | null>>({});
  const [visited, setVisited] = useState<Record<string, boolean>>({});
  const [marked, setMarked] = useState<Record<string, boolean>>({});
  const [selectedOption, setSelectedOption] = useState<string | null>(null);

  const totalSeconds = test.duration_minutes * 60;
  const [secondsLeft, setSecondsLeft] = useState<number>(totalSeconds);

  const [warnings, setWarnings] = useState<number>(0);
  const [warningModal, setWarningModal] = useState<string | null>(null);
  const lastViolationRef = useRef<number>(0);

  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submittedRef = useRef<boolean>(false);

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const secondsLeftRef = useRef(secondsLeft);
  secondsLeftRef.current = secondsLeft;
  const warningsRef = useRef(warnings);
  warningsRef.current = warnings;

  const currentQuestion = test.questions[currentIndex];

  useEffect(() => {
    if (!started || !currentQuestion) return;
    const qKey = String(currentQuestion.id);
    setSelectedOption(answers[qKey] ?? null);
    setVisited((prev) => (prev[qKey] ? prev : { ...prev, [qKey]: true }));
    setActiveSubject(currentQuestion.subject);
  }, [started, currentIndex, currentQuestion, answers]);

  const submitExam = useCallback(
    async (autoReason: string | null = null, finalWarnings?: number) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);
      setSubmitError(null);

      try {
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }

        const latestAnswers = answersRef.current;
        const computed = computeExamScore(test, latestAnswers);
        const timeTaken = Math.max(1, totalSeconds - secondsLeftRef.current);

        await api.submitAttempt({
          test_id: test.id,
          answers: latestAnswers,
          subject_scores: computed.subject_scores,
          total_score: computed.total_score,
          max_marks: computed.max_marks,
          correct_count: computed.correct_count,
          incorrect_count: computed.incorrect_count,
          unattempted_count: computed.unattempted_count,
          accuracy_percent: computed.accuracy_percent,
          time_taken_seconds: timeTaken,
          tab_switch_warnings: finalWarnings ?? warningsRef.current,
          auto_submitted_reason: autoReason,
        });

        onSubmitted();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unexpected submission error.';
        if (msg.toLowerCase().includes('already attempted')) {
          onSubmitted();
          return;
        }
        submittedRef.current = false;
        setSubmitError(`Submission failed: ${msg}. Please click Submit again.`);
        setSubmitting(false);
      }
    },
    [onSubmitted, test, totalSeconds]
  );

  useEffect(() => {
    if (!started) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          void submitExam('time_expired');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [started, submitExam]);

  useEffect(() => {
    if (!started) return;

    const triggerViolation = (reason: string) => {
      if (submittedRef.current) return;
      const now = Date.now();
      if (now - lastViolationRef.current < 1500) return;
      lastViolationRef.current = now;

      setWarnings((prev) => {
        const next = prev + 1;
        warningsRef.current = next;
        if (next >= MAX_WARNINGS) {
          setWarningModal(
            `WARNING ${next} OF ${MAX_WARNINGS}: ${reason}. Maximum warnings reached — your test is being automatically submitted.`
          );
          void submitExam('anti_cheat_3_warnings', next);
        } else {
          setWarningModal(
            `WARNING ${next} OF ${MAX_WARNINGS}: ${reason}. Switching tabs or leaving the exam window ${MAX_WARNINGS} times will automatically submit your test!`
          );
        }
        return next;
      });
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        triggerViolation('Tab switch or minimized browser detected');
      }
    };

    const handleWindowBlur = () => {
      triggerViolation('Window focus lost');
    };

    const blockEvent = (e: Event) => {
      e.preventDefault();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'F12' ||
        ((e.ctrlKey || e.metaKey) && ['c', 'v', 'x', 'u', 'p'].includes(e.key.toLowerCase())) ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'j', 'c'].includes(e.key.toLowerCase()))
      ) {
        e.preventDefault();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('contextmenu', blockEvent);
    document.addEventListener('copy', blockEvent);
    document.addEventListener('cut', blockEvent);
    document.addEventListener('paste', blockEvent);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('contextmenu', blockEvent);
      document.removeEventListener('copy', blockEvent);
      document.removeEventListener('cut', blockEvent);
      document.removeEventListener('paste', blockEvent);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [started, submitExam]);

  const handleStartExam = () => {
    document.documentElement.requestFullscreen?.().catch(() => {});
    setStarted(true);
    if (test.questions[0]) {
      setVisited({ [String(test.questions[0].id)]: true });
    }
  };

  const getQuestionStatus = (qId: number): QuestionStatus => {
    const key = String(qId);
    const isVisited = Boolean(visited[key]);
    const val = answers[key]; const hasAns = val !== null && val !== undefined && String(val).trim() !== '';
    const isMarked = Boolean(marked[key]);

    if (!isVisited) return 'not_visited';
    if (hasAns && isMarked) return 'answered_marked';
    if (isMarked) return 'marked';
    if (hasAns) return 'answered';
    return 'not_answered';
  };

  const statusCounts = useMemo(() => {
    const counts = {
      not_visited: 0,
      not_answered: 0,
      answered: 0,
      marked: 0,
      answered_marked: 0,
    };
    for (const q of test.questions) {
      counts[getQuestionStatus(q.id)] += 1;
    }
    return counts;
  }, [test.questions, visited, answers, marked]);

  const goToNext = () => {
    if (currentIndex < test.questions.length - 1) {
      setCurrentIndex(currentIndex + 1);
    }
  };

  const handleSaveAndNext = () => {
    const key = String(currentQuestion.id);
    const cleaned = selectedOption !== null && selectedOption.trim() !== '' ? selectedOption.trim() : null; setAnswers((prev) => ({ ...prev, [key]: cleaned }));
    setMarked((prev) => ({ ...prev, [key]: false }));
    goToNext();
  };

  const handleSaveAndMarkForReview = () => {
    const key = String(currentQuestion.id);
    const cleaned = selectedOption !== null && selectedOption.trim() !== '' ? selectedOption.trim() : null; setAnswers((prev) => ({ ...prev, [key]: cleaned }));
    setMarked((prev) => ({ ...prev, [key]: true }));
    goToNext();
  };

  const handleMarkForReviewAndNext = () => {
    const key = String(currentQuestion.id);
    setMarked((prev) => ({ ...prev, [key]: true }));
    goToNext();
  };

  const handleClearResponse = () => {
    const key = String(currentQuestion.id);
    setSelectedOption(null);
    setAnswers((prev) => ({ ...prev, [key]: null }));
    setMarked((prev) => ({ ...prev, [key]: false }));
  };

  const switchSubject = (subj: string) => {
    setActiveSubject(subj);
    const firstIdx = test.questions.findIndex((q) => q.subject === subj);
    if (firstIdx !== -1) {
      setCurrentIndex(firstIdx);
    }
  };

  const subjectQuestions = useMemo(
    () =>
      test.questions
        .map((q, idx) => ({ q, idx }))
        .filter((item) => item.q.subject === activeSubject),
    [test.questions, activeSubject]
  );

  if (!started) {
    return (
      <div className="min-h-screen bg-slate-100 py-8 px-4">
        <div className="max-w-3xl mx-auto bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
          <div className="bg-blue-800 text-white px-6 py-5">
            <div className="flex items-center justify-between">
              <div>
                <span className="px-2.5 py-0.5 rounded bg-blue-600 text-xs font-bold uppercase">
                  {test.exam_type} CBT Examination
                </span>
                <h1 className="text-xl font-bold mt-1.5">{test.title}</h1>
              </div>
              <button
                type="button"
                onClick={onCancel}
                className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20"
              >
                Back to Dashboard
              </button>
            </div>
          </div>

          <div className="p-6 space-y-5 text-sm text-slate-700">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Duration</div>
                <div className="font-bold text-slate-900">{test.duration_minutes} Minutes</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Total Questions</div>
                <div className="font-bold text-slate-900">{test.total_questions} MCQs</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Maximum Marks</div>
                <div className="font-bold text-slate-900">{test.max_marks} Marks</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Marking Scheme</div>
                <div className="font-bold text-slate-900">
                  +{test.marking_scheme.correct} / {test.marking_scheme.incorrect}
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 space-y-1.5">
              <div className="font-bold flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-red-600" /> Strict Anti-Cheat & One-Time Attempt Rules
              </div>
              <ul className="list-disc pl-5 text-xs space-y-1">
                <li>
                  You get <strong>strictly ONE attempt</strong> for this test. Once submitted, you cannot retake it.
                </li>
                <li>
                  Do <strong>NOT</strong> switch browser tabs, open other apps, or minimize the exam window.
                </li>
                <li>
                  Every tab/window switch triggers a warning. On the <strong>3rd warning</strong>, your test will be{' '}
                  <strong>automatically submitted</strong> immediately.
                </li>
                <li>Right-click, copy, paste, and inspect shortcuts are disabled during the exam.</li>
              </ul>
            </div>

            <div>
              <h3 className="font-bold text-slate-900 mb-2">Question Palette Legend</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 flex items-center justify-center font-bold rounded nta-not-visited">1</span>
                  <span>You have not visited the question yet.</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 flex items-center justify-center font-bold nta-not-answered">2</span>
                  <span>You have not answered the question.</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 flex items-center justify-center font-bold nta-answered">3</span>
                  <span>You have answered the question.</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 flex items-center justify-center font-bold nta-marked">4</span>
                  <span>Marked for review (not answered).</span>
                </div>
                <div className="flex items-center gap-2.5 sm:col-span-2">
                  <span className="w-7 h-7 flex items-center justify-center font-bold nta-answered-marked">
                    5
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 border border-white absolute -bottom-0.5 -right-0.5" />
                  </span>
                  <span>Answered & Marked for Review (will be considered for evaluation).</span>
                </div>
              </div>
            </div>

            <label className="flex items-start gap-3 p-3.5 rounded-xl bg-blue-50 border border-blue-200 cursor-pointer">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-blue-600"
              />
              <span className="text-xs text-slate-800">
                I have read all instructions and understand that this is a single-attempt exam and switching tabs 3
                times will automatically submit my test.
              </span>
            </label>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={!agreed}
                onClick={handleStartExam}
                className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-bold text-sm inline-flex items-center gap-2"
              >
                <Maximize2 className="w-4 h-4" /> I am ready to begin
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isTimeCritical = secondsLeft <= 300;

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 no-select">
      <header className="bg-slate-900 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-700">
        <div className="flex items-center gap-3">
          <span className="px-2.5 py-1 rounded bg-blue-600 text-xs font-extrabold uppercase tracking-wide">
            {test.exam_type}
          </span>
          <div>
            <h1 className="text-sm sm:text-base font-bold leading-tight">{test.title}</h1>
            <p className="text-[11px] text-slate-300">
              Candidate: {profile.full_name} (@{profile.username}) • Class {profile.student_class}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
              warnings === 0
                ? 'bg-emerald-900/60 text-emerald-300 border border-emerald-700'
                : 'bg-red-600 text-white animate-pulse'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            Warnings: {warnings} / {MAX_WARNINGS}
          </div>

          <div
            className={`px-3.5 py-1.5 rounded-lg font-mono text-sm font-extrabold flex items-center gap-2 ${
              isTimeCritical ? 'bg-red-600 text-white animate-pulse' : 'bg-slate-800 text-amber-300'
            }`}
          >
            <Clock className="w-4 h-4" />
            {formatDuration(secondsLeft)}
          </div>
        </div>
      </header>

      <div className="bg-white border-b border-slate-200 px-4 py-2 flex items-center gap-2 overflow-x-auto">
        {subjects.map((subj) => {
          const isActive = subj === activeSubject;
          const subjAnswered = test.questions.filter(
            (q) => q.subject === subj && Boolean(answers[String(q.id)])
          ).length;
          const subjTotal = test.questions.filter((q) => q.subject === subj).length;
          return (
            <button
              key={subj}
              type="button"
              onClick={() => switchSubject(subj)}
              className={`px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors ${
                isActive
                  ? 'bg-blue-700 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {subj}{' '}
              <span className={`ml-1 text-[11px] ${isActive ? 'text-blue-200' : 'text-slate-500'}`}>
                ({subjAnswered}/{subjTotal})
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
        <div className="lg:col-span-9 flex flex-col bg-white border-r border-slate-200">
          {submitError && (
            <div className="m-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium">
              {submitError}
            </div>
          )}

          <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <span className="font-bold text-slate-900 text-sm sm:text-base">
              Question No. {currentQuestion.id}
            </span>
            <div className="flex items-center gap-2 text-xs font-semibold">
              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                +{test.marking_scheme.correct} Correct
              </span>
              <span className="px-2 py-0.5 rounded bg-red-100 text-red-800">
                {test.marking_scheme.incorrect} Wrong
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="text-base sm:text-lg text-slate-900 leading-relaxed font-medium">
              <MathText text={currentQuestion.question} />
            </div>

            {currentQuestion.image_url && (
              <div>
                <img
                  src={currentQuestion.image_url}
                  alt={`Question ${currentQuestion.id}`}
                  className="max-h-72 rounded-xl border border-slate-200"
                />
              </div>
            )}

            {isNumericalQuestion(currentQuestion) ? (<div className="max-w-md space-y-3"><div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold">Numerical Value Question</div><input type="text" inputMode="decimal" value={selectedOption ?? ""} onChange={(e) => { const v = e.target.value; if (v === "" || /^-?\d*\.?\d*$/.test(v)) { setSelectedOption(v === "" ? null : v); } }} placeholder="Enter your numerical answer" className="w-full px-4 py-3 rounded-xl border-2 border-slate-300 focus:border-blue-600 focus:outline-none text-lg font-bold text-slate-900 bg-white" /><p className="text-xs text-slate-500">Type an integer or decimal value (e.g., 42, -5, or 2.5). Leave blank to keep unattempted.</p></div>) : (<div className="space-y-3 max-w-3xl">
              {(['A', 'B', 'C', 'D'] as OptionKey[]).map((key) => {
                const isSelected = selectedOption === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedOption(key)}
                    className={`w-full text-left p-4 rounded-xl border-2 transition-all flex items-start gap-3.5 ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/80 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                        isSelected
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 text-slate-700 border border-slate-300'
                      }`}
                    >
                      {key}
                    </span>
                    <div className="text-sm sm:text-base text-slate-800 pt-0.5">
                      {currentQuestion.options?.[key] && <MathText text={currentQuestion.options[key]} />}{currentQuestion.option_images?.[key] && <img src={currentQuestion.option_images[key]} alt={Option } className="max-h-40 rounded-lg border border-slate-200 bg-white p-1 mt-1.5" />}
                    </div>
                  </button>
                );
              })}
            </div>)}
          </div>

          <div className="px-4 sm:px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSaveAndMarkForReview}
                className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <Bookmark className="w-4 h-4" /> Save & Mark for Review
              </button>
              <button
                type="button"
                onClick={handleClearResponse}
                className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" /> Clear Response
              </button>
              <button
                type="button"
                onClick={handleMarkForReviewAndNext}
                className="px-3.5 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs sm:text-sm font-semibold"
              >
                Mark for Review & Next
              </button>
            </div>

            <button
              type="button"
              onClick={handleSaveAndNext}
              className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-sm"
            >
              <CheckCircle2 className="w-4 h-4" /> Save & Next
            </button>
          </div>
        </div>

        <aside className="lg:col-span-3 bg-slate-50 flex flex-col border-t lg:border-t-0">
          <div className="p-4 border-b border-slate-200 bg-white">
            <div className="grid grid-cols-2 gap-2 text-[11px] font-semibold text-slate-700">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 flex items-center justify-center nta-answered text-xs">
                  {statusCounts.answered}
                </span>
                <span>Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 flex items-center justify-center nta-not-answered text-xs">
                  {statusCounts.not_answered}
                </span>
                <span>Not Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 flex items-center justify-center rounded nta-not-visited text-xs">
                  {statusCounts.not_visited}
                </span>
                <span>Not Visited</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 flex items-center justify-center nta-marked text-xs">
                  {statusCounts.marked}
                </span>
                <span>Marked</span>
              </div>
              <div className="flex items-center gap-2 col-span-2">
                <span className="w-6 h-6 flex items-center justify-center nta-answered-marked text-xs">
                  {statusCounts.answered_marked}
                  <span className="w-2 h-2 rounded-full bg-emerald-400 border border-white absolute -bottom-0.5 -right-0.5" />
                </span>
                <span>Answered & Marked for Review</span>
              </div>
            </div>
          </div>

          <div className="flex-1 p-4 overflow-y-auto">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
              {activeSubject} Palette
            </div>
            <div className="grid grid-cols-5 gap-2">
              {subjectQuestions.map(({ q, idx }) => {
                const st = getQuestionStatus(q.id);
                const isCurrent = idx === currentIndex;
                const stClass =
                  st === 'answered'
                    ? 'nta-answered'
                    : st === 'not_answered'
                    ? 'nta-not-answered'
                    : st === 'marked'
                    ? 'nta-marked'
                    : st === 'answered_marked'
                    ? 'nta-answered-marked'
                    : 'nta-not-visited rounded';

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={`h-9 w-full flex items-center justify-center text-xs font-bold transition-transform ${stClass} ${
                      isCurrent ? 'ring-2 ring-blue-600 ring-offset-2 scale-105' : ''
                    }`}
                  >
                    {q.id}
                    {st === 'answered_marked' && (
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 border border-white absolute -bottom-0.5 -right-0.5" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-4 border-t border-slate-200 bg-white">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setConfirmSubmit(true)}
              className="w-full py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Submit Test
            </button>
          </div>
        </aside>
      </div>

      {warningModal && (
        <div className="fixed inset-0 z-50 bg-red-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white max-w-md w-full rounded-2xl p-6 shadow-2xl border-2 border-red-500 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-red-100 text-red-600 flex items-center justify-center">
              <AlertTriangle className="w-8 h-8" />
            </div>
            <h2 className="text-lg font-extrabold text-red-700">Anti-Cheat Warning!</h2>
            <p className="text-sm text-slate-700">{warningModal}</p>
            {warnings < MAX_WARNINGS ? (
              <button
                type="button"
                onClick={() => {
                  setWarningModal(null);
                  document.documentElement.requestFullscreen?.().catch(() => {});
                }}
                className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm"
              >
                Return to Exam (Remaining Warnings: {MAX_WARNINGS - warnings})
              </button>
            ) : (
              <div className="flex items-center justify-center gap-2 text-sm font-bold text-red-700">
                <Loader2 className="w-4 h-4 animate-spin" /> Submitting your test automatically...
              </div>
            )}
          </div>
        </div>
      )}

      {confirmSubmit && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white max-w-md w-full rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Confirm Final Submission</h2>
            <p className="text-sm text-slate-600">
              You have strictly <strong>one attempt</strong> for this test. Once submitted, you cannot change your
              answers.
            </p>
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="text-lg font-extrabold text-emerald-700">
                  {statusCounts.answered + statusCounts.answered_marked}
                </div>
                <div className="text-slate-600">Answered</div>
              </div>
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200">
                <div className="text-lg font-extrabold text-red-700">
                  {statusCounts.not_answered + statusCounts.marked}
                </div>
                <div className="text-slate-600">Unanswered</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-100 border border-slate-200">
                <div className="text-lg font-extrabold text-slate-700">{statusCounts.not_visited}</div>
                <div className="text-slate-600">Not Visited</div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmSubmit(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50"
              >
                Continue Exam
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void submitExam(null)}
                className="px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Yes, Submit Now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
