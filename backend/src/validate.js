import { HttpError } from './errors.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function fail(message, details) {
  throw new HttpError(422, 'VALIDATION_ERROR', message, details);
}

export function str(value, name, { min = 1, max = 200, optional = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (optional) return undefined;
    fail(`Pole ${name} jest wymagane`);
  }
  if (typeof value !== 'string') fail(`Pole ${name} musi być tekstem`);
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) {
    fail(`Pole ${name} musi mieć od ${min} do ${max} znaków`);
  }
  return trimmed;
}

export function uuid(value, name, { optional = false } = {}) {
  if ((value === undefined || value === null || value === '') && optional) return undefined;
  if (typeof value !== 'string' || !UUID_RE.test(value)) fail(`Pole ${name} musi być poprawnym identyfikatorem`);
  return value;
}

export function posInt(value, name, max = 100000) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > max) fail(`Pole ${name} musi być liczbą całkowitą od 1 do ${max}`);
  return n;
}

export function money(value, name) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 1_000_000) fail(`Pole ${name} musi być kwotą od 0 do 1 000 000`);
  return Math.round(n * 100) / 100;
}

export function email(value) {
  const e = str(value, 'email', { max: 200 }).toLowerCase();
  if (!EMAIL_RE.test(e)) fail('Podaj poprawny adres e-mail');
  return e;
}
