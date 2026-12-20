import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const STORAGE_DIR = path.join(__dirname, 'storage', 'menu');
export const STORAGE_PAYMENTS_DIR = path.join(__dirname, 'storage', 'payments');
fs.mkdirSync(STORAGE_DIR, { recursive: true });
fs.mkdirSync(STORAGE_PAYMENTS_DIR, { recursive: true });

const DB_PATH = path.join(__dirname, 'database.sqlite');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  const [salt, key] = String(storedHash || '').split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(derived, 'hex'));
}

// Create relational schema
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('owner', 'barista')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS personal_access_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    cafe_name TEXT NOT NULL,
    cafe_name_en TEXT,
    branch_name TEXT,
    stamps_target INTEGER NOT NULL DEFAULT 10,
    reward_title TEXT NOT NULL,
    inactivity_days INTEGER NOT NULL DEFAULT 14,
    winback_default_message TEXT NOT NULL,
    google_wallet_enabled INTEGER NOT NULL DEFAULT 1,
    google_wallet_issuer_id TEXT,
    google_wallet_class_id TEXT,
    tax_enabled INTEGER NOT NULL DEFAULT 0,
    tax_rate REAL NOT NULL DEFAULT 14,
    instapay_handle TEXT DEFAULT 'qaf.coffee@instapay',
    wallet_number TEXT DEFAULT '01004829130'
  );

  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    name_en TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS menu_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    name_en TEXT,
    description TEXT,
    tasting_notes TEXT,
    price REAL NOT NULL,
    calories INTEGER,
    image_url TEXT,
    badge TEXT,
    is_available INTEGER NOT NULL DEFAULT 1,
    is_drink INTEGER NOT NULL DEFAULT 1,
    sizes_json TEXT,
    orders_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    card_code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT,
    stamps_count INTEGER NOT NULL DEFAULT 0,
    total_visits INTEGER NOT NULL DEFAULT 0,
    free_redeemed_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    tier TEXT DEFAULT 'عضو قاف الذهبي',
    favorite_menu_item_id INTEGER REFERENCES menu_items(id) ON DELETE SET NULL,
    last_visit_at TEXT,
    last_winback_sent_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS customer_favorites (
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    menu_item_id INTEGER NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (customer_id, menu_item_id)
  );

  CREATE TABLE IF NOT EXISTS stamp_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK(type IN ('stamp', 'redeem')),
    stamps_delta INTEGER NOT NULL,
    stamps_after INTEGER NOT NULL,
    note TEXT,
    performed_by TEXT,
    hour_slot INTEGER NOT NULL DEFAULT 10,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS offers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    badge TEXT,
    code TEXT,
    valid_until TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS winback_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    message TEXT,
    sent_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_number TEXT UNIQUE,
    order_number TEXT UNIQUE,
    source TEXT NOT NULL DEFAULT 'barista_pos',
    customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
    card_code TEXT,
    customer_name TEXT,
    barista_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    barista_name TEXT NOT NULL DEFAULT '',
    order_type TEXT NOT NULL DEFAULT 'takeaway',
    table_number TEXT,
    client_pickup_note TEXT,
    accepted_at TEXT,
    ready_at TEXT,
    subtotal REAL NOT NULL DEFAULT 0,
    discount_code TEXT,
    discount_amount REAL NOT NULL DEFAULT 0,
    service_amount REAL NOT NULL DEFAULT 0,
    tax_amount REAL NOT NULL DEFAULT 0,
    total REAL NOT NULL DEFAULT 0,
    payment_method TEXT NOT NULL DEFAULT 'cash',
    payment_proof_url TEXT,
    status TEXT NOT NULL DEFAULT 'open',
    refund_reason TEXT,
    refunded_at TEXT,
    refunded_by TEXT,
    free_reward_applied INTEGER NOT NULL DEFAULT 0,
    stamps_before INTEGER,
    stamps_after INTEGER,
    stamps_target INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    menu_item_id INTEGER REFERENCES menu_items(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    unit_price REAL NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    modifiers_json TEXT,
    modifiers_extra REAL NOT NULL DEFAULT 0,
    is_free_reward INTEGER NOT NULL DEFAULT 0,
    line_total REAL NOT NULL DEFAULT 0
  );
`);

// Safe idempotent migration for existing SQLite `orders` table (rebuilds if old CHECK constraint blocks new statuses)
try {
  const tableDef = db
    .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='orders'")
    .get();
  const hasNewCols =
    tableDef?.sql?.includes('client_pickup_note') &&
    !tableDef?.sql?.includes("CHECK(status IN ('completed'");

  if (tableDef?.sql && !hasNewCols) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec(`
      CREATE TABLE orders_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        invoice_number TEXT UNIQUE,
        order_number TEXT UNIQUE,
        source TEXT NOT NULL DEFAULT 'barista_pos',
        customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
        card_code TEXT,
        customer_name TEXT,
        barista_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        barista_name TEXT NOT NULL DEFAULT '',
        order_type TEXT NOT NULL DEFAULT 'takeaway',
        table_number TEXT,
        client_pickup_note TEXT,
        accepted_at TEXT,
        ready_at TEXT,
        subtotal REAL NOT NULL DEFAULT 0,
        discount_code TEXT,
        discount_amount REAL NOT NULL DEFAULT 0,
        service_amount REAL NOT NULL DEFAULT 0,
        tax_amount REAL NOT NULL DEFAULT 0,
        total REAL NOT NULL DEFAULT 0,
        payment_method TEXT NOT NULL DEFAULT 'cash',
        status TEXT NOT NULL DEFAULT 'open',
        refund_reason TEXT,
        refunded_at TEXT,
        refunded_by TEXT,
        free_reward_applied INTEGER NOT NULL DEFAULT 0,
        stamps_before INTEGER,
        stamps_after INTEGER,
        stamps_target INTEGER,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO orders_new (
        id, invoice_number, order_number, source, customer_id, card_code, customer_name,
        barista_id, barista_name, order_type, table_number, subtotal, discount_code,
        discount_amount, service_amount, tax_amount, total, payment_method, status,
        refund_reason, refunded_at, refunded_by, free_reward_applied,
        stamps_before, stamps_after, stamps_target, created_at
      )
      SELECT
        id, invoice_number, invoice_number, 'barista_pos', customer_id, card_code, customer_name,
        barista_id, barista_name, order_type, table_number, subtotal, discount_code,
        discount_amount, service_amount, tax_amount, total, payment_method,
        CASE WHEN status = 'completed' THEN 'paid' ELSE status END,
        refund_reason, refunded_at, refunded_by, free_reward_applied,
        stamps_before, stamps_after, stamps_target, created_at
      FROM orders;
      DROP TABLE orders;
      ALTER TABLE orders_new RENAME TO orders;
    `);
    db.exec('PRAGMA foreign_keys = ON;');
  }
} catch (migErr) {
  console.error('Orders table migration warning:', migErr.message);
}

// Ensure `tax_enabled` and `tax_rate` columns exist on existing `settings` table
try {
  const cols = db.prepare('PRAGMA table_info(settings)').all().map((c) => c.name);
  if (!cols.includes('tax_enabled')) {
    db.exec('ALTER TABLE settings ADD COLUMN tax_enabled INTEGER NOT NULL DEFAULT 0;');
  }
  if (!cols.includes('tax_rate')) {
    db.exec('ALTER TABLE settings ADD COLUMN tax_rate REAL NOT NULL DEFAULT 14;');
  }
  if (!cols.includes('instapay_handle')) {
    db.exec("ALTER TABLE settings ADD COLUMN instapay_handle TEXT DEFAULT 'qaf.coffee@instapay';");
  }
  if (!cols.includes('wallet_number')) {
    db.exec("ALTER TABLE settings ADD COLUMN wallet_number TEXT DEFAULT '01004829130';");
  }
} catch (taxMigErr) {
  console.error('Settings tax migration warning:', taxMigErr.message);
}

// Ensure `payment_proof_url` column exists on `orders`
try {
  const orderCols = db.prepare('PRAGMA table_info(orders)').all().map((c) => c.name);
  if (!orderCols.includes('payment_proof_url')) {
    db.exec('ALTER TABLE orders ADD COLUMN payment_proof_url TEXT;');
  }
} catch (payMigErr) {
  console.error('Orders payment_proof_url migration warning:', payMigErr.message);
}

function isoDaysAgo(days, hour = 10) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, 20, 0, 0);
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

// Seed initial data once if database is fresh
const existingUsersCount = db.prepare('SELECT COUNT(*) as cnt FROM users').get().cnt;

if (existingUsersCount === 0) {
  // 1. Seed Staff Users (Owner & Barista)
  const insertUser = db.prepare(
    'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)'
  );
  insertUser.run('أحمد المنشاوي (المالك)', 'owner@cafe.com', hashPassword('password'), 'owner');
  insertUser.run('عمر خالد (باريستا)', 'barista@cafe.com', hashPassword('password'), 'barista');

  // 2. Seed Café Settings
  db.prepare(`
    INSERT INTO settings (
      id, cafe_name, cafe_name_en, branch_name, stamps_target, reward_title,
      inactivity_days, winback_default_message, google_wallet_enabled,
      google_wallet_issuer_id, google_wallet_class_id
    ) VALUES (1, ?, ?, ?, 10, ?, 14, ?, 1, ?, ?)
  `).run(
    'قاف للقهوة المختصة',
    'QAF Specialty Coffee',
    'فرع الزمالك · شارع ٢٦ يوليو',
    'المشروب الـ 11 مجاناً (Free)',
    'وحشتنا في قاف! قهوتك الجاية بخصم 25% عند زيارتك هذا الأسبوع ☕',
    '3388000000022918472',
    'qaf_specialty_loyalty_v1'
  );

  // 3. Seed Categories
  const insertCat = db.prepare(
    'INSERT INTO categories (name, name_en, sort_order, is_active) VALUES (?, ?, ?, 1)'
  );
  const catEspresso = insertCat.run('إسبريسو وقهوة', 'Espresso & Filter', 1).lastInsertRowid;
  const catCold = insertCat.run('مشروبات باردة', 'Iced & Cold Brew', 2).lastInsertRowid;
  const catMatcha = insertCat.run('ماتشا وسبيشالتي', 'Matcha & Signature', 3).lastInsertRowid;
  const catBakery = insertCat.run('حلويات ومخبوزات', 'Artisan Bakery', 4).lastInsertRowid;

  // 4. Seed Menu Items
  const insertItem = db.prepare(`
    INSERT INTO menu_items (
      category_id, name, name_en, description, tasting_notes, price, calories,
      image_url, badge, is_available, is_drink, sizes_json, orders_count
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
  `);

  const stdSizes = JSON.stringify([
    { id: 'regular', label: 'وسط 12oz', price_delta: 0, calories: 210 },
    { id: 'large', label: 'كبير 16oz', price_delta: 25, calories: 280 },
  ]);

  const itemSpanish = insertItem.run(
    catCold,
    'سبانيش لاتيه بارد',
    'Iced Spanish Latte',
    'دبل شوت إسبريسو مختص ممزوج بحليب مكثف محضّر منزلياً وحليب طازج بارد.',
    'كراميل حليبي · شوكولاتة بالحليب · قوام مخملي',
    155,
    230,
    'https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=800&q=85',
    'الأكثر طلباً',
    1,
    stdSizes,
    142
  ).lastInsertRowid;

  const itemCortado = insertItem.run(
    catEspresso,
    'كورتادو كلاسيك',
    'Specialty Cortado',
    'توازن مثالي بنسبة 1:1 بين إسبريسو البرازيل-كولومبيا وحليب مبخّر ناعم.',
    'بندق محمّص · كاكاو داكن · حلاوة متوازنة',
    115,
    75,
    'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=800&q=85',
    'اختيار الباريستا',
    1,
    JSON.stringify([
      { id: 'regular', label: 'كلاسيك 4.5oz', price_delta: 0, calories: 75 },
      { id: 'double', label: 'دبل ريتش 6oz', price_delta: 20, calories: 105 },
    ]),
    98
  ).lastInsertRowid;

  const itemV60 = insertItem.run(
    catEspresso,
    'V60 إثيوبي ييرجاشيف',
    'Ethiopian Yirgacheffe V60',
    'قهوة مقطّرة يدوياً من محصول إثيوبي مجفف على ارتفاع 2100م بدرجة حرارة 92°.',
    'ياسمين · خوخ أبيض · حمضية فاكهية مشرقة',
    165,
    10,
    'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=800&q=85',
    'محصول فاخر',
    1,
    JSON.stringify([
      { id: 'hot', label: 'ساخن 250ml', price_delta: 0, calories: 8 },
      { id: 'iced', label: 'مقطّر بارد على الثلج', price_delta: 10, calories: 10 },
    ]),
    76
  ).lastInsertRowid;

  const itemMatcha = insertItem.run(
    catMatcha,
    'آيس ماتشا لاتيه احتفالي',
    'Ceremonial Iced Matcha',
    'ماتشا يابانية احتفالية (Uji First Harvest) مخفوقة يدوياً مع حليب طازج أو شوفان.',
    'أومامي ناعم · شاي أخضر أوجي · فانيليا خفيفة',
    175,
    165,
    'https://images.unsplash.com/photo-1515823064-d6e0c04616a7?auto=format&fit=crop&w=800&q=85',
    'أوجي ياباني',
    1,
    stdSizes,
    124
  ).lastInsertRowid;

  insertItem.run(
    catCold,
    'كولد برو كراميل مملّح',
    'Salted Caramel Cream Cold Brew',
    'قهوة منقوعة على البارد لمدة 18 ساعة تعلوها طبقة كريمة الكراميل بملح البحر.',
    'نقع بارد 18 ساعة · فوم كراميل مملّح',
    165,
    190,
    'https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?auto=format&fit=crop&w=800&q=85',
    null,
    1,
    stdSizes,
    84
  );

  insertItem.run(
    catMatcha,
    'لاتيه فستق بالهيل',
    'Pistachio Cardamom Specialty',
    'زبدة الفستق الصقلي المحضّرة لدينا مع شوت إسبريسو ولمسة هيل عربي.',
    'فستق طبيعي · لمسة هيل · إسبريسو ناعم',
    180,
    245,
    'https://images.unsplash.com/photo-1572442388796-11668a67e53d?auto=format&fit=crop&w=800&q=85',
    'حصري قاف',
    1,
    stdSizes,
    91
  );

  const itemCroissant = insertItem.run(
    catBakery,
    'كرواسون لوز فرنسي مخبوز',
    'Twice-Baked Almond Croissant',
    'مخبوز يومياً في السابعة صباحاً بزبدة فرنسية طبيعية ومحشو بكريمة اللوز الغنية.',
    'زبدة فرنسية · فرانجيبان اللوز · شرائح محمصة',
    135,
    380,
    'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=800&q=85',
    'مخبوز طازج',
    0,
    null,
    88
  ).lastInsertRowid;

  const itemCheesecake = insertItem.run(
    catBakery,
    'سان سيباستيان تشيز كيك',
    'San Sebastián Cheesecake',
    'تشيز كيك الباسك الشهير بقلبه الكريمي الانسيابي، يُقدّم مع شوكولاتة بلجيكية دافئة.',
    'قشرة مكرملة · قلب كريمي · شوكولاتة بلجيكية',
    185,
    440,
    'https://images.unsplash.com/photo-1533134242443-d4fd215305ad?auto=format&fit=crop&w=800&q=85',
    'المفضّل مع القهوة',
    0,
    null,
    130
  ).lastInsertRowid;

  // 5. Seed Customers (active + 10/10 ready + 14+ days inactive for Win-Back)
  const insertCust = db.prepare(`
    INSERT INTO customers (
      card_code, name, phone, email, stamps_count, total_visits,
      free_redeemed_count, status, tier, favorite_menu_item_id, last_visit_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)
  `);

  const c1 = insertCust.run(
    'QAF-1001',
    'أحمد سامي النجار',
    '01004829130',
    'ahmed@example.com',
    7,
    27,
    2,
    'عضو ذهبي',
    itemSpanish,
    isoDaysAgo(0, 10)
  ).lastInsertRowid;

  const c2 = insertCust.run(
    'QAF-1002',
    'سارة عبد الرحمن',
    '01229104412',
    'sara@example.com',
    10,
    40,
    3,
    'عضو بلاتيني',
    itemMatcha,
    isoDaysAgo(0, 9)
  ).lastInsertRowid;

  const c3 = insertCust.run(
    'QAF-1003',
    'كريم الشافعي',
    '01117358821',
    'karim@example.com',
    4,
    14,
    1,
    'صديق قاف',
    itemV60,
    isoDaysAgo(2, 18)
  ).lastInsertRowid;

  const c4 = insertCust.run(
    'QAF-1004',
    'مريم طارق الكيلاني',
    '01063921104',
    'mariam@example.com',
    8,
    19,
    1,
    'عضو ذهبي',
    itemMatcha,
    isoDaysAgo(17, 11)
  ).lastInsertRowid;

  const c5 = insertCust.run(
    'QAF-1005',
    'طارق خالد الدمرداش',
    '01008157740',
    'tarek@example.com',
    9,
    29,
    2,
    'عضو بلاتيني',
    itemSpanish,
    isoDaysAgo(21, 20)
  ).lastInsertRowid;

  insertCust.run(
    'QAF-1006',
    'نورهان حسام الدين',
    '01285402291',
    'nourhan@example.com',
    6,
    16,
    1,
    'صديق قاف',
    itemCortado,
    isoDaysAgo(15, 16)
  );

  // 6. Seed Customer Favorites
  const insertFav = db.prepare(
    'INSERT OR IGNORE INTO customer_favorites (customer_id, menu_item_id) VALUES (?, ?)'
  );
  insertFav.run(c1, itemSpanish);
  insertFav.run(c1, itemCheesecake);
  insertFav.run(c2, itemMatcha);
  insertFav.run(c2, itemCroissant);
  insertFav.run(c3, itemV60);
  insertFav.run(c4, itemMatcha);
  insertFav.run(c4, itemSpanish);
  insertFav.run(c5, itemSpanish);
  insertFav.run(c5, itemCheesecake);

  // 7. Seed Stamp Transactions across peak hours today
  const insertTx = db.prepare(`
    INSERT INTO stamp_transactions (
      customer_id, type, stamps_delta, stamps_after, note, performed_by, hour_slot, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const todayTxSamples = [
    [c1, 'stamp', 1, 6, 'سبانيش لاتيه بارد', 'عمر خالد (باريستا)', 9, isoDaysAgo(0, 9)],
    [c2, 'stamp', 1, 10, 'آيس ماتشا لاتيه', 'عمر خالد (باريستا)', 10, isoDaysAgo(0, 10)],
    [c1, 'stamp', 1, 7, 'كورتادو كلاسيك', 'عمر خالد (باريستا)', 12, isoDaysAgo(0, 12)],
    [c3, 'redeem', -10, 0, 'استبدال المشروب الـ 11 المجاني', 'عمر خالد (باريستا)', 14, isoDaysAgo(0, 14)],
    [c3, 'stamp', 1, 4, 'V60 إثيوبي', 'عمر خالد (باريستا)', 18, isoDaysAgo(0, 18)],
    [c2, 'stamp', 1, 9, 'آيس ماتشا لاتيه', 'عمر خالد (باريستا)', 20, isoDaysAgo(1, 20)],
  ];
  for (const row of todayTxSamples) {
    insertTx.run(...row);
  }

  // 8. Seed Promotional Offers
  const insertOffer = db.prepare(`
    INSERT INTO offers (title, description, badge, code, valid_until, is_active)
    VALUES (?, ?, ?, ?, ?, 1)
  `);
  insertOffer.run(
    'خصم 20% على أي كيك أو مخبوزات مع قهوتك اليوم',
    'يسري على سان سيباستيان تشيز كيك وكرواسون اللوز الفرنسي حتى الساعة 6 مساءً.',
    'عرض اليوم لنادي قاف',
    'SWEET20',
    'يومياً حتى 6:00 م'
  );
  insertOffer.run(
    'ختم إضافي مضاعف في ساعة الصباح الذهبية',
    'اطلب قهوتك المختصة قبل الساعة 10 صباحاً واحصل على ختمين بدلاً من ختم واحد.',
    'ساعة الصباح',
    'MORNING2X',
    '7:30 ص – 10:00 ص'
  );
}
