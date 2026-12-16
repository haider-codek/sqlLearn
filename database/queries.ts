import type { SQLiteValue } from "react-native-nitro-sqlite"
import { database as db } from "./db-services"

export interface UserRecord {
  id: number
  name: string
  email: string
  [key: string]: SQLiteValue
}

export interface AccountRecord {
  id: number
  user_id: number
  name: string
  [key: string]: SQLiteValue
}

export interface EntryRecord {
  id: number
  account_id: number
  debit: number
  credit: number
  description: string | null
  created_at: string
  updated_at: string
  [key: string]: SQLiteValue
}

export interface AccountSummary {
  total_debit: number
  total_credit: number
  active_balance: number
}

type IdRow = { id: number }
type SummaryRow = { total_debit: number; total_credit: number }

export function getUsers(): UserRecord[] {
  const res = db.execute<UserRecord>("SELECT id, name, email FROM users ORDER BY id DESC;")
  return res.rows?._array ?? []
}

export function addUser(name: string, email: string): number | undefined {
  const normalizedEmail = email.trim().toLowerCase()
  const cleanName = name.trim()

  if (!cleanName || !normalizedEmail) {
    console.log("Name and email are required")
    return undefined
  }

  const existing = db.execute<IdRow>("SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1;", [
    normalizedEmail,
  ])
  const existingId = existing.rows?._array?.[0]?.id

  if (existingId) {
    db.execute("UPDATE users SET name = ? WHERE id = ?;", [cleanName, existingId])
    console.log("User already exists, reusing id:", existingId)
    return existingId
  }

  db.execute("INSERT INTO users (name, email) VALUES (?, ?);", [cleanName, normalizedEmail])
  const res = db.execute<IdRow>("SELECT last_insert_rowid() AS id;")
  const userId = res.rows?._array?.[0]?.id
  console.log("Added user id:", userId)
  return userId
}

export function getAccountsByUser(userId: number): AccountRecord[] {
  const res = db.execute<AccountRecord>(
    "SELECT id, user_id, name FROM accounts WHERE user_id = ? ORDER BY id ASC;",
    [userId],
  )
  return res.rows?._array ?? []
}

export function addAccount(userId: number, name: string): number | undefined {
  const cleanName = name.trim()
  if (!cleanName) {
    console.log("Account name is required")
    return undefined
  }

  db.execute("INSERT INTO accounts (user_id, name) VALUES (?, ?);", [userId, cleanName])
  const res = db.execute<IdRow>("SELECT last_insert_rowid() AS id;")
  const accountId = res.rows?._array?.[0]?.id
  console.log("Added account id:", accountId)
  return accountId
}

export function getEntriesByAccount(accountId: number): EntryRecord[] {
  const res = db.execute<EntryRecord>(
    `SELECT id, account_id, debit, credit, description, created_at, updated_at
     FROM entries
     WHERE account_id = ?
     ORDER BY id DESC;`,
    [accountId],
  )
  return res.rows?._array ?? []
}

export function addEntry(
  accountId: number,
  debit: number,
  credit: number,
  description: string,
): number | undefined {
  db.execute(
    `INSERT INTO entries (account_id, debit, credit, description)
     VALUES (?, ?, ?, ?);`,
    [accountId, debit, credit, description.trim()],
  )
  const res = db.execute<IdRow>("SELECT last_insert_rowid() AS id;")
  const entryId = res.rows?._array?.[0]?.id
  console.log("Added entry id:", entryId, { debit, credit })
  return entryId
}

// 1. SINGLE ACCOUNT
export function getSingleAccountSummary(accountId: number): AccountSummary {
  const res = db.execute<SummaryRow>(
    `SELECT
       COALESCE(SUM(debit), 0) AS total_debit,
       COALESCE(SUM(credit), 0) AS total_credit
     FROM entries
     WHERE account_id = ?;`,
    [accountId],
  )

  const row = res.rows?._array?.[0] ?? { total_debit: 0, total_credit: 0 }
  const totalDebit = Number(row.total_debit) || 0
  const totalCredit = Number(row.total_credit) || 0

  const summary: AccountSummary = {
    total_debit: totalDebit,
    total_credit: totalCredit,
    active_balance: totalCredit - totalDebit,
  }

  console.log(`Single account (${accountId}) summary:`, summary)
  return summary
}

// 2. MULTIPLE ACCOUNTS
export function getMultipleAccountsSummary(accountIds: number[]): AccountSummary {
  if (accountIds.length === 0) {
    const empty = { total_debit: 0, total_credit: 0, active_balance: 0 }
    console.log("Multiple accounts summary (empty):", empty)
    return empty
  }

  const placeholders = accountIds.map(() => "?").join(", ")
  const res = db.execute<SummaryRow>(
    `SELECT
       COALESCE(SUM(debit), 0) AS total_debit,
       COALESCE(SUM(credit), 0) AS total_credit
     FROM entries
     WHERE account_id IN (${placeholders});`,
    accountIds,
  )

  const row = res.rows?._array?.[0] ?? { total_debit: 0, total_credit: 0 }
  const totalDebit = Number(row.total_debit) || 0
  const totalCredit = Number(row.total_credit) || 0

  const summary: AccountSummary = {
    total_debit: totalDebit,
    total_credit: totalCredit,
    active_balance: totalCredit - totalDebit,
  }

  console.log(`Multiple accounts (${accountIds.join(",")}) summary:`, summary)
  return summary
}
