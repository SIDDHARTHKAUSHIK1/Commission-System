const rawApiBase = import.meta.env.VITE_API_URL || '/api';
const API_BASE =
  rawApiBase.startsWith('/') || rawApiBase.startsWith('http')
    ? rawApiBase.replace(/\/$/, '')
    : `https://${rawApiBase.replace(/\/$/, '')}`;

export function getToken(): string | null {
  return localStorage.getItem('dynex_token');
}

export function setToken(token: string) {
  localStorage.setItem('dynex_token', token);
}

export function clearToken() {
  localStorage.removeItem('dynex_token');
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = Array.isArray(data.message)
      ? data.message.join(', ')
      : data.message || `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}
