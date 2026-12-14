import { Router } from 'express';
import { query } from '../db.js';
import { audit } from '../audit.js';
import { asyncHandler } from '../errors.js';
import { requireRole } from '../middleware/auth.js';
import { fail } from '../validate.js';
import { writeShiftReport, writeOnboarding } from '../services/pdfService.js';

const router = Router();
router.use(requireRole('STAFF', 'MANAGER'));

const MAX_RANGE_MS = 31 * 24 * 3600 * 1000;

function parseDate(value, name) {
  if (value === undefined || value === null || value === '') return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) fail(`Pole ${name} musi być poprawną datą`);
  return d;
}

// Przegląd do pulpitów (Produkty, Zamówienia, Magazyn, Raporty): sprzedaż dzienna, porównanie
// z poprzednim okresem, kategorie, najlepsze produkty, ruchy magazynowe i zapełnienie półek.
// Sprzedaż = zamówienia bez anulowanych. Okres: 7, 30 lub 90 dni (włącznie z dzisiejszym).
router.get('/overview', asyncHandler(async (req, res) => {
  const days = [7, 14, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
  const [daily, periods, today, fulfil, cats, top, movesToday, movesDaily, shelves, value, statusLog] = await Promise.all([
    query(
      `WITH d AS (SELECT generate_series(current_date - ($1::int - 1), current_date, '1 day')::date AS day)
       SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
              COUNT(DISTINCT o.id)::int AS orders,
              COALESCE(SUM(oi.quantity), 0)::int AS units,
              COALESCE(SUM(oi.quantity * oi.unit_price), 0)::float8 AS revenue
       FROM d
       LEFT JOIN orders o ON o.created_at::date = d.day AND o.status <> 'CANCELLED'
       LEFT JOIN order_items oi ON oi.order_id = o.id
       GROUP BY d.day ORDER BY d.day`, [days]),
    query(
      `SELECT (created_at >= current_date - ($1::int - 1)) AS cur,
              COUNT(*) FILTER (WHERE status <> 'CANCELLED')::int AS orders,
              COALESCE(SUM(total_amount) FILTER (WHERE status <> 'CANCELLED'), 0)::float8 AS revenue,
              COUNT(*) FILTER (WHERE status = 'CANCELLED')::int AS cancelled,
              COUNT(*)::int AS "all"
       FROM orders WHERE created_at >= current_date - (2 * $1::int - 1)
       GROUP BY 1`, [days]),
    query(
      `SELECT (created_at >= current_date) AS today,
              COUNT(*)::int AS orders, COALESCE(SUM(total_amount), 0)::float8 AS revenue
       FROM orders WHERE created_at >= current_date - 1 AND status <> 'CANCELLED' GROUP BY 1`),
    query(
      `SELECT (created_at >= current_date - ($1::int - 1)) AS cur,
              AVG(EXTRACT(EPOCH FROM (updated_at - created_at)) / 60)::float8 AS minutes
       FROM orders WHERE status = 'COMPLETED' AND created_at >= current_date - (2 * $1::int - 1)
       GROUP BY 1`, [days]),
    query(
      `SELECT COALESCE(c.name, '—') AS name, SUM(oi.quantity * oi.unit_price)::float8 AS revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id AND o.status <> 'CANCELLED' AND o.created_at >= current_date - ($1::int - 1)
       JOIN products p ON p.id = oi.product_id
       LEFT JOIN categories c ON c.id = p.category_id
       GROUP BY 1 ORDER BY 2 DESC`, [days]),
    query(
      `SELECT p.id, p.name, p.sku, SUM(oi.quantity)::int AS units, SUM(oi.quantity * oi.unit_price)::float8 AS revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id AND o.status <> 'CANCELLED' AND o.created_at >= current_date - ($1::int - 1)
       JOIN products p ON p.id = oi.product_id
       GROUP BY p.id ORDER BY revenue DESC LIMIT 10`, [days]),
    query(
      `SELECT type, COUNT(*)::int AS count, COALESCE(SUM(quantity), 0)::int AS qty
       FROM stock_movements WHERE created_at >= current_date GROUP BY type`),
    query(
      `WITH d AS (SELECT generate_series(current_date - 6, current_date, '1 day')::date AS day)
       SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
              COUNT(m.id) FILTER (WHERE m.type = 'RECEIPT')::int AS receipts,
              COUNT(m.id) FILTER (WHERE m.type = 'MOVE')::int AS moves
       FROM d LEFT JOIN stock_movements m ON m.created_at::date = d.day
       GROUP BY d.day ORDER BY d.day`),
    query(
      `SELECT sh.id, sh.code, sh.capacity, z.name AS zone,
              COALESCE(SUM(s.quantity), 0)::int AS used,
              COALESCE(json_agg(json_build_object('name', p.name, 'quantity', s.quantity) ORDER BY s.quantity DESC)
                       FILTER (WHERE s.quantity > 0), '[]') AS items
       FROM shelves sh
       JOIN zones z ON z.id = sh.zone_id
       LEFT JOIN stock s ON s.shelf_id = sh.id AND s.quantity > 0
       LEFT JOIN products p ON p.id = s.product_id
       GROUP BY sh.id, z.name ORDER BY z.name, sh.code`),
    query(
      `SELECT COALESCE(SUM(s.quantity * p.price), 0)::float8 AS value
       FROM stock s JOIN products p ON p.id = s.product_id WHERE p.is_active`),
    query(
      `SELECT a.id, a.entity_id AS "orderId", a.details->>'from' AS "from", a.details->>'to' AS "to",
              a.created_at AS "createdAt", COALESCE(u.email, '') AS "userEmail"
       FROM audit_log a LEFT JOIN users u ON u.id = a.user_id
       WHERE a.action = 'ORDER_STATUS_CHANGED' ORDER BY a.created_at DESC LIMIT 6`),
  ]);

  const period = (cur) => {
    const r = periods.rows.find((x) => x.cur === cur) || { orders: 0, revenue: 0, cancelled: 0, all: 0 };
    return {
      orders: r.orders,
      revenue: r.revenue,
      avgBasket: r.orders ? r.revenue / r.orders : 0,
      cancelled: r.cancelled,
      cancelledPct: r.all ? (100 * r.cancelled) / r.all : 0,
    };
  };
  const day = (isToday) => today.rows.find((x) => x.today === isToday) || { orders: 0, revenue: 0 };
  const minutes = (cur) => fulfil.rows.find((x) => x.cur === cur)?.minutes ?? null;
  const moves = Object.fromEntries(movesToday.rows.map((r) => [r.type, { count: r.count, qty: r.qty }]));

  res.json({
    days,
    daily: daily.rows,
    current: period(true),
    previous: period(false),
    today: { orders: day(true).orders, revenue: day(true).revenue },
    yesterday: { orders: day(false).orders, revenue: day(false).revenue },
    fulfilmentMinutes: { current: minutes(true), previous: minutes(false) },
    byCategory: cats.rows,
    topProducts: top.rows,
    movementsToday: moves,
    movementsDaily: movesDaily.rows,
    shelves: shelves.rows,
    stockValue: value.rows[0].value,
    statusLog: statusLog.rows,
  });
}));

// Raport zmiany: pracownik widzi własne operacje, menedżer wszystkie.
router.post('/shift', asyncHandler(async (req, res) => {
  const now = new Date();
  const from = parseDate(req.body.from, 'from') ?? new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const to = parseDate(req.body.to, 'to') ?? now;
  if (from >= to) fail('Początek okresu musi być wcześniejszy niż koniec');
  if (to - from > MAX_RANGE_MS) fail('Okres raportu nie może przekraczać 31 dni');

  const onlyMine = req.user.role === 'STAFF' ? req.user.id : null;
  const range = [from.toISOString(), to.toISOString(), onlyMine];

  const [byType, orders, changes, movements, author] = await Promise.all([
    query(
      `SELECT type, COUNT(*)::int AS count, COALESCE(SUM(quantity), 0)::int AS qty
       FROM stock_movements WHERE created_at >= $1 AND created_at < $2 AND ($3::uuid IS NULL OR user_id = $3::uuid)
       GROUP BY type`, range),
    query(
      `SELECT COUNT(*)::int AS count, COALESCE(SUM(total_amount), 0)::float8 AS total
       FROM orders WHERE created_at >= $1 AND created_at < $2`, range.slice(0, 2)),
    query(
      `SELECT COUNT(*)::int AS count FROM audit_log
       WHERE action = 'ORDER_STATUS_CHANGED' AND created_at >= $1 AND created_at < $2 AND ($3::uuid IS NULL OR user_id = $3::uuid)`, range),
    query(
      `SELECT m.created_at AS "createdAt", m.type, m.quantity, p.name AS "productName",
              fs.code AS "fromShelf", ts.code AS "toShelf", COALESCE(u.email, '') AS "userEmail"
       FROM stock_movements m
       JOIN products p ON p.id = m.product_id
       LEFT JOIN shelves fs ON fs.id = m.from_shelf_id
       LEFT JOIN shelves ts ON ts.id = m.to_shelf_id
       LEFT JOIN users u ON u.id = m.user_id
       WHERE m.created_at >= $1 AND m.created_at < $2 AND ($3::uuid IS NULL OR m.user_id = $3::uuid)
       ORDER BY m.created_at LIMIT 301`, range),
    query('SELECT full_name FROM users WHERE id = $1', [req.user.id]),
  ]);

  const truncated = movements.rows.length > 300;
  await audit({ userId: req.user.id, action: 'REPORT_GENERATED', details: { type: 'shift', from, to }, ip: req.ip });
  writeShiftReport(res, {
    author: author.rows[0]?.full_name ?? req.user.email,
    from,
    to,
    scopeMine: Boolean(onlyMine),
    byType: byType.rows,
    orders: orders.rows[0],
    statusChanges: changes.rows[0].count,
    movements: movements.rows.slice(0, 300),
    truncated,
  }, req.lang);
}));

// Instrukcja wdrożeniowa: struktura magazynu + procedury z bazy wiedzy.
router.post('/onboarding', requireRole('MANAGER'), asyncHandler(async (req, res) => {
  const [layout, docs] = await Promise.all([
    query(
      `SELECT z.id AS zone_id, z.name AS zone, z.description, sh.id AS shelf_id, sh.code,
              p.name AS product, s.quantity
       FROM zones z
       LEFT JOIN shelves sh ON sh.zone_id = z.id
       LEFT JOIN stock s ON s.shelf_id = sh.id AND s.quantity > 0
       LEFT JOIN products p ON p.id = s.product_id
       ORDER BY z.name, sh.code, p.name`),
    query('SELECT title, content FROM kb_documents WHERE lang = $1 ORDER BY audience DESC, title', [req.lang]),
  ]);

  const zones = [];
  for (const r of layout.rows) {
    let zone = zones.find((z) => z.id === r.zone_id);
    if (!zone) {
      zone = { id: r.zone_id, name: r.zone, description: r.description, shelves: [] };
      zones.push(zone);
    }
    if (!r.shelf_id) continue;
    let shelf = zone.shelves.find((s) => s.id === r.shelf_id);
    if (!shelf) {
      shelf = { id: r.shelf_id, code: r.code, products: [] };
      zone.shelves.push(shelf);
    }
    if (r.product) shelf.products.push({ name: r.product, quantity: r.quantity });
  }

  await audit({ userId: req.user.id, action: 'REPORT_GENERATED', details: { type: 'onboarding' }, ip: req.ip });
  writeOnboarding(res, { generatedAt: new Date(), zones, docs: docs.rows }, req.lang);
}));

export default router;
