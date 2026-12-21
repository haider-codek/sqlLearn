import { database } from "./db-services"
import { IdRow, UserRecord } from "./userTypes"

export async function getUserByEmail(email: string): Promise<UserRecord | null> {
  const res = await database.executeAsync<UserRecord>(
    `SELECT id, name, email, currency_code, currency_symbol, drive_file_id, last_backup_at, is_dirty, created_at, updated_at
     FROM users WHERE LOWER(email) = ? LIMIT 1;`,
    [email],
  )
  return res.rows?._array?.[0] ?? null
}

export async function upsertUser(
  name: string | null,
  email: string,
): Promise<{ user: UserRecord; isNew: boolean }> {
  const normalizedEmail = email.trim().toLowerCase()
  let isNew = false

  await database.transaction(async (tx) => {
    const existing = await tx.executeAsync<IdRow>(
      "SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1;",
      [normalizedEmail],
    )
    const existingId = existing.rows?._array?.[0]?.id

    if (existingId) {
      await tx.executeAsync(
        "UPDATE users SET name = ?, updated_at = datetime('now') WHERE id = ?;",
        [name, existingId],
      )
      return
    }

    isNew = true
    await tx.executeAsync(
      "INSERT INTO users (name, email) VALUES (?, ?);",
      [name, email],
    )
  })

  const user = (await getUserByEmail(normalizedEmail))!
  return { user, isNew }
}
