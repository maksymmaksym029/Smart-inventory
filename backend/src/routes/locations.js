import { Router } from 'express';
import { query } from '../db.js';
import { audit } from '../audit.js';
import { HttpError, asyncHandler } from '../errors.js';
import { requireRole } from '../middleware/auth.js';
import { str, uuid, posInt } from '../validate.js';

export const zonesRouter = Router();
export const shelvesRouter = Router();

zonesRouter.get('/', requireRole('STAFF', 'MANAGER'), asyncHandler(async (_req, res) => {
  const { rows } = await query('SELECT id, name, description FROM zones ORDER BY name');
  res.json(rows);
}));

zonesRouter.post('/', requireRole('MANAGER'), asyncHandler(async (req, res) => {
  const name = str(req.body.name, 'name', { max: 80 });
  const description = str(req.body.description, 'description', { max: 300, optional: true }) ?? '';
  try {
    const { rows } = await query('INSERT INTO zones (name, description) VALUES ($1, $2) RETURNING id, name, description', [name, description]);
    await audit({ userId: req.user.id, action: 'ZONE_CREATED', entityType: 'zone', entityId: rows[0].id, ip: req.ip });
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') throw new HttpError(409, 'CONFLICT', 'Strefa o takiej nazwie już istnieje');
    throw err;
  }
}));

shelvesRouter.get('/', requireRole('STAFF', 'MANAGER'), asyncHandler(async (_req, res) => {
  const { rows } = await query(
    `SELECT sh.id, sh.code, sh.capacity, sh.zone_id AS "zoneId", z.name AS zone
     FROM shelves sh JOIN zones z ON z.id = sh.zone_id ORDER BY z.name, sh.code`);
  res.json(rows);
}));

shelvesRouter.post('/', requireRole('MANAGER'), asyncHandler(async (req, res) => {
  const zoneId = uuid(req.body.zoneId, 'zoneId');
  const code = str(req.body.code, 'code', { max: 20 }).toUpperCase();
  const capacity = req.body.capacity === undefined ? 100 : posInt(req.body.capacity, 'capacity');
  try {
    const { rows } = await query(
      'INSERT INTO shelves (zone_id, code, capacity) VALUES ($1, $2, $3) RETURNING id, code, capacity, zone_id AS "zoneId"',
      [zoneId, code, capacity]);
    await audit({ userId: req.user.id, action: 'SHELF_CREATED', entityType: 'shelf', entityId: rows[0].id, ip: req.ip });
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') throw new HttpError(409, 'CONFLICT', 'Półka o takim kodzie już istnieje w tej strefie');
    throw err;
  }
}));
