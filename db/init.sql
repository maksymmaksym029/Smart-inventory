-- Smart Inventory & Order Management: schemat bazy (MVP)
-- Uruchamia się automatycznie przy pierwszym starcie kontenera PostgreSQL.

CREATE TYPE user_role AS ENUM ('CUSTOMER', 'STAFF', 'MANAGER');
CREATE TYPE order_status AS ENUM ('NEW', 'IN_PROGRESS', 'READY', 'COMPLETED', 'CANCELLED');
CREATE TYPE movement_type AS ENUM ('RECEIPT', 'MOVE', 'SALE', 'RETURN');

CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name     TEXT NOT NULL,
  role          user_role NOT NULL DEFAULT 'CUSTOMER',
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE categories (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name      TEXT NOT NULL UNIQUE,
  parent_id UUID REFERENCES categories(id) ON DELETE SET NULL
);

CREATE TABLE products (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku         TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price       NUMERIC(10,2) NOT NULL CHECK (price >= 0),
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  is_online   BOOLEAN NOT NULL DEFAULT TRUE,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE zones (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT ''
);

CREATE TABLE shelves (
  id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id  UUID NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
  code     TEXT NOT NULL,
  capacity INT NOT NULL DEFAULT 100 CHECK (capacity > 0),
  UNIQUE (zone_id, code)
);

CREATE TABLE stock (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id),
  shelf_id   UUID NOT NULL REFERENCES shelves(id),
  quantity   INT NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  UNIQUE (product_id, shelf_id)
);

CREATE TABLE orders (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES users(id),
  status       order_status NOT NULL DEFAULT 'NEW',
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE order_items (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id   UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id),
  quantity   INT NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(10,2) NOT NULL
);

-- order_id (opcjonalne) pozwala zwrócić towar na właściwe półki przy anulowaniu zamówienia
CREATE TABLE stock_movements (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id    UUID NOT NULL REFERENCES products(id),
  from_shelf_id UUID REFERENCES shelves(id),
  to_shelf_id   UUID REFERENCES shelves(id),
  quantity      INT NOT NULL CHECK (quantity > 0),
  type          movement_type NOT NULL,
  user_id       UUID REFERENCES users(id) ON DELETE SET NULL,
  order_id      UUID REFERENCES orders(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID REFERENCES users(id) ON DELETE SET NULL,
  action      TEXT NOT NULL,
  entity_type TEXT,
  entity_id   TEXT,
  details     JSONB,
  ip          TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_products_category ON products (category_id);
CREATE INDEX idx_stock_product ON stock (product_id);
CREATE INDEX idx_orders_user ON orders (user_id, created_at DESC);
CREATE INDEX idx_order_items_order ON order_items (order_id);
CREATE INDEX idx_movements_order ON stock_movements (order_id);
CREATE INDEX idx_audit_created ON audit_log (created_at DESC);

-- Asystent AI: baza wiedzy i historia rozmów (te same tabele tworzy też backend przy starcie)
CREATE TABLE IF NOT EXISTS kb_documents (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title      TEXT NOT NULL,
  content    TEXT NOT NULL,
  audience   TEXT NOT NULL DEFAULT 'ALL' CHECK (audience IN ('ALL', 'STAFF')),
  lang       TEXT NOT NULL DEFAULT 'pl' CHECK (lang IN ('pl', 'en', 'uk', 'de')),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id UUID NOT NULL,
  role       TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content    TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_session ON chat_messages (user_id, session_id, created_at);
