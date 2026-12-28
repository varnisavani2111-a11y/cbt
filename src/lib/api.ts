import { AttemptRecord, Profile, TestRecord, UploadedTestJSON } from '../types/cbt';

export const PORTAL_MODE: 'student' | 'admin' =
  (import.meta.env.VITE_PORTAL_MODE as string | undefined)?.toLowerCase() === 'admin'
    ? 'admin'
    : 'student';

const TOKEN_STORAGE_KEY = `apexcbt_token_${PORTAL_MODE}`;

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setAuthToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getMe: () => apiRequest<{ user: Profile; storage_persistent: boolean }>('/api/auth'),

  registerStudent: (payload: {
    full_name: string;
    student_class: '11th' | '12th';
    student_exam: 'JEE' | 'NEET';
    username: string;
    password: string;
  }) =>
    apiRequest<{ token: string; user: Profile; storage_persistent: boolean }>('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ action: 'register', ...payload }),
    }),

  loginStudent: (payload: { username: string; password: string }) =>
    apiRequest<{ token: string; user: Profile; storage_persistent: boolean }>('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ action: 'login', ...payload }),
    }),

  loginAdmin: (payload: { username: string; password: string }) =>
    apiRequest<{ token: string; user: Profile; storage_persistent: boolean }>('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ action: 'admin_login', ...payload }),
    }),

  getTests: () => apiRequest<{ tests: TestRecord[] }>('/api/tests'),

  publishTest: (test: UploadedTestJSON) =>
    apiRequest<{ test: TestRecord }>('/api/tests', {
      method: 'POST',
      body: JSON.stringify(test),
    }),

  toggleTestLive: (id: string, is_live: boolean) =>
    apiRequest<{ test: TestRecord }>('/api/tests', {
      method: 'PATCH',
      body: JSON.stringify({ id, is_live }),
    }),

  deleteTest: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/api/tests?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getAttempts: () =>
    apiRequest<{ attempts: AttemptRecord[]; profiles?: Record<string, Profile> }>('/api/attempts'),

  submitAttempt: (payload: Omit<AttemptRecord, 'id' | 'student_id' | 'submitted_at' | 'test' | 'student'>) =>
    apiRequest<{ attempt: AttemptRecord }>('/api/attempts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
