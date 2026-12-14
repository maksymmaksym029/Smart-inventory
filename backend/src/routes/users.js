import { Router } from 'express';
import { query } from '../db.js';
import { audit } from '../audit.js';
import { HttpError, asyncHandler } from '../errors.js';
import { requireRole } from '../middleware/auth.js';
import { uuid, fail } from '../validate.js';

const router = Router();
router.use(requireRole('MANAGER'));

const ROLES = ['CUSTOMER', 'STAFF', 'MANAGER'];

router.get('/', asyncHandler(async (_req, res) => {
  const { rows } = await query(
    `SELECT id, email, full_name AS "fullName", role, is_active AS "isActive", created_at AS "createdAt",
            EXISTS (SELECT 1 FROM audit_log a WHERE a.user_id = users.id AND a.action = 'USER_REGISTERED'
                    AND a.details->>'via' = 'google') AS "viaGoogle"
     FROM users ORDER BY created_at`);
  res.json(rows);
}));

router.patch('/:id', asyncHandler(async (req, res) => {
  const id = uuid(req.params.id, 'id');
  if (id === req.user.id) {
    throw new HttpError(409, 'CONFLICT', 'Nie możesz zmienić własnej roli ani zablokować własnego konta');
  }
  const { role, isActive } = req.body;
  if (role === undefined && isActive === undefined) fail('Podaj rolę lub status konta');
  if (role !== undefined && !ROLES.includes(role)) fail('Nieznana rola');
  if (isActive !== undefined && typeof isActive !== 'boolean') fail('Pole isActive musi być wartością logiczną');

  const { rows } = await query(
    `UPDATE users SET role = COALESCE($2::user_role, role), is_active = COALESCE($3::boolean, is_active)
     WHERE id = $1 RETURNING id, email, full_name AS "fullName", role, is_active AS "isActive"`,
    [id, role ?? null, isActive ?? null]);
  if (!rows[0]) throw new HttpError(404, 'NOT_FOUND', 'Nie znaleziono użytkownika');
  await audit({ userId: req.user.id, action: 'USER_UPDATED', entityType: 'user', entityId: id, details: { role, isActive }, ip: req.ip });
  res.json(rows[0]);
}));

export default router;
