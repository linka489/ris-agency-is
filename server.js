const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const Database = require('better-sqlite3');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DB_DIR, 'ris.sqlite');

if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');

app.use(cors());
app.use(express.json({ limit: '2mb' }));

const ENTITY_CONFIG = {
  users: ['name', 'email', 'role'],
  clients: ['name', 'email', 'phone', 'budget'],
  employees: ['fio', 'position', 'email'],
  channels: ['name', 'type'],
  campaigns: ['client_id', 'channel_id', 'name', 'budget', 'spent', 'status'],
  expenses: ['client_id', 'category', 'amount', 'date'],
  creatives: ['campaign_id', 'type', 'format', 'file_url'],
  kpis: ['campaign_id', 'ctr', 'cpc', 'roi'],
  reports: ['campaign_id', 'period', 'roi', 'pdf_url'],
  tasks: ['campaign_id', 'title', 'status', 'assignee_id'],
  comments: ['entity', 'entity_id', 'text', 'author'],
  notifications: ['user_id', 'text', 'read', 'date']
};

const {
  A_CAMPAIGN,
  A_PLATFORM,
  A_DATE,
  A_SPEND,
  A_CTR,
  A_CPC,
  A_ROI,
  pickFieldLoose,
  hasColumnForAliases,
  parseNumLoose,
  normalizeStatDate,
  parseCSVToRows,
  parseImportJSON
} = require('./lib/import-utils');

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT,
      role TEXT NOT NULL DEFAULT 'manager'
    );
    CREATE TABLE IF NOT EXISTS clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      budget REAL NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS employees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fio TEXT NOT NULL,
      position TEXT,
      email TEXT
    );
    CREATE TABLE IF NOT EXISTS channels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT
    );
    CREATE TABLE IF NOT EXISTS campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_id INTEGER,
      channel_id INTEGER,
      name TEXT NOT NULL,
      budget REAL NOT NULL DEFAULT 0,
      spent REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'draft'
    );
    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_id INTEGER,
      category TEXT,
      amount REAL NOT NULL DEFAULT 0,
      date TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS creatives (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER,
      type TEXT,
      format TEXT,
      file_url TEXT
    );
    CREATE TABLE IF NOT EXISTS kpis (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER,
      ctr REAL NOT NULL DEFAULT 0,
      cpc REAL NOT NULL DEFAULT 0,
      roi REAL NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER,
      period TEXT,
      roi REAL NOT NULL DEFAULT 0,
      pdf_url TEXT
    );
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER,
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      assignee_id INTEGER
    );
    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity TEXT NOT NULL,
      entity_id INTEGER NOT NULL,
      text TEXT NOT NULL,
      author TEXT
    );
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      text TEXT NOT NULL,
      read INTEGER NOT NULL DEFAULT 0,
      date TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS import_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL,
      stat_date TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'file',
      fingerprint TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE (campaign_id, stat_date, fingerprint)
    );
    CREATE TABLE IF NOT EXISTS system_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      level TEXT NOT NULL DEFAULT 'info',
      source TEXT NOT NULL DEFAULT 'server',
      message TEXT NOT NULL,
      meta TEXT,
      duration_ms INTEGER,
      created_at TEXT NOT NULL
    );
  `);
}

function insertSystemLog(level, source, message, meta, durationMs) {
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO system_logs (level, source, message, meta, duration_ms, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    String(level || 'info').slice(0, 32),
    String(source || 'server').slice(0, 64),
    String(message || '').slice(0, 2000),
    meta != null ? String(meta).slice(0, 4000) : null,
    durationMs != null && Number.isFinite(Number(durationMs)) ? Math.round(Number(durationMs)) : null,
    now
  );
}

function countRows(table) {
  return db.prepare(`SELECT COUNT(1) as count FROM ${table}`).get().count;
}

function seedIfEmpty() {
  if (countRows('clients') > 0) return;

  db.prepare(`INSERT INTO users (name, email, role) VALUES (?, ?, ?)`).run('Администратор', 'admin@ris.local', 'admin');
  db.prepare(`INSERT INTO users (name, email, role) VALUES (?, ?, ?)`).run('Менеджер', 'manager@ris.local', 'manager');

  db.prepare(`INSERT INTO clients (name, email, phone, budget) VALUES (?, ?, ?, ?)`).run('ООО Ромашка', 'info@romashka.ru', '+7 900 000-00-01', 150000);
  db.prepare(`INSERT INTO clients (name, email, phone, budget) VALUES (?, ?, ?, ?)`).run('ТехноМир', 'info@technomir.ru', '+7 900 000-00-02', 280000);

  db.prepare(`INSERT INTO employees (fio, position, email) VALUES (?, ?, ?)`).run('Петрова А.С.', 'Менеджер', 'petrova@ris.local');
  db.prepare(`INSERT INTO employees (fio, position, email) VALUES (?, ?, ?)`).run('Иванов И.И.', 'Аналитик', 'ivanov@ris.local');

  db.prepare(`INSERT INTO channels (name, type) VALUES (?, ?)`).run('Яндекс.Директ', 'context');
  db.prepare(`INSERT INTO channels (name, type) VALUES (?, ?)`).run('Google Ads', 'context');
  db.prepare(`INSERT INTO channels (name, type) VALUES (?, ?)`).run('VK Реклама', 'social');
  db.prepare(`INSERT INTO channels (name, type) VALUES (?, ?)`).run('MyTarget', 'social');

  db.prepare(`INSERT INTO campaigns (client_id, channel_id, name, budget, spent, status) VALUES (?, ?, ?, ?, ?, ?)`).run(1, 1, 'Весенняя акция', 80000, 34000, 'active');
  db.prepare(`INSERT INTO campaigns (client_id, channel_id, name, budget, spent, status) VALUES (?, ?, ?, ?, ?, ?)`).run(2, 3, 'Запуск продукта', 120000, 51000, 'active');

  db.prepare(`INSERT INTO expenses (client_id, category, amount, date) VALUES (?, ?, ?, ?)`).run(1, 'Реклама', 12000, '2026-03-20');
  db.prepare(`INSERT INTO expenses (client_id, category, amount, date) VALUES (?, ?, ?, ?)`).run(2, 'Продакшн', 18000, '2026-03-22');

  db.prepare(`INSERT INTO creatives (campaign_id, type, format, file_url) VALUES (?, ?, ?, ?)`).run(1, 'Баннер', 'svg', '/assets/banner1.svg');
  db.prepare(`INSERT INTO creatives (campaign_id, type, format, file_url) VALUES (?, ?, ?, ?)`).run(2, 'Баннер', 'svg', '/assets/banner2.svg');

  db.prepare(`INSERT INTO kpis (campaign_id, ctr, cpc, roi) VALUES (?, ?, ?, ?)`).run(1, 2.4, 22, 145);
  db.prepare(`INSERT INTO kpis (campaign_id, ctr, cpc, roi) VALUES (?, ?, ?, ?)`).run(2, 1.8, 29, 112);

  db.prepare(`INSERT INTO reports (campaign_id, period, roi, pdf_url) VALUES (?, ?, ?, ?)`).run(1, '2026-03', 145, '/reports/report.html');
  db.prepare(`INSERT INTO reports (campaign_id, period, roi, pdf_url) VALUES (?, ?, ?, ?)`).run(2, '2026-03', 112, '/reports/report.html');
  db.prepare(`INSERT INTO tasks (campaign_id, title, status, assignee_id) VALUES (?, ?, ?, ?)`).run(1, 'Подготовить A/B тест', 'open', 1);
  db.prepare(`INSERT INTO tasks (campaign_id, title, status, assignee_id) VALUES (?, ?, ?, ?)`).run(2, 'Обновить UTM метки', 'in_progress', 2);
  db.prepare(`INSERT INTO comments (entity, entity_id, text, author) VALUES (?, ?, ?, ?)`).run('campaign', 1, 'Нужно повысить CTR', 'Петрова А.С.');
  db.prepare(`INSERT INTO notifications (user_id, text, read, date) VALUES (?, ?, ?, ?)`).run(2, 'Импорт Яндекс завершен', 0, '2026-03-23');
  db.prepare(`INSERT INTO notifications (user_id, text, read, date) VALUES (?, ?, ?, ?)`).run(1, 'Создан новый отчет', 1, '2026-03-22');
}

function ensureReportsForCampaigns() {
  const campaigns = db.prepare('SELECT id FROM campaigns').all();
  const hasReportStmt = db.prepare('SELECT id FROM reports WHERE campaign_id = ? LIMIT 1');
  const insertReportStmt = db.prepare('INSERT INTO reports (campaign_id, period, roi, pdf_url) VALUES (?, ?, ?, ?)');
  const period = new Date().toISOString().slice(0, 7);
  campaigns.forEach((c) => {
    const has = hasReportStmt.get(c.id);
    if (!has) {
      insertReportStmt.run(c.id, period, 0, '/reports/report.html');
    }
  });
}

function normalizeBody(entity, body = {}) {
  const allowed = ENTITY_CONFIG[entity] || [];
  const out = {};
  for (const key of allowed) {
    if (body[key] !== undefined) out[key] = body[key];
  }
  if (entity === 'notifications' && out.read !== undefined) {
    out.read = out.read ? 1 : 0;
  }
  return out;
}

function ensureEntity(req, res, next) {
  const { entity } = req.params;
  if (!ENTITY_CONFIG[entity]) {
    return res.status(404).json({ error: 'Unknown entity' });
  }
  return next();
}

function resolveChannelId(platformRaw) {
  const name = String(platformRaw || '').trim();
  if (!name) {
    let ch = db.prepare('SELECT id FROM channels ORDER BY id LIMIT 1').get();
    if (ch) return ch.id;
    return db.prepare('INSERT INTO channels (name, type) VALUES (?, ?)').run('Импорт', 'context').lastInsertRowid;
  }
  const row = db.prepare('SELECT id FROM channels WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))').get(name);
  if (row) return row.id;
  return db.prepare('INSERT INTO channels (name, type) VALUES (?, ?)').run(name, 'context').lastInsertRowid;
}

function getOrCreateCampaign(channelId, campaignName) {
  const row = db.prepare('SELECT id, client_id FROM campaigns WHERE channel_id = ? AND name = ?').get(channelId, campaignName);
  if (row) return row;
  const r = db.prepare(
    'INSERT INTO campaigns (client_id, channel_id, name, budget, spent, status) VALUES (NULL, ?, ?, 0, 0, ?)'
  ).run(channelId, campaignName, 'active');
  const id = r.lastInsertRowid;
  const period = new Date().toISOString().slice(0, 7);
  db.prepare('INSERT INTO reports (campaign_id, period, roi, pdf_url) VALUES (?, ?, ?, ?)').run(id, period, 0, '/reports/report.html');
  return { id, client_id: null };
}

app.get('/api/health', (req, res) => {
  let dbOk = true;
  try {
    db.prepare('SELECT 1 AS ok').get();
  } catch (e) {
    dbOk = false;
  }
  res.json({ ok: true, db: path.basename(DB_PATH), db_ok: dbOk });
});

app.get('/api/logs', (req, res) => {
  const limit = Math.min(500, Math.max(1, parseInt(req.query.limit || '50', 10) || 50));
  const rows = db
    .prepare(
      'SELECT id, level, source, message, meta, duration_ms, created_at FROM system_logs ORDER BY id DESC LIMIT ?'
    )
    .all(limit);
  res.json(rows);
});

app.post('/api/logs', (req, res) => {
  const b = req.body || {};
  const level = String(b.level || 'info').slice(0, 32);
  const source = String(b.source || 'client').slice(0, 64);
  const message = String(b.message || '').slice(0, 2000);
  const meta = b.meta != null ? String(b.meta).slice(0, 4000) : null;
  const durationMs = b.duration_ms != null ? Number(b.duration_ms) : null;
  if (!message.trim()) return res.status(400).json({ error: 'message required' });
  insertSystemLog(level, source, message, meta, durationMs);
  res.status(201).json({ ok: true });
});

app.post('/api/import/file', (req, res) => {
  const t0 = Date.now();
  const body = req.body || {};
  const format = String(body.format || '').toLowerCase();
  const content = String(body.content || '');
  const filename = String(body.filename || 'upload').slice(0, 200);
  const notifyUserId = body.notify_user_id != null ? Number(body.notify_user_id) : 1;

  const fail = (status, errMsg) => {
    insertSystemLog(
      status === 500 ? 'error' : 'warn',
      'import',
      String(errMsg),
      JSON.stringify({ filename }),
      Date.now() - t0
    );
    return res.status(status).json({ error: errMsg });
  };

  if (!['csv', 'json'].includes(format)) {
    return fail(400, 'Укажите format: "csv" или "json"');
  }
  if (!content.trim()) {
    return fail(400, 'Пустое содержимое файла');
  }

  let rows;
  try {
    rows = format === 'json' ? parseImportJSON(content) : parseCSVToRows(content);
  } catch (e) {
    return fail(400, String(e && e.message ? e.message : e));
  }

  if (!Array.isArray(rows) || rows.length === 0) {
    return fail(400, 'Нет строк для импорта');
  }

  const headerSample = rows[0];
  if (!hasColumnForAliases(headerSample, A_CAMPAIGN)) {
    return fail(
      400,
      'В файле нет колонки с названием кампании (ожидается одно из полей: campaign, name, кампания …)'
    );
  }
  if (!hasColumnForAliases(headerSample, A_DATE)) {
    return fail(400, 'В файле нет колонки с датой (ожидается date, дата, period …)');
  }
  if (!hasColumnForAliases(headerSample, A_SPEND)) {
    return fail(400, 'В файле нет колонки расхода (ожидается spend, cost, amount, расход …)');
  }

  const errors = [];
  let inserted = 0;
  let skipped = 0;
  const sourceTag = `file:${filename}`;

  const insertEvent = db.prepare(
    'INSERT OR IGNORE INTO import_events (campaign_id, stat_date, source, fingerprint, created_at) VALUES (?, ?, ?, ?, ?)'
  );
  const hasEvent = db.prepare('SELECT 1 FROM import_events WHERE campaign_id = ? AND stat_date = ? AND fingerprint = ? LIMIT 1');

  const tx = db.transaction(() => {
    for (let i = 0; i < rows.length; i += 1) {
      const lineNum = i + 2;
      const raw = rows[i];
      const campaignName = pickFieldLoose(raw, A_CAMPAIGN);
      const platform = pickFieldLoose(raw, A_PLATFORM);
      const statDateNorm = normalizeStatDate(pickFieldLoose(raw, A_DATE));
      const spend = parseNumLoose(pickFieldLoose(raw, A_SPEND));

      if (!campaignName) {
        errors.push({ line: lineNum, message: 'Пустое название кампании' });
        continue;
      }
      if (!statDateNorm) {
        errors.push({ line: lineNum, message: 'Некорректная дата (используйте YYYY-MM-DD или DD.MM.YYYY)' });
        continue;
      }
      if (spend === null || spend < 0) {
        errors.push({ line: lineNum, message: 'Некорректная сумма расхода (spend/cost/amount)' });
        continue;
      }

      let ctr = parseNumLoose(pickFieldLoose(raw, A_CTR));
      let cpc = parseNumLoose(pickFieldLoose(raw, A_CPC));
      let roi = parseNumLoose(pickFieldLoose(raw, A_ROI));
      if (ctr === null) ctr = 0;
      if (cpc === null) cpc = 0;
      if (roi === null) roi = 0;

      const channelId = resolveChannelId(platform);
      const camp = getOrCreateCampaign(channelId, campaignName);
      const campaignId = camp.id;

      const fingerprint = crypto
        .createHash('sha1')
        .update(JSON.stringify({ spend, ctr, cpc, roi, src: sourceTag }))
        .digest('hex');

      if (hasEvent.get(campaignId, statDateNorm, fingerprint)) {
        skipped += 1;
        continue;
      }

      db.prepare('UPDATE campaigns SET spent = spent + ? WHERE id = ?').run(spend, campaignId);

      const kpiRow = db.prepare('SELECT id FROM kpis WHERE campaign_id = ?').get(campaignId);
      if (kpiRow) {
        db.prepare('UPDATE kpis SET ctr = ?, cpc = ?, roi = ? WHERE campaign_id = ?').run(ctr, cpc, roi, campaignId);
      } else {
        db.prepare('INSERT INTO kpis (campaign_id, ctr, cpc, roi) VALUES (?, ?, ?, ?)').run(campaignId, ctr, cpc, roi);
      }

      const cid = camp.client_id;
      let expenseClientId = cid;
      if (expenseClientId == null) {
        const firstClient = db.prepare('SELECT id FROM clients ORDER BY id LIMIT 1').get();
        expenseClientId = firstClient ? firstClient.id : null;
      }
      if (expenseClientId != null) {
        db.prepare('INSERT INTO expenses (client_id, category, amount, date) VALUES (?, ?, ?, ?)').run(
          expenseClientId,
          `Импорт файла (${filename})`,
          spend,
          statDateNorm
        );
      }

      insertEvent.run(campaignId, statDateNorm, sourceTag, fingerprint, new Date().toISOString());
      inserted += 1;
    }

    const today = new Date().toISOString().slice(0, 10);
    const msg = `Импорт файла "${filename}": принято строк ${rows.length}, записано ${inserted}, пропущено дубликатов ${skipped}`;
    db.prepare('INSERT INTO notifications (user_id, text, read, date) VALUES (?, ?, 0, ?)').run(
      Number.isFinite(notifyUserId) ? notifyUserId : 1,
      msg,
      today
    );
  });

  try {
    tx();
  } catch (e) {
    return fail(500, String(e && e.message ? e.message : e));
  }

  insertSystemLog(
    'info',
    'import',
    `Импорт файла «${filename}»: записано ${inserted}, пропущено ${skipped}`,
    JSON.stringify({ total_rows: rows.length, inserted, skipped, errors: errors.length }),
    Date.now() - t0
  );

  return res.json({
    ok: true,
    filename,
    total_rows: rows.length,
    inserted,
    skipped_duplicates: skipped,
    errors
  });
});

app.get('/api/dashboard', (req, res) => {
  const data = {
    users: countRows('users'),
    clients: countRows('clients'),
    employees: countRows('employees'),
    campaigns: countRows('campaigns'),
    tasks: countRows('tasks'),
    notifications_unread: db.prepare('SELECT COUNT(1) AS count FROM notifications WHERE read = 0').get().count,
    budget_total: db.prepare('SELECT COALESCE(SUM(budget), 0) AS total FROM campaigns').get().total,
    spent_total: db.prepare('SELECT COALESCE(SUM(spent), 0) AS total FROM campaigns').get().total
  };
  res.json(data);
});

app.get('/api/:entity', ensureEntity, (req, res) => {
  const { entity } = req.params;
  const rows = db.prepare(`SELECT * FROM ${entity} ORDER BY id DESC`).all();
  if (entity === 'notifications') {
    rows.forEach((r) => { r.read = !!r.read; });
  }
  res.json(rows);
});

app.get('/api/:entity/:id', ensureEntity, (req, res) => {
  const { entity, id } = req.params;
  const row = db.prepare(`SELECT * FROM ${entity} WHERE id = ?`).get(Number(id));
  if (!row) return res.status(404).json({ error: 'Not found' });
  if (entity === 'notifications') row.read = !!row.read;
  return res.json(row);
});

app.post('/api/:entity', ensureEntity, (req, res) => {
  const { entity } = req.params;
  const payload = normalizeBody(entity, req.body);
  const keys = Object.keys(payload);
  if (keys.length === 0) return res.status(400).json({ error: 'No valid fields' });

  const cols = keys.join(', ');
  const placeholders = keys.map(() => '?').join(', ');
  const values = keys.map((k) => payload[k]);
  const stmt = db.prepare(`INSERT INTO ${entity} (${cols}) VALUES (${placeholders})`);
  const result = stmt.run(...values);
  const created = db.prepare(`SELECT * FROM ${entity} WHERE id = ?`).get(result.lastInsertRowid);
  if (entity === 'campaigns') {
    const period = new Date().toISOString().slice(0, 7);
    db.prepare('INSERT INTO reports (campaign_id, period, roi, pdf_url) VALUES (?, ?, ?, ?)').run(created.id, period, 0, '/reports/report.html');
  }
  if (entity === 'notifications') created.read = !!created.read;
  res.status(201).json(created);
});

app.put('/api/:entity/:id', ensureEntity, (req, res) => {
  const { entity, id } = req.params;
  const payload = normalizeBody(entity, req.body);
  const keys = Object.keys(payload);
  if (keys.length === 0) return res.status(400).json({ error: 'No valid fields' });

  const exists = db.prepare(`SELECT id FROM ${entity} WHERE id = ?`).get(Number(id));
  if (!exists) return res.status(404).json({ error: 'Not found' });

  const setClause = keys.map((k) => `${k} = ?`).join(', ');
  const values = keys.map((k) => payload[k]);
  db.prepare(`UPDATE ${entity} SET ${setClause} WHERE id = ?`).run(...values, Number(id));
  const updated = db.prepare(`SELECT * FROM ${entity} WHERE id = ?`).get(Number(id));
  if (entity === 'notifications') updated.read = !!updated.read;
  res.json(updated);
});

app.delete('/api/:entity/:id', ensureEntity, (req, res) => {
  const { entity, id } = req.params;
  const exists = db.prepare(`SELECT id FROM ${entity} WHERE id = ?`).get(Number(id));
  if (!exists) return res.status(404).json({ error: 'Not found' });
  db.prepare(`DELETE FROM ${entity} WHERE id = ?`).run(Number(id));
  res.json({ ok: true });
});

app.post('/api/reset', (req, res) => {
  const tx = db.transaction(() => {
    Object.keys(ENTITY_CONFIG).forEach((table) => {
      db.prepare(`DELETE FROM ${table}`).run();
      db.prepare(`DELETE FROM sqlite_sequence WHERE name = ?`).run(table);
    });
    db.prepare('DELETE FROM import_events').run();
    db.prepare('DELETE FROM sqlite_sequence WHERE name = ?').run('import_events');
    db.prepare('DELETE FROM system_logs').run();
    db.prepare('DELETE FROM sqlite_sequence WHERE name = ?').run('system_logs');
    seedIfEmpty();
  });
  tx();
  insertSystemLog('info', 'server', 'Демо-данные восстановлены (reset)', null, null);
  res.json({ ok: true });
});

app.use(express.static(path.join(__dirname, 'web')));
app.get(/.*/, (req, res) => {
  res.sendFile(path.join(__dirname, 'web', 'index.html'));
});

initSchema();
seedIfEmpty();
ensureReportsForCampaigns();

app.listen(PORT, () => {
  try {
    insertSystemLog('info', 'server', `Сервер запущен (порт ${PORT})`, null, null);
  } catch (e) {
    // ignore
  }
  // eslint-disable-next-line no-console
  console.log(`RIS backend started on http://localhost:${PORT}`);
});
