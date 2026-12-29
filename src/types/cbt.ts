export type ExamType = 'JEE' | 'NEET';
export type TargetClass = '11th' | '12th' | 'Both';
export type StudentClass = '11th' | '12th' | 'Admin';
export type OptionKey = 'A' | 'B' | 'C' | 'D';
export type QuestionType = 'mcq' | 'numerical';
export type UserRole = 'student' | 'admin';

export interface MarkingScheme {
  correct: number;
  incorrect: number;
  unattempted: number;
}

export interface QuestionItem {
  id: number;
  subject: string;
  type?: QuestionType;
  question: string;
  options?: Record<OptionKey, string>;
  option_images?: Partial<Record<OptionKey, string>>;
  correct_option?: OptionKey;
  correct_answer?: string;
  tolerance?: number;
  explanation?: string;
  image_url?: string;
}

export interface UploadedTestJSON {
  title: string;
  exam_type: ExamType;
  target_class: TargetClass;
  duration_minutes: number;
  marking_scheme: MarkingScheme;
  questions: QuestionItem[];
}

export interface Profile {
  id: string;
  username: string;
  full_name: string;
  student_class: StudentClass;
  student_exam?: ExamType | 'Admin';
  role: UserRole;
  created_at: string;
}

export interface TestRecord {
  id: string;
  title: string;
  exam_type: ExamType;
  target_class: TargetClass;
  duration_minutes: number;
  marking_scheme: MarkingScheme;
  questions: QuestionItem[];
  total_questions: number;
  max_marks: number;
  is_live: boolean;
  created_by: string | null;
  created_at: string;
}

export interface SubjectScoreBreakdown {
  score: number;
  max_marks: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  total: number;
}

export interface AttemptRecord {
  id: string;
  test_id: string;
  student_id: string;
  answers: Record<string, string | null>;
  subject_scores: Record<string, SubjectScoreBreakdown>;
  total_score: number;
  max_marks: number;
  correct_count: number;
  incorrect_count: number;
  unattempted_count: number;
  accuracy_percent: number;
  time_taken_seconds: number;
  tab_switch_warnings: number;
  auto_submitted_reason: string | null;
  submitted_at: string;
  test?: TestRecord;
  student?: Profile;
}

export type QuestionStatus =
  | 'not_visited'
  | 'not_answered'
  | 'answered'
  | 'marked'
  | 'answered_marked';
