import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { query } from '../db.js';
import { audit } from '../audit.js';
import { HttpError, asyncHandler } from '../errors.js';
import { requireRole } from '../middleware/auth.js';
import { str, uuid, fail } from '../validate.js';
import { answerQuestion } from '../services/assistantService.js';

const router = Router();

// Prosty limit zapytań na użytkownika (ochrona kosztów API modelu): 20 na minutę.
const hits = new Map();
function checkRate(userId) {
  const now = Date.now();
  const recent = (hits.get(userId) || []).filter((ts) => now - ts < 60_000);
  if (recent.length >= 20) throw new HttpError(429, 'RATE_LIMITED', 'Za dużo pytań. Poczekaj chwilę i spróbuj ponownie.');
  recent.push(now);
  hits.set(userId, recent);
}

router.post('/chat', asyncHandler(async (req, res) => {
  checkRate(req.user.id);
  const message = str(req.body.message, 'message', { max: 500 });
  const sessionId = uuid(req.body.sessionId, 'sessionId', { optional: true }) ?? randomUUID();

  const past = await query(
    'SELECT role, content FROM chat_messages WHERE user_id = $1 AND session_id = $2 ORDER BY created_at DESC LIMIT 6',
    [req.user.id, sessionId]);
  const history = past.rows.reverse();

  const { answer, mode } = await answerQuestion({ question: message, user: req.user, history, lang: req.lang });

  await query(
    "INSERT INTO chat_messages (user_id, session_id, role, content) VALUES ($1, $2, 'user', $3), ($1, $2, 'assistant', $4)",
    [req.user.id, sessionId, message, answer]);
  await audit({ userId: req.user.id, action: 'ASSISTANT_QUESTION', details: { mode, sessionId }, ip: req.ip });
  res.json({ sessionId, answer, mode });
}));

// ---- zarządzanie bazą wiedzy (menedżer) ----
const knowledge = Router();
knowledge.use(requireRole('MANAGER'));

const LANGS = ['pl', 'en', 'uk', 'de'];

function readDoc(body) {
  const audience = body.audience === 'STAFF' ? 'STAFF' : body.audience === 'ALL' || body.audience === undefined ? 'ALL' : null;
  if (!audience) fail('Pole audience musi mieć wartość ALL lub STAFF');
  const lang = body.lang === undefined ? 'pl' : body.lang;
  if (!LANGS.includes(lang)) fail('Nieznany język dokumentu');
  return {
    title: str(body.title, 'title', { max: 150 }),
    content: str(body.content, 'content', { max: 4000 }),
    audience,
    lang,
  };
}

knowledge.get('/', asyncHandler(async (_req, res) => {
  const { rows } = await query(
    'SELECT id, title, content, audience, lang, updated_at AS "updatedAt" FROM kb_documents ORDER BY lang, title');
  res.json(rows);
}));

knowledge.post('/', asyncHandler(async (req, res) => {
  const d = readDoc(req.body);
  const { rows } = await query(
    'INSERT INTO kb_documents (title, content, audience, lang, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id, title, content, audience, lang',
    [d.title, d.content, d.audience, d.lang, req.user.id]);
  await audit({ userId: req.user.id, action: 'KNOWLEDGE_CREATED', entityType: 'kb_document', entityId: rows[0].id, ip: req.ip });
  res.status(201).json(rows[0]);
}));

knowledge.put('/:id', asyncHandler(async (req, res) => {
  const id = uuid(req.params.id, 'id');
  const d = readDoc(req.body);
  const { rows } = await query(
    'UPDATE kb_documents SET title = $2, content = $3, audience = $4, lang = $5, updated_at = now() WHERE id = $1 RETURNING id, title, content, audience, lang',
    [id, d.title, d.content, d.audience, d.lang]);
  if (!rows[0]) throw new HttpError(404, 'NOT_FOUND', 'Nie znaleziono dokumentu');
  await audit({ userId: req.user.id, action: 'KNOWLEDGE_UPDATED', entityType: 'kb_document', entityId: id, ip: req.ip });
  res.json(rows[0]);
}));

knowledge.delete('/:id', asyncHandler(async (req, res) => {
  const id = uuid(req.params.id, 'id');
  const { rowCount } = await query('DELETE FROM kb_documents WHERE id = $1', [id]);
  if (!rowCount) throw new HttpError(404, 'NOT_FOUND', 'Nie znaleziono dokumentu');
  await audit({ userId: req.user.id, action: 'KNOWLEDGE_DELETED', entityType: 'kb_document', entityId: id, ip: req.ip });
  res.status(204).end();
}));

router.use('/knowledge', knowledge);
export default router;
