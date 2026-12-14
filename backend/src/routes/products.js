import { Router } from 'express';
import { query } from '../db.js';
import { audit } from '../audit.js';
import { HttpError, asyncHandler } from '../errors.js';
import { requireRole } from '../middleware/auth.js';
import { str, uuid, money, fail } from '../validate.js';

const router = Router();

const LIST_SQL = `
  SELECT p.id, p.sku, p.name, p.description, p.price::float8 AS price,
         p.is_online AS "isOnline", p.category_id AS "categoryId", c.name AS category,
         COALESCE(SUM(s.quantity), 0)::int AS available,
         COALESCE(array_agg(DISTINCT sh.code) FILTER (WHERE s.quantity > 0), '{}') AS shelves
  FROM products p
  LEFT JOIN categories c ON c.id = p.category_id
  LEFT JOIN stock s ON s.product_id = p.id
  LEFT JOIN shelves sh ON sh.id = s.shelf_id
  WHERE p.is_active
    AND ($1::text = '' OR p.name ILIKE '%' || $1::text || '%' OR p.sku ILIKE '%' || $1::text || '%')
    AND ($2::uuid IS NULL OR p.category_id = $2::uuid)
    AND (NOT $5::boolean OR p.is_online)
  GROUP BY p.id, c.name
  ORDER BY p.name
  LIMIT $3 OFFSET $4`;

function readProductBody(body) {
  const price = money(body.price, 'price');
  return {
    sku: str(body.sku, 'sku', { max: 40 }).toUpperCase(),
    name: str(body.name, 'name', { max: 150 }),
    description: str(body.description, 'description', { max: 1000, optional: true }) ?? '',
    price,
    categoryId: uuid(body.categoryId, 'categoryId', { optional: true }) ?? null,
    isOnline: body.isOnline === undefined ? true : Boolean(body.isOnline),
  };
}

router.get('/', asyncHandler(async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  const categoryId = req.query.categoryId ? uuid(req.query.categoryId, 'categoryId') : null;
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize, 10) || 50));
  const customerOnly = req.user.role === 'CUSTOMER'; // klient widzi tylko produkty ze sklepu internetowego
  const { rows } = await query(LIST_SQL, [q, categoryId, pageSize, (page - 1) * pageSize, customerOnly]);
  // klient nie potrzebuje układu magazynu
  res.json(customerOnly ? rows.map(({ shelves, ...p }) => p) : rows);
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const id = uuid(req.params.id, 'id');
  const { rows } = await query(
    `SELECT p.id, p.sku, p.name, p.description, p.price::float8 AS price, p.is_online AS "isOnline",
            p.category_id AS "categoryId", c.name AS category
     FROM products p LEFT JOIN categories c ON c.id = p.category_id
     WHERE p.id = $1 AND p.is_active`, [id]);
  const product = rows[0];
  if (!product || (req.user.role === 'CUSTOMER' && !product.isOnline)) {
    throw new HttpError(404, 'NOT_FOUND', 'Nie znaleziono produktu');
  }
  const stock = await query(
    `SELECT s.shelf_id AS "shelfId", sh.code AS "shelfCode", z.name AS zone, s.quantity
     FROM stock s JOIN shelves sh ON sh.id = s.shelf_id JOIN zones z ON z.id = sh.zone_id
     WHERE s.product_id = $1 AND s.quantity > 0 ORDER BY z.name, sh.code`, [id]);
  product.available = stock.rows.reduce((sum, r) => sum + r.quantity, 0);
  if (req.user.role !== 'CUSTOMER') product.shelves = stock.rows; // lokalizacje tylko dla personelu
  res.json(product);
}));

router.post('/', requireRole('MANAGER'), asyncHandler(async (req, res) => {
  const p = readProductBody(req.body);
  try {
    const { rows } = await query(
      `INSERT INTO products (sku, name, description, price, category_id, is_online)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [p.sku, p.name, p.description, p.price, p.categoryId, p.isOnline]);
    await audit({ userId: req.user.id, action: 'PRODUCT_CREATED', entityType: 'product', entityId: rows[0].id, details: { sku: p.sku }, ip: req.ip });
    res.status(201).json({ id: rows[0].id, ...p });
  } catch (err) {
    if (err.code === '23505') throw new HttpError(409, 'SKU_TAKEN', 'Produkt o takim SKU już istnieje');
    throw err;
  }
}));

router.put('/:id', requireRole('MANAGER'), asyncHandler(async (req, res) => {
  const id = uuid(req.params.id, 'id');
  const p = readProductBody(req.body);
  try {
    const { rowCount } = await query(
      `UPDATE products SET sku = $2, name = $3, description = $4, price = $5, category_id = $6, is_online = $7
       WHERE id = $1 AND is_active`,
      [id, p.sku, p.name, p.description, p.price, p.categoryId, p.isOnline]);
    if (!rowCount) throw new HttpError(404, 'NOT_FOUND', 'Nie znaleziono produktu');
  } catch (err) {
    if (err.code === '23505') throw new HttpError(409, 'SKU_TAKEN', 'Produkt o takim SKU już istnieje');
    throw err;
  }
  await audit({ userId: req.user.id, action: 'PRODUCT_UPDATED', entityType: 'product', entityId: id, ip: req.ip });
  res.json({ id, ...p });
}));

router.delete('/:id', requireRole('MANAGER'), asyncHandler(async (req, res) => {
  const id = uuid(req.params.id, 'id');
  const { rowCount } = await query('UPDATE products SET is_active = FALSE WHERE id = $1 AND is_active', [id]);
  if (!rowCount) throw new HttpError(404, 'NOT_FOUND', 'Nie znaleziono produktu');
  await audit({ userId: req.user.id, action: 'PRODUCT_DEACTIVATED', entityType: 'product', entityId: id, ip: req.ip });
  res.status(204).end();
}));

export default router;
