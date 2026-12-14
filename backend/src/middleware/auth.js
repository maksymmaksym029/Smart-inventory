import jwt from 'jsonwebtoken';
import { query } from '../db.js';
import { HttpError } from '../errors.js';

// Weryfikuje token JWT, a następnie sprawdza w bazie, czy konto nadal istnieje i jest aktywne.
// Rola pochodzi z bazy, więc blokada konta i zmiana roli działają od razu.
export async function authenticate(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(new HttpError(401, 'UNAUTHORIZED', 'Zaloguj się, aby kontynuować'));

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return next(new HttpError(401, 'UNAUTHORIZED', 'Sesja wygasła, zaloguj się ponownie'));
  }

  try {
    const { rows } = await query('SELECT email, role, is_active FROM users WHERE id = $1', [payload.sub]);
    const user = rows[0];
    if (!user || !user.is_active) {
      return next(new HttpError(401, 'UNAUTHORIZED', 'Konto nie istnieje lub jest zablokowane. Zaloguj się ponownie'));
    }
    req.user = { id: payload.sub, role: user.role, email: user.email };
    next();
  } catch (err) {
    next(err);
  }
}

export const requireRole = (...roles) => (req, _res, next) =>
  roles.includes(req.user.role)
    ? next()
    : next(new HttpError(403, 'FORBIDDEN', 'Brak uprawnień do tej operacji'));
