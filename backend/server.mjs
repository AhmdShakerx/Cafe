import express from 'express';
import cors from 'cors';
import multer from 'multer';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, STORAGE_DIR, STORAGE_PAYMENTS_DIR, verifyPassword } from './db.mjs';
import {
  buildNotificationPayloads,
  NOTIFICATION_TEMPLATES,
  resolveStampTemplateKey,
} from './notificationTemplates.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || process.env.API_PORT || 8000);

const app = express();

app.use(
  cors({
    origin: true,
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'X-Requested-With'],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve uploaded menu item images at /storage/menu/...
app.use('/storage', express.static(path.join(__dirname, 'storage')));

// Multer storage for menu item images
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, STORAGE_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '.jpg') || '.jpg';
      cb(null, `item-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
});

// Multer storage for online payment screenshots
const uploadPaymentProof = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, STORAGE_PAYMENTS_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '.jpg') || '.jpg';
      cb(null, `pay-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
});

// Helpers
function getSettings() {
  return db.prepare('SELECT * FROM settings WHERE id = 1').get();
}

function formatSettings(row) {
  return {
    cafe_name: row.cafe_name,
    cafe_name_en: row.cafe_name_en,
    branch_name: row.branch_name,
    stamps_target: Number(row.stamps_target || 10),
    reward_title: row.reward_title,
    inactivity_days: Number(row.inactivity_days || 14),
    winback_default_message: row.winback_default_message,
    google_wallet_enabled: Boolean(row.google_wallet_enabled),
    google_wallet_issuer_id: row.google_wallet_issuer_id || '',
    google_wallet_class_id: row.google_wallet_class_id || '',
    tax_enabled: Boolean(row.tax_enabled),
    tax_rate: Number(row.tax_rate ?? 14),
    instapay_handle: row.instapay_handle || 'qaf.coffee@instapay',
    wallet_number: row.wallet_number || '01004829130',
  };
}

function normalizeOrderType(raw) {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'hall' || val === 'dine_in' || val === 'table') return 'hall';
  return 'takeaway';
}

function calculateTax(taxableBase, settings) {
  const enabled = Boolean(settings?.tax_enabled);
  const rate = Math.max(0, Number(settings?.tax_rate ?? 0));
  if (!enabled || rate <= 0) return 0;
  return Number((taxableBase * (rate / 100)).toFixed(2));
}

function formatMenuItem(row) {
  let sizes = undefined;
  if (row.sizes_json) {
    try {
      sizes = JSON.parse(row.sizes_json);
    } catch {
      sizes = undefined;
    }
  }
  return {
    id: row.id,
    category_id: row.category_id,
    category_name: row.category_name || undefined,
    name: row.name,
    name_en: row.name_en,
    description: row.description,
    tasting_notes: row.tasting_notes,
    price: Number(row.price),
    calories: row.calories !== null ? Number(row.calories) : null,
    image_url: row.image_url,
    badge: row.badge,
    is_available: Boolean(row.is_available),
    is_drink: Boolean(row.is_drink),
    sizes,
    favorites_count: Number(row.favorites_count ?? 0),
    orders_count: Number(row.orders_count ?? 0),
  };
}

function buildCustomerPayload(customerRow, includeTransactions = false) {
  const settings = getSettings();
  const stampsTarget = Number(settings?.stamps_target || 10);

  const favIds = db
    .prepare('SELECT menu_item_id FROM customer_favorites WHERE customer_id = ?')
    .all(customerRow.id)
    .map((r) => r.menu_item_id);

  let favDrinkName = customerRow.favorite_drink_name || null;
  if (!favDrinkName && customerRow.favorite_menu_item_id) {
    const item = db
      .prepare('SELECT name FROM menu_items WHERE id = ?')
      .get(customerRow.favorite_menu_item_id);
    favDrinkName = item?.name || null;
  }

  let daysInactive = undefined;
  if (customerRow.last_visit_at) {
    const diffMs =
      Date.now() - new Date(customerRow.last_visit_at.replace(' ', 'T') + 'Z').getTime();
    daysInactive = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
  }

  const transactions = includeTransactions
    ? db
        .prepare(
          `SELECT id, type, stamps_delta, stamps_after, note, performed_by, created_at
           FROM stamp_transactions
           WHERE customer_id = ?
           ORDER BY id DESC
           LIMIT 10`
        )
        .all(customerRow.id)
    : undefined;

  return {
    id: customerRow.id,
    card_code: customerRow.card_code,
    name: customerRow.name,
    phone: customerRow.phone,
    email: customerRow.email,
    stamps_count: Number(customerRow.stamps_count),
    stamps_target: stampsTarget,
    total_visits: Number(customerRow.total_visits),
    free_redeemed_count: Number(customerRow.free_redeemed_count),
    can_redeem: Number(customerRow.stamps_count) >= stampsTarget,
    status: customerRow.status,
    tier: customerRow.tier,
    favorite_menu_item_id: customerRow.favorite_menu_item_id,
    favorite_item_ids: favIds,
    favorite_drink_name: favDrinkName,
    days_inactive: daysInactive,
    last_visit_at: customerRow.last_visit_at,
    last_winback_sent_at: customerRow.last_winback_sent_at,
    created_at: customerRow.created_at,
    transactions,
  };
}

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

// Sanctum-style Bearer Auth Middleware
function requireAuth(allowedRoles = ['owner', 'barista']) {
  return (req, res, next) => {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'يرجى تسجيل الدخول للمتابعة (Unauthenticated).' });
    }
    const rawToken = header.slice(7).trim();
    const parts = rawToken.split('|');
    const secretPart = parts.length > 1 ? parts[1] : rawToken;
    const tokenHash = hashToken(secretPart);

    const row = db
      .prepare(
        `SELECT u.id, u.name, u.email, u.role, pat.id as token_id
         FROM personal_access_tokens pat
         JOIN users u ON u.id = pat.user_id
         WHERE pat.token_hash = ?`
      )
      .get(tokenHash);

    if (!row) {
      return res.status(401).json({ message: 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.' });
    }

    if (!allowedRoles.includes(row.role)) {
      return res.status(403).json({ message: 'ليس لديك صلاحية للوصول إلى هذا القسم.' });
    }

    req.user = {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
    };
    req.tokenId = row.token_id;
    next();
  };
}

const api = express.Router();

// ============================================================================
// 1. AUTHENTICATION (/api/v1/auth/*)
// ============================================================================
api.post('/auth/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!email || !password) {
    return res.status(422).json({
      message: 'يرجى إدخال البريد الإلكتروني وكلمة المرور.',
      errors: { email: ['البريد الإلكتروني وكلمة المرور مطلوبان.'] },
    });
  }

  const userRow = db
    .prepare('SELECT * FROM users WHERE LOWER(email) = ?')
    .get(email);

  if (!userRow || !verifyPassword(password, userRow.password_hash)) {
    return res.status(422).json({
      message: 'بيانات الدخول غير صحيحة. تأكد من البريد الإلكتروني وكلمة المرور.',
      errors: { email: ['بيانات الدخول غير صحيحة.'] },
    });
  }

  const plainSecret = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(plainSecret);
  const result = db
    .prepare('INSERT INTO personal_access_tokens (user_id, token_hash) VALUES (?, ?)')
    .run(userRow.id, tokenHash);

  const sanctumToken = `${result.lastInsertRowid}|${plainSecret}`;

  return res.json({
    data: {
      token: sanctumToken,
      user: {
        id: userRow.id,
        name: userRow.name,
        email: userRow.email,
        role: userRow.role,
      },
    },
  });
});

api.get('/auth/me', requireAuth(['owner', 'barista']), (req, res) => {
  return res.json({ data: { user: req.user } });
});

api.post('/auth/logout', requireAuth(['owner', 'barista']), (req, res) => {
  db.prepare('DELETE FROM personal_access_tokens WHERE id = ?').run(req.tokenId);
  return res.json({ message: 'تم تسجيل الخروج بنجاح.' });
});

// ============================================================================
// 2. OWNER ADMIN DASHBOARD & CUSTOMERS (/api/v1/admin/*)
// ============================================================================
api.get('/admin/dashboard', requireAuth(['owner']), (_req, res) => {
  const settings = getSettings();
  const inactivityDays = Number(settings?.inactivity_days || 14);

  const scansToday = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM stamp_transactions
       WHERE type = 'stamp' AND date(created_at) = date('now')`
    )
    .get().cnt;

  const freeRedeemedToday = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM stamp_transactions
       WHERE type = 'redeem' AND date(created_at) = date('now')`
    )
    .get().cnt;

  const activeCards = db
    .prepare(`SELECT COUNT(*) as cnt FROM customers WHERE status = 'active'`)
    .get().cnt;

  const totalCustomers = db
    .prepare(`SELECT COUNT(*) as cnt FROM customers`)
    .get().cnt;

  const repeatCustomers = db
    .prepare(`SELECT COUNT(*) as cnt FROM customers WHERE total_visits > 1`)
    .get().cnt;

  const retentionRate =
    totalCustomers > 0
      ? Number(((repeatCustomers / totalCustomers) * 100).toFixed(1))
      : 0;

  const inactiveCount = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM customers
       WHERE last_visit_at IS NOT NULL
         AND (julianday('now') - julianday(last_visit_at)) >= ?`
    )
    .get(inactivityDays).cnt;

  // Peak hours chart
  const hourBuckets = [
    { slot: 8, label: '8 ص' },
    { slot: 10, label: '10 ص' },
    { slot: 12, label: '12 م' },
    { slot: 14, label: '2 م' },
    { slot: 16, label: '4 م' },
    { slot: 18, label: '6 م' },
    { slot: 20, label: '8 م' },
    { slot: 22, label: '10 م' },
  ];

  const txByHour = db
    .prepare(
      `SELECT hour_slot, COUNT(*) as cnt
       FROM stamp_transactions
       GROUP BY hour_slot`
    )
    .all();

  const hourMap = new Map(txByHour.map((r) => [Number(r.hour_slot), Number(r.cnt)]));
  const peak_hours = hourBuckets.map((b) => ({
    hour: b.label,
    scans: (hourMap.get(b.slot) || 0) + (hourMap.get(b.slot + 1) || 0),
  }));

  // Top favorited items
  const top_items = db
    .prepare(
      `SELECT mi.name, COUNT(cf.customer_id) as favorites, mi.orders_count as scans
       FROM menu_items mi
       LEFT JOIN customer_favorites cf ON cf.menu_item_id = mi.id
       GROUP BY mi.id
       ORDER BY favorites DESC, mi.orders_count DESC
       LIMIT 5`
    )
    .all();

  const recent_transactions = db
    .prepare(
      `SELECT st.id, st.type, st.stamps_delta, st.stamps_after, st.note,
              st.performed_by, st.created_at,
              c.name as customer_name, c.card_code
       FROM stamp_transactions st
       JOIN customers c ON c.id = st.customer_id
       ORDER BY st.id DESC
       LIMIT 8`
    )
    .all();

  return res.json({
    data: {
      kpis: {
        scans_today: scansToday,
        active_cards: activeCards,
        free_redeemed_today: freeRedeemedToday,
        retention_rate: retentionRate,
        total_customers: totalCustomers,
        inactive_customers_count: inactiveCount,
      },
      peak_hours,
      top_items,
      recent_transactions,
    },
  });
});

api.get('/admin/customers', requireAuth(['owner']), (req, res) => {
  const search = String(req.query.search || '').trim();
  const status = String(req.query.status || '').trim();

  let sql = `
    SELECT c.*, mi.name as favorite_drink_name
    FROM customers c
    LEFT JOIN menu_items mi ON mi.id = c.favorite_menu_item_id
    WHERE 1 = 1
  `;
  const params = [];

  if (search) {
    sql += ` AND (c.name LIKE ? OR c.phone LIKE ? OR c.card_code LIKE ?)`;
    const q = `%${search}%`;
    params.push(q, q, q);
  }
  if (status) {
    sql += ` AND c.status = ?`;
    params.push(status);
  }

  sql += ` ORDER BY c.id DESC`;

  const rows = db.prepare(sql).all(...params);
  return res.json({
    data: rows.map((r) => buildCustomerPayload(r, false)),
  });
});

api.post('/admin/customers', requireAuth(['owner']), (req, res) => {
  const name = String(req.body?.name || '').trim();
  const phone = String(req.body?.phone || '').trim();
  const email = req.body?.email ? String(req.body.email).trim() : null;

  if (!name || !phone) {
    return res.status(422).json({
      message: 'اسم العميل ورقم الهاتف مطلوبان.',
      errors: { name: ['اسم العميل ورقم الهاتف مطلوبان.'] },
    });
  }

  // Generate unique card_code
  let cardCode = '';
  for (let attempt = 0; attempt < 10; attempt++) {
    const num = Math.floor(1000 + Math.random() * 9000);
    const candidate = `QAF-${num}`;
    const exists = db
      .prepare('SELECT id FROM customers WHERE card_code = ?')
      .get(candidate);
    if (!exists) {
      cardCode = candidate;
      break;
    }
  }
  if (!cardCode) {
    cardCode = `QAF-${Date.now().toString().slice(-5)}`;
  }

  const result = db
    .prepare(
      `INSERT INTO customers (card_code, name, phone, email, stamps_count, total_visits, status, last_visit_at)
       VALUES (?, ?, ?, ?, 0, 0, 'active', datetime('now'))`
    )
    .run(cardCode, name, phone, email);

  const created = db
    .prepare('SELECT * FROM customers WHERE id = ?')
    .get(result.lastInsertRowid);

  return res.status(201).json({
    data: buildCustomerPayload(created, false),
  });
});

api.patch('/admin/customers/:id', requireAuth(['owner']), (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body?.status || 'active');
  db.prepare('UPDATE customers SET status = ? WHERE id = ?').run(status, id);
  const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  if (!updated) {
    return res.status(404).json({ message: 'العميل غير موجود.' });
  }
  return res.json({ data: buildCustomerPayload(updated, false) });
});

// Inactive Win-Back endpoints
api.get('/admin/customers/inactive', requireAuth(['owner']), (req, res) => {
  const settings = getSettings();
  const days = Number(req.query.days || settings?.inactivity_days || 14);

  const rows = db
    .prepare(
      `SELECT c.*, mi.name as favorite_drink_name
       FROM customers c
       LEFT JOIN menu_items mi ON mi.id = c.favorite_menu_item_id
       WHERE c.last_visit_at IS NOT NULL
         AND (julianday('now') - julianday(c.last_visit_at)) >= ?
       ORDER BY c.last_visit_at ASC`
    )
    .all(days);

  return res.json({
    data: rows.map((r) => buildCustomerPayload(r, false)),
  });
});

api.post('/admin/customers/inactive/winback', requireAuth(['owner']), (req, res) => {
  const ids = Array.isArray(req.body?.customer_ids) ? req.body.customer_ids : [];
  const customTitle = req.body?.title ? String(req.body.title) : undefined;
  const customBody = req.body?.message ? String(req.body.message) : undefined;
  const discount = Number(req.body?.discount ?? 25) || 25;
  const imageUrl = req.body?.image_url ? String(req.body.image_url) : null;
  const settings = getSettings();

  const updateStmt = db.prepare(
    `UPDATE customers SET last_winback_sent_at = datetime('now') WHERE id = ?`
  );
  const logStmt = db.prepare(
    `INSERT INTO winback_logs (customer_id, message) VALUES (?, ?)`
  );
  const getCustStmt = db.prepare(`
    SELECT c.*, mi.name as favorite_drink_name
    FROM customers c
    LEFT JOIN menu_items mi ON mi.id = c.favorite_menu_item_id
    WHERE c.id = ?
  `);

  let samplePayload = null;
  for (const rawId of ids) {
    const id = Number(rawId);
    if (!id) continue;
    const cust = getCustStmt.get(id);
    const payload = buildNotificationPayloads(
      'win_back',
      {
        favoriteDrink: cust?.favorite_drink_name || 'قهوتك المفضلة',
        discount,
      },
      {
        card_code: cust?.card_code || 'QAF-1001',
        cafe_name: settings?.cafe_name,
        custom_title: customTitle,
        custom_body: customBody,
        image_url: imageUrl,
        offer_section: true,
      }
    );
    if (!samplePayload) samplePayload = payload;
    updateStmt.run(id);
    logStmt.run(id, payload.web_push.body);
  }

  return res.json({
    message: `وصلت دعوة الرجوع الدافئة لـ ${ids.length} من ضيوف الكافيه 🤍`,
    sent_count: ids.length,
    notification_payload: samplePayload,
    preview_payload: samplePayload?.preview_payload || null,
  });
});

api.post('/admin/customers/:id/winback', requireAuth(['owner']), (req, res) => {
  const id = Number(req.params.id);
  const customTitle = req.body?.title ? String(req.body.title) : undefined;
  const customBody = req.body?.message ? String(req.body.message) : undefined;
  const discount = Number(req.body?.discount ?? 25) || 25;
  const imageUrl = req.body?.image_url ? String(req.body.image_url) : null;
  const settings = getSettings();

  const cust = db
    .prepare(
      `SELECT c.*, mi.name as favorite_drink_name
       FROM customers c
       LEFT JOIN menu_items mi ON mi.id = c.favorite_menu_item_id
       WHERE c.id = ?`
    )
    .get(id);

  if (!cust) {
    return res.status(404).json({ message: 'العميل غير موجود.' });
  }

  const payload = buildNotificationPayloads(
    'win_back',
    {
      favoriteDrink: cust.favorite_drink_name || 'قهوتك المفضلة',
      discount,
    },
    {
      card_code: cust.card_code,
      cafe_name: settings?.cafe_name,
      custom_title: customTitle,
      custom_body: customBody,
      image_url: imageUrl,
      offer_section: true,
    }
  );

  db.prepare(
    `UPDATE customers SET last_winback_sent_at = datetime('now') WHERE id = ?`
  ).run(id);
  db.prepare(`INSERT INTO winback_logs (customer_id, message) VALUES (?, ?)`).run(
    id,
    payload.web_push.body
  );

  return res.json({
    message: 'وصلت دعوة الرجوع الدافئة إلى شاشة العميل 🤍',
    notification_payload: payload,
    preview_payload: payload.preview_payload,
  });
});

// Notification Templates & Broadcast Push
api.get('/admin/notifications/templates', requireAuth(['owner']), (_req, res) => {
  const settings = getSettings();
  const templates = Object.values(NOTIFICATION_TEMPLATES).map((tpl) => {
    const built = buildNotificationPayloads(
      tpl.key,
      {
        remaining: 2,
        favoriteDrink: 'سبانيش لاتيه بارد',
        discount: 25,
        offerTitle: 'لاتيه فستق بالهيل',
      },
      {
        card_code: 'QAF-1001',
        cafe_name: settings?.cafe_name,
        offer_section: tpl.key === 'general_offer' || tpl.key === 'win_back',
      }
    );
    return {
      ...tpl,
      preview_payload: built.preview_payload,
    };
  });
  return res.json({ data: templates });
});

api.post('/admin/notifications/broadcast', requireAuth(['owner']), (req, res) => {
  const templateKey = String(req.body?.template_key || 'general_offer');
  const offerTitle = req.body?.offer_title ? String(req.body.offer_title) : undefined;
  const customTitle = req.body?.title ? String(req.body.title) : undefined;
  const customBody = req.body?.body ? String(req.body.body) : undefined;
  const imageUrl = req.body?.image_url ? String(req.body.image_url) : null;
  const settings = getSettings();

  const activeCustomers = db
    .prepare(`SELECT id, card_code FROM customers WHERE status = 'active'`)
    .all();

  const firstCode = activeCustomers[0]?.card_code || 'QAF-1001';
  const payload = buildNotificationPayloads(
    NOTIFICATION_TEMPLATES[templateKey] ? templateKey : 'general_offer',
    { offerTitle: offerTitle || 'عرض اليوم المميز' },
    {
      card_code: firstCode,
      cafe_name: settings?.cafe_name,
      custom_title: customTitle,
      custom_body: customBody,
      image_url: imageUrl,
      offer_section: templateKey === 'general_offer',
    }
  );

  return res.json({
    message: `تم بث الإشعار بنجاح إلى ${activeCustomers.length} كارت نشط ✨`,
    sent_count: activeCustomers.length,
    notification_payload: payload,
    preview_payload: payload.preview_payload,
  });
});

// ============================================================================
// 3. CATEGORIES, MENU ITEMS, OFFERS & SETTINGS (/api/v1/admin/*)
// ============================================================================
api.get('/admin/categories', requireAuth(['owner']), (_req, res) => {
  const rows = db
    .prepare(
      `SELECT c.*, COUNT(m.id) as items_count
       FROM categories c
       LEFT JOIN menu_items m ON m.category_id = c.id
       GROUP BY c.id
       ORDER BY c.sort_order ASC, c.id ASC`
    )
    .all();
  return res.json({
    data: rows.map((r) => ({
      id: r.id,
      name: r.name,
      name_en: r.name_en,
      sort_order: r.sort_order,
      is_active: Boolean(r.is_active),
      items_count: Number(r.items_count),
    })),
  });
});

api.post('/admin/categories', requireAuth(['owner']), (req, res) => {
  const name = String(req.body?.name || '').trim();
  const name_en = req.body?.name_en ? String(req.body.name_en).trim() : null;
  const sort_order = Number(req.body?.sort_order ?? 0);
  if (!name) {
    return res.status(422).json({ message: 'اسم التصنيف مطلوب.' });
  }
  const result = db
    .prepare(
      'INSERT INTO categories (name, name_en, sort_order, is_active) VALUES (?, ?, ?, 1)'
    )
    .run(name, name_en, sort_order);
  const created = db
    .prepare('SELECT * FROM categories WHERE id = ?')
    .get(result.lastInsertRowid);
  return res.status(201).json({
    data: { ...created, is_active: Boolean(created.is_active) },
  });
});

api.put('/admin/categories/:id', requireAuth(['owner']), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ message: 'التصنيف غير موجود.' });

  const name = String(req.body?.name ?? existing.name).trim();
  const name_en =
    req.body?.name_en !== undefined ? req.body.name_en : existing.name_en;
  const sort_order = Number(req.body?.sort_order ?? existing.sort_order);
  const is_active =
    req.body?.is_active !== undefined
      ? req.body.is_active
        ? 1
        : 0
      : existing.is_active;

  db.prepare(
    'UPDATE categories SET name = ?, name_en = ?, sort_order = ?, is_active = ? WHERE id = ?'
  ).run(name, name_en, sort_order, is_active, id);

  const updated = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  return res.json({ data: { ...updated, is_active: Boolean(updated.is_active) } });
});

api.delete('/admin/categories/:id', requireAuth(['owner']), (req, res) => {
  db.prepare('DELETE FROM categories WHERE id = ?').run(Number(req.params.id));
  return res.json({ message: 'تم حذف التصنيف.' });
});

api.get('/admin/menu-items', requireAuth(['owner']), (_req, res) => {
  const rows = db
    .prepare(
      `SELECT m.*, c.name as category_name,
              (SELECT COUNT(*) FROM customer_favorites cf WHERE cf.menu_item_id = m.id) as favorites_count
       FROM menu_items m
       LEFT JOIN categories c ON c.id = m.category_id
       ORDER BY m.id DESC`
    )
    .all();
  return res.json({ data: rows.map(formatMenuItem) });
});

api.post(
  '/admin/menu-items',
  requireAuth(['owner']),
  upload.single('image'),
  (req, res) => {
    const name = String(req.body?.name || '').trim();
    const category_id = Number(req.body?.category_id);
    const price = Number(req.body?.price);

    if (!name || !category_id || Number.isNaN(price)) {
      return res.status(422).json({
        message: 'يرجى إدخال اسم الصنف والتصنيف والسعر بشكل صحيح.',
      });
    }

    const image_url = req.file ? `/storage/menu/${req.file.filename}` : null;
    const calories =
      req.body?.calories !== undefined && req.body?.calories !== ''
        ? Number(req.body.calories)
        : null;
    const is_drink =
      req.body?.is_drink === '0' || req.body?.is_drink === false ? 0 : 1;
    const is_available =
      req.body?.is_available === '0' || req.body?.is_available === false ? 0 : 1;

    const result = db
      .prepare(
        `INSERT INTO menu_items (
          category_id, name, name_en, description, tasting_notes, price,
          calories, image_url, badge, is_available, is_drink
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        category_id,
        name,
        req.body?.name_en || null,
        req.body?.description || null,
        req.body?.tasting_notes || null,
        price,
        calories,
        image_url,
        req.body?.badge || null,
        is_available,
        is_drink
      );

    const created = db
      .prepare(
        `SELECT m.*, c.name as category_name
         FROM menu_items m LEFT JOIN categories c ON c.id = m.category_id
         WHERE m.id = ?`
      )
      .get(result.lastInsertRowid);

    return res.status(201).json({ data: formatMenuItem(created) });
  }
);

function handleUpdateMenuItem(req, res) {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ message: 'الصنف غير موجود.' });

  const name = String(req.body?.name ?? existing.name).trim();
  const category_id = Number(req.body?.category_id ?? existing.category_id);
  const price = Number(req.body?.price ?? existing.price);
  const calories =
    req.body?.calories !== undefined && req.body?.calories !== ''
      ? Number(req.body.calories)
      : existing.calories;
  const image_url = req.file
    ? `/storage/menu/${req.file.filename}`
    : existing.image_url;
  const is_drink =
    req.body?.is_drink !== undefined
      ? req.body.is_drink === '0' || req.body.is_drink === false
        ? 0
        : 1
      : existing.is_drink;
  const is_available =
    req.body?.is_available !== undefined
      ? req.body.is_available === '0' || req.body.is_available === false
        ? 0
        : 1
      : existing.is_available;

  db.prepare(
    `UPDATE menu_items
     SET category_id = ?, name = ?, name_en = ?, description = ?, tasting_notes = ?,
         price = ?, calories = ?, image_url = ?, badge = ?, is_available = ?, is_drink = ?
     WHERE id = ?`
  ).run(
    category_id,
    name,
    req.body?.name_en ?? existing.name_en,
    req.body?.description ?? existing.description,
    req.body?.tasting_notes ?? existing.tasting_notes,
    price,
    calories,
    image_url,
    req.body?.badge ?? existing.badge,
    is_available,
    is_drink,
    id
  );

  const updated = db
    .prepare(
      `SELECT m.*, c.name as category_name,
              (SELECT COUNT(*) FROM customer_favorites cf WHERE cf.menu_item_id = m.id) as favorites_count
       FROM menu_items m LEFT JOIN categories c ON c.id = m.category_id
       WHERE m.id = ?`
    )
    .get(id);

  return res.json({ data: formatMenuItem(updated) });
}

api.post(
  '/admin/menu-items/:id',
  requireAuth(['owner']),
  upload.single('image'),
  handleUpdateMenuItem
);
api.put(
  '/admin/menu-items/:id',
  requireAuth(['owner']),
  upload.single('image'),
  handleUpdateMenuItem
);

api.patch('/admin/menu-items/:id/availability', requireAuth(['owner']), (req, res) => {
  const id = Number(req.params.id);
  const is_available = req.body?.is_available ? 1 : 0;
  db.prepare('UPDATE menu_items SET is_available = ? WHERE id = ?').run(
    is_available,
    id
  );
  const updated = db
    .prepare(
      `SELECT m.*, c.name as category_name
       FROM menu_items m LEFT JOIN categories c ON c.id = m.category_id
       WHERE m.id = ?`
    )
    .get(id);
  if (!updated) return res.status(404).json({ message: 'الصنف غير موجود.' });
  return res.json({ data: formatMenuItem(updated) });
});

api.delete('/admin/menu-items/:id', requireAuth(['owner']), (req, res) => {
  db.prepare('DELETE FROM menu_items WHERE id = ?').run(Number(req.params.id));
  return res.json({ message: 'تم حذف الصنف.' });
});

// Offers CRUD
api.get('/admin/offers', requireAuth(['owner']), (_req, res) => {
  const rows = db.prepare('SELECT * FROM offers ORDER BY id DESC').all();
  return res.json({
    data: rows.map((o) => ({ ...o, is_active: Boolean(o.is_active) })),
  });
});

api.post('/admin/offers', requireAuth(['owner']), (req, res) => {
  const title = String(req.body?.title || '').trim();
  if (!title) return res.status(422).json({ message: 'عنوان العرض مطلوب.' });
  const result = db
    .prepare(
      `INSERT INTO offers (title, description, badge, code, valid_until, is_active)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      title,
      req.body?.description || null,
      req.body?.badge || null,
      req.body?.code || null,
      req.body?.valid_until || null,
      req.body?.is_active === false ? 0 : 1
    );
  const created = db
    .prepare('SELECT * FROM offers WHERE id = ?')
    .get(result.lastInsertRowid);
  return res.status(201).json({
    data: { ...created, is_active: Boolean(created.is_active) },
  });
});

api.put('/admin/offers/:id', requireAuth(['owner']), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM offers WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ message: 'العرض غير موجود.' });

  db.prepare(
    `UPDATE offers
     SET title = ?, description = ?, badge = ?, code = ?, valid_until = ?, is_active = ?
     WHERE id = ?`
  ).run(
    req.body?.title ?? existing.title,
    req.body?.description !== undefined ? req.body.description : existing.description,
    req.body?.badge !== undefined ? req.body.badge : existing.badge,
    req.body?.code !== undefined ? req.body.code : existing.code,
    req.body?.valid_until !== undefined ? req.body.valid_until : existing.valid_until,
    req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active,
    id
  );

  const updated = db.prepare('SELECT * FROM offers WHERE id = ?').get(id);
  return res.json({ data: { ...updated, is_active: Boolean(updated.is_active) } });
});

api.delete('/admin/offers/:id', requireAuth(['owner']), (req, res) => {
  db.prepare('DELETE FROM offers WHERE id = ?').run(Number(req.params.id));
  return res.json({ message: 'تم حذف العرض.' });
});

// Settings
api.get('/admin/settings', requireAuth(['owner']), (_req, res) => {
  return res.json({ data: formatSettings(getSettings()) });
});

api.put('/admin/settings', requireAuth(['owner']), (req, res) => {
  const current = getSettings();
  db.prepare(
    `UPDATE settings
     SET cafe_name = ?, cafe_name_en = ?, branch_name = ?, stamps_target = ?,
         reward_title = ?, inactivity_days = ?, winback_default_message = ?,
         google_wallet_enabled = ?, google_wallet_issuer_id = ?, google_wallet_class_id = ?,
         tax_enabled = ?, tax_rate = ?
     WHERE id = 1`
  ).run(
    req.body?.cafe_name ?? current.cafe_name,
    req.body?.cafe_name_en ?? current.cafe_name_en,
    req.body?.branch_name ?? current.branch_name,
    Number(req.body?.stamps_target ?? current.stamps_target) || 10,
    req.body?.reward_title ?? current.reward_title,
    Number(req.body?.inactivity_days ?? current.inactivity_days) || 14,
    req.body?.winback_default_message ?? current.winback_default_message,
    req.body?.google_wallet_enabled !== undefined
      ? req.body.google_wallet_enabled
        ? 1
        : 0
      : current.google_wallet_enabled,
    req.body?.google_wallet_issuer_id ?? current.google_wallet_issuer_id,
    req.body?.google_wallet_class_id ?? current.google_wallet_class_id,
    req.body?.tax_enabled !== undefined
      ? req.body.tax_enabled
        ? 1
        : 0
      : current.tax_enabled,
    req.body?.tax_rate !== undefined
      ? Math.max(0, Math.min(50, Number(req.body.tax_rate) || 0))
      : Number(current.tax_rate ?? 14)
  );
  return res.json({ data: formatSettings(getSettings()) });
});

// ============================================================================
// 4. BARISTA SCANNER STATION (/api/v1/barista/*)
// ============================================================================
api.get(
  '/barista/cards/:cardCode',
  requireAuth(['barista', 'owner']),
  (req, res) => {
    const code = String(req.params.cardCode || '').trim();
    const customer = db
      .prepare('SELECT * FROM customers WHERE UPPER(card_code) = UPPER(?)')
      .get(code);

    if (!customer) {
      return res.status(404).json({
        message: `لم يتم العثور على كارت ولاء بالكود (${code}).`,
      });
    }

    return res.json({ data: buildCustomerPayload(customer, true) });
  }
);

api.post(
  '/barista/cards/:cardCode/stamp',
  requireAuth(['barista', 'owner']),
  (req, res) => {
    const code = String(req.params.cardCode || '').trim();
    const customer = db
      .prepare('SELECT * FROM customers WHERE UPPER(card_code) = UPPER(?)')
      .get(code);

    if (!customer) {
      return res.status(404).json({ message: 'الكارت غير موجود.' });
    }
    if (customer.status !== 'active') {
      return res.status(422).json({ message: 'هذا الكارت موقوف حالياً.' });
    }

    const settings = getSettings();
    const target = Number(settings?.stamps_target || 10);

    if (Number(customer.stamps_count) >= target) {
      return res.status(422).json({
        message: `العميل وصل بالفعل إلى ${target}/${target} أختام! يرجى صرف المشروب المجاني أولاً.`,
      });
    }

    const nextStamps = Number(customer.stamps_count) + 1;
    const hourNow = new Date().getHours();

    db.prepare(
      `UPDATE customers
       SET stamps_count = ?, total_visits = total_visits + 1, last_visit_at = datetime('now')
       WHERE id = ?`
    ).run(nextStamps, customer.id);

    db.prepare(
      `INSERT INTO stamp_transactions (
        customer_id, type, stamps_delta, stamps_after, note, performed_by, hour_slot
      ) VALUES (?, 'stamp', 1, ?, ?, ?, ?)`
    ).run(
      customer.id,
      nextStamps,
      req.body?.note || 'إضافة ختم مشروب',
      req.user.name,
      hourNow
    );

    const updated = db
      .prepare('SELECT * FROM customers WHERE id = ?')
      .get(customer.id);

    const templateKey = resolveStampTemplateKey(nextStamps, target);
    const remaining = Math.max(0, target - nextStamps);
    const notificationPayload = buildNotificationPayloads(
      templateKey,
      { remaining },
      {
        card_code: updated.card_code,
        cafe_name: settings?.cafe_name,
      }
    );

    return res.json({
      data: buildCustomerPayload(updated, true),
      notification_payload: notificationPayload,
      preview_payload: notificationPayload.preview_payload,
    });
  }
);
api.post(
  '/barista/cards/:cardCode/redeem',
  requireAuth(['barista', 'owner']),
  (req, res) => {
    const code = String(req.params.cardCode || '').trim();
    const customer = db
      .prepare('SELECT * FROM customers WHERE UPPER(card_code) = UPPER(?)')
      .get(code);

    if (!customer) {
      return res.status(404).json({ message: 'الكارت غير موجود.' });
    }

    const settings = getSettings();
    const target = Number(settings?.stamps_target || 10);

    if (Number(customer.stamps_count) < target) {
      return res.status(422).json({
        message: `لا يمكن صرف المكافأة قبل اكتمال ${target} أختام.`,
      });
    }

    const hourNow = new Date().getHours();

    db.prepare(
      `UPDATE customers
       SET stamps_count = 0,
           free_redeemed_count = free_redeemed_count + 1,
           total_visits = total_visits + 1,
           last_visit_at = datetime('now')
       WHERE id = ?`
    ).run(customer.id);

    db.prepare(
      `INSERT INTO stamp_transactions (
        customer_id, type, stamps_delta, stamps_after, note, performed_by, hour_slot
      ) VALUES (?, 'redeem', ?, 0, ?, ?, ?)`
    ).run(
      customer.id,
      -target,
      req.body?.note || 'صرف المشروب المجاني',
      req.user.name,
      hourNow
    );

    const updated = db
      .prepare('SELECT * FROM customers WHERE id = ?')
      .get(customer.id);

    const notificationPayload = buildNotificationPayloads(
      'free_drink_redeemed',
      {},
      {
        card_code: updated.card_code,
        cafe_name: settings?.cafe_name,
      }
    );

    return res.json({
      data: buildCustomerPayload(updated, true),
      notification_payload: notificationPayload,
      preview_payload: notificationPayload.preview_payload,
    });
  }
);

// ============================================================================
// 4B. BARISTA POS MENU, CHECKOUT & INVOICING + ADMIN SALES / Z-REPORT
// ============================================================================
function formatOrderRecord(orderRow) {
  const settings = getSettings();
  const itemRows = db
    .prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC')
    .all(orderRow.id);

  let customerStamps = null;
  let customerStampsTarget = Number(settings?.stamps_target || 10);
  if (orderRow.customer_id) {
    const cRow = db
      .prepare('SELECT stamps_count FROM customers WHERE id = ?')
      .get(orderRow.customer_id);
    if (cRow) {
      customerStamps = Number(cRow.stamps_count);
    }
  }

  return {
    id: orderRow.id,
    invoice_number: orderRow.invoice_number || orderRow.order_number || `ORD-${orderRow.id}`,
    order_number: orderRow.order_number || orderRow.invoice_number || `ORD-${orderRow.id}`,
    source: orderRow.source || 'barista_pos',
    cafe_name: settings?.cafe_name || 'قاف للقهوة المختصة',
    branch_name: settings?.branch_name || '',
    customer_id: orderRow.customer_id,
    card_code: orderRow.card_code,
    customer_name: orderRow.customer_name,
    customer_stamps_count: customerStamps,
    customer_stamps_target: customerStampsTarget,
    barista_name: orderRow.barista_name || 'في انتظار الباريستا',
    order_type: orderRow.order_type,
    table_number: orderRow.table_number,
    table_label: orderRow.table_number,
    client_pickup_note: orderRow.client_pickup_note || null,
    accepted_at: orderRow.accepted_at || null,
    ready_at: orderRow.ready_at || null,
    subtotal: Number(orderRow.subtotal),
    discount_code: orderRow.discount_code,
    discount_amount: Number(orderRow.discount_amount),
    service_amount: Number(orderRow.service_amount),
    tax_amount: Number(orderRow.tax_amount),
    total: Number(orderRow.total),
    payment_method: orderRow.payment_method,
    payment_proof_url: orderRow.payment_proof_url || null,
    status: orderRow.status,
    refund_reason: orderRow.refund_reason,
    refunded_at: orderRow.refunded_at,
    refunded_by: orderRow.refunded_by,
    free_reward_applied: Boolean(orderRow.free_reward_applied),
    stamps_before:
      orderRow.stamps_before !== null && orderRow.stamps_before !== undefined
        ? Number(orderRow.stamps_before)
        : null,
    stamps_after:
      orderRow.stamps_after !== null && orderRow.stamps_after !== undefined
        ? Number(orderRow.stamps_after)
        : null,
    stamps_target:
      orderRow.stamps_target !== null && orderRow.stamps_target !== undefined
        ? Number(orderRow.stamps_target)
        : customerStampsTarget,
    created_at: orderRow.created_at,
    items: itemRows.map((it) => {
      let modifiers = {};
      if (it.modifiers_json) {
        try {
          modifiers = JSON.parse(it.modifiers_json);
        } catch {
          modifiers = {};
        }
      }
      return {
        id: it.id,
        menu_item_id: it.menu_item_id,
        name: it.name,
        unit_price: Number(it.unit_price),
        quantity: Number(it.quantity),
        modifiers,
        modifiers_extra: Number(it.modifiers_extra),
        is_free_reward: Boolean(it.is_free_reward),
        line_total: Number(it.line_total),
      };
    }),
  };
}

api.get('/barista/menu', requireAuth(['barista', 'owner']), (_req, res) => {
  const settings = getSettings();
  const categories = db
    .prepare(
      'SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
    )
    .all()
    .map((c) => ({ ...c, is_active: Boolean(c.is_active) }));

  const menu_items = db
    .prepare(
      `SELECT m.*, c.name as category_name
       FROM menu_items m
       LEFT JOIN categories c ON c.id = m.category_id
       WHERE m.is_available = 1
       ORDER BY m.id ASC`
    )
    .all()
    .map(formatMenuItem);

  return res.json({
    data: {
      categories,
      menu_items,
      tax_enabled: Boolean(settings?.tax_enabled),
      tax_rate: Number(settings?.tax_rate ?? 14),
    },
  });
});

api.post('/barista/orders', requireAuth(['barista', 'owner']), (req, res) => {
  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
  if (rawItems.length === 0) {
    return res.status(422).json({
      message: 'لا يمكن إصدار فاتورة فارغة، أضف صنفاً واحداً على الأقل.',
    });
  }

  const orderType = normalizeOrderType(req.body?.order_type);
  const tableNumber = null;
  const paymentMethod = ['cash', 'card', 'instapay', 'wallet'].includes(
    req.body?.payment_method
  )
    ? req.body.payment_method
    : 'cash';

  const cardCodeInput = req.body?.card_code
    ? String(req.body.card_code).trim()
    : null;
  const applyFreeReward = Boolean(req.body?.apply_free_reward);
  const discountCode = req.body?.discount_code
    ? String(req.body.discount_code).trim().toUpperCase()
    : null;
  const manualDiscountAmount = Math.max(0, Number(req.body?.discount_amount || 0));

  const settings = getSettings();
  const stampsTarget = Number(settings?.stamps_target || 10);

  let customer = null;
  if (cardCodeInput) {
    customer = db
      .prepare('SELECT * FROM customers WHERE UPPER(card_code) = UPPER(?)')
      .get(cardCodeInput);
    if (!customer) {
      return res.status(404).json({
        message: `لم يتم العثور على كارت الولاء (${cardCodeInput}).`,
      });
    }
    if (customer.status !== 'active') {
      return res.status(422).json({ message: 'هذا الكارت موقوف حالياً.' });
    }
  }

  const canApplyFree =
    applyFreeReward && customer && Number(customer.stamps_count) >= stampsTarget;

  if (applyFreeReward && !canApplyFree) {
    return res.status(422).json({
      message: `العميل غير مؤهل لصرف المشروب المجاني بعد (يتطلب ${stampsTarget} أختام).`,
    });
  }

  // Authoritatively look up every item price from DB
  const resolvedLines = [];
  for (const line of rawItems) {
    const dbItem = db
      .prepare('SELECT * FROM menu_items WHERE id = ?')
      .get(Number(line.menu_item_id));
    if (!dbItem) {
      return res.status(422).json({ message: 'أحد الأصناف المختارة غير موجود.' });
    }
    const qty = Math.max(1, Math.min(50, Number(line.quantity || 1)));
    const milkExtra =
      line.milk === 'حليب شوفان باريستا (Oat)' || line.milk === 'حليب لوز محمّص'
        ? 25
        : 0;
    const shotExtra = line.extra_shot ? 25 : 0;
    const sizeExtra = Math.max(0, Number(line.size_price_delta || 0));
    const modifiersExtra = milkExtra + shotExtra + sizeExtra;
    const unitPrice = Number(dbItem.price);

    resolvedLines.push({
      menu_item_id: dbItem.id,
      name: dbItem.name,
      is_drink: Boolean(dbItem.is_drink),
      unit_price: unitPrice,
      quantity: qty,
      modifiers: {
        size: line.size_label || null,
        milk: line.milk || null,
        sugar: line.sugar || null,
        extra_shot: Boolean(line.extra_shot),
        notes: line.notes ? String(line.notes).trim() : null,
      },
      modifiers_extra: modifiersExtra,
      is_free_reward: false,
      line_total: (unitPrice + modifiersExtra) * qty,
    });
  }

  // Apply 11th Free Reward to 1 unit of the highest-priced drink (or first item)
  let freeRewardApplied = false;
  if (canApplyFree && resolvedLines.length > 0) {
    let targetIdx = resolvedLines.findIndex((l) => l.is_drink);
    if (targetIdx === -1) targetIdx = 0;

    // Pick highest unit price among drinks
    for (let i = 0; i < resolvedLines.length; i++) {
      if (
        resolvedLines[i].is_drink &&
        resolvedLines[i].unit_price > resolvedLines[targetIdx].unit_price
      ) {
        targetIdx = i;
      }
    }

    const chosen = resolvedLines[targetIdx];
    if (chosen.quantity === 1) {
      chosen.is_free_reward = true;
      chosen.line_total = 0;
    } else {
      chosen.quantity -= 1;
      chosen.line_total = (chosen.unit_price + chosen.modifiers_extra) * chosen.quantity;
      resolvedLines.splice(targetIdx + 1, 0, {
        ...chosen,
        quantity: 1,
        is_free_reward: true,
        line_total: 0,
      });
    }
    freeRewardApplied = true;
  }

  const subtotal = Number(
    resolvedLines.reduce((sum, l) => sum + l.line_total, 0).toFixed(2)
  );

  // Promo code or manual discount
  let discountAmount = manualDiscountAmount;
  if (discountCode === 'SWEET20') {
    discountAmount = Math.max(discountAmount, Number((subtotal * 0.2).toFixed(2)));
  } else if (discountCode === 'WINBACK25') {
    discountAmount = Math.max(discountAmount, Number((subtotal * 0.25).toFixed(2)));
  }
  discountAmount = Math.min(subtotal, Number(discountAmount.toFixed(2)));

  const taxableBase = Math.max(0, subtotal - discountAmount);
  const serviceAmount = 0;
  const taxAmount = calculateTax(taxableBase, settings);
  const total = Number((taxableBase + taxAmount).toFixed(2));

  // Generate invoice number INV-YYYYMMDD-XXXX
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const todayCount = db
    .prepare(`SELECT COUNT(*) as cnt FROM orders WHERE date(created_at) = date('now')`)
    .get().cnt;
  const invoiceNumber = `INV-${datePart}-${String(todayCount + 1).padStart(4, '0')}`;

  // Update customer stamps atomically with the order
  let stampsBefore = null;
  let stampsAfter = null;
  let notificationPayload = null;
  const hourNow = new Date().getHours();

  if (customer) {
    stampsBefore = Number(customer.stamps_count);
    if (freeRewardApplied) {
      stampsAfter = 0;
      db.prepare(
        `UPDATE customers
         SET stamps_count = 0,
             free_redeemed_count = free_redeemed_count + 1,
             total_visits = total_visits + 1,
             last_visit_at = datetime('now')
         WHERE id = ?`
      ).run(customer.id);

      db.prepare(
        `INSERT INTO stamp_transactions (
          customer_id, type, stamps_delta, stamps_after, note, performed_by, hour_slot
        ) VALUES (?, 'redeem', ?, 0, ?, ?, ?)`
      ).run(
        customer.id,
        -stampsTarget,
        `فاتورة ${invoiceNumber} · صرف الهدية`,
        req.user.name,
        hourNow
      );

      notificationPayload = buildNotificationPayloads(
        'free_drink_redeemed',
        {},
        { card_code: customer.card_code, cafe_name: settings?.cafe_name }
      );
    } else if (stampsBefore < stampsTarget) {
      stampsAfter = stampsBefore + 1;
      db.prepare(
        `UPDATE customers
         SET stamps_count = ?,
             total_visits = total_visits + 1,
             last_visit_at = datetime('now')
         WHERE id = ?`
      ).run(stampsAfter, customer.id);

      db.prepare(
        `INSERT INTO stamp_transactions (
          customer_id, type, stamps_delta, stamps_after, note, performed_by, hour_slot
        ) VALUES (?, 'stamp', 1, ?, ?, ?, ?)`
      ).run(
        customer.id,
        stampsAfter,
        `فاتورة ${invoiceNumber}`,
        req.user.name,
        hourNow
      );

      const tplKey = resolveStampTemplateKey(stampsAfter, stampsTarget);
      notificationPayload = buildNotificationPayloads(
        tplKey,
        { remaining: Math.max(0, stampsTarget - stampsAfter) },
        { card_code: customer.card_code, cafe_name: settings?.cafe_name }
      );
    } else {
      stampsAfter = stampsBefore;
    }
  }

  // Persist order + order_items
  const insertOrderRes = db
    .prepare(
      `INSERT INTO orders (
        invoice_number, order_number, source, customer_id, card_code, customer_name, barista_id, barista_name,
        order_type, table_number, subtotal, discount_code, discount_amount,
        service_amount, tax_amount, total, payment_method, status,
        free_reward_applied, stamps_before, stamps_after, stamps_target
      ) VALUES (?, ?, 'barista_pos', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'paid', ?, ?, ?, ?)`
    )
    .run(
      invoiceNumber,
      invoiceNumber,
      customer?.id ?? null,
      customer?.card_code ?? null,
      customer?.name ?? null,
      req.user.id,
      req.user.name,
      orderType,
      tableNumber,
      subtotal,
      discountCode,
      discountAmount,
      serviceAmount,
      taxAmount,
      total,
      paymentMethod,
      freeRewardApplied ? 1 : 0,
      stampsBefore,
      stampsAfter,
      customer ? stampsTarget : null
    );

  const orderId = insertOrderRes.lastInsertRowid;
  const insertItemStmt = db.prepare(
    `INSERT INTO order_items (
      order_id, menu_item_id, name, unit_price, quantity,
      modifiers_json, modifiers_extra, is_free_reward, line_total
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const bumpItemOrdersStmt = db.prepare(
    `UPDATE menu_items SET orders_count = orders_count + ? WHERE id = ?`
  );

  for (const line of resolvedLines) {
    insertItemStmt.run(
      orderId,
      line.menu_item_id,
      line.name,
      line.unit_price,
      line.quantity,
      JSON.stringify(line.modifiers),
      line.modifiers_extra,
      line.is_free_reward ? 1 : 0,
      line.line_total
    );
    bumpItemOrdersStmt.run(line.quantity, line.menu_item_id);
  }

  const savedOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  const updatedCustomer = customer
    ? buildCustomerPayload(
        db.prepare('SELECT * FROM customers WHERE id = ?').get(customer.id),
        true
      )
    : null;

  return res.status(201).json({
    data: formatOrderRecord(savedOrder),
    customer: updatedCustomer,
    notification_payload: notificationPayload,
  });
});

// Admin Sales & Z-Report
api.get('/admin/sales', requireAuth(['owner']), (req, res) => {
  const range = String(req.query.range || 'today');
  let whereClause = `date(created_at) = date('now')`;
  if (range === '7d') {
    whereClause = `datetime(created_at) >= datetime('now', '-7 days')`;
  } else if (range === '30d') {
    whereClause = `datetime(created_at) >= datetime('now', '-30 days')`;
  } else if (range === 'all') {
    whereClause = '1 = 1';
  }

  const allOrders = db
    .prepare(`SELECT * FROM orders WHERE ${whereClause} ORDER BY id DESC`)
    .all();

  const completed = allOrders.filter(
    (o) => o.status === 'paid' || o.status === 'completed'
  );
  const refundedOrCancelled = allOrders.filter(
    (o) => o.status === 'refunded' || o.status === 'cancelled'
  );

  const dailyRevenue = Number(
    completed.reduce((sum, o) => sum + Number(o.total), 0).toFixed(2)
  );
  const refundedTotal = Number(
    refundedOrCancelled.reduce((sum, o) => sum + Number(o.total), 0).toFixed(2)
  );
  const orderCount = completed.length;
  const averageOrderValue =
    orderCount > 0 ? Number((dailyRevenue / orderCount).toFixed(2)) : 0;
  const redeemedFreeDrinks = completed.filter(
    (o) => Number(o.free_reward_applied) === 1
  ).length;
  const taxCollected = Number(
    completed.reduce((sum, o) => sum + Number(o.tax_amount), 0).toFixed(2)
  );
  const serviceCollected = Number(
    completed.reduce((sum, o) => sum + Number(o.service_amount), 0).toFixed(2)
  );
  const discountsTotal = Number(
    completed.reduce((sum, o) => sum + Number(o.discount_amount), 0).toFixed(2)
  );

  const methods = ['cash', 'card', 'instapay', 'wallet'];
  const payment_split = methods.map((method) => {
    const subset = completed.filter((o) => o.payment_method === method);
    const amount = Number(
      subset.reduce((sum, o) => sum + Number(o.total), 0).toFixed(2)
    );
    const percentage =
      dailyRevenue > 0 ? Math.round((amount / dailyRevenue) * 100) : 0;
    return {
      method,
      count: subset.length,
      amount,
      percentage,
    };
  });

  return res.json({
    data: {
      range,
      summary: {
        daily_revenue: dailyRevenue,
        refunded_total: refundedTotal,
        order_count: orderCount,
        refunded_count: refundedOrCancelled.length,
        average_order_value: averageOrderValue,
        redeemed_free_drinks: redeemedFreeDrinks,
        tax_collected: taxCollected,
        service_collected: serviceCollected,
        discounts_total: discountsTotal,
      },
      payment_split,
      orders: allOrders.map(formatOrderRecord),
    },
  });
});

api.post('/admin/orders/:id/refund', requireAuth(['owner']), (req, res) => {
  const id = Number(req.params.id);
  const action = req.body?.action === 'cancelled' ? 'cancelled' : 'refunded';
  const reason = String(req.body?.reason || '').trim();

  if (!reason) {
    return res.status(422).json({
      message: 'يرجى كتابة سبب الاسترداد أو الإلغاء لتسجيله في تقرير الـ Z-Report.',
    });
  }

  const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ message: 'الفاتورة غير موجودة.' });
  }
  if (existing.status !== 'completed' && existing.status !== 'paid') {
    return res.status(422).json({ message: 'تم إلغاء أو استرداد هذه الفاتورة مسبقاً.' });
  }

  db.prepare(
    `UPDATE orders
     SET status = ?, refund_reason = ?, refunded_at = datetime('now'), refunded_by = ?
     WHERE id = ?`
  ).run(action, reason, req.user.name, id);

  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  return res.json({ data: formatOrderRecord(updated) });
});

// ============================================================================
// 4C. CLIENT SELF-ORDERING (PUBLIC RATE-LIMITED) & BARISTA INCOMING QUEUE
// ============================================================================
const clientOrderRateMap = new Map();
function clientOrderRateLimit(req, res, next) {
  const key = `${req.ip || 'local'}:${String(req.params.cardCode || '').toUpperCase()}`;
  const now = Date.now();
  const windowMs = 5 * 60 * 1000;
  const maxRequests = 15;
  const timestamps = (clientOrderRateMap.get(key) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxRequests) {
    return res.status(429).json({
      message: 'تم إرسال عدد كبير من الطلبات في وقت قصير، يرجى الانتظار قليلاً.',
    });
  }
  timestamps.push(now);
  clientOrderRateMap.set(key, timestamps);
  next();
}

api.post(
  '/cards/:cardCode/orders',
  clientOrderRateLimit,
  uploadPaymentProof.single('payment_screenshot'),
  (req, res) => {
    const code = String(req.params.cardCode || '').trim();
    const customer = db
      .prepare('SELECT * FROM customers WHERE UPPER(card_code) = UPPER(?)')
      .get(code);

    if (!customer) {
      return res.status(404).json({ message: 'لم يتم العثور على كارت الولاء.' });
    }
    if (customer.status !== 'active') {
      return res.status(422).json({ message: 'كارت الولاء موقوف حالياً.' });
    }

    let rawItems = req.body?.items;
    if (typeof rawItems === 'string') {
      try {
        rawItems = JSON.parse(rawItems);
      } catch {
        rawItems = [];
      }
    }
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return res.status(422).json({ message: 'يرجى اختيار صنف واحد على الأقل.' });
    }

    const orderType = normalizeOrderType(req.body?.order_type);
    const tableLabel = null;

    const paymentMethod = ['cash', 'instapay', 'wallet', 'card'].includes(
      String(req.body?.payment_method || '').toLowerCase()
    )
      ? String(req.body.payment_method).toLowerCase()
      : 'cash';

    const isOnlinePayment = paymentMethod === 'instapay' || paymentMethod === 'wallet';
    const paymentProofUrl = req.file
      ? `/storage/payments/${req.file.filename}`
      : null;

    if (isOnlinePayment && !paymentProofUrl) {
      return res.status(422).json({
        message: 'يرجى إرفاق صورة (سكرين شوت) إيصال التحويل عند اختيار الدفع أونلاين.',
        errors: {
          payment_screenshot: ['صورة إيصال التحويل مطلوبة للدفع أونلاين.'],
        },
      });
    }

    const settings = getSettings();
    const stampsTarget = Number(settings?.stamps_target || 10);
    const redeemFreeReward =
      req.body?.redeem_free_reward === true ||
      req.body?.redeem_free_reward === '1' ||
      req.body?.redeem_free_reward === 'true';

  if (redeemFreeReward && Number(customer.stamps_count) < stampsTarget) {
    return res.status(422).json({
      message: `الهدية المجانية متاحة عند اكتمال ${stampsTarget} أختام فقط.`,
    });
  }

  const resolvedLines = [];
  for (const line of rawItems) {
    const dbItem = db
      .prepare('SELECT * FROM menu_items WHERE id = ?')
      .get(Number(line.menu_item_id));
    if (!dbItem) {
      return res.status(422).json({ message: 'أحد الأصناف المختارة غير موجود.' });
    }
    if (!dbItem.is_available) {
      return res.status(422).json({
        message: `عذراً، "${dbItem.name}" غير متوفر حالياً.`,
      });
    }

    const qty = Math.max(1, Math.min(20, Number(line.quantity || 1)));
    let mods = {};
    if (line.modifiers_json) {
      try {
        mods =
          typeof line.modifiers_json === 'string'
            ? JSON.parse(line.modifiers_json)
            : line.modifiers_json;
      } catch {
        mods = {};
      }
    } else if (line.modifiers && typeof line.modifiers === 'object') {
      mods = line.modifiers;
    }

    // Server-authoritative modifier pricing
    const milkLabel = mods.milk || null;
    const milkExtra =
      milkLabel === 'حليب شوفان باريستا (Oat)' || milkLabel === 'حليب لوز محمّص'
        ? 25
        : 0;
    const extraShot = Boolean(mods.extra_shot);
    const shotExtra = extraShot ? 25 : 0;

    let sizeExtra = 0;
    if (mods.size && dbItem.sizes_json) {
      try {
        const parsedSizes = JSON.parse(dbItem.sizes_json);
        const matchSize = parsedSizes.find((s) => s.label === mods.size);
        if (matchSize) sizeExtra = Math.max(0, Number(matchSize.price_delta || 0));
      } catch {
        sizeExtra = 0;
      }
    }

    const modifiersExtra = milkExtra + shotExtra + sizeExtra;
    const unitPrice = Number(dbItem.price);

    resolvedLines.push({
      menu_item_id: dbItem.id,
      name: dbItem.name,
      is_drink: Boolean(dbItem.is_drink),
      unit_price: unitPrice,
      quantity: qty,
      modifiers: {
        size: mods.size || null,
        milk: milkLabel,
        sugar: mods.sugar || null,
        extra_shot: extraShot,
        notes: mods.notes ? String(mods.notes).trim() : null,
      },
      modifiers_extra: modifiersExtra,
      is_free_reward: false,
      line_total: (unitPrice + modifiersExtra) * qty,
    });
  }

  let freeRewardApplied = false;
  if (redeemFreeReward && resolvedLines.length > 0) {
    let targetIdx = resolvedLines.findIndex((l) => l.is_drink);
    if (targetIdx === -1) targetIdx = 0;
    for (let i = 0; i < resolvedLines.length; i++) {
      if (
        resolvedLines[i].is_drink &&
        resolvedLines[i].unit_price > resolvedLines[targetIdx].unit_price
      ) {
        targetIdx = i;
      }
    }
    const chosen = resolvedLines[targetIdx];
    if (chosen.quantity === 1) {
      chosen.is_free_reward = true;
      chosen.line_total = 0;
    } else {
      chosen.quantity -= 1;
      chosen.line_total = (chosen.unit_price + chosen.modifiers_extra) * chosen.quantity;
      resolvedLines.splice(targetIdx + 1, 0, {
        ...chosen,
        quantity: 1,
        is_free_reward: true,
        line_total: 0,
      });
    }
    freeRewardApplied = true;
  }

  const subtotal = Number(
    resolvedLines.reduce((sum, l) => sum + l.line_total, 0).toFixed(2)
  );
  const serviceAmount = 0;
  const taxAmount = calculateTax(subtotal, settings);
  const total = Number((subtotal + taxAmount).toFixed(2));

  const todayCount = db
    .prepare(`SELECT COUNT(*) as cnt FROM orders WHERE date(created_at) = date('now')`)
    .get().cnt;
  const orderNumber = `ORD-${String(todayCount + 1).padStart(4, '0')}`;
  const pickupNote = req.body?.notes
    ? String(req.body.notes).trim()
    : req.body?.client_pickup_note
    ? String(req.body.client_pickup_note).trim()
    : null;

  // IMPORTANT: Do NOT award or deduct stamps yet — stamps only apply on checkout/paid!
  const insertRes = db
    .prepare(
      `INSERT INTO orders (
        order_number, source, customer_id, card_code, customer_name, barista_name,
        order_type, table_number, client_pickup_note, subtotal, discount_amount,
        service_amount, tax_amount, total, payment_method, payment_proof_url, status,
        free_reward_applied, stamps_before, stamps_target
      ) VALUES (?, 'client_card', ?, ?, ?, '', ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 'pending_barista', ?, ?, ?)`
    )
    .run(
      orderNumber,
      customer.id,
      customer.card_code,
      customer.name,
      orderType,
      tableLabel,
      pickupNote,
      subtotal,
      serviceAmount,
      taxAmount,
      total,
      paymentMethod,
      paymentProofUrl,
      freeRewardApplied ? 1 : 0,
      Number(customer.stamps_count),
      stampsTarget
    );

  const orderId = insertRes.lastInsertRowid;
  const insertItemStmt = db.prepare(
    `INSERT INTO order_items (
      order_id, menu_item_id, name, unit_price, quantity,
      modifiers_json, modifiers_extra, is_free_reward, line_total
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const line of resolvedLines) {
    insertItemStmt.run(
      orderId,
      line.menu_item_id,
      line.name,
      line.unit_price,
      line.quantity,
      JSON.stringify(line.modifiers),
      line.modifiers_extra,
      line.is_free_reward ? 1 : 0,
      line.line_total
    );
  }

  const savedOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  return res.status(201).json({
    data: formatOrderRecord(savedOrder),
    order_number: orderNumber,
  });
});

api.get('/cards/:cardCode/orders/active', (req, res) => {
  const code = String(req.params.cardCode || '').trim();
  const rows = db
    .prepare(
      `SELECT * FROM orders
       WHERE UPPER(card_code) = UPPER(?)
         AND status IN ('pending_barista', 'preparing', 'ready')
       ORDER BY id DESC`
    )
    .all(code);

  return res.json({
    data: rows.map(formatOrderRecord),
  });
});

api.get(
  '/barista/orders/incoming',
  requireAuth(['barista', 'owner']),
  (_req, res) => {
    const rows = db
      .prepare(
        `SELECT * FROM orders
         WHERE status IN ('pending_barista', 'preparing', 'ready')
         ORDER BY id ASC`
      )
      .all();

    return res.json({
      data: rows.map(formatOrderRecord),
    });
  }
);

api.patch(
  '/barista/orders/:id/status',
  requireAuth(['barista', 'owner']),
  (req, res) => {
    const id = Number(req.params.id);
    const nextStatus = String(req.body?.status || '').trim();
    const reason = req.body?.reason ? String(req.body.reason).trim() : null;

    const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ message: 'الطلب غير موجود.' });
    }

    const allowedTransitions = {
      pending_barista: ['preparing', 'cancelled'],
      preparing: ['ready', 'cancelled'],
      ready: ['cancelled'],
    };

    const allowed = allowedTransitions[existing.status] || [];
    if (!allowed.includes(nextStatus)) {
      return res.status(422).json({
        message: `لا يمكن تحويل الطلب من (${existing.status}) إلى (${nextStatus}).`,
      });
    }

    if (nextStatus === 'cancelled' && !reason) {
      return res.status(422).json({
        message: 'يرجى كتابة سبب إلغاء الطلب.',
      });
    }

    if (nextStatus === 'preparing') {
      db.prepare(
        `UPDATE orders
         SET status = 'preparing', accepted_at = datetime('now'),
             barista_id = ?, barista_name = ?
         WHERE id = ?`
      ).run(req.user.id, req.user.name, id);
    } else if (nextStatus === 'ready') {
      db.prepare(
        `UPDATE orders
         SET status = 'ready', ready_at = datetime('now'),
             barista_id = ?, barista_name = ?
         WHERE id = ?`
      ).run(req.user.id, req.user.name, id);
    } else if (nextStatus === 'cancelled') {
      db.prepare(
        `UPDATE orders
         SET status = 'cancelled', refund_reason = ?, refunded_at = datetime('now'), refunded_by = ?
         WHERE id = ?`
      ).run(reason, req.user.name, id);
    }

    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    let notificationPayload = null;
    if (nextStatus === 'ready') {
      const settings = getSettings();
      notificationPayload = buildNotificationPayloads(
        'order_ready',
        {},
        {
          card_code: updated.card_code,
          cafe_name: settings?.cafe_name,
        }
      );
    }

    return res.json({
      data: formatOrderRecord(updated),
      notification_payload: notificationPayload,
      preview_payload: notificationPayload?.preview_payload || null,
    });
  }
);

api.post(
  '/barista/orders/:id/checkout',
  requireAuth(['barista', 'owner']),
  (req, res) => {
    const id = Number(req.params.id);
    const paymentMethod = ['cash', 'card', 'instapay', 'wallet'].includes(
      req.body?.payment_method
    )
      ? req.body.payment_method
      : 'cash';
    const discountCode = req.body?.discount_code
      ? String(req.body.discount_code).trim().toUpperCase()
      : null;
    const manualDiscount = Math.max(0, Number(req.body?.discount_amount || 0));

    const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ message: 'الطلب غير موجود.' });
    }
    if (!['pending_barista', 'preparing', 'ready', 'open'].includes(existing.status)) {
      return res.status(422).json({ message: 'تم إغلاق أو دفع هذا الطلب مسبقاً.' });
    }

    const settings = getSettings();
    const stampsTarget = Number(settings?.stamps_target || 10);

    try {
      db.exec('BEGIN');

      const subtotal = Number(existing.subtotal);
      let discountAmount = manualDiscount;
      if (discountCode === 'SWEET20') {
        discountAmount = Math.max(discountAmount, Number((subtotal * 0.2).toFixed(2)));
      } else if (discountCode === 'WINBACK25') {
        discountAmount = Math.max(discountAmount, Number((subtotal * 0.25).toFixed(2)));
      }
      discountAmount = Math.min(subtotal, Number(discountAmount.toFixed(2)));

      const taxableBase = Math.max(0, subtotal - discountAmount);
      const serviceAmount = 0;
      const taxAmount = calculateTax(taxableBase, settings);
      const total = Number((taxableBase + taxAmount).toFixed(2));

      const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const paidTodayCount = db
        .prepare(
          `SELECT COUNT(*) as cnt FROM orders
           WHERE invoice_number IS NOT NULL AND date(created_at) = date('now')`
        )
        .get().cnt;
      const invoiceNumber = `INV-${datePart}-${String(paidTodayCount + 1).padStart(4, '0')}`;

      let stampsBefore = null;
      let stampsAfter = null;
      let notificationPayload = null;
      const hourNow = new Date().getHours();

      let customer = null;
      if (existing.customer_id) {
        customer = db
          .prepare('SELECT * FROM customers WHERE id = ?')
          .get(existing.customer_id);
      }

      if (customer) {
        stampsBefore = Number(customer.stamps_count);
        const freeApplied = Number(existing.free_reward_applied) === 1;

        if (freeApplied) {
          if (stampsBefore < stampsTarget) {
            throw new Error(`العميل لم يعد يملك ${stampsTarget} أختام لصرف الهدية.`);
          }
          stampsAfter = 0;
          db.prepare(
            `UPDATE customers
             SET stamps_count = 0,
                 free_redeemed_count = free_redeemed_count + 1,
                 total_visits = total_visits + 1,
                 last_visit_at = datetime('now')
             WHERE id = ?`
          ).run(customer.id);

          db.prepare(
            `INSERT INTO stamp_transactions (
              customer_id, type, stamps_delta, stamps_after, note, performed_by, hour_slot
            ) VALUES (?, 'redeem', ?, 0, ?, ?, ?)`
          ).run(
            customer.id,
            -stampsTarget,
            `فاتورة ${invoiceNumber} · طلب عميل`,
            req.user.name,
            hourNow
          );

          notificationPayload = buildNotificationPayloads(
            'free_drink_redeemed',
            {},
            { card_code: customer.card_code, cafe_name: settings?.cafe_name }
          );
        } else if (stampsBefore < stampsTarget) {
          stampsAfter = stampsBefore + 1;
          db.prepare(
            `UPDATE customers
             SET stamps_count = ?,
                 total_visits = total_visits + 1,
                 last_visit_at = datetime('now')
             WHERE id = ?`
          ).run(stampsAfter, customer.id);

          db.prepare(
            `INSERT INTO stamp_transactions (
              customer_id, type, stamps_delta, stamps_after, note, performed_by, hour_slot
            ) VALUES (?, 'stamp', 1, ?, ?, ?, ?)`
          ).run(
            customer.id,
            stampsAfter,
            `فاتورة ${invoiceNumber} · طلب عميل`,
            req.user.name,
            hourNow
          );

          const tplKey = resolveStampTemplateKey(stampsAfter, stampsTarget);
          notificationPayload = buildNotificationPayloads(
            tplKey,
            { remaining: Math.max(0, stampsTarget - stampsAfter) },
            { card_code: customer.card_code, cafe_name: settings?.cafe_name }
          );
        } else {
          stampsAfter = stampsBefore;
        }
      }

      // Bump menu item order counts
      const orderItems = db
        .prepare('SELECT menu_item_id, quantity FROM order_items WHERE order_id = ?')
        .all(id);
      const bumpStmt = db.prepare(
        'UPDATE menu_items SET orders_count = orders_count + ? WHERE id = ?'
      );
      for (const it of orderItems) {
        if (it.menu_item_id) bumpStmt.run(it.quantity, it.menu_item_id);
      }

      db.prepare(
        `UPDATE orders
         SET status = 'paid',
             invoice_number = ?,
             barista_id = ?,
             barista_name = ?,
             discount_code = ?,
             discount_amount = ?,
             service_amount = ?,
             tax_amount = ?,
             total = ?,
             payment_method = ?,
             stamps_before = ?,
             stamps_after = ?,
             stamps_target = ?
         WHERE id = ?`
      ).run(
        invoiceNumber,
        req.user.id,
        req.user.name,
        discountCode,
        discountAmount,
        serviceAmount,
        taxAmount,
        total,
        paymentMethod,
        stampsBefore,
        stampsAfter,
        customer ? stampsTarget : null,
        id
      );

      db.exec('COMMIT');

      const paidOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
      const updatedCustomer = customer
        ? buildCustomerPayload(
            db.prepare('SELECT * FROM customers WHERE id = ?').get(customer.id),
            true
          )
        : null;

      return res.json({
        data: formatOrderRecord(paidOrder),
        customer: updatedCustomer,
        notification_payload: notificationPayload,
      });
    } catch (txErr) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      return res.status(422).json({
        message: txErr?.message || 'تعذّر إتمام الدفع، تم التراجع عن العملية بأمان.',
      });
    }
  }
);

// ============================================================================
// 5. PUBLIC STANDALONE CUSTOMER CARD & INTERACTIVE MENU (/api/v1/cards/*)
// ============================================================================
api.get('/cards/:cardCode', (req, res) => {
  const code = String(req.params.cardCode || '').trim();
  const customer = db
    .prepare('SELECT * FROM customers WHERE UPPER(card_code) = UPPER(?)')
    .get(code);

  if (!customer) {
    return res.status(404).json({
      message: `لم يتم العثور على كارت الولاء (${code}).`,
    });
  }

  const settings = getSettings();
  const categories = db
    .prepare(
      'SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
    )
    .all()
    .map((c) => ({ ...c, is_active: Boolean(c.is_active) }));

  const menu_items = db
    .prepare(
      `SELECT m.*, c.name as category_name,
              (SELECT COUNT(*) FROM customer_favorites cf WHERE cf.menu_item_id = m.id) as favorites_count
       FROM menu_items m
       LEFT JOIN categories c ON c.id = m.category_id
       ORDER BY m.id ASC`
    )
    .all()
    .map(formatMenuItem);

  const offers = db
    .prepare('SELECT * FROM offers WHERE is_active = 1 ORDER BY id DESC')
    .all()
    .map((o) => ({ ...o, is_active: Boolean(o.is_active) }));

  return res.json({
    data: {
      card: buildCustomerPayload(customer, false),
      cafe: {
        name: settings.cafe_name,
        branch_name: settings.branch_name,
        stamps_target: Number(settings.stamps_target || 10),
        reward_title: settings.reward_title,
        google_wallet_enabled: Boolean(settings.google_wallet_enabled),
        tax_enabled: Boolean(settings.tax_enabled),
        tax_rate: Number(settings.tax_rate ?? 14),
        instapay_handle: settings.instapay_handle || 'qaf.coffee@instapay',
        wallet_number: settings.wallet_number || '01004829130',
      },
      categories,
      menu_items,
      offers,
    },
  });
});

api.patch('/cards/:cardCode/favorite', (req, res) => {
  const code = String(req.params.cardCode || '').trim();
  const menuItemId = Number(req.body?.menu_item_id);

  const customer = db
    .prepare('SELECT * FROM customers WHERE UPPER(card_code) = UPPER(?)')
    .get(code);

  if (!customer) {
    return res.status(404).json({ message: 'الكارت غير موجود.' });
  }
  if (!menuItemId) {
    return res.status(422).json({ message: 'معرّف الصنف مطلوب.' });
  }

  const existing = db
    .prepare(
      'SELECT 1 FROM customer_favorites WHERE customer_id = ? AND menu_item_id = ?'
    )
    .get(customer.id, menuItemId);

  let is_favorite = false;
  if (existing) {
    db.prepare(
      'DELETE FROM customer_favorites WHERE customer_id = ? AND menu_item_id = ?'
    ).run(customer.id, menuItemId);
    is_favorite = false;
  } else {
    db.prepare(
      'INSERT INTO customer_favorites (customer_id, menu_item_id) VALUES (?, ?)'
    ).run(customer.id, menuItemId);
    is_favorite = true;
  }

  const favIds = db
    .prepare(
      'SELECT menu_item_id FROM customer_favorites WHERE customer_id = ? ORDER BY created_at DESC'
    )
    .all(customer.id)
    .map((r) => r.menu_item_id);

  const primaryFavId = is_favorite ? menuItemId : favIds[0] ?? null;
  db.prepare('UPDATE customers SET favorite_menu_item_id = ? WHERE id = ?').run(
    primaryFavId,
    customer.id
  );

  return res.json({
    data: {
      is_favorite,
      favorite_menu_item_id: primaryFavId,
      favorite_item_ids: favIds,
    },
  });
});

function handleGoogleWalletLink(req, res) {
  const code = String(req.params.cardCode || '').trim();
  const customer = db
    .prepare('SELECT * FROM customers WHERE UPPER(card_code) = UPPER(?)')
    .get(code);
  if (!customer) {
    return res.status(404).json({ message: 'الكارت غير موجود.' });
  }
  const settings = getSettings();
  const issuer = settings.google_wallet_issuer_id || '3388000000022918472';
  const classId = settings.google_wallet_class_id || 'qaf_specialty_loyalty_v1';
  const mockUnsignedPreviewPayload = Buffer.from(
    JSON.stringify({
      iss: 'cafe-loyalty-service-account',
      typ: 'savetowallet',
      payload: {
        loyaltyObjects: [
          {
            id: `${issuer}.${customer.card_code}`,
            classId: `${issuer}.${classId}`,
            state: 'ACTIVE',
            accountId: customer.card_code,
            accountName: customer.name,
            loyaltyPoints: {
              label: 'الأختام',
              balance: { int: customer.stamps_count },
            },
          },
        ],
      },
    })
  ).toString('base64url');

  return res.json({
    data: {
      save_url: `https://pay.google.com/gp/v/save/${mockUnsignedPreviewPayload}`,
    },
  });
}

api.post('/cards/:cardCode/google-wallet', handleGoogleWalletLink);
api.get('/cards/:cardCode/google-wallet', handleGoogleWalletLink);

app.use('/api/v1', api);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', api: '/api/v1' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`SQLite REST API Server running at http://localhost:${PORT}/api/v1`);
});
