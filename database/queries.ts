import type { SQLiteValue } from "react-native-nitro-sqlite"
import { database as db } from "./db-services"

export interface UserRecord {
  id: number
  name: string
  email: string
  created_at: string
  updated_at: string
  [key: string]: SQLiteValue
}

export interface AccountRecord {
  id: number
  user_id: number
  name: string
  created_at: string
  updated_at: string
  [key: string]: SQLiteValue
}

export interface EntryRecord {
  id: number
  account_id: number
  debit_cents: number
  credit_cents: number
  description: string | null
  created_at: string
  updated_at: string
  [key: string]: SQLiteValue
}

export interface AccountSummary {
  total_debit_cents: number
  total_credit_cents: number
  active_balance_cents: number
  total_debit: number
  total_credit: number
  active_balance: number
}

type IdRow = { id: number; [key: string]: SQLiteValue }
type SummaryCentsRow = {
  total_debit_cents: number
  total_credit_cents: number
  [key: string]: SQLiteValue
}

export function toCents(amount: number): number {
  return Math.round(amount * 100)
}

export function fromCents(cents: number): number {
  return Number((cents / 100).toFixed(2))
}

function buildSummary(totalDebitCents: number, totalCreditCents: number): AccountSummary {
  const activeBalanceCents = totalCreditCents - totalDebitCents
  return {
    total_debit_cents: totalDebitCents,
    total_credit_cents: totalCreditCents,
    active_balance_cents: activeBalanceCents,
    total_debit: fromCents(totalDebitCents),
    total_credit: fromCents(totalCreditCents),
    active_balance: fromCents(activeBalanceCents),
  }
}

export async function getUsers(limit = 50, offset = 0): Promise<UserRecord[]> {
  const res = await db.executeAsync<UserRecord>(
    "SELECT id, name, email, created_at, updated_at FROM users ORDER BY id DESC LIMIT ? OFFSET ?;",
    [limit, offset],
  )
  return res.rows?._array ?? []
}

export async function upsertUser(name: string, email: string): Promise<number | undefined> {
  const normalizedEmail = email.trim().toLowerCase()
  const cleanName = name.trim()
  if (!cleanName || !normalizedEmail) return undefined

  let userId: number | undefined

  await db.transaction(async (tx) => {
    const existing = await tx.executeAsync<IdRow>(
      "SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1;",
      [normalizedEmail],
    )
    const existingId = existing.rows?._array?.[0]?.id

    if (existingId) {
      await tx.executeAsync(
        "UPDATE users SET name = ?, updated_at = datetime('now') WHERE id = ?;",
        [cleanName, existingId],
      )
      userId = existingId
      return
    }

    await tx.executeAsync("INSERT INTO users (name, email) VALUES (?, ?);", [
      cleanName,
      normalizedEmail,
    ])
    const inserted = await tx.executeAsync<IdRow>("SELECT last_insert_rowid() AS id;")
    userId = inserted.rows?._array?.[0]?.id
  })

  return userId
}

export async function getAccountsByUser(userId: number): Promise<AccountRecord[]> {
  const res = await db.executeAsync<AccountRecord>(
    "SELECT id, user_id, name, created_at, updated_at FROM accounts WHERE user_id = ? ORDER BY id ASC;",
    [userId],
  )
  return res.rows?._array ?? []
}

export async function addAccount(userId: number, name: string): Promise<number | undefined> {
  const cleanName = name.trim()
  if (!cleanName) return undefined

  let accountId: number | undefined

  await db.transaction(async (tx) => {
    await tx.executeAsync("INSERT INTO accounts (user_id, name) VALUES (?, ?);", [
      userId,
      cleanName,
    ])
    const inserted = await tx.executeAsync<IdRow>("SELECT last_insert_rowid() AS id;")
    accountId = inserted.rows?._array?.[0]?.id
  })

  return accountId
}

export async function getEntriesByAccount(
  accountId: number,
  limit = 100,
  offset = 0,
): Promise<EntryRecord[]> {
  const res = await db.executeAsync<EntryRecord>(
    `SELECT id, account_id, debit_cents, credit_cents, description, created_at, updated_at
     FROM entries
     WHERE account_id = ?
     ORDER BY id DESC
     LIMIT ? OFFSET ?;`,
    [accountId, limit, offset],
  )
  return res.rows?._array ?? []
}

export async function addEntry(
  accountId: number,
  debitAmount: number,
  creditAmount: number,
  description: string,
): Promise<number | undefined> {
  const debitCents = toCents(debitAmount)
  const creditCents = toCents(creditAmount)
  let entryId: number | undefined

  await db.transaction(async (tx) => {
    await tx.executeAsync(
      `INSERT INTO entries (account_id, debit_cents, credit_cents, description)
       VALUES (?, ?, ?, ?);`,
      [accountId, debitCents, creditCents, description.trim()],
    )
    const inserted = await tx.executeAsync<IdRow>("SELECT last_insert_rowid() AS id;")
    entryId = inserted.rows?._array?.[0]?.id
  })

  return entryId
}

// 1. SINGLE ACCOUNT SUMMARY
export async function getSingleAccountSummary(accountId: number): Promise<AccountSummary> {
  const res = await db.executeAsync<SummaryCentsRow>(
    `SELECT
       COALESCE(SUM(debit_cents), 0) AS total_debit_cents,
       COALESCE(SUM(credit_cents), 0) AS total_credit_cents
     FROM entries
     WHERE account_id = ?;`,
    [accountId],
  )

  const row = res.rows?._array?.[0] ?? { total_debit_cents: 0, total_credit_cents: 0 }
  return buildSummary(Number(row.total_debit_cents) || 0, Number(row.total_credit_cents) || 0)
}

// 2. MULTIPLE ACCOUNTS SUMMARY (scoped to userId when provided)
export async function getMultipleAccountsSummary(
  accountIds: number[],
  userId?: number,
): Promise<AccountSummary> {
  if (accountIds.length === 0) {
    return buildSummary(0, 0)
  }

  const placeholders = accountIds.map(() => "?").join(", ")
  const sql =
    userId !== undefined
      ? `SELECT
           COALESCE(SUM(e.debit_cents), 0) AS total_debit_cents,
           COALESCE(SUM(e.credit_cents), 0) AS total_credit_cents
         FROM entries e
         INNER JOIN accounts a ON a.id = e.account_id
         WHERE a.user_id = ? AND e.account_id IN (${placeholders});`
      : `SELECT
           COALESCE(SUM(debit_cents), 0) AS total_debit_cents,
           COALESCE(SUM(credit_cents), 0) AS total_credit_cents
         FROM entries
         WHERE account_id IN (${placeholders});`

  const params: SQLiteValue[] = userId !== undefined ? [userId, ...accountIds] : accountIds
  const res = await db.executeAsync<SummaryCentsRow>(sql, params)
  const row = res.rows?._array?.[0] ?? { total_debit_cents: 0, total_credit_cents: 0 }

  return buildSummary(Number(row.total_debit_cents) || 0, Number(row.total_credit_cents) || 0)
}

// 3. ALL ACCOUNTS SUMMARY FOR A SINGLE USER
export async function getUserAccountsSummary(userId: number): Promise<AccountSummary> {
  const res = await db.executeAsync<SummaryCentsRow>(
    `SELECT
       COALESCE(SUM(e.debit_cents), 0) AS total_debit_cents,
       COALESCE(SUM(e.credit_cents), 0) AS total_credit_cents
     FROM entries e
     INNER JOIN accounts a ON a.id = e.account_id
     WHERE a.user_id = ?;`,
    [userId],
  )

  const row = res.rows?._array?.[0] ?? { total_debit_cents: 0, total_credit_cents: 0 }
  return buildSummary(Number(row.total_debit_cents) || 0, Number(row.total_credit_cents) || 0)
}
