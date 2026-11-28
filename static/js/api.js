// HTTP-клиент для REST API. JWT хранится в HttpOnly cookie, CSRF-токен — в читаемой cookie
// и отправляется заголовком X-CSRF-Token для изменяющих запросов (double submit).

export class ApiError extends Error {
  constructor(status, body) {
    const err = (body && body.error) || {};
    super(err.message || `Қате (${status})`);
    this.status = status;
    this.code = err.code;
    this.details = err.details || [];
  }
}

function cookie(name) {
  const m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
  return m ? decodeURIComponent(m[1]) : '';
}

// Роль сессии этой вкладки: в одном браузере можно держать вкладки гражданина,
// оператора и патруля одновременно (у каждой роли своя HttpOnly-cookie на сервере).
const ROLES = ['citizen', 'operator', 'patrol', 'admin'];
export function tabRole() {
  let r = null;
  try { r = sessionStorage.getItem('qamqor_role'); } catch { /* приватный режим */ }
  if (r === 'none') return 'none';
  if (!ROLES.includes(r)) r = cookie('qamqor_role');
  return ROLES.includes(r) ? r : '';
}
export function setTabRole(role) {
  try { role ? sessionStorage.setItem('qamqor_role', role) : sessionStorage.removeItem('qamqor_role'); } catch { /* ignore */ }
}

export async function api(path, { method = 'GET', body, form, query } = {}) {
  const url = new URL('/api' + path, location.origin);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v);
    }
  }
  const headers = { Accept: 'application/json' };
  const role = tabRole();
  if (role) headers['X-Session-Role'] = role;
  if (method !== 'GET') headers['X-CSRF-Token'] = cookie(`qamqor_csrf_${role}`);
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(url, { method, headers, body: payload, credentials: 'same-origin' });
  } catch {
    throw new ApiError(0, { error: { message: 'Серверге қосылу мүмкін болмады. Интернетті тексеріңіз.' } });
  }
  if (res.status === 204) return null;
  const isJson = (res.headers.get('content-type') || '').includes('json');
  const data = isJson ? await res.json() : await res.text();
  if (!res.ok) {
    const err = new ApiError(res.status, isJson ? data : null);
    if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new CustomEvent('auth:expired'));
    throw err;
  }
  return data;
}

export const get = (p, query) => api(p, { query });
export const post = (p, body) => api(p, { method: 'POST', body });
export const patch = (p, body) => api(p, { method: 'PATCH', body });
export const del = (p) => api(p, { method: 'DELETE' });
export const upload = (p, file, note) => {
  const fd = new FormData();
  fd.append('file', file);
  if (note) fd.append('note', note);
  return api(p, { method: 'POST', form: fd });
};
