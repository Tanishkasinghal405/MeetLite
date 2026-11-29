// Fetch wrapper. The access token lives only in memory; the refresh token is an httpOnly cookie
// that JavaScript cannot read.
let accessToken = null;
const API_BASE_URL = (import.meta.env.VITE_API_URL || 'https://meetlite-backend-odoo.onrender.com').replace(/\/$/, '');
let refreshPromise = null;
const listeners = { onSession: () => {}, onExpired: () => {} };

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export const setSessionListeners = (next) => Object.assign(listeners, next);
export const setAccessToken = (token) => {
  accessToken = token;
};

async function send(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`;
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api${path}`, {
      method,
      headers,
      credentials: 'include',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection.', 0);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new ApiError(data?.message || 'The server is unavailable. Is the backend running?', response.status);
  }
  return data;
}

/** One refresh at a time, also across tabs, because each refresh token works only once. */
export function refreshSession() {
  if (!refreshPromise) {
    const run = () => send('/auth/refresh', { method: 'POST', auth: false });
    const locked = navigator.locks ? navigator.locks.request('meetlite-refresh', run) : run();
    refreshPromise = locked
      .then((data) => {
        accessToken = data.accessToken;
        listeners.onSession(data.user);
        return data;
      })
      .catch((error) => {
        if (error.status === 401) {
          accessToken = null;
          listeners.onExpired();
        }
        throw error;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function request(path, options = {}) {
  try {
    return await send(path, options);
  } catch (error) {
    if (error.status !== 401 || options.auth === false) throw error;
    await refreshSession();
    return send(path, options);
  }
}

const expiresSoon = (token) => {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.exp * 1000 < Date.now() + 30000;
  } catch {
    return true;
  }
};

/** Used by Socket.IO for each (re)connection. */
export async function getValidToken() {
  if (!accessToken || expiresSoon(accessToken)) await refreshSession();
  return accessToken;
}

const query = (params = {}) => {
  const search = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null));
  return search.size ? `?${search}` : '';
};
const code = (value) => encodeURIComponent(value);

export const api = {
  register: (body) => request('/auth/register', { method: 'POST', body, auth: false }),
  login: (body) => request('/auth/login', { method: 'POST', body, auth: false }),
  logout: () => request('/auth/logout', { method: 'POST', auth: false }),
  iceServers: () => request('/config/ice-servers'),

  createMeeting: (body) => request('/meetings', { method: 'POST', body }),
  meetings: (params) => request(`/meetings${query(params)}`),
  meeting: (c) => request(`/meetings/${code(c)}`),
  startMeeting: (c) => request(`/meetings/${code(c)}/start`, { method: 'PATCH' }),
  endMeeting: (c) => request(`/meetings/${code(c)}/end`, { method: 'PATCH' }),
  cancelMeeting: (c) => request(`/meetings/${code(c)}`, { method: 'DELETE' }),
  messages: (c) => request(`/meetings/${code(c)}/messages`),

  reports: () => request('/attendance'),
  report: (c) => request(`/attendance/${code(c)}`),

  adminStats: () => request('/admin/stats'),
  adminUsers: (params) => request(`/admin/users${query(params)}`),
  adminUpdateUser: (id, body) => request(`/admin/users/${id}`, { method: 'PATCH', body }),
  adminDeleteUser: (id) => request(`/admin/users/${id}`, { method: 'DELETE' }),
  adminMeetings: (params) => request(`/admin/meetings${query(params)}`),
  adminEndMeeting: (c) => request(`/admin/meetings/${code(c)}/end`, { method: 'PATCH' }),
  adminDeleteMeeting: (c) => request(`/admin/meetings/${code(c)}`, { method: 'DELETE' }),
};
