import { Router } from 'express';
import { asyncHandler } from '../errors.js';
import { query } from '../db.js';
import { requireRole } from '../middleware/auth.js';
import { audit } from '../audit.js';
import { checkRate } from '../rateLimit.js';
import { str, fail } from '../validate.js';
import { planCommand, executeCommands } from '../services/commandService.js';

const router = Router();
router.use(requireRole('STAFF', 'MANAGER'));

// Podgląd: zamienia polecenie na listę akcji. Niczego nie zmienia.
router.post('/plan', asyncHandler(async (req, res) => {
  checkRate(`aiplan:${req.user.id}`, 30, 60_000);
  const text = str(req.body.text, 'text', { max: 400 });
  const plan = await planCommand(text, req.user, req.lang);
  await audit({ userId: req.user.id, action: 'AI_COMMAND_PLANNED', details: { source: plan.source, actions: plan.actions.length }, ip: req.ip });
  res.json(plan);
}));

// Wykonanie zatwierdzonych akcji (każda sprawdzana od nowa po stronie serwera).
router.post('/execute', asyncHandler(async (req, res) => {
  checkRate(`aiexec:${req.user.id}`, 20, 60_000);
  if (!Array.isArray(req.body.actions)) fail('Pole actions musi być listą');
  const text = typeof req.body.text === 'string' ? req.body.text : '';
  res.json(await executeCommands(req.body.actions, req.user, req.ip, req.lang, text));
}));

// Historia wykonanych poleceń zespołu (treść polecenia, autor, wynik).
router.get('/history', asyncHandler(async (_req, res) => {
  const { rows } = await query(
    `SELECT a.id, a.created_at AS "createdAt", COALESCE(u.email, '') AS "userEmail",
            COALESCE(a.details->>'text', '') AS text, a.details->'types' AS types,
            COALESCE((a.details->>'ok')::int, 0) AS ok, COALESCE((a.details->>'failed')::int, 0) AS failed
     FROM audit_log a LEFT JOIN users u ON u.id = a.user_id
     WHERE a.action = 'AI_COMMAND_EXECUTED'
     ORDER BY a.created_at DESC LIMIT 8`);
  res.json(rows);
}));

export default router;
