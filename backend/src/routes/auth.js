import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../db.js';
import { audit } from '../audit.js';
import { HttpError, asyncHandler } from '../errors.js';
import { authenticate } from '../middleware/auth.js';
import { email as validEmail, str, fail } from '../validate.js';

const router = Router();

const publicUser = (u) => ({ id: u.id, email: u.email, fullName: u.full_name, role: u.role });
const sign = (u) =>
  jwt.sign({ role: u.role, email: u.email }, process.env.JWT_SECRET, { subject: u.id, expiresIn: '2h' });

router.post('/register', asyncHandler(async (req, res) => {
  const email = validEmail(req.body.email);
  const fullName = str(req.body.fullName, 'fullName', { max: 120 });
  const password = req.body.password;
  if (typeof password !== 'string' || password.length < 8 || password.length > 100) {
    fail('Hasło musi mieć od 8 do 100 znaków');
  }
  const hash = await bcrypt.hash(password, 10);
  try {
    const { rows } = await query(
      'INSERT INTO users (email, password_hash, full_name) VALUES ($1, $2, $3) RETURNING id, email, full_name, role',
      [email, hash, fullName]
    );
    const user = rows[0];
    await audit({ userId: user.id, action: 'USER_REGISTERED', entityType: 'user', entityId: user.id, ip: req.ip });
    res.status(201).json({ token: sign(user), user: publicUser(user) });
  } catch (err) {
    if (err.code === '23505') throw new HttpError(409, 'EMAIL_TAKEN', 'Konto z tym adresem e-mail już istnieje');
    throw err;
  }
}));

router.post('/login', asyncHandler(async (req, res) => {
  const email = validEmail(req.body.email);
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const { rows } = await query(
    'SELECT id, email, full_name, role, password_hash, is_active FROM users WHERE email = $1',
    [email]
  );
  const user = rows[0];
  const ok = user && (await bcrypt.compare(password, user.password_hash));
  if (!ok) {
    await audit({ userId: user?.id ?? null, action: 'LOGIN_FAILED', details: { email }, ip: req.ip });
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Nieprawidłowy e-mail lub hasło');
  }
  if (!user.is_active) throw new HttpError(403, 'ACCOUNT_DISABLED', 'To konto jest zablokowane');
  await audit({ userId: user.id, action: 'LOGIN', entityType: 'user', entityId: user.id, ip: req.ip });
  res.json({ token: sign(user), user: publicUser(user) });
}));

// Publiczna konfiguracja logowania (frontend pokazuje przycisk Google tylko, gdy jest skonfigurowany)
router.get('/config', (_req, res) => {
  // llmModel: nazwa modelu (bez klucza) – frontend pokazuje chip „… online”, gdy model jest podłączony.
  const llm = Boolean(process.env.LLM_API_KEY || process.env.OPENAI_API_KEY);
  res.json({
    googleClientId: process.env.GOOGLE_CLIENT_ID || null,
    llmModel: llm ? process.env.LLM_MODEL || process.env.OPENAI_MODEL || 'gpt-4o-mini' : null,
    demoData: process.env.SEED_DEMO_DATA === 'true',
  });
});

// Logowanie przez Google: frontend przekazuje ID token (Google Identity Services),
// a backend sprawdza go u Google i weryfikuje odbiorcę (aud), ważność i potwierdzony e-mail.
router.post('/google', asyncHandler(async (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new HttpError(503, 'GOOGLE_DISABLED', 'Logowanie przez Google nie jest skonfigurowane');
  const credential = str(req.body.credential, 'credential', { max: 4000 });

  let info;
  try {
    const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
    if (!r.ok) throw new Error(`tokeninfo ${r.status}`);
    info = await r.json();
  } catch {
    throw new HttpError(401, 'GOOGLE_INVALID', 'Nie udało się zweryfikować logowania Google');
  }
  const valid = info.aud === clientId
    && ['accounts.google.com', 'https://accounts.google.com'].includes(info.iss)
    && info.email_verified === 'true'
    && Number(info.exp) * 1000 > Date.now()
    && info.email;
  if (!valid) throw new HttpError(401, 'GOOGLE_INVALID', 'Nie udało się zweryfikować logowania Google');

  const email = String(info.email).toLowerCase();
  let { rows } = await query('SELECT id, email, full_name, role, is_active FROM users WHERE email = $1', [email]);
  let user = rows[0];
  if (!user) {
    // nowe konto klienta; losowe hasło, którego nikt nie zna (logowanie tylko przez Google)
    const hash = await bcrypt.hash(randomBytes(24).toString('hex'), 10);
    ({ rows } = await query(
      'INSERT INTO users (email, password_hash, full_name) VALUES ($1, $2, $3) RETURNING id, email, full_name, role, is_active',
      [email, hash, String(info.name || email.split('@')[0]).slice(0, 120)]));
    user = rows[0];
    await audit({ userId: user.id, action: 'USER_REGISTERED', entityType: 'user', entityId: user.id, details: { via: 'google' }, ip: req.ip });
  }
  if (!user.is_active) throw new HttpError(403, 'ACCOUNT_DISABLED', 'To konto jest zablokowane');
  await audit({ userId: user.id, action: 'LOGIN', entityType: 'user', entityId: user.id, details: { via: 'google' }, ip: req.ip });
  res.json({ token: sign(user), user: publicUser(user) });
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => {
  const { rows } = await query('SELECT id, email, full_name, role FROM users WHERE id = $1 AND is_active', [req.user.id]);
  if (!rows[0]) throw new HttpError(401, 'UNAUTHORIZED', 'Konto nie istnieje lub jest zablokowane');
  res.json(publicUser(rows[0]));
}));

export default router;
