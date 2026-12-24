/* Esquema D1 (mesmas tabelas do servidor Node + tabela de limite de tentativas). Aplicado automaticamente na 1ª requisição. */
export const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS admin (id INTEGER PRIMARY KEY CHECK (id = 1), pass_hash TEXT NOT NULL, updated_at INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, ip TEXT, ua TEXT)',
  'CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, secret_hash TEXT NOT NULL, recovery_hash TEXT, nickname TEXT, created_at INTEGER NOT NULL, last_seen INTEGER, device TEXT, app_ver TEXT)',
  "CREATE TABLE IF NOT EXISTS keys (id INTEGER PRIMARY KEY AUTOINCREMENT, code_hash TEXT UNIQUE NOT NULL, code_enc TEXT NOT NULL, hint TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('temp','perm')), duration_days INTEGER, status TEXT NOT NULL CHECK (status IN ('available','active','expired','revoked','consumed')), created_at INTEGER NOT NULL, activated_at INTEGER, expires_at INTEGER, account_id TEXT REFERENCES accounts(id), note TEXT, batch TEXT, max_devices INTEGER NOT NULL DEFAULT 1)",
  'CREATE INDEX IF NOT EXISTS keys_status ON keys(status)',
  'CREATE INDEX IF NOT EXISTS keys_account ON keys(account_id)',
  'CREATE TABLE IF NOT EXISTS key_events (id INTEGER PRIMARY KEY AUTOINCREMENT, key_id INTEGER, account_id TEXT, type TEXT NOT NULL, days INTEGER, detail TEXT, ts INTEGER NOT NULL, actor TEXT)',
  'CREATE INDEX IF NOT EXISTS ev_key ON key_events(key_id)',
  'CREATE INDEX IF NOT EXISTS ev_acc ON key_events(account_id)',
  'CREATE INDEX IF NOT EXISTS ev_ts ON key_events(ts)',
  'CREATE TABLE IF NOT EXISTS admin_log (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, action TEXT NOT NULL, target TEXT, detail TEXT, ip TEXT)',
  'CREATE TABLE IF NOT EXISTS account_data (account_id TEXT PRIMARY KEY REFERENCES accounts(id), data TEXT NOT NULL, updated_at INTEGER NOT NULL, bytes INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS devices (id INTEGER PRIMARY KEY AUTOINCREMENT, account_id TEXT NOT NULL REFERENCES accounts(id), install_hash TEXT NOT NULL, secret_hash TEXT NOT NULL, label TEXT, created_at INTEGER NOT NULL, last_seen INTEGER, revoked_at INTEGER, UNIQUE(account_id, install_hash))',
  'CREATE INDEX IF NOT EXISTS dev_acc ON devices(account_id)',
  'CREATE TABLE IF NOT EXISTS profiles (id INTEGER PRIMARY KEY AUTOINCREMENT, account_id TEXT UNIQUE, key_id INTEGER UNIQUE, name TEXT, avatar TEXT, mime TEXT, ver INTEGER NOT NULL DEFAULT 0, stats TEXT, stats_at INTEGER, updated_at INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS rate (k TEXT PRIMARY KEY, n INTEGER NOT NULL, first INTEGER NOT NULL, until INTEGER NOT NULL)'
];

/* migração de bancos criados antes do controle de aparelhos */
export async function migrate(DB) {
  const cols = (await DB.prepare('PRAGMA table_info(keys)').all()).results;
  if (!cols.some(c => c.name === 'max_devices')) await DB.prepare('ALTER TABLE keys ADD COLUMN max_devices INTEGER NOT NULL DEFAULT 1').run();
}
