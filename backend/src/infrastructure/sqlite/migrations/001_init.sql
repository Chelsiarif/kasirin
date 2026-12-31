CREATE TABLE users (
  id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, role TEXT NOT NULL CHECK (role IN ('owner','cashier')),
  pin_hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, updated_at INTEGER NOT NULL
);
CREATE TABLE categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, updated_at INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE products (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, sku TEXT NOT NULL, category_id TEXT NOT NULL, cost INTEGER NOT NULL,
  min_stock INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0
);
-- barcode sengaja tidak UNIQUE: dua perangkat offline bisa mendaftarkan kode yang sama; UI menandainya.
CREATE TABLE product_units (
  id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE, position INTEGER NOT NULL,
  name TEXT NOT NULL, factor INTEGER NOT NULL CHECK (factor > 0), price INTEGER NOT NULL, barcode TEXT NOT NULL
);
CREATE INDEX product_units_product ON product_units(product_id);
CREATE TABLE price_tiers (
  unit_id TEXT NOT NULL REFERENCES product_units(id) ON DELETE CASCADE, min_qty INTEGER NOT NULL, price INTEGER NOT NULL
);
CREATE INDEX price_tiers_unit ON price_tiers(unit_id);
CREATE TABLE customers (id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, updated_at INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE settings (id TEXT PRIMARY KEY, name TEXT NOT NULL, address TEXT NOT NULL, footer TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE shifts (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, user_name TEXT NOT NULL, opened_at INTEGER NOT NULL,
  opening_cash INTEGER NOT NULL, closed_at INTEGER NOT NULL, counted_cash INTEGER NOT NULL
);
CREATE TABLE cash_movements (
  id TEXT PRIMARY KEY, shift_id TEXT NOT NULL, amount INTEGER NOT NULL, note TEXT NOT NULL, user_id TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE sales (
  id TEXT PRIMARY KEY, receipt_no TEXT NOT NULL, shift_id TEXT NOT NULL, user_id TEXT NOT NULL, user_name TEXT NOT NULL,
  customer_id TEXT NOT NULL, discount INTEGER NOT NULL, total INTEGER NOT NULL, tendered INTEGER NOT NULL,
  "change" INTEGER NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX sales_created ON sales(created_at);
-- product_id tanpa foreign key: penjualan adalah fakta historis, tidak boleh ditolak karena data master.
CREATE TABLE sale_items (
  id TEXT PRIMARY KEY, sale_id TEXT NOT NULL REFERENCES sales(id), product_id TEXT NOT NULL, unit_id TEXT NOT NULL,
  name TEXT NOT NULL, unit_name TEXT NOT NULL, factor INTEGER NOT NULL, qty INTEGER NOT NULL, price INTEGER NOT NULL, cost INTEGER NOT NULL
);
CREATE INDEX sale_items_sale ON sale_items(sale_id);
CREATE TABLE payments (id TEXT PRIMARY KEY, sale_id TEXT NOT NULL REFERENCES sales(id), method TEXT NOT NULL, amount INTEGER NOT NULL);
CREATE INDEX payments_sale ON payments(sale_id);
CREATE TABLE voids (
  id TEXT PRIMARY KEY, sale_id TEXT NOT NULL UNIQUE REFERENCES sales(id), shift_id TEXT NOT NULL, user_id TEXT NOT NULL,
  reason TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE stock_movements (
  id TEXT PRIMARY KEY, product_id TEXT NOT NULL, qty INTEGER NOT NULL, kind TEXT NOT NULL, ref_id TEXT NOT NULL,
  note TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX stock_movements_product ON stock_movements(product_id);
CREATE TABLE debt_entries (
  id TEXT PRIMARY KEY, customer_id TEXT NOT NULL, amount INTEGER NOT NULL, method TEXT NOT NULL, shift_id TEXT NOT NULL,
  ref_id TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE sync_ops (idempotency_key TEXT PRIMARY KEY, type TEXT NOT NULL, user_id TEXT NOT NULL, applied_at INTEGER NOT NULL);
CREATE TABLE changes (seq INTEGER PRIMARY KEY AUTOINCREMENT, collection TEXT NOT NULL, entity_id TEXT NOT NULL);
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- Ledger append-only ditegakkan di database.
CREATE TRIGGER stock_no_update BEFORE UPDATE ON stock_movements BEGIN SELECT RAISE(ABORT, 'ledger append-only'); END;
CREATE TRIGGER stock_no_delete BEFORE DELETE ON stock_movements BEGIN SELECT RAISE(ABORT, 'ledger append-only'); END;
CREATE TRIGGER sales_no_update BEFORE UPDATE ON sales BEGIN SELECT RAISE(ABORT, 'ledger append-only'); END;
CREATE TRIGGER sales_no_delete BEFORE DELETE ON sales BEGIN SELECT RAISE(ABORT, 'ledger append-only'); END;
CREATE TRIGGER debt_no_update BEFORE UPDATE ON debt_entries BEGIN SELECT RAISE(ABORT, 'ledger append-only'); END;
CREATE TRIGGER debt_no_delete BEFORE DELETE ON debt_entries BEGIN SELECT RAISE(ABORT, 'ledger append-only'); END;
