/**
 * The database: one SQLite file, using the SQLite built into Node.
 *
 * shortcut: one server on one persistent disk. That suits a shop this size (one write at a time is
 * exactly what stops two people buying the last set); move to Postgres when you need more servers.
 */
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type Db = DatabaseSync;
type Value = string | number | null | Uint8Array;

/** Each entry moves the database up one version. Never edit one that has run; add another. */
const MIGRATIONS = [
  `
  CREATE TABLE products (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    position INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('active', 'draft')),
    price INTEGER NOT NULL CHECK (price > 0),
    compare_at_price INTEGER,
    meta_title TEXT NOT NULL DEFAULT '',
    meta_description TEXT NOT NULL DEFAULT '',
    data TEXT NOT NULL
  ) STRICT;

  CREATE TABLE variants (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    sku TEXT NOT NULL UNIQUE,
    shape TEXT NOT NULL,
    length TEXT NOT NULL,
    size_set TEXT NOT NULL,
    price INTEGER NOT NULL CHECK (price > 0),
    compare_at_price INTEGER,
    stock INTEGER NOT NULL CHECK (stock >= 0)
  ) STRICT;
  CREATE INDEX variants_product ON variants (product_id);

  CREATE TABLE stock_log (
    id INTEGER PRIMARY KEY,
    at TEXT NOT NULL,
    variant_id TEXT NOT NULL,
    label TEXT NOT NULL,
    from_stock INTEGER NOT NULL,
    to_stock INTEGER NOT NULL
  ) STRICT;

  CREATE TABLE stock_alerts (
    variant_id TEXT NOT NULL REFERENCES variants (id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (variant_id, email)
  ) STRICT;

  CREATE TABLE collections (
    slug TEXT PRIMARY KEY,
    position INTEGER NOT NULL,
    data TEXT NOT NULL
  ) STRICT;

  CREATE TABLE bundles (
    slug TEXT PRIMARY KEY,
    position INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('active', 'draft')),
    price INTEGER NOT NULL CHECK (price > 0),
    data TEXT NOT NULL
  ) STRICT;

  CREATE TABLE bundle_items (
    bundle_slug TEXT NOT NULL REFERENCES bundles (slug) ON DELETE CASCADE,
    variant_id TEXT NOT NULL REFERENCES variants (id),
    position INTEGER NOT NULL,
    qty INTEGER NOT NULL CHECK (qty > 0),
    PRIMARY KEY (bundle_slug, variant_id)
  ) STRICT;

  CREATE TABLE discounts (
    code TEXT PRIMARY KEY,
    position INTEGER NOT NULL,
    data TEXT NOT NULL
  ) STRICT;

  CREATE TABLE settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    data TEXT NOT NULL
  ) STRICT;

  CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('shopper', 'admin')),
    profile TEXT,
    created_at TEXT NOT NULL
  ) STRICT;

  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
  ) STRICT;

  CREATE TABLE password_resets (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
  ) STRICT;

  -- "data" is the order exactly as the shop shows it. The other columns are what only the backend
  -- needs to know: who placed it, whether its stock is still set aside, and the payment's reference.
  CREATE TABLE orders (
    number INTEGER PRIMARY KEY,
    email TEXT NOT NULL,
    user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    payment_id TEXT,
    holds_stock INTEGER NOT NULL DEFAULT 1,
    refunding INTEGER NOT NULL DEFAULT 0,
    idempotency_key TEXT UNIQUE,
    notes TEXT NOT NULL DEFAULT '',
    data TEXT NOT NULL
  ) STRICT;
  CREATE INDEX orders_email ON orders (email);
  CREATE INDEX orders_user ON orders (user_id);

  CREATE TABLE customer_notes (
    email TEXT PRIMARY KEY,
    note TEXT NOT NULL
  ) STRICT;

  CREATE TABLE reviews (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('published', 'pending', 'hidden')),
    reply TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    data TEXT NOT NULL
  ) STRICT;

  CREATE TABLE custom_requests (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('new', 'quoted', 'accepted', 'declined')),
    quote INTEGER,
    message TEXT NOT NULL DEFAULT '',
    data TEXT NOT NULL
  ) STRICT;

  CREATE TABLE messages (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('contact', 'return')),
    created_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done')),
    data TEXT NOT NULL
  ) STRICT;

  CREATE TABLE newsletter (
    email TEXT PRIMARY KEY,
    created_at TEXT NOT NULL
  ) STRICT;

  CREATE TABLE outbox (
    id INTEGER PRIMARY KEY,
    created_at TEXT NOT NULL,
    recipient TEXT NOT NULL,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    sent_at TEXT
  ) STRICT;
  `,
  `
  -- The colours and finishes a product can have, in the order the admin added them.
  CREATE TABLE options (
    id INTEGER PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('colour', 'finish')),
    name TEXT NOT NULL,
    UNIQUE (kind, name)
  ) STRICT;
  INSERT INTO options (kind, name) VALUES
    ('colour', 'oxblood'), ('colour', 'rose'), ('colour', 'pearl'),
    ('colour', 'champagne'), ('colour', 'lavender'), ('colour', 'assorted'),
    ('finish', 'glossy'), ('finish', 'pearl-glaze'), ('finish', 'cat-eye');
  `,
  `
  -- Photos uploaded in the admin. The id is made from the picture.
  CREATE TABLE photos (
    id TEXT PRIMARY KEY,
    jpeg BLOB NOT NULL
  ) STRICT;
  `,
  `
  -- "data" is the post as the admin sees it. A post never published has no date.
  CREATE TABLE posts (
    id INTEGER PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    published_at TEXT,
    data TEXT NOT NULL
  ) STRICT;

  -- The lookbook and the Instagram tiles, each saved as one list.
  CREATE TABLE lists (
    name TEXT PRIMARY KEY,
    data TEXT NOT NULL
  ) STRICT;
  `,
  `
  -- For the link that stops the newsletter.
  ALTER TABLE newsletter ADD COLUMN token TEXT;
  UPDATE newsletter SET token = lower(hex(randomblob(16)));
  CREATE UNIQUE INDEX newsletter_token ON newsletter (token);

  -- The newsletters the owner writes. One without "started_at" is a draft.
  CREATE TABLE letters (
    id INTEGER PRIMARY KEY,
    created_at TEXT NOT NULL,
    subject TEXT NOT NULL,
    text TEXT NOT NULL,
    started_at TEXT
  ) STRICT;

  -- Who gets each one. Leaving the list also removes a person here.
  CREATE TABLE letter_sends (
    id INTEGER PRIMARY KEY,
    letter_id INTEGER NOT NULL REFERENCES letters (id) ON DELETE CASCADE,
    email TEXT NOT NULL REFERENCES newsletter (email) ON DELETE CASCADE,
    attempts INTEGER NOT NULL DEFAULT 0,
    sent_at TEXT,
    UNIQUE (letter_id, email)
  ) STRICT;
  CREATE INDEX letter_sends_email ON letter_sends (email);
  `,
  `
  -- For the link that opens an order's bill.
  UPDATE orders SET data = json_set(data, '$.billToken', lower(hex(randomblob(16))));
  CREATE UNIQUE INDEX orders_bill ON orders (json_extract(data, '$.billToken'));

  -- The owner's signature, for the bills. Not in "photos": everyone can open those.
  CREATE TABLE signature (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    jpeg BLOB NOT NULL
  ) STRICT;
  `,
  `
  -- The private page of each custom order. "unread" says that a side has news it hasn't opened yet.
  ALTER TABLE custom_requests ADD COLUMN token TEXT;
  UPDATE custom_requests SET token = lower(hex(randomblob(16)));
  CREATE UNIQUE INDEX custom_requests_token ON custom_requests (token);
  ALTER TABLE custom_requests ADD COLUMN making_days INTEGER;
  ALTER TABLE custom_requests ADD COLUMN unread_team INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE custom_requests ADD COLUMN unread_customer INTEGER NOT NULL DEFAULT 0;

  -- The conversation, with its photos. Not in "photos": everyone can open those.
  CREATE TABLE custom_messages (
    id INTEGER PRIMARY KEY,
    request_id TEXT NOT NULL REFERENCES custom_requests (id) ON DELETE CASCADE,
    sender TEXT NOT NULL CHECK (sender IN ('customer', 'team')),
    created_at TEXT NOT NULL,
    text TEXT NOT NULL,
    jpeg BLOB
  ) STRICT;
  CREATE INDEX custom_messages_request ON custom_messages (request_id);
  INSERT INTO custom_messages (request_id, sender, created_at, text)
    SELECT id, 'team', created_at, message FROM custom_requests WHERE message != '';
  ALTER TABLE custom_requests DROP COLUMN message;

  -- The request an order was made from.
  ALTER TABLE orders ADD COLUMN custom_request TEXT;
  CREATE INDEX orders_custom_request ON orders (custom_request);
  `,
  `
  -- The number the shop got by booking a parcel itself, the pickup, and what went wrong.
  ALTER TABLE orders ADD COLUMN booked_awb TEXT;
  ALTER TABLE orders ADD COLUMN pickup TEXT;
  ALTER TABLE orders ADD COLUMN parcel_problem TEXT;
  `,
  `
  -- For UPI by hand: until when the shopper can pay, and the last UTR the owner couldn't find.
  ALTER TABLE orders ADD COLUMN pay_by TEXT;
  ALTER TABLE orders ADD COLUMN refused_utr TEXT;
  -- One payment pays for one order.
  CREATE UNIQUE INDEX orders_utr ON orders (json_extract(data, '$.utr'));
  `,
  `
  -- When a product or bundle was first on sale. Until then its address follows its name.
  ALTER TABLE products ADD COLUMN published_at TEXT;
  UPDATE products SET published_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE status = 'active';
  -- Drafts too: one may have been on sale before, and nothing leads on from a bundle's old address.
  ALTER TABLE bundles ADD COLUMN published_at TEXT;
  UPDATE bundles SET published_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now');
  `,
  `
  -- Shapes join the colours and finishes, so the admin can add and delete them. The table is made
  -- again because its check names the kinds; every row stays, with its id.
  CREATE TABLE options_new (
    id INTEGER PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('colour', 'finish', 'shape')),
    name TEXT NOT NULL,
    UNIQUE (kind, name)
  ) STRICT;
  INSERT INTO options_new (id, kind, name) SELECT id, kind, name FROM options;
  DROP TABLE options;
  ALTER TABLE options_new RENAME TO options;
  INSERT INTO options (kind, name) VALUES
    ('shape', 'almond'), ('shape', 'coffin'), ('shape', 'oval'), ('shape', 'square'),
    ('shape', 'squoval'), ('shape', 'stiletto');
  `,
  `
  -- Named by the page that sends the message, so that trying again never sends it twice.
  ALTER TABLE custom_messages ADD COLUMN client_id TEXT;
  CREATE UNIQUE INDEX custom_messages_client ON custom_messages (request_id, sender, client_id);
  `,
  `
  -- Who was signed in when it was sent: their account opens its private page.
  ALTER TABLE custom_requests ADD COLUMN user_id INTEGER REFERENCES users (id) ON DELETE SET NULL;
  CREATE INDEX custom_requests_user ON custom_requests (user_id);
  `,
  `
  -- 1 while the courier still has to be told that a booked parcel isn't sent after all.
  ALTER TABLE orders ADD COLUMN parcel_cancel INTEGER NOT NULL DEFAULT 0;
  `,
  `
  -- The number to send it to by WhatsApp. Without one it goes to the recipient by email.
  ALTER TABLE outbox ADD COLUMN whatsapp TEXT;
  -- The number the shop sends from, while one is linked: one row or none.
  CREATE TABLE whatsapp (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    number TEXT NOT NULL,
    linked_at TEXT NOT NULL
  ) STRICT;
  `,
  `
  -- The account's mobile number, and whether a WhatsApp code proved it (phone.ts).
  ALTER TABLE users ADD COLUMN phone TEXT;
  ALTER TABLE users ADD COLUMN phone_checked INTEGER NOT NULL DEFAULT 0;
  CREATE TABLE phone_codes (
    phone TEXT PRIMARY KEY,
    code_hash TEXT,
    sent_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    tries INTEGER NOT NULL DEFAULT 0
  ) STRICT;
  `,
  // News goes by WhatsApp as well as by email. What waited for WhatsApp alone gets its email here.
  `
  ALTER TABLE stock_alerts ADD COLUMN phone TEXT;
  CREATE TABLE owner_phone (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    phone TEXT NOT NULL
  ) STRICT;
  INSERT INTO outbox (created_at, recipient, subject, body)
    SELECT created_at, recipient, subject, body FROM outbox
    WHERE whatsapp IS NOT NULL AND sent_at IS NULL AND body != '';
  `,
  `
  -- The key to the shop's own Instagram account, while one is connected: one row or none.
  CREATE TABLE instagram (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    token TEXT NOT NULL,
    username TEXT NOT NULL,
    refreshed_at TEXT NOT NULL
  ) STRICT;
  `,
  `
  -- The account's ID, for a key from Meta's "Unified login" page. Null for an Instagram login key.
  ALTER TABLE instagram ADD COLUMN account_id TEXT;
  `,
];

export function openDb(file: string): Db {
  if (file !== ':memory:' && mkdirSync(dirname(file), { recursive: true, mode: 0o700 })) {
    // A new folder: keep customers' details out of git, whichever branch is checked out.
    writeFileSync(join(dirname(file), '.gitignore'), '*\n');
  }
  const db = new DatabaseSync(file);
  if (file !== ':memory:') chmodSync(file, 0o600); // customers' details: this user only
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  const version = Number(one<{ user_version: number }>(db, 'PRAGMA user_version')!.user_version);
  if (version > MIGRATIONS.length) {
    db.close();
    throw new Error(`${file} was made by a newer version of this backend.`);
  }
  MIGRATIONS.slice(version).forEach((sql, i) =>
    tx(db, () => db.exec(`${sql}; PRAGMA user_version = ${version + i + 1};`)),
  );
  return db;
}

/** All of `work` is saved, or none of it. Nothing inside may wait (no `await`). */
export function tx<T>(db: Db, work: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    if (result instanceof Promise) throw new Error('A transaction cannot wait for a promise.');
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export const all = <T>(db: Db, sql: string, ...values: Value[]) =>
  db.prepare(sql).all(...values) as T[];
export const one = <T>(db: Db, sql: string, ...values: Value[]) =>
  db.prepare(sql).get(...values) as T | undefined;
/** Runs a write and says how many rows it changed. */
export const run = (db: Db, sql: string, ...values: Value[]) =>
  Number(db.prepare(sql).run(...values).changes);
