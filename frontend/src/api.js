import { getLang, translate } from './i18n/index.jsx';

const BASE = import.meta.env.VITE_API_URL || '/api/v1';

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// Wspólne wywołanie API. raw=true zwraca surową odpowiedź (np. do pobrania PDF).
// Nagłówek X-Lang mówi backendowi, w jakim języku generować PDF i odpowiedzi asystenta.
export async function api(path, { method = 'GET', body, token, raw = false } = {}) {
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: {
        'X-Lang': getLang(),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK', translate('err.NETWORK'));
  }
  if (!res.ok) {
    let data = {};
    try {
      data = await res.json();
    } catch {
      /* odpowiedź bez JSON */
    }
    throw new ApiError(res.status, data.code || 'ERROR', data.message || `HTTP ${res.status}`, data.details);
  }
  if (raw) return res;
  if (res.status === 204) return null;
  return res.json();
}
