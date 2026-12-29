import crypto from 'node:crypto';
import {
  readBody,
  sendJson,
  storeGetJSON,
  storeSetJSON,
  verifyToken,
} from './_store.js';

export default async function handler(req, res) {
  try {
    const user = verifyToken(req.headers.authorization);
    if (!user) {
      return sendJson(res, 401, { error: 'Authentication required.' });
    }

    const tests = (await storeGetJSON('apexcbt:tests', [])) || [];

    if (req.method === 'GET') {
      if (user.role === 'admin') {
        return sendJson(res, 200, { tests });
      }

      // Students see eligible live tests + any tests they already attempted
      const attempts = (await storeGetJSON('apexcbt:attempts', [])) || [];
      const attemptedTestIds = new Set(
        attempts.filter((a) => a.student_id === user.id).map((a) => a.test_id)
      );

      const visibleTests = tests.filter(
        (t) =>
          (t.is_live &&
            (t.target_class === 'Both' || t.target_class === user.student_class) &&
            (['JEE','NEET'].includes(String(user.student_exam || '').trim().toUpperCase()) && String(t.exam_type || '').trim().toUpperCase() === String(user.student_exam || '').trim().toUpperCase())) ||
          attemptedTestIds.has(t.id)
      );

      return sendJson(res, 200, { tests: visibleTests });
    }

    // All mutations below are STRICTLY ADMIN ONLY
    if (user.role !== 'admin') {
      return sendJson(res, 403, { error: 'Admin access required.' });
    }

    if (req.method === 'POST') {
      const body = await readBody(req);
      const questions = Array.isArray(body.questions) ? body.questions : [];
      if (!body.title || questions.length === 0) {
        return sendJson(res, 400, { error: 'Invalid test payload.' });
      }

      const markingScheme = body.marking_scheme || { correct: 4, incorrect: -1, unattempted: 0 };
      const newTest = {
        id: crypto.randomUUID(),
        title: String(body.title).trim(),
        exam_type: body.exam_type === 'NEET' ? 'NEET' : 'JEE',
        target_class: ['11th', '12th', 'Both'].includes(body.target_class) ? body.target_class : 'Both',
        duration_minutes: Math.max(1, Number(body.duration_minutes) || 180),
        marking_scheme: markingScheme,
        questions,
        total_questions: questions.length,
        max_marks: questions.length * (Number(markingScheme.correct) || 4),
        is_live: true,
        created_by: user.id,
        created_at: new Date().toISOString(),
      };

      const updated = [newTest, ...tests];
      await storeSetJSON('apexcbt:tests', updated);
      return sendJson(res, 201, { test: newTest });
    }

    if (req.method === 'PATCH') {
      const body = await readBody(req);
      const { id, is_live } = body;
      const idx = tests.findIndex((t) => t.id === id);
      if (idx === -1) {
        return sendJson(res, 404, { error: 'Test not found.' });
      }
      tests[idx] = { ...tests[idx], is_live: Boolean(is_live) };
      await storeSetJSON('apexcbt:tests', tests);
      return sendJson(res, 200, { test: tests[idx] });
    }

    if (req.method === 'DELETE') {
      const url = new URL(req.url, 'http://localhost');
      const id = url.searchParams.get('id');
      if (!id) return sendJson(res, 400, { error: 'Missing test id.' });

      const remainingTests = tests.filter((t) => t.id !== id);
      await storeSetJSON('apexcbt:tests', remainingTests);

      // Cascade delete attempts for deleted test
      const attempts = (await storeGetJSON('apexcbt:attempts', [])) || [];
      const remainingAttempts = attempts.filter((a) => a.test_id !== id);
      await storeSetJSON('apexcbt:attempts', remainingAttempts);

      return sendJson(res, 200, { deleted: true });
    }

    return sendJson(res, 405, { error: 'Method not allowed.' });
  } catch (err) {
    return sendJson(res, 500, { error: err instanceof Error ? err.message : 'Server error' });
  }
}
