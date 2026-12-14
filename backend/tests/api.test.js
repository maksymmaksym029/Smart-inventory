// Testy integracyjne API. Wymagają uruchomionego backendu z bazą i danymi demo (SEED_DEMO_DATA=true).
// Uruchomienie:  API_URL=http://localhost:4000/api/v1 npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';

const API = process.env.API_URL || 'http://localhost:4000/api/v1';
const ACCOUNTS = {
  customer: { email: 'klient@sklep.pl', password: 'Klient123!' },
  staff: { email: 'pracownik@sklep.pl', password: 'Pracownik123!' },
  manager: { email: 'manager@sklep.pl', password: 'Manager123!' },
};

async function call(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

async function login(role) {
  const r = await call('/auth/login', { method: 'POST', body: ACCOUNTS[role] });
  assert.equal(r.status, 200, `logowanie ${role}`);
  return r.data.token;
}

const availableOf = async (token, productId) => {
  const r = await call(`/products/${productId}`, { token });
  assert.equal(r.status, 200);
  return r.data.available;
};

test('T1 logowanie: poprawne dane zwracają token i rolę', async () => {
  const r = await call('/auth/login', { method: 'POST', body: ACCOUNTS.customer });
  assert.equal(r.status, 200);
  assert.ok(r.data.token);
  assert.equal(r.data.user.role, 'CUSTOMER');
});

test('T2 logowanie: złe hasło daje 401 INVALID_CREDENTIALS', async () => {
  const r = await call('/auth/login', { method: 'POST', body: { ...ACCOUNTS.customer, password: 'zle-haslo-123' } });
  assert.equal(r.status, 401);
  assert.equal(r.data.code, 'INVALID_CREDENTIALS');
});

test('T3 dostęp bez tokenu daje 401', async () => {
  const r = await call('/products');
  assert.equal(r.status, 401);
});

test('T4 role: klient nie widzi magazynu, dziennika ani użytkowników (403)', async () => {
  const token = await login('customer');
  for (const path of ['/stock', '/audit', '/users']) {
    const r = await call(path, { token });
    assert.equal(r.status, 403, path);
  }
});

test('T5 role: menedżer ma dostęp do dziennika operacji', async () => {
  const token = await login('manager');
  const r = await call('/audit', { token });
  assert.equal(r.status, 200);
});

test('T6 zamówienie ponad stan jest odrzucone (409) i nie zmienia stanu', async () => {
  const token = await login('customer');
  const [product] = (await call('/products', { token })).data.filter((p) => p.available > 0);
  const before = await availableOf(token, product.id);
  const r = await call('/orders', { method: 'POST', token, body: { items: [{ productId: product.id, quantity: before + 1 }] } });
  assert.equal(r.status, 409);
  assert.equal(r.data.code, 'INSUFFICIENT_STOCK');
  assert.equal(await availableOf(token, product.id), before);
});

test('T7 zamówienie zdejmuje towar, a anulowanie zwraca go na półki', async () => {
  const customer = await login('customer');
  const staff = await login('staff');
  const [product] = (await call('/products', { token: customer })).data.filter((p) => p.available >= 2);
  const before = await availableOf(customer, product.id);

  const created = await call('/orders', { method: 'POST', token: customer, body: { items: [{ productId: product.id, quantity: 2 }] } });
  assert.equal(created.status, 201);
  assert.equal(await availableOf(customer, product.id), before - 2);

  const cancelled = await call(`/orders/${created.data.id}/status`, { method: 'PATCH', token: staff, body: { status: 'CANCELLED' } });
  assert.equal(cancelled.status, 200);
  assert.equal(await availableOf(customer, product.id), before);
});

test('T8 niedozwolone przejście statusu daje 409 INVALID_TRANSITION', async () => {
  const customer = await login('customer');
  const staff = await login('staff');
  const [product] = (await call('/products', { token: customer })).data.filter((p) => p.available >= 1);
  const created = await call('/orders', { method: 'POST', token: customer, body: { items: [{ productId: product.id, quantity: 1 }] } });
  assert.equal(created.status, 201);
  const r = await call(`/orders/${created.data.id}/status`, { method: 'PATCH', token: staff, body: { status: 'COMPLETED' } });
  assert.equal(r.status, 409);
  assert.equal(r.data.code, 'INVALID_TRANSITION');
  await call(`/orders/${created.data.id}/status`, { method: 'PATCH', token: staff, body: { status: 'CANCELLED' } });
});

test('T9 rekomendacje: klient i personel dostają właściwe sekcje', async () => {
  const customer = await call('/recommendations', { token: await login('customer') });
  assert.equal(customer.status, 200);
  assert.deepEqual(Object.keys(customer.data.sections).sort(), ['again', 'categories', 'popular', 'together']);
  const staff = await call('/recommendations', { token: await login('staff') });
  assert.equal(staff.status, 200);
  assert.deepEqual(Object.keys(staff.data.sections).sort(), ['bundles', 'pricing', 'restock', 'slow', 'trends']);
});

test('T10 asystent bez klucza modelu odpowiada z bazy wiedzy (tryb kb)', async () => {
  const token = await login('customer');
  const r = await call('/assistant/chat', { method: 'POST', token, body: { message: 'Jak złożyć zamówienie?' } });
  assert.equal(r.status, 200);
  assert.ok(r.data.answer.length > 0);
});

test('T11 rejestracja: za krótkie hasło daje 422', async () => {
  const r = await call('/auth/register', { method: 'POST', body: { email: `t${Date.now()}@test.pl`, fullName: 'Test', password: '123' } });
  assert.equal(r.status, 422);
});

test('T12 Centrum AI: klient nie ma dostępu (403)', async () => {
  const token = await login('customer');
  const r = await call('/ai-commands/plan', { method: 'POST', token, body: { text: 'ukryj kolumnę klient' } });
  assert.equal(r.status, 403);
});

test('T13 Centrum AI: polecenie zmiany widoku daje akcję ORDERS_VIEW dozwoloną dla pracownika', async () => {
  const token = await login('staff');
  const r = await call('/ai-commands/plan', { method: 'POST', token, body: { text: 'ukryj kolumnę klient' } });
  assert.equal(r.status, 200);
  assert.equal(r.data.actions[0].type, 'ORDERS_VIEW');
  assert.equal(r.data.actions[0].allowed, true);
});

test('T14 Centrum AI: pracownik nie może zmieniać nazw (akcja niedozwolona, wykonanie zwraca błąd)', async () => {
  const token = await login('staff');
  const plan = await call('/ai-commands/plan', { method: 'POST', token, body: { text: 'zmień nazwę Kawa mielona 250 g na Kawa Hack' } });
  assert.equal(plan.status, 200);
  assert.equal(plan.data.actions[0].allowed, false);
  const exec = await call('/ai-commands/execute', { method: 'POST', token, body: { actions: plan.data.actions } });
  assert.equal(exec.status, 200);
  assert.equal(exec.data.results[0].ok, false);
});

test('T15 Centrum AI: menedżer zmienia nazwę produktu i przywraca ją', async () => {
  const token = await login('manager');
  const rename = async (from, to) => {
    const plan = await call('/ai-commands/plan', { method: 'POST', token, body: { text: `zmień nazwę ${from} na ${to}` } });
    assert.equal(plan.status, 200);
    assert.equal(plan.data.actions.length, 1, JSON.stringify(plan.data));
    const exec = await call('/ai-commands/execute', { method: 'POST', token, body: { actions: plan.data.actions } });
    assert.equal(exec.data.results[0].ok, true);
  };
  await rename('Kawa mielona 250 g', 'Kawa Testowa');
  await rename('Kawa Testowa', 'Kawa mielona 250 g');
});
