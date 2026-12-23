'use strict';
/* Banco de dados SQLite persistente (node:sqlite, sem dependências). Um arquivo em DATA_DIR/keymanager.db. */
const fs = require('fs'), path = require('path');
const { DatabaseSync } = require('node:sqlite');

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS admin (id INTEGER PRIMARY KEY CHECK (id = 1), pass_hash TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, ip TEXT, ua TEXT);
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY, secret_hash TEXT NOT NULL, recovery_hash TEXT, nickname TEXT, created_at INTEGER NOT NULL,
  last_seen INTEGER, device TEXT, app_ver TEXT);
CREATE TABLE IF NOT EXISTS keys (
  id INTEGER PRIMARY KEY AUTOINCREMENT, code_hash TEXT UNIQUE NOT NULL, code_enc TEXT NOT NULL, hint TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('temp','perm')), duration_days INTEGER,
  status TEXT NOT NULL CHECK (status IN ('available','active','expired','revoked','consumed')),
  created_at INTEGER NOT NULL, activated_at INTEGER, expires_at INTEGER, account_id TEXT REFERENCES accounts(id),
  note TEXT, batch TEXT);
CREATE INDEX IF NOT EXISTS keys_status ON keys(status);
CREATE INDEX IF NOT EXISTS keys_account ON keys(account_id);
CREATE TABLE IF NOT EXISTS key_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, key_id INTEGER, account_id TEXT, type TEXT NOT NULL, days INTEGER, detail TEXT, ts INTEGER NOT NULL, actor TEXT);
CREATE INDEX IF NOT EXISTS ev_key ON key_events(key_id);
CREATE INDEX IF NOT EXISTS ev_acc ON key_events(account_id);
CREATE INDEX IF NOT EXISTS ev_ts ON key_events(ts);
CREATE TABLE IF NOT EXISTS admin_log (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, action TEXT NOT NULL, target TEXT, detail TEXT, ip TEXT);
CREATE TABLE IF NOT EXISTS account_data (account_id TEXT PRIMARY KEY REFERENCES accounts(id), data TEXT NOT NULL, updated_at INTEGER NOT NULL, bytes INTEGER NOT NULL);
`;

function open(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const file = dir === ':memory:' ? ':memory:' : path.join(dir, 'keymanager.db');
  const db = new DatabaseSync(file);
  db.exec(SCHEMA);
  const api = {
    raw: db,
    run(sql, ...p) { return db.prepare(sql).run(...p); },
    get(sql, ...p) { return db.prepare(sql).get(...p) || null; },
    all(sql, ...p) { return db.prepare(sql).all(...p); },
    tx(fn) { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { try { db.exec('ROLLBACK'); } catch (x) {} throw e; } },
    close() { db.close(); }
  };
  return api;
}
module.exports = { open };
