const RAW_BASE = import.meta.env.VITE_API_BASE_URL;
const API_BASE_URL = RAW_BASE ? RAW_BASE.replace(/\/$/, '') : '';

const ACCESS_KEY = 'dukaan_saathi_access_token';
const REFRESH_KEY = 'dukaan_saathi_refresh_token';

export function getStoredTokens() {
  return {
    access: localStorage.getItem(ACCESS_KEY) || '',
    refresh: localStorage.getItem(REFRESH_KEY) || '',
  };
}

export function setStoredTokens(access, refresh) {
  if (access) localStorage.setItem(ACCESS_KEY, access);
  else localStorage.removeItem(ACCESS_KEY);
  if (refresh) localStorage.setItem(REFRESH_KEY, refresh);
  else localStorage.removeItem(REFRESH_KEY);
}

export function clearStoredTokens() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

function buildUrl(path) {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${cleanPath}`;
}

async function tryRefreshToken() {
  const { refresh } = getStoredTokens();
  if (!refresh) return false;
  try {
    const res = await fetch(buildUrl('/api/auth/refresh'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refresh }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    setStoredTokens(data.access_token, data.refresh_token);
    return true;
  } catch {
    return false;
  }
}

export async function requestJson(path, options = {}, _retry = true) {
  const { access } = getStoredTokens();
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(!isFormData && options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(access ? { Authorization: `Bearer ${access}` } : {}),
    ...options.headers,
  };

  const response = await fetch(buildUrl(path), { ...options, headers });

  if (response.status === 401 && _retry && !path.includes('/api/auth/login') && !path.includes('/api/auth/refresh')) {
    const refreshed = await tryRefreshToken();
    if (refreshed) {
      return requestJson(path, options, false);
    }
    clearStoredTokens();
  }

  const contentType = response.headers.get('content-type') || '';
  const body = contentType.includes('application/json') ? await response.json() : await response.text();
  if (!response.ok) {
    let message = `Request failed (${response.status}).`;
    if (typeof body === 'object' && body !== null) {
      if (typeof body.detail === 'string') message = body.detail;
      else if (Array.isArray(body.detail) && body.detail.length) {
        message = body.detail.map((e) => e.msg || JSON.stringify(e)).join('; ');
      }
    } else if (typeof body === 'string' && body.trim()) {
      message = body;
    }
    const err = new Error(message);
    err.status = response.status;
    throw err;
  }
  return body;
}

export async function downloadFile(path, filename) {
  const { access } = getStoredTokens();
  const response = await fetch(buildUrl(path), {
    headers: access ? { Authorization: `Bearer ${access}` } : {},
  });
  if (!response.ok) {
    throw new Error(`Download failed (${response.status})`);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const api = {
  get: (path) => requestJson(path),
  post: (path, data) => requestJson(path, { method: 'POST', body: data !== undefined ? JSON.stringify(data) : undefined }),
  put: (path, data) => requestJson(path, { method: 'PUT', body: JSON.stringify(data) }),
  patch: (path, data) => requestJson(path, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (path) => requestJson(path, { method: 'DELETE' }),
  postForm: (path, formData) => requestJson(path, { method: 'POST', body: formData }),
  downloadFile,
};
