const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '');

export class BackendUnavailableError extends Error {
  constructor(message = 'Backend is not connected in this frontend workspace.') {
    super(message);
    this.name = 'BackendUnavailableError';
  }
}

export async function requestJson(path, options = {}) {
  if (!API_BASE_URL) {
    throw new BackendUnavailableError('Set VITE_API_BASE_URL after the backend endpoint contract is confirmed. No request was sent.');
  }

  const response = await fetch(`${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });

  const contentType = response.headers.get('content-type') || '';
  const body = contentType.includes('application/json') ? await response.json() : await response.text();
  if (!response.ok) {
    const message = typeof body === 'object' && body?.detail ? body.detail : `Request failed (${response.status}).`;
    throw new Error(message);
  }
  return body;
}
