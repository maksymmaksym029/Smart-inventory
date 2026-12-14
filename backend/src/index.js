import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { pool } from './db.js';
import { HttpError } from './errors.js';
import { authenticate } from './middleware/auth.js';
import { seedDemoData } from './seed.js';
import { migrate, seedKnowledgeIfEmpty } from './migrate.js';
import authRoutes from './routes/auth.js';
import categoryRoutes from './routes/categories.js';
import productRoutes from './routes/products.js';
import stockRoutes from './routes/stock.js';
import orderRoutes from './routes/orders.js';
import auditRoutes from './routes/audit.js';
import userRoutes from './routes/users.js';
import reportRoutes from './routes/reports.js';
import assistantRoutes from './routes/assistant.js';
import recommendationRoutes from './routes/recommendations.js';
import aiCommandRoutes from './routes/aiCommands.js';
import { zonesRouter, shelvesRouter } from './routes/locations.js';

if (!process.env.JWT_SECRET) throw new Error('Brak zmiennej JWT_SECRET');
if (!process.env.DATABASE_URL) throw new Error('Brak zmiennej DATABASE_URL');

const app = express();
app.set('trust proxy', true);
app.use(cors({ origin: process.env.CORS_ORIGIN || true }));
app.use(express.json({ limit: '100kb' }));

// Język interfejsu (PDF, odpowiedzi asystenta): nagłówek X-Lang = pl | en | uk | de
app.use((req, _res, next) => {
  const code = String(req.headers['x-lang'] || '').slice(0, 2);
  req.lang = ['pl', 'en', 'uk', 'de'].includes(code) ? code : 'pl';
  next();
});

// Log każdego żądania (monitoring)
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    console.log(JSON.stringify({
      ts: new Date().toISOString(), method: req.method, path: req.originalUrl,
      status: res.statusCode, ms: Date.now() - start,
    }));
  });
  next();
});

app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok' });
  } catch {
    res.status(503).json({ status: 'db_unavailable' });
  }
});

const api = express.Router();
api.use('/auth', authRoutes);
api.use('/categories', authenticate, categoryRoutes);
api.use('/products', authenticate, productRoutes);
api.use('/zones', authenticate, zonesRouter);
api.use('/shelves', authenticate, shelvesRouter);
api.use('/stock', authenticate, stockRoutes);
api.use('/orders', authenticate, orderRoutes);
api.use('/audit', authenticate, auditRoutes);
api.use('/users', authenticate, userRoutes);
api.use('/reports', authenticate, reportRoutes);
api.use('/assistant', authenticate, assistantRoutes);
api.use('/recommendations', authenticate, recommendationRoutes);
api.use('/ai-commands', authenticate, aiCommandRoutes);
app.use('/api/v1', api);

// Wdrożenie jednym kontenerem (Render): backend serwuje też zbudowany frontend z katalogu public/.
const PUBLIC_DIR = fileURLToPath(new URL('../public', import.meta.url));
if (existsSync(PUBLIC_DIR)) {
  app.use('/assets', express.static(`${PUBLIC_DIR}/assets`, { immutable: true, maxAge: '1y' }));
  app.use(express.static(PUBLIC_DIR, { index: false, setHeaders: (res) => res.setHeader('Cache-Control', 'no-cache') }));
  app.get(/^\/(?!api\/|health$).*/, (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(`${PUBLIC_DIR}/index.html`);
  });
}

app.use((_req, _res, next) => next(new HttpError(404, 'NOT_FOUND', 'Nie ma takiego adresu API')));

// Jednolity format błędów: { code, message, details? }
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ code: err.code, message: err.message, details: err.details });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ code: 'BAD_JSON', message: 'Nieprawidłowy JSON w treści żądania' });
  }
  const pgMap = {
    '22P02': [422, 'VALIDATION_ERROR', 'Nieprawidłowa wartość w żądaniu'],
    '23503': [404, 'NOT_FOUND', 'Powiązany obiekt nie istnieje'],
    '23505': [409, 'CONFLICT', 'Taki rekord już istnieje'],
    '23514': [409, 'CONFLICT', 'Operacja naruszyłaby ograniczenia danych'],
  };
  if (pgMap[err.code]) {
    const [status, code, message] = pgMap[err.code];
    return res.status(status).json({ code, message });
  }
  console.error(err);
  res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Wystąpił błąd serwera' });
});

async function waitForDb(retries = 30) {
  for (let i = 0; i < retries; i += 1) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  throw new Error('Baza danych jest niedostępna');
}

await waitForDb();
await migrate();
if (process.env.SEED_DEMO_DATA === 'true') {
  await seedDemoData();
  await seedKnowledgeIfEmpty();
}

const port = Number(process.env.PORT) || 4000;
app.listen(port, () => console.log(`API działa na porcie ${port}`));
