import { AttemptRecord, QuestionItem, SubjectScoreBreakdown, TestRecord } from '../types/cbt';

export function isNumericalQuestion(q: QuestionItem): boolean {
  return q.type === 'numerical' || (!q.options && q.correct_answer !== undefined);
}

export function isAnswerCorrect(q: QuestionItem, chosen: string | null): boolean {
  if (chosen === null || chosen === undefined || String(chosen).trim() === '') return false;
  if (isNumericalQuestion(q)) {
    const userNum = Number(String(chosen).trim());
    const correctNum = Number(String(q.correct_answer ?? '').trim());
    if (!Number.isFinite(userNum) || !Number.isFinite(correctNum)) return false;
    const tol = typeof q.tolerance === 'number' && Number.isFinite(q.tolerance) && q.tolerance >= 0 ? q.tolerance : 0.01;
    return Math.abs(userNum - correctNum) <= tol;
  }
  return String(chosen).trim().toUpperCase() === q.correct_option;
}

export interface ScoreComputation {
  total_score: number;
  max_marks: number;
  correct_count: number;
  incorrect_count: number;
  unattempted_count: number;
  accuracy_percent: number;
  subject_scores: Record<string, SubjectScoreBreakdown>;
}

export function computeExamScore(
  test: TestRecord,
  answers: Record<string, string | null>
): ScoreComputation {
  const { correct: plusMarks, incorrect: minusMarks, unattempted: zeroMarks } = test.marking_scheme;

  let totalScore = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let unattemptedCount = 0;
  const subjectScores: Record<string, SubjectScoreBreakdown> = {};

  for (const q of test.questions) {
    if (!subjectScores[q.subject]) {
      subjectScores[q.subject] = {
        score: 0,
        max_marks: 0,
        correct: 0,
        incorrect: 0,
        unattempted: 0,
        total: 0,
      };
    }

    const subj = subjectScores[q.subject];
    subj.total += 1;
    subj.max_marks += plusMarks;

    const rawChosen = answers[String(q.id)] ?? null;
    const chosen = rawChosen !== null && String(rawChosen).trim() !== '' ? String(rawChosen).trim() : null;
    if (chosen === null) {
      unattemptedCount += 1;
      subj.unattempted += 1;
      totalScore += zeroMarks;
      subj.score += zeroMarks;
    } else if (isAnswerCorrect(q, chosen)) {
      correctCount += 1;
      subj.correct += 1;
      totalScore += plusMarks;
      subj.score += plusMarks;
    } else {
      incorrectCount += 1;
      subj.incorrect += 1;
      totalScore += minusMarks;
      subj.score += minusMarks;
    }
  }

  const attempted = correctCount + incorrectCount;
  const accuracyPercent = attempted > 0 ? Number(((correctCount / attempted) * 100).toFixed(2)) : 0;
  const maxMarks = test.questions.length * plusMarks;

  return {
    total_score: totalScore,
    max_marks: maxMarks,
    correct_count: correctCount,
    incorrect_count: incorrectCount,
    unattempted_count: unattemptedCount,
    accuracy_percent: accuracyPercent,
    subject_scores: subjectScores,
  };
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function exportAttemptsToCSV(attempts: AttemptRecord[], filename: string): void {
  const subjects = Array.from(
    new Set(attempts.flatMap((a) => Object.keys(a.subject_scores || {})))
  );

  const headers = [
    'Rank',
    'Student Name',
    'Username',
    'Class',
    'Student Stream',
    'Exam Type',
    'Test Title',
    'Total Score',
    'Max Marks',
    'Correct',
    'Incorrect',
    'Unattempted',
    'Accuracy (%)',
    'Time Taken',
    'Anti-Cheat Warnings',
    'Submission Type',
    'Submitted At',
    ...subjects.map((s) => `${s} Score`),
  ];

  const escapeCsv = (val: unknown): string => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = attempts.map((a, idx) => [
    idx + 1,
    a.student?.full_name || 'Unknown',
    a.student?.username || '',
    a.student?.student_class || '',
    a.student?.student_exam || a.test?.exam_type || '',
    a.test?.exam_type || '',
    a.test?.title || '',
    a.total_score,
    a.max_marks,
    a.correct_count,
    a.incorrect_count,
    a.unattempted_count,
    a.accuracy_percent,
    formatDuration(a.time_taken_seconds),
    a.tab_switch_warnings,
    a.auto_submitted_reason ? `Auto (${a.auto_submitted_reason})` : 'Manual',
    new Date(a.submitted_at).toLocaleString(),
    ...subjects.map((s) => a.subject_scores?.[s]?.score ?? ''),
  ]);

  const csvContent = [headers, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
