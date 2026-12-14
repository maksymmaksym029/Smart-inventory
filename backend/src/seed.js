import bcrypt from 'bcryptjs';
import { pool } from './db.js';

const one = async (sql, params) => (await pool.query(sql, params)).rows[0].id;

// Dane demonstracyjne: tworzone tylko przy pustej bazie (SEED_DEMO_DATA=true).
export async function seedDemoData() {
  const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM users');
  if (rows[0].n > 0) return;
  console.log('Wczytuję dane demonstracyjne...');

  const users = {};
  for (const [email, password, fullName, role] of [
    ['manager@sklep.pl', 'Manager123!', 'Anna Menedżer', 'MANAGER'],
    ['pracownik@sklep.pl', 'Pracownik123!', 'Piotr Pracownik', 'STAFF'],
    ['klient@sklep.pl', 'Klient123!', 'Karolina Klient', 'CUSTOMER'],
  ]) {
    users[role] = await one(
      'INSERT INTO users (email, password_hash, full_name, role) VALUES ($1, $2, $3, $4) RETURNING id',
      [email, await bcrypt.hash(password, 10), fullName, role]);
  }

  const cat = {};
  for (const name of ['Napoje', 'Przekąski', 'Chemia']) {
    cat[name] = await one('INSERT INTO categories (name) VALUES ($1) RETURNING id', [name]);
  }

  const zoneA = await one("INSERT INTO zones (name, description) VALUES ('Strefa A', 'Napoje') RETURNING id");
  const zoneB = await one("INSERT INTO zones (name, description) VALUES ('Strefa B', 'Przekąski i chemia') RETURNING id");
  const shelf = {
    'A-01': await one("INSERT INTO shelves (zone_id, code) VALUES ($1, 'A-01') RETURNING id", [zoneA]),
    'A-02': await one("INSERT INTO shelves (zone_id, code) VALUES ($1, 'A-02') RETURNING id", [zoneA]),
    'B-01': await one("INSERT INTO shelves (zone_id, code) VALUES ($1, 'B-01') RETURNING id", [zoneB]),
  };

  const products = [
    ['WOD-001', 'Woda mineralna 1,5 l', 'Niegazowana, butelka PET', 2.49, 'Napoje', true, [['A-01', 120]]],
    ['SOK-001', 'Sok pomarańczowy 1 l', '100% soku, karton', 5.99, 'Napoje', true, [['A-01', 40], ['A-02', 20]]],
    ['CHP-001', 'Chipsy solone 140 g', 'Ziemniaczane, solone', 6.49, 'Przekąski', true, [['B-01', 60]]],
    ['BAT-001', 'Baton orzechowy 45 g', 'Z orzechami ziemnymi', 3.29, 'Przekąski', true, [['B-01', 8]]],
    ['CHM-001', 'Płyn do naczyń 500 ml', 'Cytrynowy', 7.99, 'Chemia', true, [['B-01', 30]]],
    ['KAW-001', 'Kawa mielona 250 g', 'Tylko sprzedaż stacjonarna', 18.99, 'Napoje', false, [['A-02', 15]]],
  ];
  for (const [sku, name, description, price, category, isOnline, locations] of products) {
    const productId = await one(
      'INSERT INTO products (sku, name, description, price, category_id, is_online) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
      [sku, name, description, price, cat[category], isOnline]);
    for (const [code, quantity] of locations) {
      await pool.query('INSERT INTO stock (product_id, shelf_id, quantity) VALUES ($1, $2, $3)', [productId, shelf[code], quantity]);
      await pool.query(
        "INSERT INTO stock_movements (product_id, to_shelf_id, quantity, type, user_id) VALUES ($1, $2, $3, 'RECEIPT', $4)",
        [productId, shelf[code], quantity, users.MANAGER]);
    }
  }
  console.log('Gotowe. Konta: manager@sklep.pl, pracownik@sklep.pl, klient@sklep.pl');
}
