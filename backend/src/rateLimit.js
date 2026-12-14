import { HttpError } from './errors.js';

// Prosty limit żądań w pamięci: max żądań na okno czasowe dla klucza (np. użytkownik + akcja).
const hits = new Map();
export function checkRate(key, max = 10, windowMs = 60_000) {
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= max) {
    throw new HttpError(429, 'RATE_LIMITED', 'Za dużo żądań. Poczekaj chwilę i spróbuj ponownie.');
  }
  recent.push(now);
  hits.set(key, recent);
}
