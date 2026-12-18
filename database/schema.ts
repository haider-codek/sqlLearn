import { database as db } from "./db-services"

export async function createTables(): Promise<void> {
  await db.executeAsync("PRAGMA foreign_keys = ON;")

  await db.executeAsync(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      currency_code TEXT NOT NULL DEFAULT 'USD',
      currency_symbol TEXT NOT NULL DEFAULT '$',
      drive_file_id TEXT,
      last_backup_at INTEGER NOT NULL DEFAULT 0,
      is_dirty INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `)

  await db.executeAsync(`
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `)

  await db.executeAsync(`
    CREATE TABLE IF NOT EXISTS entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL,
      debit_cents INTEGER NOT NULL DEFAULT 0,
      credit_cents INTEGER NOT NULL DEFAULT 0,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
    );
  `)

  await db.executeAsync(`CREATE INDEX IF NOT EXISTS idx_accounts_user_id ON accounts(user_id);`)
  await db.executeAsync(
    `CREATE INDEX IF NOT EXISTS idx_entries_account_id_id ON entries(account_id, id DESC);`,
  )
}

export async function cleanupDatabase(): Promise<void> {
  await db.executeAsync("PRAGMA wal_checkpoint(TRUNCATE);")
  await db.executeAsync("PRAGMA optimize;")
  await db.executeAsync("VACUUM;")
}