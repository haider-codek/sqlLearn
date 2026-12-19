import { database as db } from "./db-services"

// Promise<void>: creating table is asynronus that why need to wait until table creation finish
export async function createTables(): Promise<void> {
  await db.executeAsync("PRAGMA foreign_keys = ON;")

  // user table [{id: 1, name: "Haider", email: "ha903540@gmail.com", currency_code: "PKR", currency_symbol: "Rs" ,
  // drive_file_id: "", last_backup_at: "", is_dirty: ""
  // }]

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

  // account table [{id: 10, user_id: 1, name: "Hosuing"}]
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

  // transation table [{id: 101, account_id: 10, debit_centes: 199, credit_cents: 0, desc: "Rent"}]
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

  // need to fetch the accounts easily
  await db.executeAsync(`CREATE INDEX IF NOT EXISTS idx_accounts_user_id ON accounts(user_id);`)

  // need to fetch the transation without account it
  await db.executeAsync(
    `CREATE INDEX IF NOT EXISTS idx_entries_account_id_id ON entries(account_id, id DESC);`,
  )
}

// database maintenance and optimization
export async function cleanupDatabase(): Promise<void> {
  await db.executeAsync("PRAGMA wal_checkpoint(TRUNCATE);") //Before creating a backup or during database maintenance.
  await db.executeAsync("PRAGMA optimize;") // Periodically, especially after schema changes or database usage.
  await db.executeAsync("VACUUM;") // Occasionally, not after every database operation.
}
