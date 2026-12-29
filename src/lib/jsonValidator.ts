import { ExamType, OptionKey, QuestionItem, TargetClass, UploadedTestJSON } from '../types/cbt';

export interface ValidationResult {
  valid: boolean;
  data?: UploadedTestJSON;
  tests?: UploadedTestJSON[];
  errors: string[];
  subjectCounts: Record<string, number>;
}

const VALID_EXAM_TYPES: ExamType[] = ['JEE', 'NEET'];
const VALID_CLASSES: TargetClass[] = ['11th', '12th', 'Both'];
const VALID_OPTIONS: OptionKey[] = ['A', 'B', 'C', 'D'];

export function validateTestJSON(rawText: string): ValidationResult {
  const errors: string[] = [];
  const subjectCounts: Record<string, number> = {};

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid JSON syntax';
    return {
      valid: false,
      errors: [`JSON Parse Error: ${message}. Check for unescaped backslashes (use \\\\ instead of \\) or trailing commas.`],
      subjectCounts,
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      valid: false,
      errors: ['Root JSON must be a test object or { "tests": [ ... ] } array of tests.'],
      subjectCounts,
    };
  }

  const maybeMulti = Array.isArray(parsed)
    ? parsed
    : Array.isArray((parsed as Record<string, unknown>).tests)
    ? ((parsed as Record<string, unknown>).tests as unknown[])
    : null;

  if (maybeMulti) {
    if (maybeMulti.length === 0) {
      return { valid: false, errors: ['"tests" array cannot be empty.'], subjectCounts };
    }
    const validTests: UploadedTestJSON[] = [];
    const combinedErrors: string[] = [];
    const combinedSubjects: Record<string, number> = {};
    maybeMulti.forEach((entry, idx) => {
      const res = validateTestJSON(JSON.stringify(entry));
      if (!res.valid || !res.data) {
        combinedErrors.push(...res.errors.map((e) => `Test #${idx + 1}: ${e}`));
      } else {
        validTests.push(res.data);
        for (const [k, v] of Object.entries(res.subjectCounts)) {
          const label = `${res.data.exam_type} ${k}`;
          combinedSubjects[label] = (combinedSubjects[label] || 0) + v;
        }
      }
    });
    if (combinedErrors.length > 0) {
      return { valid: false, errors: combinedErrors.slice(0, 15), subjectCounts: combinedSubjects };
    }
    return {
      valid: true,
      data: validTests[0],
      tests: validTests,
      errors: [],
      subjectCounts: combinedSubjects,
    };
  }

  const obj = parsed as Record<string, unknown>;

  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  if (!title) {
    errors.push('Missing or empty "title" (string).');
  }

  const examType = typeof obj.exam_type === 'string' ? (obj.exam_type.trim().toUpperCase() as ExamType) : ('' as ExamType);
  if (!VALID_EXAM_TYPES.includes(examType)) {
    errors.push(`Invalid "exam_type". Expected "JEE" or "NEET", got "${String(obj.exam_type ?? '')}".`);
  }

  const rawClass = typeof obj.target_class === 'string' ? obj.target_class.trim() : '';
  const targetClass = VALID_CLASSES.find((c) => c.toLowerCase() === rawClass.toLowerCase());
  if (!targetClass) {
    errors.push(`Invalid "target_class". Expected "11th", "12th", or "Both", got "${rawClass}".`);
  }

  const duration = Number(obj.duration_minutes);
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isInteger(duration)) {
    errors.push('"duration_minutes" must be a positive whole number (e.g. 180).');
  }

  const rawScheme = (obj.marking_scheme as Record<string, unknown>) || {};
  const markingScheme = {
    correct: typeof rawScheme.correct === 'number' ? rawScheme.correct : 4,
    incorrect: typeof rawScheme.incorrect === 'number' ? rawScheme.incorrect : -1,
    unattempted: typeof rawScheme.unattempted === 'number' ? rawScheme.unattempted : 0,
  };

  if (!Array.isArray(obj.questions) || obj.questions.length === 0) {
    errors.push('"questions" must be a non-empty array.');
    return { valid: false, errors, subjectCounts };
  }

  const seenIds = new Set<number>();
  const normalizedQuestions: QuestionItem[] = [];

  obj.questions.forEach((item, index) => {
    const qLabel = `Question #${index + 1}`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push(`${qLabel}: Must be an object.`);
      return;
    }

    const q = item as Record<string, unknown>;
    const id = Number(q.id ?? index + 1);
    if (!Number.isInteger(id) || id <= 0) {
      errors.push(`${qLabel}: "id" must be a positive integer.`);
    } else if (seenIds.has(id)) {
      errors.push(`${qLabel}: Duplicate question id (${id}).`);
    } else {
      seenIds.add(id);
    }

    const subject = typeof q.subject === 'string' ? q.subject.trim() : '';
    if (!subject) {
      errors.push(`${qLabel}: Missing "subject" (e.g. Physics, Chemistry, Mathematics, Biology).`);
    }

    const questionText = typeof q.question === 'string' ? q.question.trim() : '';
    if (!questionText) {
      errors.push(`${qLabel}: Missing or empty "question" text.`);
    }

    const explanation = typeof q.explanation === 'string' ? q.explanation.trim() : '';
    const imageUrl = typeof q.image_url === 'string' && q.image_url.trim() ? q.image_url.trim() : undefined;
    const rawType = typeof q.type === 'string' ? q.type.trim().toLowerCase() : '';
    const isNumerical =
      rawType === 'numerical' ||
      (!q.options && q.correct_answer !== undefined && q.correct_answer !== null);

    if (isNumerical) {
      const numStr = q.correct_answer !== undefined && q.correct_answer !== null ? String(q.correct_answer).trim() : '';
      const numVal = Number(numStr);
      if (!numStr || !Number.isFinite(numVal)) {
        errors.push(`${qLabel}: Numerical question needs a valid numeric "correct_answer" (e.g. "42" or 2.5).`);
      }
      let tolerance: number | undefined;
      if (q.tolerance !== undefined && q.tolerance !== null && q.tolerance !== '') {
        const tolVal = Number(q.tolerance);
        if (!Number.isFinite(tolVal) || tolVal < 0) {
          errors.push(`${qLabel}: "tolerance" must be a non-negative number (e.g. 0.01).`);
        } else {
          tolerance = tolVal;
        }
      }
      if (subject) {
        subjectCounts[subject] = (subjectCounts[subject] || 0) + 1;
      }
      normalizedQuestions.push({
        id: Number.isInteger(id) && id > 0 ? id : index + 1,
        subject,
        type: 'numerical',
        question: questionText,
        correct_answer: numStr,
        ...(tolerance !== undefined ? { tolerance } : {}),
        explanation,
        ...(imageUrl ? { image_url: imageUrl } : {}),
      });
      return;
    }

    const optionsObj = q.options as Record<string, unknown> | undefined;
    if (!optionsObj || typeof optionsObj !== 'object' || Array.isArray(optionsObj)) {
      errors.push(`${qLabel}: Missing "options" object with keys A, B, C, D (or set "type": "numerical" with "correct_answer").`);
      return;
    }

    const rawOptionImages = (q.option_images as Record<string, unknown> | undefined) || {};
    const optionImages: Partial<Record<OptionKey, string>> = {};
    let hasAnyOptionImage = false;
    for (const key of VALID_OPTIONS) {
      const imgVal = rawOptionImages[key];
      if (typeof imgVal === 'string' && imgVal.trim()) {
        optionImages[key] = imgVal.trim();
        hasAnyOptionImage = true;
      }
    }

    const cleanOptions: Record<OptionKey, string> = { A: '', B: '', C: '', D: '' };
    for (const key of VALID_OPTIONS) {
      const val = optionsObj[key];
      if (typeof val === 'string' && val.trim()) {
        cleanOptions[key] = val.trim();
      } else if (optionImages[key]) {
        cleanOptions[key] = `Option (${key})`;
      } else {
        errors.push(`${qLabel}: Option "${key}" is missing or empty.`);
      }
    }

    const rawCorrect = typeof q.correct_option === 'string' ? q.correct_option.trim().toUpperCase() : '';
    if (!VALID_OPTIONS.includes(rawCorrect as OptionKey)) {
      errors.push(`${qLabel}: Invalid "correct_option" ("${rawCorrect}"). Must be "A", "B", "C", or "D".`);
    }

    if (subject) {
      subjectCounts[subject] = (subjectCounts[subject] || 0) + 1;
    }

    normalizedQuestions.push({
      id: Number.isInteger(id) && id > 0 ? id : index + 1,
      subject,
      type: 'mcq',
      question: questionText,
      options: cleanOptions,
      ...(hasAnyOptionImage ? { option_images: optionImages } : {}),
      correct_option: (VALID_OPTIONS.includes(rawCorrect as OptionKey) ? rawCorrect : 'A') as OptionKey,
      explanation,
      ...(imageUrl ? { image_url: imageUrl } : {}),
    });
  });

  if (errors.length > 0) {
    return { valid: false, errors: errors.slice(0, 15), subjectCounts };
  }

  const singleTest: UploadedTestJSON = {
    title,
    exam_type: examType,
    target_class: targetClass!,
    duration_minutes: duration,
    marking_scheme: markingScheme,
    questions: normalizedQuestions,
  };

  return {
    valid: true,
    data: singleTest,
    tests: [singleTest],
    errors: [],
    subjectCounts,
  };
}
