import { Router } from 'express';
import { query, withTx } from '../db.js';
import { audit } from '../audit.js';
import { HttpError, asyncHandler } from '../errors.js';
import { requireRole } from '../middleware/auth.js';
import { uuid, posInt, fail } from '../validate.js';

const router = Router();
router.use(requireRole('STAFF', 'MANAGER'));

const UPSERT = `
  INSERT INTO stock (product_id, shelf_id, quantity) VALUES ($1, $2, $3)
  ON CONFLICT (product_id, shelf_id) DO UPDATE SET quantity = stock.quantity + EXCLUDED.quantity`;

router.get('/', asyncHandler(async (req, res) => {
  const productId = uuid(req.query.productId, 'productId', { optional: true }) ?? null;
  const shelfId = uuid(req.query.shelfId, 'shelfId', { optional: true }) ?? null;
  const { rows } = await query(
    `SELECT s.id, s.product_id AS "productId", p.name AS "productName", p.sku,
            s.shelf_id AS "shelfId", sh.code AS "shelfCode", z.name AS zone, s.quantity
     FROM stock s
     JOIN products p ON p.id = s.product_id
     JOIN shelves sh ON sh.id = s.shelf_id
     JOIN zones z ON z.id = sh.zone_id
     WHERE s.quantity > 0
       AND ($1::uuid IS NULL OR s.product_id = $1::uuid)
       AND ($2::uuid IS NULL OR s.shelf_id = $2::uuid)
     ORDER BY p.name, z.name, sh.code`, [productId, shelfId]);
  res.json(rows);
}));

router.post('/receipt', asyncHandler(async (req, res) => {
  const productId = uuid(req.body.productId, 'productId');
  const shelfId = uuid(req.body.shelfId, 'shelfId');
  const quantity = posInt(req.body.quantity, 'quantity');
  await withTx(async (c) => {
    await c.query(UPSERT, [productId, shelfId, quantity]);
    await c.query(
      "INSERT INTO stock_movements (product_id, to_shelf_id, quantity, type, user_id) VALUES ($1, $2, $3, 'RECEIPT', $4)",
      [productId, shelfId, quantity, req.user.id]);
    await audit({ userId: req.user.id, action: 'STOCK_RECEIPT', entityType: 'product', entityId: productId, details: { shelfId, quantity }, ip: req.ip }, c);
  });
  res.status(201).json({ productId, shelfId, quantity });
}));

router.post('/move', asyncHandler(async (req, res) => {
  const productId = uuid(req.body.productId, 'productId');
  const fromShelfId = uuid(req.body.fromShelfId, 'fromShelfId');
  const toShelfId = uuid(req.body.toShelfId, 'toShelfId');
  const quantity = posInt(req.body.quantity, 'quantity');
  if (fromShelfId === toShelfId) fail('Półka źródłowa i docelowa muszą być różne');
  await withTx(async (c) => {
    const src = await c.query(
      'SELECT id, quantity FROM stock WHERE product_id = $1 AND shelf_id = $2 FOR UPDATE', [productId, fromShelfId]);
    if (!src.rows[0] || src.rows[0].quantity < quantity) {
      throw new HttpError(409, 'INSUFFICIENT_STOCK', 'Na półce źródłowej jest za mało towaru');
    }
    await c.query('UPDATE stock SET quantity = quantity - $1 WHERE id = $2', [quantity, src.rows[0].id]);
    await c.query(UPSERT, [productId, toShelfId, quantity]);
    await c.query(
      "INSERT INTO stock_movements (product_id, from_shelf_id, to_shelf_id, quantity, type, user_id) VALUES ($1, $2, $3, $4, 'MOVE', $5)",
      [productId, fromShelfId, toShelfId, quantity, req.user.id]);
    await audit({ userId: req.user.id, action: 'STOCK_MOVE', entityType: 'product', entityId: productId, details: { fromShelfId, toShelfId, quantity }, ip: req.ip }, c);
  });
  res.status(201).json({ productId, fromShelfId, toShelfId, quantity });
}));

router.get('/low', asyncHandler(async (req, res) => {
  const threshold = Math.min(1000, Math.max(0, parseInt(req.query.threshold, 10) || 10));
  const { rows } = await query(
    `SELECT p.id, p.name, p.sku, COALESCE(SUM(s.quantity), 0)::int AS available
     FROM products p LEFT JOIN stock s ON s.product_id = p.id
     WHERE p.is_active
     GROUP BY p.id
     HAVING COALESCE(SUM(s.quantity), 0) <= $1
     ORDER BY available, p.name`, [threshold]);
  res.json(rows);
}));

router.get('/movements', asyncHandler(async (_req, res) => {
  const { rows } = await query(
    `SELECT m.id, m.type, m.quantity, m.created_at AS "createdAt", p.name AS "productName",
            fs.code AS "fromShelf", ts.code AS "toShelf", u.email AS "userEmail"
     FROM stock_movements m
     JOIN products p ON p.id = m.product_id
     LEFT JOIN shelves fs ON fs.id = m.from_shelf_id
     LEFT JOIN shelves ts ON ts.id = m.to_shelf_id
     LEFT JOIN users u ON u.id = m.user_id
     ORDER BY m.created_at DESC LIMIT 100`);
  res.json(rows);
}));

export default router;
