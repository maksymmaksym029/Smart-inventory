import { query, withTx } from '../db.js';
import { audit } from '../audit.js';
import { HttpError } from '../errors.js';
import { uuid, posInt } from '../validate.js';

// Dozwolone przejścia statusów zamówienia
export const TRANSITIONS = {
  NEW: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['READY', 'CANCELLED'],
  READY: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

const UPSERT = `
  INSERT INTO stock (product_id, shelf_id, quantity) VALUES ($1, $2, $3)
  ON CONFLICT (product_id, shelf_id) DO UPDATE SET quantity = stock.quantity + EXCLUDED.quantity`;

/**
 * Składa zamówienie w JEDNEJ transakcji: sprawdza dostępność, zdejmuje stany z półek,
 * zapisuje ruchy magazynowe, tworzy zamówienie z pozycjami i wpis w dzienniku operacji.
 * Przy braku towaru cała operacja jest cofana (409 INSUFFICIENT_STOCK).
 */
export async function placeOrder(userId, rawItems, ip) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Zamówienie musi zawierać co najmniej jedną pozycję');
  }
  const merged = new Map();
  for (const item of rawItems) {
    const productId = uuid(item?.productId, 'productId');
    const quantity = posInt(item?.quantity, 'quantity', 1000);
    merged.set(productId, (merged.get(productId) || 0) + quantity);
  }
  // stała kolejność blokowania produktów ogranicza ryzyko zakleszczeń
  const items = [...merged.entries()].sort(([a], [b]) => (a < b ? -1 : 1));

  return withTx(async (c) => {
    const { rows: [order] } = await c.query(
      'INSERT INTO orders (user_id) VALUES ($1) RETURNING id, status, created_at', [userId]);
    let total = 0;

    for (const [productId, quantity] of items) {
      const { rows: [product] } = await c.query(
        'SELECT id, name, price::float8 AS price FROM products WHERE id = $1 AND is_active AND is_online', [productId]);
      if (!product) throw new HttpError(404, 'PRODUCT_NOT_FOUND', 'Jeden z produktów jest niedostępny w sklepie', { productId });

      const { rows: shelves } = await c.query(
        'SELECT id, shelf_id, quantity FROM stock WHERE product_id = $1 AND quantity > 0 ORDER BY id FOR UPDATE', [productId]);
      const available = shelves.reduce((sum, s) => sum + s.quantity, 0);
      if (available < quantity) {
        throw new HttpError(409, 'INSUFFICIENT_STOCK',
          `Za mało towaru: ${product.name} (dostępne: ${available}, zamówiono: ${quantity})`,
          { productId, available, requested: quantity, name: product.name });
      }

      let left = quantity;
      for (const shelf of shelves) {
        if (left === 0) break;
        const take = Math.min(left, shelf.quantity);
        await c.query('UPDATE stock SET quantity = quantity - $1 WHERE id = $2', [take, shelf.id]);
        await c.query(
          "INSERT INTO stock_movements (product_id, from_shelf_id, quantity, type, user_id, order_id) VALUES ($1, $2, $3, 'SALE', $4, $5)",
          [productId, shelf.shelf_id, take, userId, order.id]);
        left -= take;
      }

      await c.query(
        'INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES ($1, $2, $3, $4)',
        [order.id, productId, quantity, product.price]);
      total += product.price * quantity;
    }

    total = Math.round(total * 100) / 100;
    await c.query('UPDATE orders SET total_amount = $1 WHERE id = $2', [total, order.id]);
    await audit({ userId, action: 'ORDER_CREATED', entityType: 'order', entityId: order.id, details: { total, positions: items.length }, ip }, c);

    return {
      id: order.id,
      status: order.status,
      totalAmount: total,
      createdAt: order.created_at,
      summaryUrl: `/api/v1/orders/${order.id}/summary.pdf`,
    };
  });
}

export async function listOrders(user) {
  const { rows } = await query(
    `SELECT o.id, o.status, o.total_amount::float8 AS "totalAmount", o.created_at AS "createdAt",
            u.email AS "customerEmail", u.full_name AS "customerName",
            (SELECT COALESCE(SUM(quantity), 0)::int FROM order_items WHERE order_id = o.id) AS "itemCount"
     FROM orders o JOIN users u ON u.id = o.user_id
     WHERE ($1::uuid IS NULL OR o.user_id = $1::uuid)
     ORDER BY o.created_at DESC LIMIT 100`,
    [user.role === 'CUSTOMER' ? user.id : null]);
  return rows;
}

export async function getOrder(orderId, user) {
  const { rows: [order] } = await query(
    `SELECT o.id, o.status, o.total_amount::float8 AS "totalAmount", o.created_at AS "createdAt",
            o.user_id AS "userId", u.email AS "customerEmail", u.full_name AS "customerName"
     FROM orders o JOIN users u ON u.id = o.user_id WHERE o.id = $1`, [orderId]);
  // cudze zamówienie wygląda dla klienta jak nieistniejące
  if (!order || (user.role === 'CUSTOMER' && order.userId !== user.id)) {
    throw new HttpError(404, 'NOT_FOUND', 'Nie znaleziono zamówienia');
  }
  const { rows: items } = await query(
    `SELECT oi.product_id AS "productId", p.name, p.sku, oi.quantity, oi.unit_price::float8 AS "unitPrice"
     FROM order_items oi JOIN products p ON p.id = oi.product_id
     WHERE oi.order_id = $1 ORDER BY p.name`, [orderId]);
  order.items = items;
  if (user.role !== 'CUSTOMER') {
    // gdzie pracownik ma zebrać towar
    const { rows: picks } = await query(
      `SELECT p.name AS "productName", z.name AS zone, sh.code AS "shelfCode", m.quantity
       FROM stock_movements m
       JOIN products p ON p.id = m.product_id
       JOIN shelves sh ON sh.id = m.from_shelf_id
       JOIN zones z ON z.id = sh.zone_id
       WHERE m.order_id = $1 AND m.type = 'SALE' ORDER BY z.name, sh.code, p.name`, [orderId]);
    order.picks = picks;
  }
  return order;
}

export async function changeStatus(orderId, newStatus, user, ip) {
  if (!Object.keys(TRANSITIONS).includes(newStatus)) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Nieznany status zamówienia');
  }
  return withTx(async (c) => {
    const { rows: [order] } = await c.query('SELECT id, status FROM orders WHERE id = $1 FOR UPDATE', [orderId]);
    if (!order) throw new HttpError(404, 'NOT_FOUND', 'Nie znaleziono zamówienia');
    if (!TRANSITIONS[order.status].includes(newStatus)) {
      throw new HttpError(409, 'INVALID_TRANSITION', `Nie można zmienić statusu z ${order.status} na ${newStatus}`);
    }
    if (newStatus === 'CANCELLED') {
      // anulowanie zwraca towar na te same półki, z których został zdjęty
      const { rows: sales } = await c.query(
        "SELECT product_id, from_shelf_id, quantity FROM stock_movements WHERE order_id = $1 AND type = 'SALE'", [orderId]);
      for (const m of sales) {
        await c.query(UPSERT, [m.product_id, m.from_shelf_id, m.quantity]);
        await c.query(
          "INSERT INTO stock_movements (product_id, to_shelf_id, quantity, type, user_id, order_id) VALUES ($1, $2, $3, 'RETURN', $4, $5)",
          [m.product_id, m.from_shelf_id, m.quantity, user.id, orderId]);
      }
    }
    await c.query('UPDATE orders SET status = $1, updated_at = now() WHERE id = $2', [newStatus, orderId]);
    await audit({ userId: user.id, action: 'ORDER_STATUS_CHANGED', entityType: 'order', entityId: orderId, details: { from: order.status, to: newStatus }, ip }, c);
    return { id: orderId, status: newStatus };
  });
}
