import { pool } from './db.js';

// Zapis do dziennika operacji. Wewnątrz transakcji przekaż jej klienta jako drugi argument.
export async function audit({ userId = null, action, entityType = null, entityId = null, details = null, ip = null }, client = pool) {
  await client.query(
    'INSERT INTO audit_log (user_id, action, entity_type, entity_id, details, ip) VALUES ($1, $2, $3, $4, $5, $6)',
    [userId, action, entityType, entityId, details ? JSON.stringify(details) : null, ip]
  );
}
