import pg from 'pg';

// Strefa czasowa sesji bazy: od niej zależą „dziś” i podział na dni w statystykach (current_date, ::date).
const TZ = /^[A-Za-z_]+(\/[A-Za-z_+-]+)*$/.test(process.env.APP_TIMEZONE || '') ? process.env.APP_TIMEZONE : 'Europe/Warsaw';

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, options: `-c timezone=${TZ}` });

export const query = (text, params) => pool.query(text, params);

// Wykonuje funkcję w jednej transakcji; błąd cofa wszystkie zmiany.
export async function withTx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
