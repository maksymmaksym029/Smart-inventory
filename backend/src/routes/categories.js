import { Router } from 'express';
import { query } from '../db.js';
import { audit } from '../audit.js';
import { asyncHandler } from '../errors.js';
import { requireRole } from '../middleware/auth.js';
import { str } from '../validate.js';

const router = Router();

router.get('/', asyncHandler(async (_req, res) => {
  const { rows } = await query('SELECT id, name, parent_id AS "parentId" FROM categories ORDER BY name');
  res.json(rows);
}));

router.post('/', requireRole('MANAGER'), asyncHandler(async (req, res) => {
  const name = str(req.body.name, 'name', { max: 80 });
  const { rows } = await query('INSERT INTO categories (name) VALUES ($1) RETURNING id, name', [name]);
  await audit({ userId: req.user.id, action: 'CATEGORY_CREATED', entityType: 'category', entityId: rows[0].id, ip: req.ip });
  res.status(201).json(rows[0]);
}));

export default router;
