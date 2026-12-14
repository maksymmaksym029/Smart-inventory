import { Router } from 'express';
import { asyncHandler } from '../errors.js';
import { requireRole } from '../middleware/auth.js';
import { uuid, str } from '../validate.js';
import { placeOrder, listOrders, getOrder, changeStatus } from '../services/orderService.js';
import { writeOrderSummary } from '../services/pdfService.js';

const router = Router();

router.post('/', requireRole('CUSTOMER'), asyncHandler(async (req, res) => {
  const order = await placeOrder(req.user.id, req.body.items, req.ip);
  res.status(201).json(order);
}));

router.get('/', asyncHandler(async (req, res) => {
  res.json(await listOrders(req.user));
}));

router.get('/:id', asyncHandler(async (req, res) => {
  res.json(await getOrder(uuid(req.params.id, 'id'), req.user));
}));

router.patch('/:id/status', requireRole('STAFF', 'MANAGER'), asyncHandler(async (req, res) => {
  const status = str(req.body.status, 'status', { max: 20 });
  res.json(await changeStatus(uuid(req.params.id, 'id'), status, req.user, req.ip));
}));

router.get('/:id/summary.pdf', asyncHandler(async (req, res) => {
  const order = await getOrder(uuid(req.params.id, 'id'), req.user);
  writeOrderSummary(res, order, req.lang);
}));

export default router;
