import { Router } from 'express';
import { query } from '../db.js';
import { asyncHandler } from '../errors.js';
import { requireRole } from '../middleware/auth.js';
import { uuid } from '../validate.js';

const router = Router();

router.get('/', requireRole('MANAGER'), asyncHandler(async (req, res) => {
  const action = typeof req.query.action === 'string' ? req.query.action.slice(0, 50) : '';
  const userId = uuid(req.query.userId, 'userId', { optional: true }) ?? null;
  const { rows } = await query(
    `SELECT a.id, a.action, a.entity_type AS "entityType", a.entity_id AS "entityId",
            a.details, a.ip, a.created_at AS "createdAt", u.email AS "userEmail"
     FROM audit_log a LEFT JOIN users u ON u.id = a.user_id
     WHERE ($1::text = '' OR a.action = $1::text) AND ($2::uuid IS NULL OR a.user_id = $2::uuid)
     ORDER BY a.created_at DESC LIMIT 200`, [action, userId]);
  res.json(rows);
}));

export default router;
