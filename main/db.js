const Database = require('better-sqlite3');
const { app } = require('electron');
const path = require('path');
const fs = require('fs');

let db = null;

function init() {
  const dbPath = path.join(app.getPath('userData'), 'khonsu.db');
  db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  createSchema();
  runMigrations();
  seedBuiltinTemplates();
  return db;
}

function runMigrations() {
  // Idempotent column additions for upgrades from older schemas.
  const userProfileCols = db.prepare("PRAGMA table_info(user_profile)").all();
  const hasShiftType = userProfileCols.some((c) => c.name === 'shift_type');
  if (!hasShiftType) {
    db.exec("ALTER TABLE user_profile ADD COLUMN shift_type TEXT");
  }
}

function get() {
  if (!db) throw new Error('DB not initialized. Call init() first.');
  return db;
}

function close() {
  if (db) {
    db.close();
    db = null;
  }
}

function createSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      department TEXT,
      pattern_json TEXT NOT NULL,
      is_builtin INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      short_name TEXT,
      pattern_json TEXT NOT NULL,
      anchor_date TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS user_profile (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      department_id INTEGER,
      template_id INTEGER,
      platoon TEXT,
      shift_start TEXT DEFAULT '06:30',
      shift_duration_hours INTEGER DEFAULT 24,
      personal_anchor_date TEXT,
      shift_type TEXT,
      vac_hours REAL DEFAULT 0,
      sick_hours REAL DEFAULT 0,
      comp_hours REAL DEFAULT 0,
      debit_days INTEGER DEFAULT 0,
      setup_complete INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS day_overrides (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL,
      hours_used REAL DEFAULT 0,
      note TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS leave_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      leave_type TEXT NOT NULL,
      hours REAL,
      balance_after REAL,
      note TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_day_overrides_date ON day_overrides(date);
    CREATE INDEX IF NOT EXISTS idx_leave_log_date ON leave_log(date);
  `);
}

function seedBuiltinTemplates() {
  const templatesDir = app.isPackaged
    ? path.join(process.resourcesPath, 'app.asar', 'templates')
    : path.join(__dirname, '..', 'templates');

  if (!fs.existsSync(templatesDir)) {
    console.warn('[db] templates dir not found:', templatesDir);
    return;
  }

  const files = fs.readdirSync(templatesDir).filter((f) => f.endsWith('.json'));
  const upsert = db.prepare(`
    INSERT INTO templates (name, department, pattern_json, is_builtin)
    VALUES (@name, @department, @pattern_json, 1)
    ON CONFLICT DO NOTHING
  `);
  const findByName = db.prepare('SELECT id FROM templates WHERE name = ? AND is_builtin = 1');
  const update = db.prepare(`
    UPDATE templates SET department = @department, pattern_json = @pattern_json
    WHERE id = @id AND is_builtin = 1
  `);

  for (const file of files) {
    try {
      const raw = fs.readFileSync(path.join(templatesDir, file), 'utf8');
      const parsed = JSON.parse(raw);
      const existing = findByName.get(parsed.name);
      if (existing) {
        update.run({
          id: existing.id,
          department: parsed.department || null,
          pattern_json: raw,
        });
      } else {
        upsert.run({
          name: parsed.name,
          department: parsed.department || null,
          pattern_json: raw,
        });
      }
    } catch (err) {
      console.error('[db] failed to seed template', file, err);
    }
  }
}

module.exports = { init, get, close };
