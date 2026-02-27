import initSqlJs from 'sql.js';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'crm.db');

// Ensure data directory exists
fs.mkdirSync(DATA_DIR, { recursive: true });

// ─── Initialize sql.js ─────────────────────────────────────────────────
let db;

async function initDB() {
  const SQL = await initSqlJs();

  // Load existing database or create new
  if (fs.existsSync(DB_PATH)) {
    const buffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buffer);
  } else {
    db = new SQL.Database();
  }

  // Create tables
  db.run(`
    CREATE TABLE IF NOT EXISTS callers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      role TEXT DEFAULT 'Sales Caller',
      daily_lead_limit INTEGER DEFAULT 60,
      created_at DATETIME DEFAULT (datetime('now')),
      updated_at DATETIME DEFAULT (datetime('now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS caller_languages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      caller_id INTEGER NOT NULL,
      language TEXT NOT NULL,
      FOREIGN KEY (caller_id) REFERENCES callers(id) ON DELETE CASCADE,
      UNIQUE(caller_id, language)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS caller_states (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      caller_id INTEGER NOT NULL,
      state TEXT NOT NULL,
      FOREIGN KEY (caller_id) REFERENCES callers(id) ON DELETE CASCADE,
      UNIQUE(caller_id, state)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sheet_row_id TEXT UNIQUE,
      name TEXT,
      phone TEXT,
      timestamp TEXT,
      lead_source TEXT,
      city TEXT,
      state TEXT,
      metadata TEXT,
      assigned_caller_id INTEGER,
      assigned_at DATETIME,
      status TEXT DEFAULT 'new',
      created_at DATETIME DEFAULT (datetime('now')),
      FOREIGN KEY (assigned_caller_id) REFERENCES callers(id) ON DELETE SET NULL
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS round_robin_state (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      state_key TEXT UNIQUE NOT NULL,
      last_caller_index INTEGER DEFAULT 0
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS sync_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      synced_at DATETIME DEFAULT (datetime('now')),
      rows_added INTEGER DEFAULT 0,
      status TEXT DEFAULT 'success',
      error_message TEXT
    )
  `);

  saveDB();
  console.log('[DB] Initialized SQLite database');
  return db;
}

function saveDB() {
  if (db) {
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(DB_PATH, buffer);
  }
}

// Helper: run query and return all rows as objects
function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  if (params.length) stmt.bind(params);
  const results = [];
  while (stmt.step()) {
    results.push(stmt.getAsObject());
  }
  stmt.free();
  return results;
}

// Helper: run query and return first row as object
function queryOne(sql, params = []) {
  const rows = queryAll(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

// Helper: run INSERT/UPDATE/DELETE and return last insert id
function execute(sql, params = []) {
  db.run(sql, params);
  const changes = db.getRowsModified();
  const stmt = db.prepare('SELECT last_insert_rowid() as id');
  stmt.step();
  const lastId = stmt.getAsObject().id;
  stmt.free();
  saveDB();
  return { changes, lastInsertRowid: lastId };
}

// ─── Database Interface ────────────────────────────────────────────────

const dbInterface = {
  init: initDB,

  // ─── Callers ───────────────────────────────────────────────────────
  createCaller: (name, role, dailyLimit, languages = [], states = []) => {
    const result = execute(
      'INSERT INTO callers (name, role, daily_lead_limit) VALUES (?, ?, ?)',
      [name, role, dailyLimit]
    );
    const callerId = result.lastInsertRowid;
    for (const lang of languages) {
      execute('INSERT OR IGNORE INTO caller_languages (caller_id, language) VALUES (?, ?)', [callerId, lang.trim()]);
    }
    for (const state of states) {
      execute('INSERT OR IGNORE INTO caller_states (caller_id, state) VALUES (?, ?)', [callerId, state.trim()]);
    }
    return callerId;
  },

  updateCaller: (id, name, role, dailyLimit, languages = [], states = []) => {
    execute(
      'UPDATE callers SET name = ?, role = ?, daily_lead_limit = ?, updated_at = datetime(\'now\') WHERE id = ?',
      [name, role, dailyLimit, id]
    );
    execute('DELETE FROM caller_languages WHERE caller_id = ?', [id]);
    execute('DELETE FROM caller_states WHERE caller_id = ?', [id]);
    for (const lang of languages) {
      execute('INSERT OR IGNORE INTO caller_languages (caller_id, language) VALUES (?, ?)', [id, lang.trim()]);
    }
    for (const state of states) {
      execute('INSERT OR IGNORE INTO caller_states (caller_id, state) VALUES (?, ?)', [id, state.trim()]);
    }
  },

  deleteCaller: (id) => {
    execute('DELETE FROM caller_languages WHERE caller_id = ?', [id]);
    execute('DELETE FROM caller_states WHERE caller_id = ?', [id]);
    execute('DELETE FROM callers WHERE id = ?', [id]);
  },

  getAllCallers: () => {
    const callers = queryAll('SELECT * FROM callers ORDER BY name');
    return callers.map(caller => ({
      ...caller,
      languages: queryAll('SELECT language FROM caller_languages WHERE caller_id = ?', [caller.id]).map(r => r.language),
      states: queryAll('SELECT state FROM caller_states WHERE caller_id = ?', [caller.id]).map(r => r.state),
    }));
  },

  getCallerById: (id) => {
    const caller = queryOne('SELECT * FROM callers WHERE id = ?', [id]);
    if (!caller) return null;
    return {
      ...caller,
      languages: queryAll('SELECT language FROM caller_languages WHERE caller_id = ?', [id]).map(r => r.language),
      states: queryAll('SELECT state FROM caller_states WHERE caller_id = ?', [id]).map(r => r.state),
    };
  },

  // ─── Leads ─────────────────────────────────────────────────────────
  insertLead: (sheetRowId, name, phone, timestamp, leadSource, city, state, metadata) => {
    try {
      // Check if already exists first
      const existing = queryOne('SELECT id FROM leads WHERE sheet_row_id = ?', [sheetRowId]);
      if (existing) {
        return null; // Already exists
      }

      const result = execute(
        'INSERT INTO leads (sheet_row_id, name, phone, timestamp, lead_source, city, state, metadata) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [sheetRowId, name, phone, timestamp, leadSource, city, state, metadata]
      );
      return result.lastInsertRowid;
    } catch (err) {
      console.error('[DB] insertLead error:', err.message);
      return null;
    }
  },

  getAllLeads: () => {
    return queryAll(`
      SELECT l.*, c.name as caller_name
      FROM leads l
      LEFT JOIN callers c ON l.assigned_caller_id = c.id
      ORDER BY l.created_at DESC
    `);
  },

  getUnassignedLeads: () => {
    return queryAll('SELECT * FROM leads WHERE assigned_caller_id IS NULL ORDER BY created_at ASC');
  },

  getLeadById: (id) => {
    return queryOne('SELECT * FROM leads WHERE id = ?', [id]);
  },

  getLeadBySheetRowId: (id) => {
    return queryOne('SELECT * FROM leads WHERE sheet_row_id = ?', [id]);
  },

  assignLead: (leadId, callerId) => {
    execute('UPDATE leads SET assigned_caller_id = ?, assigned_at = datetime(\'now\') WHERE id = ?', [callerId, leadId]);
  },

  // ─── Round Robin ───────────────────────────────────────────────────
  getRoundRobinIndex: (stateKey) => {
    const row = queryOne('SELECT * FROM round_robin_state WHERE state_key = ?', [stateKey]);
    return row ? row.last_caller_index : 0;
  },

  setRoundRobinIndex: (stateKey, index) => {
    execute(
      'INSERT INTO round_robin_state (state_key, last_caller_index) VALUES (?, ?) ON CONFLICT(state_key) DO UPDATE SET last_caller_index = ?',
      [stateKey, index, index]
    );
  },

  // ─── Daily Lead Count ──────────────────────────────────────────────
  getCallerDailyLeadCount: (callerId) => {
    const row = queryOne(
      "SELECT COUNT(*) as count FROM leads WHERE assigned_caller_id = ? AND date(assigned_at) = date('now')",
      [callerId]
    );
    return row ? row.count : 0;
  },

  // ─── State-based callers ──────────────────────────────────────────
  getCallersForState: (state) => {
    const callers = queryAll(
      'SELECT c.* FROM callers c INNER JOIN caller_states cs ON c.id = cs.caller_id WHERE LOWER(cs.state) = LOWER(?) ORDER BY c.id',
      [state]
    );
    return callers.map(caller => ({
      ...caller,
      languages: queryAll('SELECT language FROM caller_languages WHERE caller_id = ?', [caller.id]).map(r => r.language),
      states: queryAll('SELECT state FROM caller_states WHERE caller_id = ?', [caller.id]).map(r => r.state),
    }));
  },

  // ─── Sync Log ──────────────────────────────────────────────────────
  logSync: (rowsAdded, status = 'success', errorMessage = null) => {
    execute('INSERT INTO sync_log (rows_added, status, error_message) VALUES (?, ?, ?)', [rowsAdded, status, errorMessage]);
  },

  getRecentSyncLogs: () => {
    return queryAll('SELECT * FROM sync_log ORDER BY synced_at DESC LIMIT 20');
  },

  // ─── Stats ─────────────────────────────────────────────────────────
  getStats: () => {
    return {
      totalLeads: queryOne('SELECT COUNT(*) as count FROM leads')?.count || 0,
      assignedLeads: queryOne('SELECT COUNT(*) as count FROM leads WHERE assigned_caller_id IS NOT NULL')?.count || 0,
      unassignedLeads: queryOne('SELECT COUNT(*) as count FROM leads WHERE assigned_caller_id IS NULL')?.count || 0,
      totalCallers: queryOne('SELECT COUNT(*) as count FROM callers')?.count || 0,
      leadsToday: queryOne("SELECT COUNT(*) as count FROM leads WHERE date(created_at) = date('now')")?.count || 0,
      leadsBySource: queryAll("SELECT lead_source, COUNT(*) as count FROM leads WHERE lead_source IS NOT NULL AND lead_source != '' GROUP BY lead_source ORDER BY count DESC"),
      leadsByState: queryAll("SELECT state, COUNT(*) as count FROM leads WHERE state IS NOT NULL AND state != '' GROUP BY state ORDER BY count DESC LIMIT 10"),
      callerWorkload: queryAll(`
        SELECT c.id, c.name, c.daily_lead_limit,
          (SELECT COUNT(*) FROM leads l WHERE l.assigned_caller_id = c.id AND date(l.assigned_at) = date('now')) as today_count,
          (SELECT COUNT(*) FROM leads l WHERE l.assigned_caller_id = c.id) as total_assigned
        FROM callers c
        ORDER BY c.name
      `),
    };
  },
};

export default dbInterface;
