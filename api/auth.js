import crypto from 'node:crypto';
import {
  HAS_PERSISTENT_STORE,
  hashPassword,
  readBody,
  sendJson,
  signToken,
  storeGetJSON,
  storeSetJSON,
  verifyPassword,
  verifyToken,
} from './_store.js';

const ADMIN_USERNAME = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Admin@1234';

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const user = verifyToken(req.headers.authorization);
      if (!user) {
        return sendJson(res, 401, { error: 'Not authenticated' });
      }
      return sendJson(res, 200, {
        user,
        storage_persistent: HAS_PERSISTENT_STORE,
      });
    }

    if (req.method !== 'POST') {
      return sendJson(res, 405, { error: 'Method not allowed' });
    }

    const body = await readBody(req);
    const action = String(body.action || '').trim();
    const rawUsername = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!rawUsername || !password) {
      return sendJson(res, 400, { error: 'Username and password are required.' });
    }

    // SINGLE ADMIN LOGIN
    if (action === 'admin_login') {
      if (rawUsername !== ADMIN_USERNAME || password !== ADMIN_PASSWORD) {
        return sendJson(res, 401, { error: 'Invalid Admin username or password.' });
      }
      const adminProfile = {
        id: 'admin-single',
        username: ADMIN_USERNAME,
        full_name: 'Administrator',
        student_class: 'Admin',
        student_exam: 'Admin',
        role: 'admin',
        created_at: new Date().toISOString(),
      };
      const token = signToken(adminProfile);
      return sendJson(res, 200, {
        token,
        user: adminProfile,
        storage_persistent: HAS_PERSISTENT_STORE,
      });
    }

    // Validate username format for students
    if (!/^[a-z0-9._-]{3,30}$/.test(rawUsername)) {
      return sendJson(res, 400, {
        error: 'Username must be 3–30 characters using only letters, numbers, dots, hyphens, or underscores.',
      });
    }

    const users = (await storeGetJSON('apexcbt:users', {})) || {};

    // STUDENT REGISTRATION
    if (action === 'register') {
      const fullName = String(body.full_name || '').trim();
      const studentClass = String(body.student_class || '').trim();
      const studentExam = String(body.student_exam || 'JEE').trim().toUpperCase();

      if (fullName.length < 2) {
        return sendJson(res, 400, { error: 'Please enter your full name.' });
      }
      if (studentClass !== '11th' && studentClass !== '12th') {
        return sendJson(res, 400, { error: 'Class must be 11th or 12th.' });
      }
      if (studentExam !== 'JEE' && studentExam !== 'NEET') {
        return sendJson(res, 400, { error: 'Exam stream must be JEE or NEET.' });
      }
      if (password.length < 6) {
        return sendJson(res, 400, { error: 'Password must be at least 6 characters long.' });
      }
      if (rawUsername === ADMIN_USERNAME) {
        return sendJson(res, 400, { error: 'This username is reserved for Admin.' });
      }
      if (users[rawUsername]) {
        return sendJson(res, 409, { error: 'Username is already taken. Please choose another username.' });
      }

      const newUser = {
        id: crypto.randomUUID(),
        username: rawUsername,
        full_name: fullName,
        student_class: studentClass,
        student_exam: studentExam,
        role: 'student',
        password_hash: hashPassword(password),
        created_at: new Date().toISOString(),
      };

      users[rawUsername] = newUser;
      await storeSetJSON('apexcbt:users', users);

      const { password_hash: _ignored, ...safeProfile } = newUser;
      const token = signToken(safeProfile);
      return sendJson(res, 201, {
        token,
        user: safeProfile,
        storage_persistent: HAS_PERSISTENT_STORE,
      });
    }

    // STUDENT LOGIN
    if (action === 'login') {
      const record = users[rawUsername];
      if (!record || !verifyPassword(password, record.password_hash)) {
        return sendJson(res, 401, { error: 'Invalid username or password.' });
      }

      const { password_hash: _ignored, ...safeProfile } = record;
      const token = signToken(safeProfile);
      return sendJson(res, 200, {
        token,
        user: safeProfile,
        storage_persistent: HAS_PERSISTENT_STORE,
      });
    }

    return sendJson(res, 400, { error: 'Unknown auth action.' });
  } catch (err) {
    return sendJson(res, 500, { error: err instanceof Error ? err.message : 'Server error' });
  }
}
